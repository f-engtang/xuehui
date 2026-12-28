#!/usr/bin/env python3
"""Generate app icons for web, Windows and Android from one vector-like drawing."""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
S = 1024


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw_icon(rounded: bool) -> Image.Image:
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    # gradient background
    bg = Image.new("RGB", (S, S))
    px = bg.load()
    top, bottom = (14, 38, 56), (24, 86, 92)
    for y in range(S):
        for x in range(S):
            t = (x * 0.35 + y * 0.65) / S
            c = lerp(top, bottom, t)
            # warm glow top right
            dx, dy = x - 800, y - 190
            glow = max(0.0, 1 - (dx * dx + dy * dy) ** 0.5 / 420)
            c = (min(255, int(c[0] + 242 * glow * 0.28)), min(255, int(c[1] + 166 * glow * 0.28)), min(255, int(c[2] + 90 * glow * 0.22)))
            px[x, y] = c
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    if rounded:
        md.rounded_rectangle((0, 0, S - 1, S - 1), radius=230, fill=255)
    else:
        md.rectangle((0, 0, S, S), fill=255)
    img.paste(bg, (0, 0), mask)

    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    # decorative arcs & dots
    d.ellipse((620, 20, 1120, 520), outline=(255, 255, 255, 26), width=5)
    d.ellipse((700, 100, 1040, 440), outline=(242, 166, 90, 70), width=4)
    for gy in range(4):
        for gx in range(5):
            cx, cy = 706 + gx * 30, 360 + gy * 30
            d.ellipse((cx - 3, cy - 3, cx + 3, cy + 3), fill=(255, 255, 255, 60))

    # open book pages
    cream = (255, 248, 234, 255)
    shade = (240, 230, 210, 255)
    left = [(152, 332), (470, 286), (470, 742), (152, 792)]
    right = [(554, 286), (872, 332), (872, 792), (554, 742)]
    d.polygon([(x, y + 26) for x, y in left], fill=(0, 0, 0, 55))
    d.polygon([(x, y + 26) for x, y in right], fill=(0, 0, 0, 55))
    d.polygon(left, fill=cream)
    d.polygon(right, fill=cream)
    # page shading near spine
    d.polygon([(414, 294), (470, 286), (470, 742), (414, 734)], fill=shade)
    d.polygon([(554, 286), (610, 294), (610, 734), (554, 742)], fill=shade)
    # spine
    d.line((512, 286, 512, 742), fill=(29, 92, 99, 255), width=14)

    # text lines
    line_c = (29, 92, 99, 150)
    for i, y in enumerate((398, 466, 534, 602)):
        x_end = 404 if i != 3 else 330
        d.line((206, y + 6, x_end, y - 4), fill=line_c, width=20)
        x_end_r = 818 if i != 3 else 752
        d.line((620, y - 4, x_end_r, y + 6), fill=line_c, width=20)

    # amber spark badge
    d.ellipse((742, 142, 926, 326), fill=(0, 0, 0, 45))
    d.ellipse((732, 130, 916, 314), fill=(242, 166, 90, 255))
    d.line((824, 178, 824, 266), fill=(20, 40, 54, 255), width=18)
    d.line((780, 222, 868, 222), fill=(20, 40, 54, 255), width=18)

    img = Image.alpha_composite(img, layer)
    # clip to rounded mask again
    if rounded:
        out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        out.paste(img, (0, 0), mask)
        return out
    return img


def main() -> None:
    rounded = draw_icon(True)
    square = draw_icon(False)

    icons_dir = ROOT / "public" / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)
    for size in (512, 192, 96):
        rounded.resize((size, size), Image.LANCZOS).save(icons_dir / f"icon-{size}.png")
    rounded.resize((180, 180), Image.LANCZOS).save(icons_dir / "apple-touch-icon.png")

    electron_dir = ROOT / "electron"
    electron_dir.mkdir(parents=True, exist_ok=True)
    ico_path = electron_dir / "icon.ico"
    rounded.save(ico_path, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    rounded.resize((512, 512), Image.LANCZOS).save(electron_dir / "icon.png")

    android_res = ROOT / "android" / "res"
    densities = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for name, size in densities.items():
        d = android_res / f"mipmap-{name}"
        d.mkdir(parents=True, exist_ok=True)
        square.resize((size, size), Image.LANCZOS).save(d / "ic_launcher.png")

    # splash / brand preview
    rounded.resize((256, 256), Image.LANCZOS).save(ROOT / "public" / "icons" / "icon-256.png")
    print("icons generated")


if __name__ == "__main__":
    main()
