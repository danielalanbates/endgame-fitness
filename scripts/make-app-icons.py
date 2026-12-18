#!/usr/bin/env python3
# Endgame Fitness: draws the home-screen icons and iPhone launch screens in the Forge look (7.58.0).
# Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
#
# Made from the app's own dragon (Web/local-app/dragon-logo.webp, transparent) on Forge graphite (#0C0D10)
# with a soft ember glow (#FF6A1A -> #FFB238) behind it. No stock art. Run from the repo root:
#   python3 scripts/make-app-icons.py
# Needs Pillow. Writes into Web/local-app/ (app-icon-*.png, apple-touch-icon.png, splash/*.png).
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / "Web" / "local-app"
BG = (12, 13, 16)
EMBER = (255, 106, 26)
EMBER2 = (255, 178, 56)
LOGO = Image.open(ROOT / "dragon-logo.webp").convert("RGBA")
LOGO = LOGO.crop(LOGO.getbbox())


def glow(size, cx, cy, r, alpha):
    """A soft round ember glow, brighter in the middle."""
    w, h = size
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=EMBER + (alpha,))
    d.ellipse([cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55], fill=EMBER2 + (int(alpha * 0.55),))
    return layer.filter(ImageFilter.GaussianBlur(r * 0.45))


def floor_line(img, cy, half, thick):
    """The thin ember bar the dragon stands on (the Forge rule line)."""
    d = ImageDraw.Draw(img)
    cx = img.width / 2
    d.rounded_rectangle([cx - half, cy, cx + half, cy + thick], radius=thick / 2, fill=EMBER + (255,))


def scene(w, h, logo_h, cy=None, line=True):
    img = Image.new("RGBA", (w, h), BG + (255,))
    cy = h / 2 if cy is None else cy
    img.alpha_composite(glow((w, h), w / 2, cy - logo_h * 0.08, logo_h * 0.42, 120))
    lw = round(LOGO.width * logo_h / LOGO.height)
    logo = LOGO.resize((lw, round(logo_h)), Image.LANCZOS)
    top = round(cy - logo_h / 2)
    img.alpha_composite(logo, (round((w - lw) / 2), top))
    if line:
        floor_line(img, top + logo_h + logo_h * 0.035, lw * 0.36, max(2, logo_h * 0.018))
    return img.convert("RGB")


def main():
    # "any" icons: the dragon fills most of the square (browsers and Android launchers that don't mask).
    for s in (192, 512):
        scene(s, s, s * 0.80, cy=s * 0.48).save(ROOT / f"app-icon-{s}.png", optimize=True)
    # Maskable icons: Android crops to a circle or squircle, so the dragon stays inside the middle 80 % (safe zone).
    for s in (192, 512):
        scene(s, s, s * 0.60, cy=s * 0.49).save(ROOT / f"app-icon-maskable-{s}.png", optimize=True)
    # iPhone home screen (iOS rounds the corners itself).
    scene(180, 180, 180 * 0.74, cy=180 * 0.485).save(ROOT / "apple-touch-icon.png", optimize=True)
    # iPhone launch screens, portrait, in device pixels: (width, height, CSS width, CSS height, pixel ratio).
    out = ROOT / "splash"
    out.mkdir(exist_ok=True)
    for w, h, cw, ch, r in SPLASH:
        # 256 colours keep each launch screen small (iOS downloads only the one that matches the phone).
        scene(w, h, w * 0.52, cy=h * 0.45).quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(out / f"launch-{w}x{h}.png", optimize=True)


SPLASH = [
    (1320, 2868, 440, 956, 3),  # iPhone 16 Pro Max
    (1206, 2622, 402, 874, 3),  # iPhone 16 Pro
    (1290, 2796, 430, 932, 3),  # iPhone 14/15/16 Plus, 14/15 Pro Max
    (1179, 2556, 393, 852, 3),  # iPhone 14/15 Pro, 15, 16
    (1284, 2778, 428, 926, 3),  # iPhone 12/13 Pro Max, 14 Plus
    (1170, 2532, 390, 844, 3),  # iPhone 12/13/14, 12/13 Pro
    (1125, 2436, 375, 812, 3),  # iPhone X/XS/11 Pro, 12/13 mini
    (1242, 2688, 414, 896, 3),  # iPhone XS Max, 11 Pro Max
    (828, 1792, 414, 896, 2),   # iPhone XR, 11
    (750, 1334, 375, 667, 2),   # iPhone SE (2nd/3rd), 8
]

if __name__ == "__main__":
    main()
