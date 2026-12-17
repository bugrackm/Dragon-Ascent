"""Usage: python3 -I tools/sprites/make_hatch.py <source-folder> <species>"""
from pathlib import Path
import sys

from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / "assets" / "hatch"
HEIGHT = 720


def makeHatch(source, species):
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for pose in ("egg", "hatched"):
        name = species + "-" + pose
        with Image.open(source / (name + ".png")) as image:
            art = image.convert("RGBA")
        art = art.crop(art.getchannel("A").getbbox())
        width = round(art.width * HEIGHT / art.height)
        art = art.resize((width, HEIGHT), Image.Resampling.LANCZOS)
        path = OUTPUT / (name + ".webp")
        art.save(path, "WEBP", quality=88, method=6)
        print(path.name, art.size, path.stat().st_size)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    makeHatch(Path(sys.argv[1]).expanduser(), sys.argv[2])
