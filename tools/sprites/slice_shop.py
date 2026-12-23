"""Usage: python3 -I tools/sprites/slice_shop.py <shop-icons.png> <lodestone-pull.png> <species-scenes.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageEnhance, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_panel import MENU_CELL, cutIcons, iconStrip, save, trim

ASSETS = Path(__file__).resolve().parents[2] / "assets"
SCENES = ("zeryn", "orhun", "sema", "bora")
SCENE_SIZE = 460
GEM = (72, 84)


def emptySocket(gem):
    """The same brass rim with the emerald taken out, so lit and empty levels line up."""
    red, green, blue, alpha = gem.split()
    stone = ImageChops.subtract(green, ImageChops.lighter(red, blue)).point(lambda value: 255 if value > 14 else 0)
    stone = stone.filter(ImageFilter.MaxFilter(23)).filter(ImageFilter.MinFilter(23))
    stone = stone.filter(ImageFilter.GaussianBlur(1.5))
    hole = Image.blend(gem.convert("L").convert("RGB"), Image.new("RGB", gem.size, "#0b1520"), 0.9)
    rim = ImageEnhance.Brightness(gem.convert("RGB")).enhance(0.78)
    socket = Image.composite(hole, rim, stone)
    socket.putalpha(alpha)
    return (socket)


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    with Image.open(sys.argv[1]) as source:
        icons = cutIcons(source.convert("RGBA"))
    with Image.open(sys.argv[2]) as source:
        icons[4] = trim(source.convert("RGBA"))
    gem = icons.pop()
    save(iconStrip(icons, MENU_CELL), "shop-icons.webp")
    gems = Image.new("RGBA", (GEM[0], 2 * GEM[1]))
    for i, state in enumerate((gem, emptySocket(gem))):
        state.thumbnail((GEM[0] - 4, GEM[1] - 4), Image.Resampling.LANCZOS)
        gems.paste(state, ((GEM[0] - state.width) // 2, i * GEM[1] + (GEM[1] - state.height) // 2))
    save(gems, "gems.webp")
    with Image.open(sys.argv[3]) as source:
        sheet = source.convert("RGB")
    side = sheet.width // 2
    for i, name in enumerate(SCENES):
        x = i % 2 * side
        y = i // 2 * side
        # The painted cells touch, so leave their shared edge out.
        scene = sheet.crop((x + 6, y + 6, x + side - 6, y + side - 6))
        path = ASSETS / name / "scene.webp"
        scene.resize((SCENE_SIZE, SCENE_SIZE), Image.Resampling.LANCZOS).save(path, quality=80, method=6)
        print(name, path.stat().st_size)


if __name__ == "__main__":
    main()
