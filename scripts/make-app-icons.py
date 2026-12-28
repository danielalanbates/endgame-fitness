#!/usr/bin/env python3
# Endgame Fitness: draws the home-screen icons and iPhone launch screens in the Forge look.
# All rights reserved. Copyright (c) 2026 Bates LLC / Daniel Bates. https://batesai.org · help@batesai.org
#
# Made from the app's own pixel-art dragon (Web/local-app/dragon-logo.webp, transparent) on Forge black (#0A0C0B)
# with a compact ember glow (#FF6A1A -> #FFB238) behind its torso so the outer square stays deep black while the
# dragon fills the frame boldly. Run from the repo root:
#   python3 scripts/make-app-icons.py
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / "Web" / "local-app"
BG = (10, 12, 11)
LIGHT_BG = (245, 243, 238)
EMBER = (255, 106, 26)
EMBER2 = (255, 178, 56)
LOGO = Image.open(ROOT / "dragon-logo.webp").convert("RGBA")
LOGO = LOGO.crop(LOGO.getbbox())


def glow(size, cx, cy, r, alpha):
    """A compact round ember glow behind the dragon's chest, keeping the square corners deep black."""
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=EMBER + (alpha,))
    d.ellipse([cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55], fill=EMBER2 + (int(alpha * 0.58),))
    return layer.filter(ImageFilter.GaussianBlur(r * 0.42))


def crisp_logo(logo_h):
    """Scales the pixel-art dragon while preserving crisp pixel edges."""
    lh = max(1, round(logo_h))
    lw = max(1, round(LOGO.width * logo_h / LOGO.height))
    up = LOGO.resize((LOGO.width * 2, LOGO.height * 2), Image.NEAREST)
    return up.resize((lw, lh), Image.BOX)


def scene(w, h, logo_h, cy=None, bg=BG, with_glow=True):
    img = Image.new("RGBA", (w, h), bg + (255,))
    cy = h / 2 if cy is None else cy
    if with_glow:
        glow_r = min(w, h) * 0.33
        img.alpha_composite(glow((w, h), w / 2, cy + logo_h * 0.02, glow_r, 112))
    logo = crisp_logo(logo_h)
    top = round(cy - logo.height / 2)
    img.alpha_composite(logo, (round((w - logo.width) / 2), top))
    return img.convert("RGB")


def main():
    # "any" PWA icons: dragon fills 98% of the black square height with crisp pixel edges.
    for s in (192, 512):
        scene(s, s, s * 0.98, cy=s * 0.50).save(ROOT / f"app-icon-{s}.png", optimize=True)
        scene(s, s, s * 0.98, cy=s * 0.50, with_glow=False).save(ROOT / f"dragon-{s}.png", optimize=True)
    # Maskable PWA icons (Android / Chrome / macOS Dock): fills 88% so the dragon dominates squircles and safe-zone circles.
    for s in (192, 512):
        scene(s, s, s * 0.88, cy=s * 0.508).save(ROOT / f"app-icon-maskable-{s}.png", optimize=True)
    # iPhone / iPad "Add to Home Screen" icon (iOS rounds only the outer corners; 100% of pixels stay inside the squircle at 0.98).
    scene(180, 180, 180 * 0.98, cy=180 * 0.50).save(ROOT / "apple-touch-icon.png", optimize=True)
    # Clean dark & light square dragon variants (no corner artifacts).
    scene(512, 512, 512 * 0.96, cy=512 * 0.50, bg=BG, with_glow=False).save(ROOT / "dragon-dark.webp", quality=92, method=6)
    scene(512, 512, 512 * 0.96, cy=512 * 0.50, bg=LIGHT_BG, with_glow=False).save(ROOT / "dragon-light.webp", quality=92, method=6)
    # iPhone launch screens, portrait, in device pixels.
    out = ROOT / "splash"
    out.mkdir(exist_ok=True)
    for w, h, cw, ch, r in SPLASH:
        scene(w, h, w * 0.62, cy=h * 0.45).quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(out / f"launch-{w}x{h}.png", optimize=True)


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
