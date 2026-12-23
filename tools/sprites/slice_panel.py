"""Usage: python3 -I tools/sprites/slice_panel.py <title-plaque.png> <settings-icons.png> <main-icons.png> <back-icon.png>"""
import sys
from pathlib import Path

from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / "assets/hud"
SETTINGS_CELL = (112, 96)
MENU_CELL = (168, 144)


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


def cutIcons(sheet):
    side = sheet.width // 3
    if sheet.size != (3 * side, 2 * side):
        sys.exit("Expected a 3 by 2 grid of square cells")
    icons = []
    for i in range(6):
        x = i % 3 * side
        y = i // 3 * side
        icons.append(trim(sheet.crop((x, y, x + side, y + side))))
    return (icons)


def iconStrip(icons, cell):
    strip = Image.new("RGBA", (len(icons) * cell[0], cell[1]))
    for i, icon in enumerate(icons):
        icon.thumbnail(cell, Image.Resampling.LANCZOS)
        left = i * cell[0] + (cell[0] - icon.width) // 2
        strip.paste(icon, (left, (cell[1] - icon.height) // 2))
    return (strip)


def main():
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    with Image.open(sys.argv[1]) as source:
        plaque = trim(source.convert("RGBA"))
        plaque.thumbnail((760, plaque.height), Image.Resampling.LANCZOS)
        save(plaque, "plaque.webp")
    with Image.open(sys.argv[2]) as source:
        save(iconStrip(cutIcons(source.convert("RGBA")), SETTINGS_CELL), "settings-icons.webp")
    with Image.open(sys.argv[3]) as source:
        icons = cutIcons(source.convert("RGBA"))
    with Image.open(sys.argv[4]) as source:
        icons.append(trim(source.convert("RGBA")))
    save(iconStrip(icons, MENU_CELL), "menu-icons.webp")


if __name__ == "__main__":
    main()
