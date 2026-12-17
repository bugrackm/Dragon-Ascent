"""Usage: python3 -I tools/sprites/make_panel_frame.py <frame.png> <slab-tile.png>

Builds assets/hud/frame.webp (the menu panel border for border-image) and assets/hud/slab.webp (the
recessed slab tiled inside it). The painted frame's own centre would stretch, so past the bevel its
slab fades out and the tiled slab, matched to the frame's slab colour, shows through instead.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUTPUT = Path(__file__).resolve().parents[2] / "assets" / "hud"
KEEP = 108          # source px from the outer edge kept opaque: stone border, bevel and its shadow line
FADE = 46           # source px over which the frame's own slab fades out
SCALE = 0.85        # frame size so a 59 CSS px slice is about 1:1 at 3x pixel ratio
TILE = 1024


def brassMask(rgba):
    rgb = None
    red = None
    blue = None
    brass = None
    image = None

    rgb = rgba[:, :, :3].astype(np.float64)
    red = rgb[:, :, 0]
    blue = rgb[:, :, 2]
    brass = (red - blue > 40) & (red > 90)
    image = Image.fromarray((brass * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
    return (np.asarray(image) > 0)


def fadeCentre(frame):
    rgba = None
    height = 0
    width = 0
    ys = None
    xs = None
    edge = None
    keep = None

    rgba = np.asarray(frame).copy()
    height, width = rgba.shape[:2]
    ys, xs = np.mgrid[0:height, 0:width]
    edge = np.minimum(np.minimum(xs, width - 1 - xs), np.minimum(ys, height - 1 - ys))
    keep = np.clip((KEEP + FADE - edge) / FADE, 0.0, 1.0)
    keep = np.maximum(keep, brassMask(rgba).astype(np.float64))
    rgba[:, :, 3] = (rgba[:, :, 3] * keep).astype(np.uint8)
    return (Image.fromarray(rgba))


def slabColour(frame):
    rgba = None
    margin = 0

    rgba = np.asarray(frame).astype(np.float64)
    margin = KEEP + FADE + 60
    return (rgba[margin:-margin, margin:-margin, :3].reshape(-1, 3))


def matchTile(tile, target):
    pixels = None
    mean = None
    std = None
    goal_mean = None
    goal_std = None

    pixels = np.asarray(tile.convert("RGB")).astype(np.float64)
    mean = pixels.reshape(-1, 3).mean(0)
    std = pixels.reshape(-1, 3).std(0)
    goal_mean = target.mean(0)
    goal_std = target.std(0)
    pixels = (pixels - mean) * (goal_std / std) + goal_mean
    return (Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8)))


def main():
    frame = None
    tile = None
    bounds = None

    if len(sys.argv) != 3:
        sys.exit(__doc__)
    frame = Image.open(sys.argv[1]).convert("RGBA")
    bounds = frame.getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()
    frame = frame.crop(bounds)
    tile = matchTile(Image.open(sys.argv[2]), slabColour(frame))
    frame = fadeCentre(frame)
    frame = frame.resize((round(frame.width * SCALE), round(frame.height * SCALE)), Image.LANCZOS)
    tile = tile.resize((TILE, TILE), Image.LANCZOS)
    frame.save(OUTPUT / "frame.webp", quality=90, method=6)
    tile.save(OUTPUT / "slab.webp", quality=88, method=6)
    print("frame.webp", frame.size, (OUTPUT / "frame.webp").stat().st_size)
    print("slab.webp", tile.size, (OUTPUT / "slab.webp").stat().st_size)


main()
