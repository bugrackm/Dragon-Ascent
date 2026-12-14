"""Usage: python3 -I tools/sprites/make_intro.py <source-folder>"""
from io import BytesIO
from pathlib import Path
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SIZE = (768, 1152)
LIMIT = 600 * 1024
NAMES = ["valley", "ember", "egg", "hatch", "stair"]


def encodeScenes(source):
    scenes = []
    name = None
    image = None
    output = None
    quality = 95
    total = 0

    for name in NAMES:
        image = Image.open(source / ("intro-" + str(NAMES.index(name) + 1) + "-" + name + ".png"))
        image = image.convert("RGB").resize(SIZE, Image.Resampling.LANCZOS)
        scenes.append(image)

    while quality >= 1:
        output = []
        total = 0
        for image in scenes:
            buffer = BytesIO()
            image.save(buffer, "WEBP", quality=quality, method=6)
            output.append(buffer.getvalue())
            total += len(output[-1])
        if total <= LIMIT:
            return (quality, output)
        quality -= 1
    sys.exit("could not fit intro scenes under 600 KB")


def main():
    source = None
    output_dir = None
    quality = None
    files = None
    index = 0
    path = None

    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1]).expanduser()
    output_dir = ROOT / "assets" / "intro"
    quality, files = encodeScenes(source)
    output_dir.mkdir(parents=True, exist_ok=True)
    for index, name in enumerate(NAMES):
        path = output_dir / ("scene-" + str(index + 1) + ".webp")
        path.write_bytes(files[index])
        print(path.name, len(files[index]))
    print("quality", quality, "total", sum(len(data) for data in files))


if __name__ == "__main__":
    main()
