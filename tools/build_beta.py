#!/usr/bin/env python3
"""build_beta.py — отдельная side-by-side сборка Leostryx (beta).

Зачем: проверить изменения, не трогая установленное приложение. Beta ставится
РЯДОМ (другой `package`), живёт в своём каталоге данных и на своих портах,
поэтому оба приложения могут работать одновременно.

Что подменяется относительно обычной сборки:
  * AndroidManifest.xml — package com.agyru.t2 -> com.agyru.b2, authority
    FileProvider'а и INTERNAL_BROADCAST (иначе INSTALL_FAILED_CONFLICTING_PROVIDER),
    метка в лончере -> "Leostryx Beta";
  * classes*.dex — те же строки пакета (включая брендовые пути и intent actions)
    и литералы портов 48155/48156/48158 -> 48165/48166/48168; после правки
    пересчитываются checksum и SHA-1 signature dex-файла;
  * текстовые и бинарные ассеты (web, env/pkg, runtime/bin/*, seed/AGENTS.md) —
    тот же пакет и те же порты: иначе скрипты beta работали бы с $HOME и
    процессами установленного приложения;
  * assets/runtime/manifest.json и assets/env/manifest.json пересчитываются
    по фактически упакованному дереву (RuntimeManager сверяет хеши при старте).

Сборка переиспользует rebuild.py (compress-map, zipalign, подпись).

Использование:
    python3 tools/build_beta.py              # собрать APK
    python3 tools/build_beta.py --prepare    # только подготовить дерево beta
"""
import argparse
import hashlib
import json
import shutil
import struct
import sys
import zlib
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT))

import axml_variant  # noqa: E402

APP = ROOT / "app"
BYPASS = ROOT / "variants/bypass"
OUT = ROOT / "dist/.beta"

OLD_PKG = "com.agyru.t2"
NEW_PKG = "com.agyru.b2"          # ровно та же длина, что и OLD_PKG
LABEL = "Leostryx Beta"
LABEL_RES = 0x7F080000            # @string/app_name в resources.arsc

PORT_MAP = {48155: 48165, 48156: 48166, 48158: 48168}
PORT_STR_MAP = {str(k): str(v) for k, v in PORT_MAP.items()}

# Files that must not be rescanned for text substitutions (handled explicitly).
SKIP_TEXT = {"AndroidManifest.xml", "resources.arsc"}

# resources.arsc: типы чанков и размер поля имени пакета (128 UTF-16 символов).
RES_TABLE_TYPE = 0x0002
RES_TABLE_PACKAGE_TYPE = 0x0200
PKG_FIELD_BYTES = 256


# ---------------------------------------------------------------- dex ------

# Куда именно вшиты порты. Смещения проверены декомпиляцией (jadx):
#   classes.dex  190932 CoreRuntimeState.httpsPort = 48155
#                239554 RuntimeConfig.<метод> return 48155
#                192328 CoreServerService.onCreate -> new SystemGatewayServer(..., 48158)
#                196242 SystemGatewayServer.<init> 48158
#   classes2.dex 159800 AgyProviders.portAlive(48155)
#                149538 AgyGateway.<...>.run 48156 (AgyConst.GW)
# Слепая замена двух байтов 0xBC1B по всему файлу недопустима: в classes4 и
# classes6 те же байты лежат в таблицах данных (кодовые точки, jsch), а в
# classes.dex — в static_values констант.
PORT_SITES = {
    "classes.dex": {190932: 48155, 239554: 48155, 192328: 48158, 196242: 48158},
    "classes2.dex": {159800: 48155, 149538: 48156},
}

# Порт, вшитый в строку-URL (длина строки обязана сохраниться).
PORT_URL_REPLACEMENTS = {
    b"https://127.0.0.1:48155/": b"https://127.0.0.1:48165/",
    b"http://127.0.0.1:48156": b"http://127.0.0.1:48166",
}


def _dex_fix_header(data: bytearray) -> bytearray:
    """Пересчитать Adler-32 checksum и SHA-1 signature после правки байтов."""
    if len(data) < 0x70 or not data.startswith(b"dex\n"):
        raise SystemExit("не dex-файл")
    struct.pack_into("<I", data, 8, 0)
    data[12:32] = hashlib.sha1(bytes(data[32:])).digest()
    struct.pack_into("<I", data, 8, zlib.adler32(bytes(data[12:])) & 0xFFFFFFFF)
    return data


def patch_dex(src: Path, dst: Path) -> dict:
    data = bytearray(src.read_bytes())
    stats = {"pkg": 0, "ports": 0, "urls": 0}

    pkg_old, pkg_new = OLD_PKG.encode(), NEW_PKG.encode()
    assert len(pkg_old) == len(pkg_new)
    n = data.count(pkg_old)
    if n:
        data = bytearray(bytes(data).replace(pkg_old, pkg_new))
        stats["pkg"] = n

    for old_s, new_s in PORT_URL_REPLACEMENTS.items():
        assert len(old_s) == len(new_s)
        n = data.count(old_s)
        if n:
            data = bytearray(bytes(data).replace(old_s, new_s))
            stats["urls"] += n

    for off, old_port in PORT_SITES.get(src.name, {}).items():
        cur = struct.unpack_from("<H", data, off)[0]
        if cur != old_port:
            raise SystemExit(
                "%s@%d: ожидался порт %d, а лежит %d — dex изменился, "
                "смещения надо проверить заново" % (src.name, off, old_port, cur))
        opcode = data[off - 2]
        if opcode == 0x13:                     # const/16 vAA, #+BBBB
            pass
        elif opcode == 0x14:                   # const vAA, #+BBBB0000
            if data[off + 2] or data[off + 3]:
                raise SystemExit("%s@%d: const с ненулевой старшей половиной" % (src.name, off))
        else:
            raise SystemExit("%s@%d: не const-инструкция (opcode 0x%02x)"
                             % (src.name, off, opcode))
        struct.pack_into("<H", data, off, PORT_MAP[old_port])
        stats["ports"] += 1

    _dex_fix_header(data)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(bytes(data))
    print("  %-14s pkg=%d ports=%d portstr=%d"
          % (src.name, stats["pkg"], stats["ports"], stats["urls"]))
    return stats


# ------------------------------------------------------------ assets ------

def _is_text(data: bytes) -> bool:
    if b"\x00" in data[:8192]:
        return False
    try:
        data.decode("utf-8")
        return True
    except UnicodeDecodeError:
        return False


PORT_TEXT_SUFFIXES = (".js", ".html", ".htm", ".sh", ".json")


def patch_asset(src: Path, dst: Path, rel: str) -> bool:
    """Заменить пакет (везде) и порты (только в коде веба). True — файл изменён."""
    data = src.read_bytes()
    needle = OLD_PKG.encode()
    if needle not in data and b"\x00" in data[:8192]:
        return False                      # бинарник без пакета — не трогаем
    new = data.replace(needle, NEW_PKG.encode())
    if (rel.startswith("assets/web/") and rel.endswith(PORT_TEXT_SUFFIXES)
            and "/symbols-icons/" not in rel and _is_text(new)):
        for old_s, rep in PORT_STR_MAP.items():
            new = new.replace(old_s.encode(), rep.encode())
    if new == data:
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(new)
    return True


def patch_arsc(src: Path, dst: Path) -> int:
    """Переименовать пакет в resources.arsc.

    Имя пакета лежит в заголовке чанка RES_TABLE_PACKAGE_TYPE (UTF-16, 128
    символов), а не в строковом пуле. Длина OLD_PKG и NEW_PKG совпадает,
    поэтому правка на месте не сдвигает ни один офсет.

    Без этого шага beta-APK остаётся с таблицей ресурсов от `com.agyru.t2`:
    `Activity.getPackageName()` возвращает `com.agyru.b2`, а
    `getIdentifier("agy_core_cert", "raw", "com.agyru.b2")` по такой таблице
    даёт 0 — CoreReadyProbe решает, что сертификата нет, и ядро навсегда
    остаётся «не готовым» (в логе: «certificate missing or fingerprint
    mismatch»), хотя сам процесс слушает порт.
    """
    d = bytearray(src.read_bytes())
    if len(d) < 12 or struct.unpack_from("<H", d, 0)[0] != RES_TABLE_TYPE:
        raise SystemExit("не resources.arsc: %s" % src)
    off = struct.unpack_from("<H", d, 2)[0]          # размер заголовка таблицы
    end = len(d)
    found = 0
    while off + 12 <= end:
        ctype, _hsize, csize = struct.unpack_from("<HHI", d, off)
        if csize < 8:
            break
        if ctype == RES_TABLE_PACKAGE_TYPE:
            cur = bytes(d[off + 12:off + 12 + PKG_FIELD_BYTES])
            name = cur.decode("utf-16-le").split("\x00", 1)[0]
            if name == OLD_PKG:
                d[off + 12:off + 12 + len(OLD_PKG) * 2] = NEW_PKG.encode("utf-16-le")
                found += 1
            elif name == NEW_PKG:
                found += 1
            else:
                raise SystemExit("resources.arsc: неожиданный пакет %r" % name)
        off += csize
    if not found:
        raise SystemExit("resources.arsc: чанк пакета не найден")

    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(bytes(d))
    print("  resources.arsc  %s -> %s" % (OLD_PKG, NEW_PKG))
    return found


def patched_bytes(rel: str, cache: dict) -> bytes:
    """Содержимое файла, как оно попадёт в beta-APK (с учётом bypass-наложения)."""
    if rel in cache:
        return cache[rel]
    beta_path = OUT / rel
    if beta_path.exists():
        data = beta_path.read_bytes()
        cache[rel] = data
        return data
    bypass_path = BYPASS / rel
    if bypass_path.exists():
        data = bypass_path.read_bytes()
        cache[rel] = data
        return data
    data = (APP / rel).read_bytes()
    cache[rel] = data
    return data


# --------------------------------------------------------- manifests ------

def refresh_runtime_manifest(overrides: dict, cache: dict) -> bytes:
    base = APP / "assets/runtime"
    files = []
    for p in base.rglob("*"):
        if p.is_file():
            rel = "assets/runtime/" + p.relative_to(base).as_posix()
            if rel.endswith("/manifest.json"):
                continue
            files.append(rel)
    for p in (BYPASS / "assets/runtime").rglob("*"):
        if p.is_file():
            rel = "assets/runtime/" + p.relative_to(BYPASS / "assets/runtime").as_posix()
            if rel.endswith("/manifest.json"):
                continue
            if rel not in files:
                files.append(rel)

    table = {}
    for rel in sorted(files):
        table[rel[len("assets/runtime/"):]] = hashlib.sha256(patched_bytes(rel, cache)).hexdigest()

    doc = {
        "files": dict(sorted(table.items())),
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "schema": 1,
    }
    return (json.dumps(doc, indent=2) + "\n").encode()


def refresh_env_manifest(overrides: dict, cache: dict) -> bytes:
    overlay = APP / "assets/env/overlay"
    entries = []
    for p in overlay.rglob("*"):
        if p.is_file():
            rel = "assets/env/overlay/" + p.relative_to(overlay).as_posix()
            digest = hashlib.sha256(patched_bytes(rel, cache)).hexdigest()
            entries.append((p.relative_to(overlay).as_posix(), digest))
    entries.sort()
    h = hashlib.sha256()
    for rel, digest in entries:
        h.update(f"{digest} {rel}\n".encode())
    doc = json.loads((APP / "assets/env/manifest.json").read_text(encoding="utf-8"))
    doc["overlaySha256"] = h.hexdigest()
    return (json.dumps(doc, indent=2) + "\n").encode()


# ------------------------------------------------------------- build ------

def prepare() -> dict:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    overlay = {}

    axml_variant.patch_manifest(
        APP / "AndroidManifest.xml", OUT / "AndroidManifest.xml",
        OLD_PKG, NEW_PKG, LABEL, LABEL_RES,
    )
    overlay["AndroidManifest.xml"] = OUT / "AndroidManifest.xml"

    patch_arsc(APP / "resources.arsc", OUT / "resources.arsc")
    overlay["resources.arsc"] = OUT / "resources.arsc"

    for dex in sorted(APP.glob("classes*.dex")):
        dst = OUT / dex.name
        patch_dex(dex, dst)
        overlay[dex.name] = dst

    changed = 0
    for p in APP.rglob("*"):
        if not p.is_file():
            continue
        rel = p.relative_to(APP).as_posix()
        if rel in SKIP_TEXT:
            continue
        if rel.endswith(".dex") and "/" not in rel:
            continue
        if rel in ("assets/runtime/manifest.json", "assets/env/manifest.json"):
            continue
        dst = OUT / rel
        if patch_asset(p, dst, rel):
            overlay[rel] = dst
            changed += 1
    print("  ассетов с подменой: %d" % changed)

    # bypass-вариант: ядро и его таблица целостности лежат в variants/bypass.
    # Таблицу пересоберём ниже по фактическому дереву, поэтому сам файл
    # manifest.json берём из app, а не из variants.
    for p in (BYPASS / "assets").rglob("*"):
        if not p.is_file():
            continue
        rel = "assets/" + p.relative_to(BYPASS / "assets").as_posix()
        if rel == "assets/runtime/manifest.json":
            continue
        overlay[rel] = p
    print("  файлов bypass-ядра: %d" % sum(
        1 for p in (BYPASS / "assets").rglob("*") if p.is_file()))

    cache = {}
    runtime = refresh_runtime_manifest(overlay, cache)
    env = refresh_env_manifest(overlay, cache)
    for rel, payload in (("assets/runtime/manifest.json", runtime),
                         ("assets/env/manifest.json", env)):
        dst = OUT / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(payload)
        overlay[rel] = dst
    print("  манифесты runtime/env пересчитаны")

    return overlay


def build(overlay: dict) -> Path:
    import rebuild  # noqa: E402  (использует compress-map, zipalign, подпись)

    unsigned = ROOT / "dist/beta-unsigned.apk"
    rebuild.pack(unsigned, overlay)
    rebuild.zipalign4(unsigned)
    rebuild.sign(unsigned)
    unsigned.unlink(missing_ok=True)

    signed = ROOT / "dist/signed/beta.apk"
    target = ROOT / "dist/signed/Leostryx-beta-b2.apk"
    if target.exists():
        target.unlink()
    shutil.move(str(signed), str(target))
    idsig = ROOT / "dist/signed/beta.apk.idsig"
    if idsig.exists():
        idsig.unlink()
    print("готово:", target, target.stat().st_size)
    return target


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--prepare", action="store_true", help="только собрать дерево beta")
    a = ap.parse_args()

    print("beta-вариант: %s -> %s, метка %r, порты %s"
          % (OLD_PKG, NEW_PKG, LABEL, PORT_MAP))
    overlay = prepare()
    if a.prepare:
        print("дерево подготовлено:", OUT)
        return 0
    build(overlay)
    return 0


if __name__ == "__main__":
    sys.exit(main())
