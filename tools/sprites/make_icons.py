"""Usage: python3 -I tools/sprites/make_icons.py <app-icon.png>

Writes the home-screen icons the web manifest and iOS use. The painted icon is full-bleed with the
dragon inside the central circle, so the same art also serves as the maskable icon.
"""
import sys
from pathlib import Path

from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / "assets" / "icon"
SIZES = (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180), ("favicon-32.png", 32))


def main():
    source = None
    name = ""
    size = 0
    icon = None

    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Image.open(sys.argv[1]).convert("RGB")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, size in SIZES:
        icon = source.resize((size, size), Image.LANCZOS)
        icon.save(OUTPUT / name, optimize=True)
        print(name, size, (OUTPUT / name).stat().st_size)


main()
