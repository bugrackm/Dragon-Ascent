"""Usage: python3 -I tools/sprites/slice_breath.py <ember-breath.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, frameLine, loadSheet, packAtlas, writeTables

CELL = 512
WIDTH = 150
OUTPUT = ROOT / "assets" / "fire" / "breath.webp"


def dropHaze(cell):
    """The painting carries a pale haze in its soft edge that glows on a night sky."""
    red, green, blue, alpha = cell.split()
    pale = ImageChops.darker(ImageChops.darker(red, green), blue)
    haze = pale.point(lambda value: min(255, max(0, (value - 105) * 3)))
    soft = alpha.point(lambda value: min(255, max(0, (235 - value) * 3)))
    alpha = ImageChops.subtract(alpha, ImageChops.multiply(haze, soft))
    alpha = alpha.point(lambda value: 0 if value < 14 else value)
    cell.putalpha(alpha)
    return (cell)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sheet = loadSheet(sys.argv[1])
    if sheet.size != (CELL * 3, CELL * 2):
        sys.exit("Expected a 1536 x 1024 sheet of six wisps.")
    frames = {}
    for i in range(6):
        x = i % 3 * CELL
        y = i // 3 * CELL
        cell = dropHaze(sheet.crop((x, y, x + CELL, y + CELL)))
        bounds = cell.getchannel("A").point(lambda value: 255 if value > 40 else 0).getbbox()
        cell = cell.crop(bounds)
        size = (WIDTH, round(cell.height * WIDTH / cell.width))
        frames[f"breath_{i}"] = cell.resize(size, Image.Resampling.LANCZOS)
    rows = [["breath_0", "breath_1", "breath_2"], ["breath_3", "breath_4", "breath_5"]]
    atlas, boxes = packAtlas(frames, rows, OUTPUT)
    lines = [frameLine(name, boxes[name]) for name in boxes]
    writeTables(ROOT / "src" / "breath-frames.js", "slice_breath.py",
                ["// " + __doc__.removeprefix("Usage: ")], [("BREATH_FRAMES", lines)])
    print("atlas %dx%d, %d bytes" % (*atlas.size, OUTPUT.stat().st_size))


if __name__ == "__main__":
    main()
