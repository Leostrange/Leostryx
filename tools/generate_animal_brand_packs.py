#!/usr/bin/env python3
"""
generate_animal_brand_packs.py - Generate brand assets (SVGs, PNGs, mipmaps)
for the animal packs, driven entirely by files owned by the repository.

Original behaviour (v1) traced two JPEG uploads that lived in an Antigravity
brain directory.  Those uploads were deleted together with the conversation
that carried them, so the script could no longer run anywhere.  The raster
sources now live in the repository itself:

    app/assets/web/brand/src/03_lsx.png         (wolf,  1024x1024, RGB on black)
    app/assets/web/brand/src/04_angular_x.png   (bear,  1024x1024, RGB on black)

The committed vector data is the *authoritative* copy: the mono silhouette
paths are inlined into `app/classes.dex` (SplashLoadingHtml) and must stay
byte-identical, otherwise the splash screen stops rendering.  Re-tracing a
raster produces different curves, so tracing is never done implicitly:

    --check      (default-safe) verify SVG <-> JSON <-> classes.dex agreement
    --packs      regenerate the PNG/mipmap pack from the repository rasters
    --vector     rebuild animal_vector_data.json from the committed SVGs
    --from-svg   re-create the repository rasters from the committed colour SVGs
    --retrace    re-trace SVG paths from the rasters  *** changes classes.dex ***

`--retrace` rewrites the vector data, so `tools/patch_smali_splash.py` must be
re-run afterwards to reassemble the dex; `--check` fails until it is.

Usage (shared storage is mounted noexec - always go through python):
    python tools/generate_animal_brand_packs.py --check
    python tools/generate_animal_brand_packs.py --packs
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
BRAND_DIR = ROOT / "app/assets/web/brand"
SRC_DIR = BRAND_DIR / "src"
DEX_FILE = ROOT / "app/classes.dex"

PACKS = ("03_lsx", "04_angular_x")

VIEWBOX = "0 0 1024 1024"
TRANSFORM = "translate(0,1024) scale(0.1,-0.1)"

# Background threshold shared by the cutout and the trace pass.  The rasters are
# rendered onto pure black, so anything at or below this is background.
BG_MAX = 18

NOTIF_SIZES = {"mdpi": 24, "hdpi": 36, "xhdpi": 48, "xxhdpi": 72, "xxxhdpi": 96}
LAUNCHER_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def default_json_path() -> Path:
    """Where patch_smali_splash.py expects the vector data."""
    env = os.environ.get("LEOSTRYX_VECTOR_JSON")
    if env:
        return Path(env)
    home = Path(os.environ.get("HOME", "/data/user/0/com.agyru.t2/files"))
    return home.parent / "cache" / "animal_vector_data.json"


def normalize(d: str) -> str:
    """Collapse potrace's line wrapping; the dex stores a single line."""
    return " ".join(d.split())


# --------------------------------------------------------------------------- #
# vector data
# --------------------------------------------------------------------------- #

def read_svg_paths(svg_path: Path):
    """Return [(d, fill)] for a generated colour SVG; fill is None for mono."""
    text = svg_path.read_text(encoding="utf-8")
    out = []
    for tag in re.findall(r"<path\b[^>]*>", text):
        d = re.search(r'\bd="([^"]+)"', tag)
        if not d:
            continue
        fill = re.search(r'\bfill="([^"]*)"', tag)
        out.append((normalize(d.group(1)), fill.group(1) if fill else None))
    return out


def vector_data_from_svg(pack_id: str) -> dict:
    """Rebuild the vector record from the committed SVGs.

    The mono silhouette is taken from `<pack>-mono.svg` verbatim - that is the
    exact string sitting in classes.dex - and the colour layers from
    `<pack>.svg`, which potrace produced in the same run.
    """
    color = read_svg_paths(BRAND_DIR / f"{pack_id}.svg")
    mono = read_svg_paths(BRAND_DIR / f"{pack_id}-mono.svg")
    if not color:
        raise SystemExit(f"{pack_id}.svg contains no paths")
    if not mono:
        raise SystemExit(f"{pack_id}-mono.svg contains no paths")

    mono_d = mono[0][0]
    color_paths = [
        {"d": d, "fill": fill or "#000000", "transform": TRANSFORM}
        for d, fill in color
    ]
    return {
        "viewBox": VIEWBOX,
        "colorPaths": color_paths,
        "monoPaths": [{"d": mono_d, "transform": TRANSFORM}],
        "monoInner": f'<path d="{mono_d}" fill="currentColor" transform="{TRANSFORM}"/>',
        "colorInner": "\n".join(
            f'<path d="{cp["d"]}" fill="{cp["fill"]}" transform="{cp["transform"]}"/>'
            for cp in color_paths
        ),
    }


def write_vector_json(json_path: Path) -> dict:
    data = {pack: vector_data_from_svg(pack) for pack in PACKS}
    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    print(f"vector data -> {json_path}")
    return data


# --------------------------------------------------------------------------- #
# rasterisation (only needed to re-create the repository rasters)
# --------------------------------------------------------------------------- #

def find_rasterizer():
    for tool in ("rsvg-convert", "magick", "convert"):
        exe = shutil.which(tool)
        if exe:
            return tool, exe
    raise SystemExit(
        "no SVG rasteriser found; install librsvg (rsvg-convert) or ImageMagick"
    )


def rasterize_svg(svg_path: Path, png_path: Path, size: int = 1024) -> Path:
    tool, exe = find_rasterizer()
    png_path.parent.mkdir(parents=True, exist_ok=True)
    if tool == "rsvg-convert":
        cmd = [exe, "-w", str(size), "-h", str(size), "-b", "black",
               str(svg_path), "-o", str(png_path)]
    else:
        cmd = [exe, "-background", "black", "-density", "96",
               str(svg_path), "-resize", f"{size}x{size}", str(png_path)]
    subprocess.run(cmd, check=True)
    print(f"raster {svg_path.name} -> {png_path} ({tool})")
    return png_path


def build_sources_from_svg():
    """Re-create src/<pack>.png from the committed colour SVGs."""
    for pack in PACKS:
        svg = BRAND_DIR / f"{pack}.svg"
        if not svg.exists():
            raise SystemExit(f"missing {svg}")
        rasterize_svg(svg, SRC_DIR / f"{pack}.png")


# --------------------------------------------------------------------------- #
# PNG packs
# --------------------------------------------------------------------------- #

def source_image(pack_id: str) -> Path:
    """Repository-owned raster, regenerated from the colour SVG if absent."""
    src = SRC_DIR / f"{pack_id}.png"
    if src.exists():
        return src
    svg = BRAND_DIR / f"{pack_id}.svg"
    if not svg.exists():
        raise SystemExit(f"neither {src} nor {svg} exists")
    print(f"{src.name} missing - regenerating from {svg.name}")
    return rasterize_svg(svg, src)


def make_cutouts(img_path: Path):
    img = Image.open(img_path).convert("RGB")
    arr = np.array(img, dtype=np.float32)
    br = np.max(arr, axis=2)
    # Soft alpha cutoff
    alpha = np.clip((br - 8.0) / 16.0 * 255.0, 0.0, 255.0).astype(np.uint8)
    rgba = np.dstack([arr.astype(np.uint8), alpha])
    color_img = Image.fromarray(rgba, "RGBA")

    # White silhouette for notification icon
    white_arr = np.zeros_like(rgba)
    white_arr[:, :, :3] = 255
    white_arr[:, :, 3] = alpha
    white_img = Image.fromarray(white_arr, "RGBA")

    return color_img, white_img


def save_png_pack(pack_id, color_img, white_img, out_dir: Path, artifacts_dir=None):
    dest = out_dir / pack_id
    dest.mkdir(parents=True, exist_ok=True)

    # Root level pngs
    color_img.resize((512, 512), Image.Resampling.LANCZOS).save(dest / "icon_512.png")
    color_img.resize((512, 512), Image.Resampling.LANCZOS).save(dest / "preview.png")
    color_img.resize((540, 540), Image.Resampling.LANCZOS).save(dest / "splash_logo.png")
    color_img.resize((432, 432), Image.Resampling.LANCZOS).save(dest / "ic_launcher_logo.png")
    white_img.resize((432, 432), Image.Resampling.LANCZOS).save(dest / "ic_notification.png")

    if artifacts_dir:
        artifacts_dir.mkdir(parents=True, exist_ok=True)
        color_img.resize((512, 512), Image.Resampling.LANCZOS).save(artifacts_dir / f"{pack_id}.png")
        color_img.resize((512, 512), Image.Resampling.LANCZOS).save(artifacts_dir / f"{pack_id}_512.png")

    # source_res drawables and mipmaps
    s_res = dest / "source_res"
    (s_res / "drawable-nodpi").mkdir(parents=True, exist_ok=True)
    color_img.resize((432, 432), Image.Resampling.LANCZOS).save(
        s_res / "drawable-nodpi/ic_launcher_logo.png")
    color_img.resize((540, 540), Image.Resampling.LANCZOS).save(
        s_res / "drawable-nodpi/splash_logo.png")

    # notification icon densities
    for density, size in NOTIF_SIZES.items():
        d_dir = s_res / f"drawable-{density}"
        d_dir.mkdir(parents=True, exist_ok=True)
        white_img.resize((size, size), Image.Resampling.LANCZOS).save(d_dir / "ic_notification.png")

    # launcher mipmap densities
    for density, size in LAUNCHER_SIZES.items():
        m_dir = s_res / f"mipmap-{density}"
        m_dir.mkdir(parents=True, exist_ok=True)
        # Pad the icon slightly so it sits nicely inside launcher icons (padding 8%)
        padded = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        inner_size = int(size * 0.88)
        offset = (size - inner_size) // 2
        resized = color_img.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
        padded.paste(resized, (offset, offset), resized)
        padded.save(m_dir / "ic_launcher.png")
        padded.save(m_dir / "ic_launcher_round.png")

    print(f"PNG pack -> {dest}")


def build_packs(out_dir: Path, artifacts_dir=None):
    for pack in PACKS:
        col, white = make_cutouts(source_image(pack))
        save_png_pack(pack, col, white, out_dir, artifacts_dir)


# --------------------------------------------------------------------------- #
# re-tracing (explicit opt-in: it changes classes.dex)
# --------------------------------------------------------------------------- #

def potrace(mask_img: Image.Image, out_svg: Path, turd: int = 15):
    if shutil.which("potrace") is None:
        raise SystemExit("potrace not found; run: pkg install potrace")
    bmp = out_svg.with_suffix(".bmp")
    mask_img.save(bmp)
    subprocess.run(
        ["potrace", "-s", "--flat", "-t", str(turd), "-O", "0.4", "-a", "0.8",
         str(bmp), "-o", str(out_svg)],
        check=True,
    )
    return [d for d, _ in read_svg_paths(out_svg)]


def trace_svg(pack_id: str, img_path: Path, cache_dir: Path) -> dict:
    """Re-trace vector data from a raster. Changes the dex payload."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    img = Image.open(img_path).convert("RGB")
    # Despeckle JPEG compression noise
    arr = np.array(img.filter(ImageFilter.MedianFilter(size=3)))
    bg_mask = np.max(arr, axis=2) <= BG_MAX

    # 1. Silhouette mask for mono and base
    sil_mask = np.where(~bg_mask, 0, 255).astype(np.uint8)
    sil_d = potrace(Image.fromarray(sil_mask), cache_dir / f"{pack_id}_sil.svg", 15)[0]

    # 2. Colour layers using quantize
    arr_clean = arr.copy()
    arr_clean[bg_mask] = [0, 0, 0]
    q = Image.fromarray(arr_clean).quantize(colors=6, method=Image.Quantize.FASTOCTREE)
    pal = q.getpalette()[:18]
    q_arr = np.array(q)

    layer_info = []
    for i in range(6):
        c = (pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2])
        cnt = int(np.sum(q_arr == i))
        dist = c[0] ** 2 + c[1] ** 2 + c[2] ** 2
        if dist > 400 and cnt > 2500:
            layer_info.append((i, "#%02x%02x%02x" % c, c, cnt))

    def bright(item):
        c = item[2]
        return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]

    layer_info.sort(key=bright)

    color_paths = []
    # Darkest base silhouette
    color_paths.append({"d": sil_d, "fill": layer_info[0][1], "transform": TRANSFORM})

    for l_idx, hex_c, _c, _cnt in layer_info[1:]:
        l_mask = np.where(q_arr == l_idx, 0, 255).astype(np.uint8)
        for p in potrace(Image.fromarray(l_mask), cache_dir / f"{pack_id}_l{l_idx}.svg", 20):
            color_paths.append({"d": p, "fill": hex_c, "transform": TRANSFORM})

    mono_paths = [{"d": sil_d, "transform": TRANSFORM}]

    col_svg = "<?xml version='1.0' encoding='utf-8'?>\n"
    col_svg += f'<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="1024" height="1024" viewBox="{VIEWBOX}">\n'
    for cp in color_paths:
        col_svg += f'<path d="{cp["d"]}" fill="{cp["fill"]}" transform="{cp["transform"]}"/>\n'
    col_svg += "</svg>\n"
    (BRAND_DIR / f"{pack_id}.svg").write_text(col_svg, encoding="utf-8")

    mono_svg = "<?xml version='1.0' encoding='utf-8'?>\n"
    mono_svg += f'<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="1024" height="1024" viewBox="{VIEWBOX}">\n'
    for mp in mono_paths:
        mono_svg += f'<path d="{mp["d"]}" fill="currentColor" transform="{mp["transform"]}"/>\n'
    mono_svg += "</svg>\n"
    (BRAND_DIR / f"{pack_id}-mono.svg").write_text(mono_svg, encoding="utf-8")

    return {
        "viewBox": VIEWBOX,
        "colorPaths": color_paths,
        "monoPaths": mono_paths,
        "monoInner": f'<path d="{sil_d}" fill="currentColor" transform="{TRANSFORM}"/>',
        "colorInner": "\n".join(
            f'<path d="{cp["d"]}" fill="{cp["fill"]}" transform="{cp["transform"]}"/>'
            for cp in color_paths
        ),
    }


def retrace_all(cache_dir: Path):
    data = {pack: trace_svg(pack, source_image(pack), cache_dir) for pack in PACKS}
    out = default_json_path()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2), encoding="utf-8")
    print(f"re-traced vector data -> {out}")
    print("classes.dex now disagrees with the brand assets.")
    print("Run: python tools/patch_smali_splash.py   (reassembles app/classes.dex)")


# --------------------------------------------------------------------------- #
# verification
# --------------------------------------------------------------------------- #

def check(json_path: Path, dex_path: Path) -> int:
    problems = []

    if not json_path.exists():
        problems.append(f"vector data missing: {json_path}")
        cached = None
    else:
        try:
            cached = json.loads(json_path.read_text(encoding="utf-8"))
        except Exception as exc:
            problems.append(f"vector data unreadable: {exc}")
            cached = None

    if not dex_path.exists():
        problems.append(f"dex missing: {dex_path}")
        dex_bytes = b""
    else:
        dex_bytes = dex_path.read_bytes()
        if not dex_bytes:
            # an empty file would otherwise make the dex check pass vacuously
            problems.append(f"dex is empty: {dex_path}")

    for pack in PACKS:
        color_svg = BRAND_DIR / f"{pack}.svg"
        mono_svg = BRAND_DIR / f"{pack}-mono.svg"
        raster = SRC_DIR / f"{pack}.png"

        for p in (color_svg, mono_svg):
            if not p.exists():
                problems.append(f"{pack}: missing {p.relative_to(ROOT)}")
        if not raster.exists():
            problems.append(f"{pack}: missing raster source {raster.relative_to(ROOT)}")
        if not color_svg.exists() or not mono_svg.exists():
            continue

        expected = vector_data_from_svg(pack)
        mono_d = expected["monoPaths"][0]["d"]

        # 1. dex carries the silhouette verbatim
        if mono_d.encode() not in dex_bytes:
            problems.append(f"{pack}: silhouette in {mono_svg.name} is not present in {dex_path.name}")

        # 2. cached json agrees with the SVGs
        if cached is not None:
            got = cached.get(pack)
            if not isinstance(got, dict):
                problems.append(f"{pack}: absent from {json_path.name}")
            else:
                got_mono = normalize((got.get("monoPaths") or [{}])[0].get("d", ""))
                if got_mono != mono_d:
                    problems.append(f"{pack}: cache mono path differs from {mono_svg.name}")
                got_color = [
                    (normalize(c.get("d", "")), c.get("fill"))
                    for c in got.get("colorPaths") or []
                ]
                want_color = [(c["d"], c["fill"]) for c in expected["colorPaths"]]
                if got_color != want_color:
                    problems.append(
                        f"{pack}: cache colour layers differ from {color_svg.name} "
                        f"(cache {len(got_color)}, svg {len(want_color)})"
                    )

        # 3. PNG pack present and self-consistent
        pack_dir = BRAND_DIR / pack
        for rel in ("icon_512.png", "preview.png", "splash_logo.png",
                    "ic_launcher_logo.png", "ic_notification.png"):
            if not (pack_dir / rel).exists():
                problems.append(f"{pack}: missing {rel}")

        print(f"{pack}: svg paths {len(expected['colorPaths'])} colour / "
              f"1 mono ({len(mono_d)} chars), raster "
              f"{'present' if raster.exists() else 'MISSING'}")

    if problems:
        print("\nFAIL")
        for p in problems:
            print("  -", p)
        return 1
    print("\nOK - repository assets, vector cache and classes.dex agree")
    return 0


# --------------------------------------------------------------------------- #

def main(argv=None):
    ap = argparse.ArgumentParser(
        description="Generate Leostryx animal brand packs from repository-owned sources.")
    ap.add_argument("--check", action="store_true",
                    help="verify SVG <-> vector cache <-> classes.dex (read-only)")
    ap.add_argument("--packs", action="store_true",
                    help="regenerate PNG/mipmap packs from the repository rasters")
    ap.add_argument("--vector", action="store_true",
                    help="rebuild the vector cache from the committed SVGs")
    ap.add_argument("--from-svg", action="store_true",
                    help="re-create src/<pack>.png from the committed colour SVGs")
    ap.add_argument("--retrace", action="store_true",
                    help="re-trace SVG paths from the rasters (changes classes.dex)")
    ap.add_argument("--json", default=str(default_json_path()),
                    help="vector cache path (default: %(default)s)")
    ap.add_argument("--dex", default=str(DEX_FILE), help="dex used by --check")
    ap.add_argument("--out-dir", default=str(BRAND_DIR),
                    help="where PNG packs are written (default: brand dir)")
    ap.add_argument("--artifacts-dir", default=None,
                    help="optional extra directory for 512px previews")
    ap.add_argument("--cache-dir", default=None,
                    help="scratch dir for potrace output (default: alongside the vector cache)")
    args = ap.parse_args(argv)

    json_path = Path(args.json)
    out_dir = Path(args.out_dir)
    artifacts = Path(args.artifacts_dir) if args.artifacts_dir else None
    cache_dir = Path(args.cache_dir) if args.cache_dir else json_path.parent / "brand-trace"

    # doing nothing is the same as checking: it must never silently rewrite assets
    if not any((args.packs, args.vector, args.from_svg, args.retrace)):
        return check(json_path, Path(args.dex))

    if args.from_svg:
        build_sources_from_svg()
    if args.retrace:
        retrace_all(cache_dir)
    if args.vector:
        write_vector_json(json_path)
    if args.packs:
        build_packs(out_dir, artifacts)

    if args.retrace:
        return check(json_path, Path(args.dex))
    return 0


if __name__ == "__main__":
    sys.exit(main())
