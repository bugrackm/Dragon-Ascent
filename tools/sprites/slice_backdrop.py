"""Usage: python3 -I tools/sprites/slice_backdrop.py <source-directory>"""
from pathlib import Path
import sys

from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, frameLine, loadSheet, packAtlas, trimFrame, writeTables

# Names and painted widths in world units, in source reading order.
SHEETS = {
    "valley": [("valley", 540)],
    "clouds": [("cumulus", 152), ("wisps", 130), ("cloud", 175),
               ("lowCloud", 189), ("island", 93), ("falls", 119)],
    "sunset": [("ridges", 540)],
    "storm": [("anvil", 183), ("bank", 218), ("squall", 198),
              ("shelf", 220), ("fork", 49), ("bolt", 54)],
    "night": [("moon", 93), ("veil", 145), ("castle", 65),
              ("meteor", 72), ("cluster", 65), ("cirrus", 160)],
    "aurora": [("curtain", 448), ("arc", 371), ("ribbon", 420)],
    "space": [("limb", 540)],
    "nebula": [("vortex", 145), ("swirl", 163), ("planet", 115),
               ("ice", 71), ("galaxy", 139), ("crystals", 81)],
}


def cropElement(sheet, zone, index):
    if zone == "aurora":
        # The painted tails cross the exact thirds. Cut in the clear gutters.
        gutters = [0, 315, 605, sheet.height]
        return sheet.crop((0, gutters[index], sheet.width, gutters[index + 1]))
    if len(SHEETS[zone]) == 1:
        return sheet.copy()
    w, h = sheet.width // 3, sheet.height // 2
    x, y = index % 3 * w, index // 3 * h
    return sheet.crop((x, y, x + w, y + h))


def makeFrame(cell, width, fade):
    cell.putalpha(cell.getchannel("A").point(lambda a: 0 if a < 12 else a))
    crop = trimFrame(cell)
    w = round(width * 1.5)
    h = max(1, round(crop.height * w / crop.width))
    frame = crop.resize((w, h), Image.Resampling.LANCZOS)
    alpha = frame.getchannel("A").point(lambda a: 0 if a < 12 else a)
    if fade:
        ramp = Image.new("L", (1, h))
        ramp.putdata([min(255, round(255 * (h - 1 - y) / (h * fade))) for y in range(h)])
        alpha = ImageChops.multiply(alpha, ramp.resize((w, h)))
    frame.putalpha(alpha)
    return frame


def medianColor(atlas, box):
    x, y, w, h = box
    samples = [([0] * 256) for _ in range(3)]
    total = 0
    for r, g, b, a in atlas.crop((x, y, x + w, y + h)).getdata():
        samples[0][r] += a
        samples[1][g] += a
        samples[2][b] += a
        total += a
    rgb = []
    for counts in samples:
        weight = 0
        for value, count in enumerate(counts):
            weight += count
            if 2 * weight >= total:
                rgb.append(value)
                break
    return "#%02x%02x%02x" % tuple(rgb)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1]).expanduser()
    sheets = {}
    for zone, specs in SHEETS.items():
        suffix = "2" if zone in ("night", "nebula") else ""
        sheet = loadSheet(source / ("bg-" + zone + suffix + ".png"))
        frames = {}
        for i, (name, width) in enumerate(specs):
            fade = {"space": 0.45, "sunset": 0.28}.get(zone, 0)
            frames[name] = makeFrame(cropElement(sheet, zone, i), width, fade)
        sheets[zone] = frames
    lines = []
    for zone, frames in sheets.items():
        if zone in ("valley", "sunset"):
            for name in ("wisps", "lowCloud"):
                frames[name] = sheets["clouds"][name]
        names = list(frames)
        rows = [names[i:i + 3] for i in range(0, len(names), 3)]
        path = ROOT / "assets/backdrop" / (zone + ".webp")
        _, boxes = packAtlas(frames, rows, path)
        decoded = loadSheet(path)
        lines.append("    %s: Object.freeze({" % zone)
        for name, box in boxes.items():
            fields = ", color: '%s'" % medianColor(decoded, box)
            lines.append("    " + frameLine(name, box, fields))
        lines.append("    }),")
    writeTables(ROOT / "src/backdrop-frames.js", "slice_backdrop.py",
                ["// " + __doc__.removeprefix("Usage: ")], [("BACKDROP_FRAMES", lines)])


if __name__ == "__main__":
    main()
