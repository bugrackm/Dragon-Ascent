"""Usage: python3 -I tools/sprites/slice_wardens.py <warden-scenes.png> <warden-icons.png>"""
from pathlib import Path
import sys

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_panel import SETTINGS_CELL, cutIcons, iconStrip, save

BOSS = Path(__file__).resolve().parents[2] / "assets/boss"
WARDENS = ("meander", "sailwing", "thunderanvil")
SCENE_SIZE = (760, 372)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    with Image.open(sys.argv[1]) as source:
        sheet = source.convert("RGB")
    band = sheet.height // len(WARDENS)
    for i, name in enumerate(WARDENS):
        # The painted bands touch, so leave their shared edge out.
        scene = sheet.crop((6, i * band + 6, sheet.width - 6, (i + 1) * band - 6))
        path = BOSS / f"scene-{name}.webp"
        scene.resize(SCENE_SIZE, Image.Resampling.LANCZOS).save(path, quality=80, method=6)
        print(path.name, path.stat().st_size)
    with Image.open(sys.argv[2]) as source:
        icons = cutIcons(source.convert("RGBA"))
    # The sixth icon, the speed emblem, belongs to the HUD.
    save(iconStrip(icons[:5], SETTINGS_CELL), "warden-icons.webp")


if __name__ == "__main__":
    main()
