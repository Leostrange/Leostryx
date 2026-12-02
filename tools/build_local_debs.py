#!/usr/bin/env python3
"""
build_local_debs.py - build the bundled local packages for the Leostryx prefix.

Some tools the app needs are absent from the Termux archive (smali/baksmali),
so the app ships them itself. `pkg` only installs from an index, never from a
file that merely sits in `$PREFIX`, so a real `.deb` plus an index entry has to
be produced and copied into the prefix with the rest of the env overlay.

How the index is wired
----------------------
`cmd_update` in `pkg` writes the Packages index into slot `repo.1` -- the slot
of the *first* repository in `PKG_REPOS` -- and stops at the first source that
answers. Putting a local repository first in `repo.conf` therefore replaces the
Termux index (1.8 MB, thousands of packages) with a one-package index and
`pkg info git` stops working. That was measured, not assumed.

Instead this script writes a **separate index slot**:

    $PREFIX/var/lib/pkg/index/repo.90.Packages
    $PREFIX/var/lib/pkg/index/repo.90.tsv
    $PREFIX/var/lib/pkg/index/repo.90.url

`index_lookup` scans every `repo.*.tsv` and picks the highest version, and
`install_one` joins `<slot>.url` with the `Filename` field, so the package is
installable without touching `repo.conf`. `cmd_update` only ever rewrites
`repo.1`, so the bundled slot survives `pkg update` and keeps Termux packages
intact.

The payload directory must not contain spaces: `curl` with `file://` rejects
such a URL (`URL rejected: Malformed input to a URL function`). That is why the
pool lives inside `$PREFIX` and not in the project directory.

    python tools/build_local_debs.py             # build .deb + index slot
    python tools/build_local_debs.py --check     # verify only, exit 1 on drift
    python tools/build_local_debs.py --list      # show the package list

Jars are read from the live prefix and stored under the canonical prefix path,
so `pkg`'s prefix-rewrite pass finds nothing to rewrite.
"""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OVERLAY = ROOT / "app/assets/env/overlay"

# Repository payload, copied into $PREFIX by the env overlay.
POOL_DIR = OVERLAY / "var/lib/pkg/local"

# Index slot. 90 is deliberately outside the range cmd_update writes to.
INDEX_DIR = OVERLAY / "var/lib/pkg/index"
INDEX_SLOT = "repo.90"

CANONICAL_PREFIX = "/data/user/0/com.agyru.t2/files/usr"
CANONICAL_INDEX = CANONICAL_PREFIX + "/var/lib/pkg/index"

PKG_ARCH = "aarch64"

PACKAGES = {
    "smali": {
        "version": "2.5.2",
        "arch": "all",
        "section": "devel",
        "description": "smali/baksmali - DEX assembler and disassembler (2.5.2)",
        "depends": "openjdk-21 | openjdk-17",
        "pool": "pool/main/s/smali",
        "bin": ["smali", "baksmali"],
        "jar_dir": "share/java/smali",
        "jars": [
            "smali.jar", "baksmali.jar", "util.jar", "dexlib2.jar",
            "antlr-runtime.jar", "guava.jar", "jcommander.jar",
        ],
    },
}

# Where the pool is fetched from at install time.
POOL_URL = f"file://{CANONICAL_PREFIX}/var/lib/pkg/local"


class BuildError(RuntimeError):
    pass


def live_prefix() -> Path:
    return Path(os.environ.get("PREFIX", CANONICAL_PREFIX))


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# --------------------------------------------------------------------------- #
# payload
# --------------------------------------------------------------------------- #
def read_payload(spec):
    """Wrapper scripts and jars, with paths normalised to the canonical prefix."""
    prefix = live_prefix()
    files = {}
    for name in spec["bin"]:
        src = prefix / "bin" / name
        if not src.is_file():
            raise BuildError(f"missing {src}; install the tool first")
        text = src.read_text(encoding="utf-8", errors="replace")
        files[f"bin/{name}"] = text.replace(str(prefix), CANONICAL_PREFIX).encode()
    for jar in spec["jars"]:
        src = prefix / spec["jar_dir"] / jar
        if not src.is_file():
            raise BuildError(f"missing {src}; install the tool first")
        files[f"{spec['jar_dir']}/{jar}"] = src.read_bytes()
    return files


# --------------------------------------------------------------------------- #
# deb
# --------------------------------------------------------------------------- #
def build_deb(name, spec, files) -> bytes:
    """ar archive: debian-binary + control.tar.gz + data.tar.gz."""
    # pkg strips six leading components, so entries must mirror the real
    # layout: ./data/data/com.agyru.t2/files/usr/<path>
    base = "./data/data/com.agyru.t2/files/usr"
    data_buf = io.BytesIO()
    with tarfile.open(fileobj=data_buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        dirs = set()
        for rel in files:
            parts = rel.split("/")
            for i in range(1, len(parts)):
                dirs.add("/".join(parts[:i]))
        for rel_dir in sorted(dirs):
            info = tarfile.TarInfo(f"{base}/{rel_dir}")
            info.type = tarfile.DIRTYPE
            info.mode = 0o755
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            info.mtime = 0
            tar.addfile(info)
        for rel in sorted(files):
            blob = files[rel]
            info = tarfile.TarInfo(f"{base}/{rel}")
            info.size = len(blob)
            info.mode = 0o755 if rel.startswith("bin/") else 0o644
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            info.mtime = 0
            tar.addfile(info, io.BytesIO(blob))
    data_tar = data_buf.getvalue()

    installed_kb = (sum(len(v) for v in files.values()) + 1023) // 1024
    control = (
        f"Package: {name}\n"
        f"Version: {spec['version']}\n"
        f"Architecture: {spec['arch']}\n"
        f"Maintainer: Leostryx <noreply@leostryx.local>\n"
        f"Installed-Size: {installed_kb}\n"
        f"Section: {spec['section']}\n"
        + (f"Depends: {spec['depends']}\n" if spec.get("depends") else "")
        + f"Description: {spec['description']}\n"
    ).encode()

    control_buf = io.BytesIO()
    with tarfile.open(fileobj=control_buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        info = tarfile.TarInfo("./")
        info.type = tarfile.DIRTYPE
        info.mode = 0o755
        info.mtime = 0
        tar.addfile(info)
        info = tarfile.TarInfo("./control")
        info.size = len(control)
        info.mode = 0o644
        info.mtime = 0
        tar.addfile(info, io.BytesIO(control))
    control_tar = control_buf.getvalue()

    out = bytearray(b"!<arch>\n")

    def member(member_name, blob):
        header = (
            f"{member_name:<16}{0:<12}{0:<6}{0:<6}{100644:<8}{len(blob):<10}`\n"
        ).encode("ascii")
        assert len(header) == 60, len(header)
        out.extend(header)
        out.extend(blob)
        if len(blob) % 2:
            out.extend(b"\n")

    member("debian-binary", b"2.0\n")
    member("control.tar.gz", control_tar)
    member("data.tar.gz", data_tar)
    return bytes(out)


def index_stanza(name, spec, deb, filename):
    installed_kb = (sum(len(v) for v in spec["_files"].values()) + 1023) // 1024
    return (
        f"Package: {name}\n"
        f"Version: {spec['version']}\n"
        f"Architecture: {spec['arch']}\n"
        f"Installed-Size: {installed_kb}\n"
        f"Section: {spec['section']}\n"
        + (f"Depends: {spec['depends']}\n" if spec.get("depends") else "")
        + f"Filename: {filename}\n"
        f"Size: {len(deb)}\n"
        f"SHA256: {sha256_bytes(deb)}\n"
        f"Description: {spec['description']}\n"
    )


def make_tsv(packages_text: str, work: Path) -> str:
    """Build the slot's TSV exactly the way pkg does (index.awk)."""
    awk = live_prefix() / "libexec/pkg/lib/index.awk"
    if not awk.is_file():
        raise BuildError(f"missing {awk}; cannot build the index TSV")
    packages_file = work / f"{INDEX_SLOT}.Packages"
    packages_file.write_text(packages_text, encoding="utf-8")
    proc = subprocess.run(["awk", "-f", str(awk), str(packages_file)],
                          capture_output=True, text=True)
    if proc.returncode != 0:
        raise BuildError(f"index.awk failed: {proc.stderr.strip()}")
    return proc.stdout


# --------------------------------------------------------------------------- #
# build / check
# --------------------------------------------------------------------------- #
def build_all(dry_run=False):
    written = {}
    stanzas = []
    INDEX_DIR.mkdir(parents=True, exist_ok=True)

    for name, spec in PACKAGES.items():
        files = read_payload(spec)
        spec["_files"] = files
        deb = build_deb(name, spec, files)
        filename = f"{spec['pool']}/{name}_{spec['version']}_{spec['arch']}.deb"
        stanzas.append(index_stanza(name, spec, deb, filename))
        written[filename] = len(deb)
        if not dry_run:
            target = POOL_DIR / filename
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(deb)

    packages_text = "\n".join(stanzas)
    if not dry_run:
        with tempfile.TemporaryDirectory() as tmp:
            tsv = make_tsv(packages_text, Path(tmp))
        (INDEX_DIR / f"{INDEX_SLOT}.Packages").write_text(
            packages_text, encoding="utf-8")
        (INDEX_DIR / f"{INDEX_SLOT}.tsv").write_text(tsv, encoding="utf-8")
        (INDEX_DIR / f"{INDEX_SLOT}.url").write_text(
            POOL_URL + "\n", encoding="utf-8")
    return written


def check():
    problems = []
    slot_pkgs = INDEX_DIR / f"{INDEX_SLOT}.Packages"
    if not slot_pkgs.is_file():
        problems.append(f"{INDEX_SLOT}.Packages is missing")
        index_text = ""
    else:
        index_text = slot_pkgs.read_text(encoding="utf-8")
    for suffix in ("tsv", "url"):
        p = INDEX_DIR / f"{INDEX_SLOT}.{suffix}"
        if not p.is_file():
            problems.append(f"{INDEX_SLOT}.{suffix} is missing")
    for name, spec in PACKAGES.items():
        filename = f"{spec['pool']}/{name}_{spec['version']}_{spec['arch']}.deb"
        deb_path = POOL_DIR / filename
        if not deb_path.is_file():
            problems.append(f"missing {filename}")
            continue
        digest = sha256_bytes(deb_path.read_bytes())
        if f"SHA256: {digest}" not in index_text:
            problems.append(f"{filename}: index SHA-256 does not match")
        if f"Package: {name}" not in index_text:
            problems.append(f"{name}: not listed in the index slot")
    return problems


def main(argv=None):
    ap = argparse.ArgumentParser(
        description="Build the bundled local package repository.")
    ap.add_argument("--check", action="store_true",
                    help="verify committed artefacts; exit 1 on drift")
    ap.add_argument("--list", action="store_true", help="list bundled packages")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)

    try:
        if args.list:
            rows = [{"name": n, "version": s["version"], "arch": s["arch"],
                     "description": s["description"]}
                    for n, s in PACKAGES.items()]
            if args.json:
                print(json.dumps(rows, indent=2, ensure_ascii=False))
            else:
                for row in rows:
                    print(f"{row['name']:<10} {row['version']:<8} "
                          f"{row['arch']:<5} {row['description']}")
            return 0

        if args.check:
            problems = check()
            if problems:
                if args.json:
                    print(json.dumps({"status": "drift", "problems": problems},
                                     indent=2, ensure_ascii=False))
                else:
                    for p in problems:
                        print(f"out of date: {p}")
                return 1
            print(json.dumps({"status": "ok"}) if args.json
                  else "local packages are up to date")
            return 0

        written = build_all()
        if args.json:
            print(json.dumps({"built": written}, indent=2))
        else:
            for fname, size in sorted(written.items()):
                print(f"built {fname} ({size} bytes)")
            print(f"index slot: {INDEX_DIR / INDEX_SLOT}.Packages")
        return 0

    except BuildError as exc:
        if args.json:
            print(json.dumps({"status": "error", "message": str(exc)}))
        else:
            print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
