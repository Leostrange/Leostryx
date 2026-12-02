#!/usr/bin/env python3
"""axml_variant.py — переименовать пакет в бинарном AndroidManifest.xml.

Зачем: side-by-side сборка (beta рядом с установленной) требует другой
`package`, иначе Android считает APK обновлением существующего приложения.
Просто «поменять строку» недостаточно: вместе с пакетом меняются authority
FileProvider'а и имя внутреннего permission, иначе установка падает с
INSTALL_FAILED_CONFLICTING_PROVIDER.

Что делает:
  * заменяет OLD_PKG на NEW_PKG во всех строках пула (длина обязана совпадать,
    поэтому индексы строк и тело XML не сдвигаются);
  * добавляет в конец пула строку `label` и подменяет ею атрибуты
    android:label, которые ссылались на ресурс app_name — у приложения 30+
    activity-alias'ов (паки оформления), и метка нужна одна и та же;
  * пересобирает пул и правит общий размер файла.

Использование:
    python3 tools/axml_variant.py in.xml out.xml --old com.agyru.t2 \
        --new com.agyru.b2 --label "Leostryx Beta"
"""
import argparse
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from axml_version import (  # noqa: E402
    RES_STRING_POOL_TYPE,
    RES_XML_TYPE,
    build_pool,
    parse_pool,
)

TYPE_REFERENCE = 0x01
TYPE_STRING = 0x03
START_ELEMENT = 0x0102


def _iter_elements(d):
    """Разбор цепочки чанков после пула: (offset, name_string_index)."""
    off = struct.unpack_from("<H", d, 2)[0]  # file header size
    while off < len(d):
        typ, _hs, size = struct.unpack_from("<HHI", d, off)
        if size <= 0:
            return
        if typ == START_ELEMENT:
            name_idx = struct.unpack_from("<I", d, off + 20)[0]
            yield off, name_idx
        off += size


def _attrs(d, elem_off):
    """Итератор (смещение_атрибута, ns_idx, name_idx, raw, dtype, data)."""
    attr_start = struct.unpack_from("<H", d, elem_off + 24)[0]
    attr_size = struct.unpack_from("<H", d, elem_off + 26)[0]
    attr_count = struct.unpack_from("<H", d, elem_off + 28)[0]
    base = elem_off + 16 + attr_start
    for i in range(attr_count):
        a = base + i * attr_size
        ns, nm, raw = struct.unpack_from("<III", d, a)
        _sz, _res0, dtype, data = struct.unpack_from("<HBBI", d, a + 12)
        yield a, ns, nm, raw, dtype, data


def patch_manifest(src, dst, old_pkg, new_pkg, label=None, label_res=None):
    d = bytearray(Path(src).read_bytes())
    if struct.unpack_from("<H", d, 0)[0] != RES_XML_TYPE:
        raise SystemExit("не AXML: %s" % src)
    file_hsize, file_size = struct.unpack_from("<HI", d, 2)
    if file_size != len(d):
        raise SystemExit("размер в заголовке (%d) != реального (%d)" % (file_size, len(d)))
    if len(old_pkg) != len(new_pkg):
        raise SystemExit("длины пакетов не совпадают: %r -> %r" % (old_pkg, new_pkg))

    off = file_hsize
    pool_off = None
    while off < len(d):
        typ, _hs, size = struct.unpack_from("<HHI", d, off)
        if size <= 0:
            break
        if typ == RES_STRING_POOL_TYPE:
            pool_off = off
            break
        off += size
    if pool_off is None:
        raise SystemExit("пул строк не найден")

    hsize, flags, strings, styles, pool_size = parse_pool(d, pool_off)

    renamed = 0
    for i, s in enumerate(strings):
        if old_pkg in s:
            strings[i] = s.replace(old_pkg, new_pkg)
            renamed += 1
    if not renamed:
        raise SystemExit("в манифесте нет строк с %r — уже переименован?" % old_pkg)

    label_idx = None
    if label is not None:
        if label in strings:
            label_idx = strings.index(label)
        else:
            label_idx = len(strings)
            strings.append(label)

    new_pool = build_pool(hsize, flags, strings, styles)
    body = bytearray(bytes(d[:pool_off]) + new_pool + bytes(d[pool_off + pool_size:]))

    patched_labels = 0
    if label_idx is not None:
        for elem_off, _name_idx in _iter_elements(body):
            for a, _ns, nm, _raw, dtype, data in _attrs(body, elem_off):
                if nm >= len(strings) or strings[nm] != "label":
                    continue
                if dtype != TYPE_REFERENCE:
                    continue
                if label_res is not None and data != label_res:
                    continue
                struct.pack_into("<I", body, a + 8, label_idx)     # rawValue
                struct.pack_into("<B", body, a + 15, TYPE_STRING)  # dataType
                struct.pack_into("<I", body, a + 16, label_idx)    # data
                patched_labels += 1

    struct.pack_into("<I", body, 4, len(body))
    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    Path(dst).write_bytes(bytes(body))
    print("manifest: %s -> %s (%d строк с пакетом, метка %r в %d атрибут(ах))"
          % (Path(src).name, Path(dst).name, renamed, label, patched_labels))
    return patched_labels


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--old", required=True)
    ap.add_argument("--new", required=True)
    ap.add_argument("--label")
    ap.add_argument("--label-res", type=lambda s: int(s, 0))
    a = ap.parse_args()
    patch_manifest(a.src, a.dst, a.old, a.new, a.label, a.label_res)
    return 0


if __name__ == "__main__":
    sys.exit(main())
