"""Usage: python3 -I tools/sprites/slice_kor.py <kor2-tongues.png> <kor2-bed.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageStat

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, writeTables

CELL = 512
FOOT = 12
TONGUE_SCALE = 0.34
BED_WIDTH = 830
BED_HEIGHT = 200
SEAM = 24
OUTPUT = ROOT / "assets" / "fire" / "kor.webp"


def cutTongues(sheet):
    frames = {}
    for index in range(6):
        x = index % 3 * CELL
        y = index // 3 * CELL
        cell = cleanFrame(sheet.crop((x, y, x + CELL, y + CELL)), 90)
        box = cell.getbbox()
        # Without its base line the flame can sink into the lava.
        cell = cell.crop((box[0], box[1], box[2], box[3] - FOOT))
        size = (round(cell.width * TONGUE_SCALE), round(cell.height * TONGUE_SCALE))
        frames[f"tongue_{index}"] = cell.resize(size, Image.Resampling.LANCZOS)
    return (frames)


def tileBed(sheet):
    """Cut where two far columns look alike, then blend a few pixels over the join."""
    sheet = cleanFrame(sheet, 40)
    sheet = sheet.crop((0, sheet.getbbox()[1], sheet.width, sheet.height))
    best = None
    for left in range(0, 420, 6):
        strip = sheet.crop((left, 0, left + SEAM, 230)).convert("RGBa")
        for right in range(left + 1500, sheet.width - SEAM, 6):
            other = sheet.crop((right, 0, right + SEAM, 230)).convert("RGBa")
            gap = sum(ImageStat.Stat(ImageChops.difference(strip, other)).mean)
            if best is None or gap < best[0]:
                best = (gap, left, right)
    gap, left, right = best
    tile = sheet.crop((left, 0, right, sheet.height)).convert("RGBa")
    tail = sheet.crop((right, 0, right + SEAM, sheet.height)).convert("RGBa")
    ramp = Image.linear_gradient("L").rotate(90).resize((SEAM, sheet.height))
    tile.paste(Image.composite(tile.crop((0, 0, SEAM, sheet.height)), tail, ramp), (0, 0))
    print("bed joined at %d and %d, difference %.1f" % (left, right, gap))
    height = round(sheet.height * BED_WIDTH / tile.width)
    tile = tile.resize((BED_WIDTH, height), Image.Resampling.LANCZOS).convert("RGBA")
    return (tile.crop((0, 0, BED_WIDTH, BED_HEIGHT)))


def deepen(frame):
    """A cooler copy for the row behind."""
    red, green, blue, alpha = frame.split()
    return (Image.merge("RGBA", (red.point(lambda value: value * 90 // 100), green.point(lambda value: value * 66 // 100),
                                 blue.point(lambda value: value * 60 // 100), alpha)))


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    frames = cutTongues(loadSheet(sys.argv[1]))
    frames["bed"] = tileBed(loadSheet(sys.argv[2]))
    for name in list(frames):
        frames["deep_" + name.removeprefix("tongue_")] = deepen(frames[name])
    rows = [[f"{layer}_{index}" for index in range(6)] for layer in ("tongue", "deep")] + [["bed"], ["deep_bed"]]
    atlas, boxes = packAtlas(frames, rows, OUTPUT)
    lines = [frameLine(name, boxes[name]) for row in rows for name in row]
    header = ["// " + __doc__.removeprefix("Usage: ")]
    writeTables(ROOT / "src" / "kor-frames.js", "slice_kor.py", header, [("KOR_FRAMES", lines)])
    print("atlas %dx%d, %d bytes" % (*atlas.size, OUTPUT.stat().st_size))


if __name__ == "__main__":
    main()
