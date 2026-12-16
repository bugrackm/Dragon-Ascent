"""Usage: python3 tools/sprites/slice_hearts.py <hearts.png>"""
import sys

from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, scaleFrame, trimFrame, writeTables
from slice_portraits import columnRuns

NAMES = ("full", "empty", "breaking")
HEIGHT = 96


def main():
    sheet = loadSheet(sys.argv[1])
    runs = []
    frames = {}
    lines = []

    for left, right in columnRuns(sheet):
        if right - left > 40:
            runs.append((left, right))
    if len(runs) != len(NAMES):
        sys.exit("expected three hearts, found %d" % len(runs))
    for name, (left, right) in zip(NAMES, runs):
        part = sheet.crop((left, 0, right, sheet.height))
        frame = trimFrame(cleanFrame(part))
        frames[name] = scaleFrame(frame, HEIGHT / frame.height)
    path = ROOT / "assets/hud/hearts.png"
    atlas, boxes = packAtlas(frames, [NAMES], path)
    for name in NAMES:
        lines.append(frameLine(name, boxes[name]))
    writeTables(ROOT / "src/heart-frames.js", "slice_hearts.py", [], [("HEART_FRAMES", lines)])
    print(path, atlas.size, path.stat().st_size)


if __name__ == "__main__":
    main()
