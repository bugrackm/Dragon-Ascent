"""Usage: python3 -I tools/sprites/slice_wakes.py <ember.png> <stone.png> <sky.png> <storm.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, frameLine, loadSheet, packAtlas, writeTables

CELL = 512
WIDTH = 150
SPECIES = ("zeryn", "orhun", "sema", "bora")
OUTPUT = ROOT / "assets" / "trail" / "wakes.webp"


def dropPaleHaze(cell):
    """The ember sheet carries a pale haze in its soft edge that glows on a night sky."""
    red, green, blue, alpha = cell.split()
    pale = ImageChops.darker(ImageChops.darker(red, green), blue)
    haze = pale.point(lambda value: min(255, max(0, (value - 105) * 3)))
    soft = alpha.point(lambda value: min(255, max(0, (235 - value) * 3)))
    cell.putalpha(ImageChops.subtract(alpha, ImageChops.multiply(haze, soft)))
    return (cell)


def dropHalo(cell):
    """The sky sheet's silk is nearly opaque; the mist around it runs into the next cell."""
    cell.putalpha(cell.getchannel("A").point(lambda value: min(255, max(0, (value - 186) * 5))))
    return (cell)


def hotCore(ink):
    """White lightning at the front is paint, not page: it is walled in by darker paint."""
    wall = ink.point(lambda value: 255 if value > 26 else 0)
    ImageDraw.floodfill(wall, (0, 0), 255)
    core = ImageChops.invert(wall)
    core.paste(0, (0, 0, core.width * 11 // 20, core.height))
    return (core.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2)))


def liftOffWhite(cell, gain, core):
    """Stone and storm were painted on white: turn that white into alpha."""
    page = Image.new("RGBA", cell.size, "white")
    page.alpha_composite(cell)
    red, green, blue, _ = page.split()
    ink = ImageChops.invert(ImageChops.darker(ImageChops.darker(red, green), blue))
    alpha = ink.point(lambda value: min(255, round(max(0, value - 7) * gain)))
    if core:
        alpha = ImageChops.lighter(alpha, hotCore(ink))
    source = page.load()
    cover = alpha.load()
    lifted = Image.new("RGBA", cell.size)
    target = lifted.load()
    for y in range(cell.height):
        for x in range(cell.width):
            a = cover[x, y]
            if a > 8:
                colour = [max(0, min(255, round(255 - (255 - source[x, y][i]) * 255 / a))) for i in range(3)]
                target[x, y] = (*colour, a)
    return (lifted)


def clean(name, index, cell):
    if name == "zeryn":
        return (dropPaleHaze(cell))
    if name == "sema":
        return (dropHalo(cell))
    if name == "orhun":
        return (liftOffWhite(cell, 1.75, False))
    return (liftOffWhite(cell, 1.45, index < 2))


def cutWisp(sheet, index, name):
    x = index % 3 * CELL
    y = index // 3 * CELL
    cell = clean(name, index, sheet.crop((x, y, x + CELL, y + CELL)))
    cell.putalpha(cell.getchannel("A").point(lambda value: 0 if value < 14 else value))
    cell = cell.crop(cell.getchannel("A").point(lambda value: 255 if value > 40 else 0).getbbox())
    return (cell.resize((WIDTH, round(cell.height * WIDTH / cell.width)), Image.Resampling.LANCZOS))


def main():
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    frames = {}
    rows = []
    for name, path in zip(SPECIES, sys.argv[1:]):
        sheet = loadSheet(path)
        if sheet.size != (CELL * 3, CELL * 2):
            sys.exit("Expected 1536 x 1024 sheets of six wisps.")
        rows.append([f"{name}_{i}" for i in range(6)])
        for i in range(6):
            frames[rows[-1][i]] = cutWisp(sheet, i, name)
    atlas, boxes = packAtlas(frames, rows, OUTPUT)
    lines = [frameLine(name, boxes[name]) for name in boxes]
    writeTables(ROOT / "src" / "wake-frames.js", "slice_wakes.py",
                ["// " + __doc__.removeprefix("Usage: ")], [("WAKE_FRAMES", lines)])
    print("atlas %dx%d, %d bytes" % (*atlas.size, OUTPUT.stat().st_size))


if __name__ == "__main__":
    main()
