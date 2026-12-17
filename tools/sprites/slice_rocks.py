"""Usage: python3 -I tools/sprites/slice_rocks.py <rock-sheet>"""
from argparse import ArgumentParser
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, frameLine, loadSheet, packAtlas, scaleFrame, writeTables
from slice_boss import sliceSheet

STONES = ("stone1", "stone2", "stone3")
CRACKS = ("cracks1", "cracks2", "cracks3")


def crackMask(frame):
    red: Image.Image
    blue: Image.Image
    mask: Image.Image
    light: Image.Image

    red = frame.getchannel("R")
    blue = frame.getchannel("B")
    mask = ImageChops.subtract(red, blue).point(lambda value: max(0, (value - 48) * 3))
    mask = mask.filter(ImageFilter.GaussianBlur(1.3))
    light = Image.new("RGBA", frame.size, "#ff7619")
    light.putalpha(mask)
    return (light)


def main():
    parser: ArgumentParser
    args: object
    frames: dict
    rows: list
    index: int
    name: str
    frame: Image.Image
    boxes: dict
    lines: list

    parser = ArgumentParser()
    parser.add_argument("sheet", type=Path)
    args = parser.parse_args()
    frames = sliceSheet(loadSheet(args.sheet), [STONES + ("debris",)])
    for index, name in enumerate(STONES):
        frame = frames[name]
        frames[name] = scaleFrame(frame, 96 / max(frame.size))
        frames[CRACKS[index]] = crackMask(frames[name])
    frames["debris"] = scaleFrame(frames["debris"], 72 / frames["debris"].width)
    rows = [STONES + ("debris",), CRACKS]
    _, boxes = packAtlas(frames, rows, ROOT / "assets" / "boss" / "rocks.png")
    lines = []
    for name in boxes:
        lines.append(frameLine(name, boxes[name]))
    writeTables(ROOT / "src" / "rock-frames.js", "slice_rocks.py",
                ["// python3 -I tools/sprites/slice_rocks.py <rock-sheet>"],
                [("ROCK_FRAMES", lines)])


if __name__ == "__main__":
    main()
