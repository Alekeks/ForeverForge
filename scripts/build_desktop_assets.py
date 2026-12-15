#!/usr/bin/env python3
"""
Prepares embedded desktop assets from dist/ and generates the ForeverForge
multi-resolution Windows application icon (desktop/winres/icon.png & icon.ico).
"""

import gzip
import os
import shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "dist")
ASSETS_DIR = os.path.join(ROOT, "desktop", "assets")
WINRES_DIR = os.path.join(ROOT, "desktop", "winres")


def generate_icon():
    os.makedirs(WINRES_DIR, exist_ok=True)
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Rounded obsidian shield background
    pad = 24
    draw.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=96,
        fill=(20, 24, 31, 255),
        outline=(212, 166, 74, 255),
        width=18,
    )
    # Subtle inner bronze ring
    inner = 54
    draw.rounded_rectangle(
        [inner, inner, size - inner, size - inner],
        radius=70,
        outline=(156, 122, 53, 180),
        width=6,
    )

    # Subtle top warm sheen
    for y in range(60, 210):
        alpha = int(28 * (1 - (y - 60) / 150))
        draw.line([(90, y), (size - 90, y)], fill=(236, 196, 110, alpha), width=1)

    # Draw crisp stylized "FF" monogram
    font = None
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(candidate):
            font = ImageFont.truetype(candidate, 232)
            break
    if font is None:
        font = ImageFont.load_default()

    text = "FF"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (size - tw) / 2 - bbox[0]
    ty = (size - th) / 2 - bbox[1] - 6

    # Drop shadow + antique gold fill
    draw.text((tx + 5, ty + 7), text, font=font, fill=(0, 0, 0, 175))
    draw.text((tx, ty), text, font=font, fill=(236, 196, 110, 255))

    png_256 = img.resize((256, 256), Image.Resampling.LANCZOS)
    png_path = os.path.join(WINRES_DIR, "icon.png")
    ico_path = os.path.join(WINRES_DIR, "icon.ico")
    png_256.save(png_path, format="PNG")
    img.save(
        ico_path,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Generated {png_path} and {ico_path}")


def pack_assets():
    if not os.path.isdir(DIST_DIR):
        raise SystemExit("dist/ not found. Run `npm run build` first.")

    if os.path.isdir(ASSETS_DIR):
        shutil.rmtree(ASSETS_DIR)
    os.makedirs(ASSETS_DIR, exist_ok=True)

    total_bytes = 0
    for dirpath, dirnames, filenames in os.walk(DIST_DIR):
        rel_dir = os.path.relpath(dirpath, DIST_DIR)
        target_dir = ASSETS_DIR if rel_dir == "." else os.path.join(ASSETS_DIR, rel_dir)
        os.makedirs(target_dir, exist_ok=True)
        for fn in filenames:
            if fn.endswith((".zip", ".tar.gz", ".map")):
                continue
            src = os.path.join(dirpath, fn)
            dst = os.path.join(target_dir, fn)
            # Pre-gzip large JSON game data so ForeverForge.exe stays small (~4-5 MB)
            if fn.endswith(".json"):
                gz_dst = dst + ".gz"
                with open(src, "rb") as f_in, gzip.open(gz_dst, "wb", compresslevel=9) as f_out:
                    shutil.copyfileobj(f_in, f_out)
                total_bytes += os.path.getsize(gz_dst)
            else:
                shutil.copy2(src, dst)
                total_bytes += os.path.getsize(dst)

    print(f"Packed embedded desktop assets into {ASSETS_DIR} ({total_bytes / 1024:.1f} KB)")


if __name__ == "__main__":
    generate_icon()
    pack_assets()
