"""Usage: python3 -I tools/sprites/slice_portraits.py <portraits.png> <out-dir>

Cuts a one-row sheet of Zeryn portraits (hatchling, young, adolescent, adult)
into assets/zeryn/portrait-N.webp, each trimmed to its alpha box and scaled to
the same height so every age reads at the same size in the speech balloon.
"""
import os
import sys

from PIL import Image

HEIGHT = 192
ALPHA_CUT = 24


def columnRuns(sheet):
    alpha = sheet.getchannel("A")
    width, height = sheet.size
    pixels = alpha.load()
    runs = []
    start = None
    x = 0

    while x < width:
        filled = False
        y = 0
        while y < height:
            if pixels[x, y] > ALPHA_CUT:
                filled = True
                break
            y += 4
        if filled and start is None:
            start = x
        if not filled and start is not None:
            runs.append((start, x))
            start = None
        x += 1
    if start is not None:
        runs.append((start, width))
    return (runs)


def solidAlpha(value):
    if value > ALPHA_CUT:
        return (255)
    return (0)


def cutPortrait(sheet, left, right):
    part = sheet.crop((left, 0, right, sheet.height))
    box = part.getchannel("A").point(solidAlpha).getbbox()
    part = part.crop(box)
    scale = HEIGHT / part.height
    return (part.resize((max(1, round(part.width * scale)), HEIGHT), Image.LANCZOS))


def main():
    sheet = Image.open(sys.argv[1]).convert("RGBA")
    out_dir = sys.argv[2]
    runs = []
    index = 0

    for run in columnRuns(sheet):
        if run[1] - run[0] > 40:
            runs.append(run)

    if len(runs) != 4:
        sys.exit("expected 4 portraits, found %d" % len(runs))
    os.makedirs(out_dir, exist_ok=True)
    for left, right in runs:
        portrait = cutPortrait(sheet, left, right)
        path = os.path.join(out_dir, "portrait-%d.webp" % index)
        portrait.save(path, "WEBP", quality=88, method=6)
        print(path, portrait.size, os.path.getsize(path))
        index += 1


if __name__ == "__main__":
    main()
