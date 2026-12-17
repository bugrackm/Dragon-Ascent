"""Usage: python3 tools/sprites/slice_boss_hud.py <boss-bar.png> <dash.png>"""
import sys

from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, scaleFrame, trimFrame, writeTables

OUTPUT = ROOT / "assets/hud"
STATES = ("ready", "cooldown")


def saveFrames(name, frames, row):
    path = OUTPUT / (name + ".png")
    atlas, boxes = packAtlas(frames, [row], path)
    print(path, atlas.size, path.stat().st_size)
    return boxes


def sliceBar(sheet):
    bar = trimFrame(cleanFrame(sheet))
    if bar.size != (2169, 439):
        sys.exit("Unexpected boss frame bounds")
    if bar.getchannel("A").crop((270, 161, 1990, 278)).getbbox():
        sys.exit("Expected an open health channel")
    frame = scaleFrame(bar, 768 / bar.width)
    boxes = saveFrames("boss-bar", {"bar": frame}, ["bar"])
    # Channel measured inside the gold bevel, relative to the trimmed frame.
    channel = "    channel: Object.freeze({ x: 83, y: 54, w: 634, h: 48 }),"
    return [frameLine("bar", boxes["bar"]), channel]


def sliceDash(sheet):
    frames = {}
    lines = []
    if sheet.size != (1774, 887):
        sys.exit("Expected two medallions in one row")
    for i, name in enumerate(STATES):
        part = sheet.crop((i * 887, 0, (i + 1) * 887, 887))
        frame = trimFrame(cleanFrame(part))
        frames[name] = scaleFrame(frame, 160 / frame.height)
    boxes = saveFrames("dash", frames, STATES)
    for name in STATES:
        lines.append(frameLine(name, boxes[name]))
    return lines


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    bar = sliceBar(loadSheet(sys.argv[1]))
    dash = sliceDash(loadSheet(sys.argv[2]))
    writeTables(ROOT / "src/boss-hud-frames.js", "slice_boss_hud.py", [],
                [("BOSS_BAR", bar), ("DASH_FRAMES", dash)])


if __name__ == "__main__":
    main()
