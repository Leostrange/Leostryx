#!/usr/bin/env python3
"""
patch_smali_splash.py - inline the brand silhouettes into app/classes.dex.

`SplashLoadingHtml` serves the splash markup from static methods:
`in_3lsx()` / `in_4angularx()` return the <path> element and `vb_3lsx()` /
`vb_4angularx()` the viewBox.  That markup exists nowhere else - it lives only
inside the dex - and it must stay byte-identical to `<pack>-mono.svg` in the
brand directory, because the splash and the brand pack are drawn one after the
other and any difference shows up as a jump.

The committed SVGs are therefore the source of truth, and this script copies
them into the dex instead of the other way round.

The dex is disassembled and reassembled in a throw-away directory and the fresh
file is checked (magic, header size, adler32, SHA-1) before it replaces
`app/classes.dex`, so a failed assembly can never leave a broken dex behind.

    python tools/patch_smali_splash.py            # apply; no-op when up to date
    python tools/patch_smali_splash.py --check    # verify only, exit 1 on drift
    python tools/patch_smali_splash.py --force    # reassemble even if up to date

Requires `baksmali` and `smali` on PATH (`pkg install smali` provides both).
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BRAND_DIR = ROOT / "app/assets/web/brand"
DEX_FILE = ROOT / "app/classes.dex"

SMALI_CLASS = "com/agy/ui/splash/SplashLoadingHtml.smali"

VIEWBOX = "0 0 1024 1024"
TRANSFORM = "translate(0,1024) scale(0.1,-0.1)"

# pack id -> (silhouette method, viewBox method, .line numbers to keep)
TARGETS = {
    "03_lsx": ("in_3lsx", "vb_3lsx", 29, 25),
    "04_angular_x": ("in_4angularx", "vb_4angularx", 37, 33),
}


# --------------------------------------------------------------------------- #
# vector source
# --------------------------------------------------------------------------- #

def mono_path(pack_id: str) -> str:
    """Silhouette path data from the committed mono SVG, collapsed to one line."""
    svg = BRAND_DIR / f"{pack_id}-mono.svg"
    if not svg.exists():
        raise SystemExit(f"missing {svg}")
    text = svg.read_text(encoding="utf-8")
    m = re.search(r'<path\b[^>]*\bd="([^"]+)"', text)
    if not m:
        raise SystemExit(f"{svg.name} contains no <path d=...>")
    return " ".join(m.group(1).split())


def load_vector_json(json_path: Path) -> dict:
    if not json_path.exists():
        raise SystemExit(f"vector data missing: {json_path}")
    try:
        data = json.loads(json_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise SystemExit(f"vector data unreadable ({json_path}): {exc}")
    if not isinstance(data, dict):
        raise SystemExit(f"vector data is not an object: {json_path}")
    missing = [p for p in TARGETS if p not in data]
    if missing:
        raise SystemExit(f"{json_path} has no entry for: {', '.join(missing)}")
    return data


def resolve_markup(pack_id: str, vector: dict) -> str:
    """Prefer the SVG; a JSON cache is only used when it agrees with it."""
    d = mono_path(pack_id)
    if vector:
        cached = (vector.get(pack_id, {}).get("monoPaths") or [{}])[0].get("d", "")
        cached = " ".join(cached.split())
        if cached and cached != d:
            raise SystemExit(
                f"{pack_id}: {pack_id}-mono.svg and the vector cache disagree; "
                f"run `python tools/generate_animal_brand_packs.py --vector` "
                f"or drop --json"
            )
    return (
        f'<path d="{d}" fill="currentColor"'
        f' transform="{TRANSFORM}"/>'
    )


# --------------------------------------------------------------------------- #
# smali
# --------------------------------------------------------------------------- #

def smali_escape(value: str) -> str:
    """Escape a plain string for a smali const-string literal."""
    return value.replace("\\", "\\\\").replace('"', '\\"')


def method_body(name: str, line: int, value: str) -> str:
    return (
        f".method public static {name}()Ljava/lang/String;\n"
        "    .registers 1\n"
        "\n"
        f"    .line {line}\n"
        f'    const-string v0, "{smali_escape(value)}"\n'
        "\n"
        "    return-object v0\n"
        ".end method"
    )


def replace_method(text: str, name: str, body: str) -> str:
    pattern = re.compile(
        r"\.method public static " + re.escape(name) +
        r"\(\)Ljava/lang/String;.*?\.end method",
        re.S,
    )
    new_text, count = pattern.subn(lambda _m: body, text, count=1)
    if not count:
        raise SystemExit(f"method {name}()Ljava/lang/String; not found in {SMALI_CLASS}")
    return new_text


def patch_tree(smali_root: Path, vector: dict) -> bool:
    """Rewrite the four methods.  Returns True when anything actually changed."""
    target = smali_root / SMALI_CLASS
    if not target.exists():
        raise SystemExit(f"{SMALI_CLASS} is not in the disassembled dex")
    before = target.read_text(encoding="utf-8")
    text = before

    for pack_id, (in_name, vb_name, in_line, vb_line) in TARGETS.items():
        text = replace_method(text, in_name, method_body(in_name, in_line,
                                                        resolve_markup(pack_id, vector)))
        text = replace_method(text, vb_name, method_body(vb_name, vb_line, VIEWBOX))

    if text == before:
        return False
    target.write_text(text, encoding="utf-8")
    return True


def missing_silhouettes(dex_bytes: bytes) -> list:
    return [p for p in TARGETS if mono_path(p).encode() not in dex_bytes]


# --------------------------------------------------------------------------- #
# dex integrity
# --------------------------------------------------------------------------- #

def dex_problems(data: bytes) -> list:
    """Structural checks a dex must pass before it is allowed near the APK."""
    problems = []
    if len(data) < 0x70:
        return [f"dex is {len(data)} bytes - too short to hold a header"]
    if data[:4] != b"dex\n":
        problems.append("bad dex magic")
    declared = struct.unpack_from("<I", data, 0x20)[0]
    if declared != len(data):
        problems.append(f"header file_size {declared} != actual {len(data)}")
    checksum = struct.unpack_from("<I", data, 0x08)[0]
    adler = zlib.adler32(data[12:]) & 0xFFFFFFFF
    if checksum != adler:
        problems.append(f"checksum {checksum:08x} != adler32 {adler:08x}")
    if data[12:32] != hashlib.sha1(data[32:]).digest():
        problems.append("SHA-1 signature does not match the body")
    return problems


def read_dex(path: Path) -> bytes:
    if not path.exists():
        raise SystemExit(f"dex missing: {path}")
    data = path.read_bytes()
    if not data:
        raise SystemExit(f"dex is empty: {path}")
    problems = dex_problems(data)
    if problems:
        raise SystemExit(f"{path.name} is already broken: " + "; ".join(problems))
    return data


# --------------------------------------------------------------------------- #
# workflow
# --------------------------------------------------------------------------- #

def tool(name: str) -> str:
    env = os.environ.get("LEOSTRYX_" + name.upper())
    if env:
        candidate = Path(env)
        if not candidate.is_file():
            raise SystemExit(f"LEOSTRYX_{name.upper()} points at a missing file: {env}")
        return str(candidate)
    exe = shutil.which(name)
    if not exe:
        raise SystemExit(
            f"{name} not found on PATH; install it with `pkg install smali` "
            f"or set LEOSTRYX_{name.upper()}"
        )
    return exe


def run(cmd: list, what: str):
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        sys.stderr.write(f"{what} failed (exit {res.returncode})\n")
        if res.stdout:
            sys.stderr.write(res.stdout.rstrip() + "\n")
        if res.stderr:
            sys.stderr.write(res.stderr.rstrip() + "\n")
        raise SystemExit(1)
    noise = [l for l in res.stderr.splitlines() if "JAVA_TOOL_OPTIONS" not in l]
    if noise:
        print(f"{what}: " + " ".join(noise))
    return res


def vector_problems(vector: dict) -> list:
    """Cross-check the optional vector cache against the committed SVGs."""
    problems = []
    for pack_id, record in vector.items():
        if pack_id not in TARGETS:
            problems.append(f"{pack_id}: unknown pack in the vector cache")
            continue
        cached = " ".join(((record or {}).get("monoPaths") or [{}])[0].get("d", "").split())
        actual = mono_path(pack_id)
        if cached != actual:
            problems.append(f"{pack_id}: vector cache disagrees with {pack_id}-mono.svg")
    return problems


def check(dex_path: Path, vector: dict = None) -> int:
    data = read_dex(dex_path)
    problems = [f"{pack}: {pack}-mono.svg is not inlined"
                for pack in missing_silhouettes(data)]
    if vector:
        problems += vector_problems(vector)

    if problems:
        print(f"{dex_path.name}: splash markup is out of date:")
        for line in problems:
            print(f"  {line}")
        print("run: python tools/patch_smali_splash.py "
              "(and `generate_animal_brand_packs.py --vector` for the cache)")
        return 1

    print(f"{dex_path.name}: silhouettes inlined, header intact")
    return 0


def apply(dex_path: Path, vector: dict, force: bool, work_dir: Path) -> int:
    current = read_dex(dex_path)

    if not force and not missing_silhouettes(current):
        print(f"{dex_path.name} already carries the current silhouettes - nothing to do")
        print("(use --force to reassemble anyway)")
        return check(dex_path, vector)

    with tempfile.TemporaryDirectory(dir=work_dir, prefix="leostryx-smali-") as tmp:
        tmp_dir = Path(tmp)
        tree = tmp_dir / "smali"
        print(f"disassembling {dex_path.name} ({len(current)} bytes)")
        run([tool("baksmali"), "d", str(dex_path), "-o", str(tree)], "baksmali")

        if not patch_tree(tree, vector):
            print("smali sources already match the brand SVGs")
        else:
            print("splash methods rewritten")

        out = tmp_dir / "classes.dex"
        run([tool("smali"), "a", str(tree), "-o", str(out)], "smali")

        fresh = out.read_bytes()
        problems = dex_problems(fresh)
        if problems:
            raise SystemExit("assembled dex failed validation: " + "; ".join(problems))
        absent = missing_silhouettes(fresh)
        if absent:
            raise SystemExit(
                "assembled dex is missing silhouettes for: " + ", ".join(absent)
            )

        # write beside the target, then swap: a crash cannot truncate the real dex
        staged = dex_path.with_name(dex_path.name + ".new")
        staged.write_bytes(fresh)
        os.replace(staged, dex_path)

    print(f"reassembled {dex_path.name}: {len(current)} -> {dex_path.stat().st_size} bytes")
    return check(dex_path, vector)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("--check", action="store_true",
                    help="verify only; exit 1 when the dex does not match the SVGs")
    ap.add_argument("--force", action="store_true",
                    help="reassemble even when the dex already looks up to date")
    ap.add_argument("--dex", default=str(DEX_FILE), help="dex to patch (default: %(default)s)")
    ap.add_argument("--json", default=None,
                    help="optional vector cache used to cross-check the SVGs")
    ap.add_argument("--work-dir", default=None,
                    help="where to create the scratch tree (default: system temp)")
    args = ap.parse_args(argv)

    dex_path = Path(args.dex)
    vector = load_vector_json(Path(args.json)) if args.json else {}
    if args.check:
        return check(dex_path, vector)

    work_dir = Path(args.work_dir) if args.work_dir else None
    return apply(dex_path, vector, args.force, work_dir)


if __name__ == "__main__":
    sys.exit(main())
