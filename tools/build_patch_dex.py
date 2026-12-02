#!/usr/bin/env python3
"""
build_patch_dex.py - compile tools/patches/src/*.java into the app dex files.

The APK ships prebuilt dex files and `rebuild.py` copies them verbatim, so a
Java class that lives only inside a dex can otherwise be changed only by hand.
This script closes that gap: it compiles the patch sources, disassembles the
target dex, swaps in the fresh classes and reassembles the dex.

Pipeline for every dex that needs an update:

    app/classes6.dex --baksmali--> tree --replace classes--> tree'
                                                             |
                                   app/classes6.dex <--smali-+

The result is validated before it replaces the original: magic, header size,
file_size, adler32 and SHA-1 must all be self-consistent, and a second
disassembly of the new dex must differ from the old one *only* in the classes
the patch sources define. A failed build therefore never leaves a broken dex.

Stubs
-----
Some patch sources reference app classes that are package-private and exist
only inside a dex (`ModelCatalog`, `SshJobs`, `CoreRestartPolicy`). Those are
described by sources under `tools/patches/stub/`. Stubs are compiled to a
separate output directory, so they can never end up in the dex; the script
additionally checks every stub member against the disassembled app class, so
an API change on the app side fails the build instead of producing a
`NoSuchMethodError` at run time.

    python tools/build_patch_dex.py              # apply; no-op when up to date
    python tools/build_patch_dex.py --check      # verify only, exit 1 on drift
    python tools/build_patch_dex.py --force      # rebuild even if up to date
    python tools/build_patch_dex.py --list       # show sources and targets

Requires `smali`, `baksmali`, `javac` and `d8` on PATH, plus an `android.jar`
(`--android-jar` overrides the auto-detected SDK platform).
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
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "app"
SRC_DIR = ROOT / "tools/patches/src"
STUB_DIR = ROOT / "tools/patches/stub"

# Stub class -> members that must exist in the real (disassembled) app class.
# Method descriptors are smali syntax: name(args)ret.
STUB_CONTRACTS = {
    "com/agy/remote/ModelCatalog": {
        "methods": ["valid(Ljava/lang/String;)Z"],
        "fields": [],
    },
    "com/agy/remote/SshJobs": {
        "methods": ["run(Lorg/json/JSONObject;)Lorg/json/JSONObject;"],
        "fields": [],
    },
    # Constant class: javac inlines these, so the values must match the APK or
    # the patched class would behave differently from the rest of the app.
    "com/agy/core/CoreRestartPolicy": {
        "methods": [],
        "constants": {
            "MAX_RESTARTS:I": 0x3,
            "RESTART_BASE_MS:J": 0x3E8,
            "RESTART_MAX_MS:J": 0x7530,
            "SUSTAINED_READY_MS:J": 0xEA60,
        },
    },
}

JAVA_TARGET = "8"
D8_MIN_API = "21"


# --------------------------------------------------------------------------- #
# tools
# --------------------------------------------------------------------------- #
class BuildError(RuntimeError):
    pass


def tool(name, extra_dirs=()):
    """Locate an executable, preferring the environment, then the usual places."""
    found = shutil.which(name)
    if found:
        return found
    prefix = os.environ.get("PREFIX", "")
    home = os.environ.get("HOME", "")
    candidates = []
    if home:
        candidates.append(Path(home) / "runtime/bin" / name)
    if prefix:
        candidates.append(Path(prefix) / "bin" / name)
    for d in extra_dirs:
        candidates.append(Path(d) / name)
    for c in candidates:
        if c.is_file() and os.access(c, os.X_OK):
            return str(c)
    raise BuildError(
        f"{name} not found on PATH; install it with `pkg install smali` "
        f"(smali/baksmali) or `pkg install d8` (d8)"
    )


def java_tool(name):
    """javac/d8 live in $PREFIX/bin but may need the bionic env; use PATH first."""
    found = shutil.which(name)
    if found:
        return found
    prefix = os.environ.get("PREFIX", "")
    home = os.environ.get("HOME", "")
    for base in (Path(home) / "runtime/bin" if home else None,
                 Path(prefix) / "bin" if prefix else None):
        if base and (base / name).is_file():
            return str(base / name)
    raise BuildError(f"{name} not found; install the Java toolchain first")


def find_android_jar(explicit=None):
    if explicit:
        p = Path(explicit)
        if not p.is_file():
            raise BuildError(f"android.jar not found: {p}")
        return p
    home = os.environ.get("HOME", "")
    sdk_roots = []
    if home:
        sdk_roots.append(Path(home) / "android-sdk")
    env_sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if env_sdk:
        sdk_roots.insert(0, Path(env_sdk))
    best = None
    for root in sdk_roots:
        platforms = root / "platforms"
        if not platforms.is_dir():
            continue
        for jar in platforms.glob("*/android.jar"):
            version = jar.parent.name
            m = re.match(r"android-(\d+)(?:\.(\d+))?$", version)
            key = (int(m.group(1)), int(m.group(2) or 0)) if m else (0, 0)
            if best is None or key > best[0]:
                best = (key, jar)
    if not best:
        raise BuildError(
            "android.jar not found; pass --android-jar or install a platform "
            "from Settings > Tools > Android SDK"
        )
    return best[1]


def run(cmd, what, cwd=None):
    proc = subprocess.run(
        [str(c) for c in cmd],
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        out = (proc.stdout or "") + (proc.stderr or "")
        out = "\n".join(
            line for line in out.splitlines()
            if not line.startswith("Picked up ")
        )
        raise BuildError(f"{what} failed (exit {proc.returncode})\n{out.strip()}")
    return proc


# --------------------------------------------------------------------------- #
# sources
# --------------------------------------------------------------------------- #
def java_package(path: Path) -> str:
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*package\s+([\w.]+)\s*;", line)
        if m:
            return m.group(1)
    raise BuildError(f"no package declaration in {path}")


def source_files(root: Path):
    return sorted(p for p in root.rglob("*.java") if p.is_file())


def compile_stubs(stub_out: Path, jar: Path, javac: str):
    files = source_files(STUB_DIR)
    if not files:
        stub_out.mkdir(parents=True, exist_ok=True)
        return
    stub_out.mkdir(parents=True, exist_ok=True)
    run([
        javac, "-nowarn", "-source", JAVA_TARGET, "-target", JAVA_TARGET,
        "-bootclasspath", str(jar), "-d", str(stub_out),
        *[str(f) for f in files],
    ], "javac (stubs)")


def compile_sources(src_out: Path, stub_out: Path, jar: Path, javac: str):
    files = source_files(SRC_DIR)
    if not files:
        raise BuildError(f"no patch sources under {SRC_DIR}")
    src_out.mkdir(parents=True, exist_ok=True)
    run([
        javac, "-nowarn", "-source", JAVA_TARGET, "-target", JAVA_TARGET,
        "-bootclasspath", str(jar), "-classpath", str(stub_out),
        "-d", str(src_out), *[str(f) for f in files],
    ], "javac (patch sources)")


def class_file_names(src_out: Path, packages):
    """Class names (smali form) produced by the patch sources."""
    out = []
    for path in sorted(src_out.rglob("*.class")):
        rel = path.relative_to(src_out).with_suffix("")
        name = rel.as_posix()
        pkg = name.rsplit("/", 1)[0].replace("/", ".")
        if any(pkg == p or pkg.startswith(p + ".") for p in packages):
            out.append(name)
    return out


# --------------------------------------------------------------------------- #
# dex files
# --------------------------------------------------------------------------- #
def app_dex_files():
    files = sorted(APP.glob("classes*.dex"),
                   key=lambda p: (len(p.stem), p.stem))
    if not files:
        raise BuildError(f"no classes*.dex under {APP}")
    return files


def disassemble(baksmali, dex: Path, out: Path, what="baksmali"):
    out.mkdir(parents=True, exist_ok=True)
    run([baksmali, "d", str(dex), "-o", str(out)], what)
    found = list(out.rglob("*.smali"))
    if not found:
        raise BuildError(f"{what} produced no smali for {dex.name}")
    return found


def smali_classes(tree: Path):
    """Set of class paths (smali form) in a disassembled tree."""
    return {p.relative_to(tree).with_suffix("").as_posix()
            for p in tree.rglob("*.smali")}


def validate_dex(path: Path):
    data = path.read_bytes()
    if data[:4] != b"dex\n":
        raise BuildError(f"{path.name}: bad magic {data[:8]!r}")
    if len(data) < 112:
        raise BuildError(f"{path.name}: truncated header")
    file_size = struct.unpack("<I", data[32:36])[0]
    header_size = struct.unpack("<I", data[36:40])[0]
    endian = struct.unpack("<I", data[40:44])[0]
    if file_size != len(data):
        raise BuildError(
            f"{path.name}: file_size {file_size} != actual {len(data)}")
    if header_size != 112:
        raise BuildError(f"{path.name}: header_size {header_size}")
    if endian != 0x12345678:
        raise BuildError(f"{path.name}: endian tag {endian:#x}")
    checksum = struct.unpack("<I", data[8:12])[0]
    if zlib.adler32(data[12:]) & 0xFFFFFFFF != checksum:
        raise BuildError(f"{path.name}: adler32 mismatch")
    if hashlib.sha1(data[32:]).digest() != data[12:32]:
        raise BuildError(f"{path.name}: SHA-1 signature mismatch")
    return len(data)


# --------------------------------------------------------------------------- #
# stub contract checks
# --------------------------------------------------------------------------- #
def check_stub_contracts(real_trees):
    """Every stub member must exist in the app class it stands in for."""
    problems = []
    for class_name, contract in STUB_CONTRACTS.items():
        smali = None
        for tree in real_trees:
            candidate = tree / (class_name + ".smali")
            if candidate.is_file():
                smali = candidate
                break
        if smali is None:
            problems.append(f"{class_name}: not found in any app dex")
            continue
        text = smali.read_text(encoding="utf-8", errors="replace")

        for method in contract.get("methods", []):
            if f".method" not in text or f" {method}" not in text:
                problems.append(
                    f"{class_name}: app class has no method {method}")
        for field, value in contract.get("constants", {}).items():
            pattern = re.compile(
                r"\.field\s+public\s+static\s+final\s+"
                + re.escape(field)
                + r"\s*=\s*(0x[0-9a-fA-F]+|[-\d]+)"
            )
            m = pattern.search(text)
            if not m:
                problems.append(f"{class_name}: app class has no field {field}")
                continue
            actual = int(m.group(1), 0)
            if actual != value:
                problems.append(
                    f"{class_name}: {field} is {actual:#x} in the app but "
                    f"{value:#x} in the stub - a record must include the real "
                    f"value or the recompiled class will differ at run time")
    return problems


# --------------------------------------------------------------------------- #
# build
# --------------------------------------------------------------------------- #
def build(work: Path, jar: Path, force=False, checks=True):
    """Compile, patch, validate. Returns a list of changed dex names."""
    baksmali = tool("baksmali")
    smali = tool("smali")
    javac = java_tool("javac")
    d8 = java_tool("d8")

    stub_out = work / "stub-classes"
    src_out = work / "src-classes"
    compile_stubs(stub_out, jar, javac)
    compile_sources(src_out, stub_out, jar, javac)

    packages = sorted({java_package(p) for p in source_files(SRC_DIR)})
    patched = class_file_names(src_out, packages)
    if not patched:
        raise BuildError("javac produced no classes for the patch packages")

    # 1. Disassemble every dex once: we need the class-to-dex map anyway.
    trees = {}
    for dex in app_dex_files():
        tree = work / ("tree-" + dex.stem)
        disassemble(baksmali, dex, tree)
        trees[dex] = tree

    if checks:
        problems = check_stub_contracts(trees.values())
        if problems:
            raise BuildError(
                "stub contract check failed:\n  " + "\n  ".join(problems))

    # 2. Map each patched class to the dex that defines it.
    owner = {}
    for cls in patched:
        for dex, tree in trees.items():
            if (tree / (cls + ".smali")).is_file():
                owner[cls] = dex
                break
    missing = [c for c in patched if c not in owner]
    if missing:
        raise BuildError(
            "these classes are not defined in any app dex, so the target dex "
            "is unknown:\n  " + "\n  ".join(sorted(missing)))

    by_dex = {}
    for cls, dex in owner.items():
        by_dex.setdefault(dex, []).append(cls)
    for dex, classes in by_dex.items():
        dexes = {owner[c] for c in classes}
        if len(dexes) > 1:
            raise BuildError(
                f"classes from one source landed in several dex files: {classes}")

    # 3. Replace classes in each affected tree, reassemble, validate.
    changed = []
    for dex, classes in sorted(by_dex.items()):
        tree = trees[dex]

        class_dir = work / ("classes-" + dex.stem)
        class_dir.mkdir(parents=True, exist_ok=True)
        staged = []
        for cls in classes:
            # cls is a smali class path without extension: com/agy/remote/Foo
            target = class_dir / (Path(cls).name + ".class")
            shutil.copy2(src_out / (cls + ".class"), target)
            staged.append(target)

        dex_out = work / ("patch-" + dex.stem)
        dex_out.mkdir(parents=True, exist_ok=True)
        run([d8, "--min-api", D8_MIN_API, "--lib", str(jar),
             "--output", str(dex_out), *[str(p) for p in staged]],
            f"d8 ({dex.name})")

        patch_tree = work / ("patch-smali-" + dex.stem)
        disassemble(baksmali, dex_out / "classes.dex", patch_tree,
                    f"baksmali (patch dex for {dex.name})")

        produced = smali_classes(patch_tree)
        if produced != set(classes):
            raise BuildError(
                f"d8 produced {sorted(produced)} but the sources define "
                f"{sorted(classes)}; a stub may have leaked into the patch")

        # 4. Compute the merged tree and compare it with the current one.
        updated = work / ("updated-" + dex.stem)
        if updated.exists():
            shutil.rmtree(updated)
        shutil.copytree(tree, updated)
        for cls in produced:
            target = updated / (cls + ".smali")
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(patch_tree / (cls + ".smali"), target)

        drift = tree_diff(tree, updated)
        if not drift and not force:
            continue

        merged = work / ("merged-" + dex.stem)
        merged.parent.mkdir(parents=True, exist_ok=True)
        run([smali, "a", str(updated), "-o", str(merged)], f"smali ({dex.name})")
        validate_dex(merged)

        # 5. Re-disassemble and prove the change is confined to our classes.
        recheck = work / ("recheck-" + dex.stem)
        disassemble(baksmali, merged, recheck, f"baksmali (verify {dex.name})")
        unexpected = tree_diff(tree, recheck, ignore=produced)
        if unexpected:
            raise BuildError(
                f"{dex.name}: rebuild changed classes it should not touch:\n  "
                + "\n  ".join(unexpected[:10]))

        if checks:
            final = work / ("final-" + dex.stem)
            final.mkdir(parents=True, exist_ok=True)
            disassemble(baksmali, merged, final, "baksmali (final)")
            missing_after = sorted(c for c in classes
                                   if not (final / (c + ".smali")).is_file())
            if missing_after:
                raise BuildError(
                    f"{dex.name}: classes missing after rebuild: {missing_after}")

        if drift:
            changed.append((dex, drift))

    return changed, by_dex


def tree_diff(a: Path, b: Path, ignore=()):
    """Class paths whose smali differs between two trees."""
    ignore = set(ignore)
    classes = smali_classes(a) | smali_classes(b)
    out = []
    for cls in sorted(classes):
        if cls in ignore:
            continue
        pa = a / (cls + ".smali")
        pb = b / (cls + ".smali")
        if not pa.is_file() or not pb.is_file():
            out.append(cls)
            continue
        if pa.read_bytes() != pb.read_bytes():
            out.append(cls)
    return out


def status_only(work: Path, jar: Path):
    """Report which dex files are out of date without writing anything."""
    changed, by_dex = build(work, jar, force=False, checks=True)
    return changed, by_dex


# --------------------------------------------------------------------------- #
# main
# --------------------------------------------------------------------------- #
def main(argv=None):
    ap = argparse.ArgumentParser(
        description="Compile tools/patches/src into the app dex files.")
    ap.add_argument("--check", action="store_true",
                    help="report drift only; exit 1 when a dex is out of date")
    ap.add_argument("--force", action="store_true",
                    help="rebuild even when the sources are already in the dex")
    ap.add_argument("--list", action="store_true",
                    help="list patch sources and their target dex")
    ap.add_argument("--dry-run", action="store_true",
                    help="build and validate in a temp dir, do not replace")
    ap.add_argument("--android-jar", default=None,
                    help="android.jar to compile against")
    ap.add_argument("--work-dir", default=None,
                    help="keep intermediate files in this directory")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)

    try:
        jar = find_android_jar(args.android_jar)

        if args.list:
            rows = []
            for path in source_files(SRC_DIR):
                rows.append({
                    "source": str(path.relative_to(ROOT)),
                    "package": java_package(path),
                })
            if args.json:
                print(json.dumps(rows, indent=2, ensure_ascii=False))
            else:
                for row in rows:
                    print(f"{row['package']:<20} {row['source']}")
            return 0

        tmp_owned = args.work_dir is None
        if tmp_owned:
            work = Path(tempfile.mkdtemp(prefix="leostryx-patchdex-",
                                         dir=os.environ.get("TMPDIR") or None))
        else:
            work = Path(args.work_dir)
            work.mkdir(parents=True, exist_ok=True)

        try:
            changed, by_dex = build(work, jar, force=args.force)
        finally:
            pass

        if args.check:
            if changed:
                if args.json:
                    print(json.dumps({
                        "status": "drift",
                        "stale": [d.name for d, _ in changed],
                    }, indent=2))
                else:
                    for dex, diff in changed:
                        print(f"out of date: {dex.name} ({len(diff)} classes)")
                        for cls in diff[:10]:
                            print(f"  {cls}")
                return 1
            if args.json:
                print(json.dumps({"status": "ok"}))
            else:
                print(f"up to date: "
                      f"{', '.join(sorted(d.name for d in by_dex))}")
            return 0

        if args.dry_run:
            for dex, diff in changed:
                print(f"would update {dex.name}: {len(diff)} classes")
            if not changed:
                print("nothing to do")
            return 0

        for dex, diff in changed:
            shutil.copy2(work / ("merged-" + dex.stem), dex)
            validate_dex(dex)

        if args.json:
            print(json.dumps({
                "updated": [d.name for d, _ in changed],
                "classes": {d.name: sorted(c) for d, c in by_dex.items()},
            }, indent=2))
        else:
            if changed:
                for dex, diff in changed:
                    print(f"updated {dex.name}: {len(diff)} classes")
                    for cls in diff[:10]:
                        print(f"  {cls}")
            else:
                print("up to date; nothing written")
            for dex, classes in sorted(by_dex.items()):
                print(f"{dex.name}: {len(classes)} patched classes")
        return 0

    except BuildError as exc:
        if args.json:
            print(json.dumps({"status": "error",
                              "message": str(exc)}, ensure_ascii=False))
        else:
            print(f"error: {exc}", file=sys.stderr)
        return 2
    finally:
        if 'tmp_owned' in locals() and tmp_owned and not args.work_dir:
            shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
