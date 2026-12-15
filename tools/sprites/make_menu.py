"""Usage: python3 -I tools/sprites/make_menu.py <source-folder>"""
from io import BytesIO
from pathlib import Path
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SIZE = (768, 1152)
LIMIT = 220_000


def encodeScene(path):
    image = None
    quality = 95
    buffer = None

    with Image.open(path) as source:
        image = source.convert("RGB").resize(SIZE, Image.Resampling.LANCZOS)
    while quality > 0:
        buffer = BytesIO()
        image.save(buffer, "WEBP", quality=quality, method=6)
        if buffer.tell() <= LIMIT:
            return (buffer.getvalue(), quality)
        quality -= 1
    sys.exit("could not fit scene under 220 KB")


def main():
    source = None
    output = ROOT / "assets" / "menu"
    name = None
    suffix = None
    data = None
    quality = None
    path = None

    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1]).expanduser()
    output.mkdir(parents=True, exist_ok=True)
    for name, suffix in [("light", "a"), ("dark", "b")]:
        data, quality = encodeScene(source / ("menu-concept-" + suffix + ".png"))
        path = output / (name + ".webp")
        path.write_bytes(data)
        print(path.name, len(data), "bytes, quality", quality)


if __name__ == "__main__":
    main()
