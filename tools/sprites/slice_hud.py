"""Usage: python3 -I tools/sprites/slice_hud.py <parts-sheet.png>
   or: python3 -I tools/sprites/slice_hud.py <hud-gauge.png> <hud-buttons.png> <warden-icons.png>"""
from pathlib import Path
import sys

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import cleanFrame, loadSheet
from slice_panel import OUTPUT, cutIcons, iconStrip, save, trim

# Cut at the painted edges. Both sockets use the same window around the rim.
PARTS = {
    "bar": ((14, 42, 1522, 216), 108),
    "socket": ((438, 268, 762, 598), 104),
    "socket-selected": ((800, 268, 1124, 598), 104),
    "warning": ((501, 831, 1036, 988), 56),
}


def sliceParts(sheet):
    if sheet.size != (1536, 1024):
        sys.exit("Expected a 1536 x 1024 parts sheet.")
    for name, (box, height) in PARTS.items():
        part = sheet.crop(box)
        width = round(part.width * height / part.height)
        part = part.resize((width, height), Image.Resampling.LANCZOS)
        part.save(OUTPUT / (name + ".webp"), quality=94, method=6)


def sliceControls(gauge, buttons, wardens):
    tube = trim(cleanFrame(gauge))
    tube.thumbnail((tube.width, 78), Image.Resampling.LANCZOS)
    save(tube, "speed-tube.webp")
    controls = cutIcons(cleanFrame(buttons))
    save(iconStrip(controls[:3], (126, 126)), "buttons.webp")
    emblem = cutIcons(cleanFrame(wardens))[5]
    emblem.thumbnail((102, 102), Image.Resampling.LANCZOS)
    save(emblem, "speed-emblem.webp")


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) == 2:
        sliceParts(loadSheet(sys.argv[1]))
    elif len(sys.argv) == 4:
        sliceControls(loadSheet(sys.argv[1]), loadSheet(sys.argv[2]), loadSheet(sys.argv[3]))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
