"""Usage: python3 -I tools/sprites/slice_items.py <items.png>"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, scaleFrame, trimFrame, writeTables

ROWS = [("boost", "wings", "fire"), ("magnet", "dash")]
ICON_PIXELS = 112


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sheet = loadSheet(sys.argv[1])
    if sheet.size != (1536, 1024):
        sys.exit("Expected a 1536 x 1024 item sheet.")
    frames = {}
    for row, names in enumerate(ROWS):
        for column, name in enumerate(names):
            x = column * 512
            y = row * 512
            crop = trimFrame(cleanFrame(sheet.crop((x, y, x + 512, y + 512))))
            frames[name] = scaleFrame(crop, ICON_PIXELS / max(crop.size))
    atlas, boxes = packAtlas(frames, ROWS, ROOT / "assets/items/items.png")
    lines = []
    for name, box in boxes.items():
        lines.append(frameLine(name, box))
    header = ["// " + __doc__.removeprefix("Usage: ")]
    writeTables(ROOT / "src/item-frames.js", "slice_items.py", header, [("ITEM_FRAMES", lines)])
    print("atlas %dx%d, %d frames" % (*atlas.size, len(frames)))


if __name__ == "__main__":
    main()
