"""Usage: python3 -I tools/sprites/slice_hud.py <parts-sheet.png>"""
from pathlib import Path
import sys

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, loadSheet

# Cut at the painted edges. Both sockets use the same window around the rim.
PARTS = {
    "bar": ((14, 42, 1522, 216), 108),
    "panel": ((75, 293, 370, 577), 176),
    "socket": ((438, 268, 762, 598), 104),
    "socket-selected": ((800, 268, 1124, 598), 104),
    "button": ((1173, 288, 1461, 581), 88),
    "gauge": ((26, 657, 1511, 765), 32),
    "warning": ((501, 831, 1036, 988), 56),
}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sheet = loadSheet(sys.argv[1])
    if sheet.size != (1536, 1024):
        sys.exit("Expected a 1536 x 1024 parts sheet.")
    output = ROOT / "assets/hud"
    output.mkdir(parents=True, exist_ok=True)
    for name, (box, height) in PARTS.items():
        part = sheet.crop(box)
        width = round(part.width * height / part.height)
        part = part.resize((width, height), Image.Resampling.LANCZOS)
        part.save(output / (name + ".webp"), quality=94, method=6)


if __name__ == "__main__":
    main()
