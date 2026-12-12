"""Usage: python3 -I tools/sprites/slice_fire.py <fire-flames.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, scaleFrame, writeTables

CELL = 512
BASE_Y = 480
SCALE = 0.30


def backFrame(frame):
    colour = ImageEnhance.Color(frame.convert("RGB")).enhance(0.75)
    shade = Image.new("RGB", frame.size, "#46121c")
    colour = Image.blend(colour, shade, 0.45)
    colour.putalpha(frame.getchannel("A"))
    return colour


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sheet = loadSheet(sys.argv[1])
    if sheet.size != (CELL * 3, CELL * 2):
        sys.exit("Expected a 1536 x 1024 fire sheet.")
    cells = []
    for row in range(2):
        for column in range(3):
            x = column * CELL
            y = row * CELL
            cells.append(cleanFrame(sheet.crop((x, y, x + CELL, y + CELL)), 64))
    bounds = [cell.getbbox() for cell in cells]
    if any(box is None or box[3] != BASE_Y for box in bounds):
        sys.exit("Expected every flame to end on the shared base.")
    left = min(box[0] for box in bounds)
    top = min(box[1] for box in bounds)
    right = max(box[2] for box in bounds)
    # One crop preserves both the horizontal centre and the shared flat bottom.
    frames = {}
    for i, cell in enumerate(cells):
        frame = scaleFrame(cell.crop((left, top, right, BASE_Y)), SCALE)
        frames[f"front_{i}"] = frame
        frames[f"back_{i}"] = backFrame(frame)
    rows = []
    for layer in ("front", "back"):
        for start in (0, 3):
            rows.append([f"{layer}_{i}" for i in range(start, start + 3)])
    path = ROOT / "assets/fire/fire.png"
    atlas, boxes = packAtlas(frames, rows, path)
    if path.stat().st_size > 80_000:
        sys.exit("Fire atlas exceeds 80 KB.")
    lines = []
    for row in rows:
        for name in row:
            box = boxes[name]
            lines.append(frameLine(name, box, ", base_y: %d" % box[3]))
    header = ["// " + __doc__.removeprefix("Usage: ")]
    writeTables(ROOT / "src/fire-frames.js", "slice_fire.py", header, [("FIRE_FRAMES", lines)])
    print("atlas %dx%d, %d painted frames and %d shaded variants, %d bytes" %
          (*atlas.size, len(cells), len(cells), path.stat().st_size))


if __name__ == "__main__":
    main()
