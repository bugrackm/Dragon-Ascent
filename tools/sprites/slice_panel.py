"""Usage: python3 -I tools/sprites/slice_panel.py <title-plaque.png> <settings-icons.png>"""
import sys
from pathlib import Path

from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / "assets/hud"
CELL = (112, 96)


def trim(frame):
    # Ignore scattered 1/255 alpha pixels outside the painted edges.
    bounds = frame.getchannel("A").point(lambda a: 0 if a <= 1 else a).getbbox()
    if not bounds:
        sys.exit("Empty panel frame")
    return (frame.crop(bounds))


def save(frame, name):
    path = OUTPUT / name
    frame.save(path, quality=88, method=6)
    print(path.name, frame.size, path.stat().st_size)


def sliceIcons(sheet):
    side = sheet.width // 3
    if sheet.size != (3 * side, 2 * side):
        sys.exit("Expected a 3 by 2 grid of square cells")
    strip = Image.new("RGBA", (6 * CELL[0], CELL[1]))
    for i in range(6):
        x = i % 3 * side
        y = i // 3 * side
        icon = trim(sheet.crop((x, y, x + side, y + side)))
        icon.thumbnail(CELL, Image.Resampling.LANCZOS)
        left = i * CELL[0] + (CELL[0] - icon.width) // 2
        strip.paste(icon, (left, (CELL[1] - icon.height) // 2))
    return (strip)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    with Image.open(sys.argv[1]) as source:
        plaque = trim(source.convert("RGBA"))
        plaque.thumbnail((760, plaque.height), Image.Resampling.LANCZOS)
        save(plaque, "plaque.webp")
    with Image.open(sys.argv[2]) as source:
        save(sliceIcons(source.convert("RGBA")), "settings-icons.webp")


if __name__ == "__main__":
    main()
