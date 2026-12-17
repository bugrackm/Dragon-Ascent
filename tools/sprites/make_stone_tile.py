"""Usage: python3 -I tools/sprites/make_stone_tile.py <stone-tile.png>"""
from pathlib import Path
import sys

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, loadSheet


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = loadSheet(sys.argv[1])
    if source.width != source.height:
        sys.exit("Expected a square stone tile.")
    # CSS repeats this at 128px, so each texel maps to one device pixel at DPR 3.
    tile = source.convert("RGB").resize((384, 384), Image.Resampling.LANCZOS)
    tile.save(ROOT / "assets/hud/stone-tile.webp", quality=88, method=6)


if __name__ == "__main__":
    main()
