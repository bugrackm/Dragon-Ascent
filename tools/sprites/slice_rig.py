"""Usage: python3 -I tools/sprites/slice_rig.py <manifest>"""
from argparse import ArgumentParser
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, cleanFrame, loadSheet, packAtlas, scaleFrame, writeTables

# Rest silhouette centre and height in the painter's coordinates.
REST = {
    "meander": (412, 383, 609),
    "sailwing": (136, 270, 540),
    "thunderanvil": (405, 359, 563),
}
SHOULDERS = {"gear_left": [308, 253], "gear_right": [642, 253]}


def cropPart(path, pivot, scale):
    sheet: object
    bounds: tuple
    left: int
    top: int
    right: int
    bottom: int
    crop: object

    sheet = cleanFrame(loadSheet(path))
    bounds = sheet.getchannel("A").getbbox()
    if not bounds:
        raise ValueError("Empty part " + path.name)
    left, top, right, bottom = bounds
    # The smith turns about a point below his boots.
    bottom = max(bottom, pivot[1] + 1)
    crop = sheet.crop((left, top, right, bottom))
    return (scaleFrame(crop, scale), (left, top, crop.width, crop.height, sheet.width))


def frameData(part, box, crop):
    left: int
    top: int
    width: int
    height: int
    canvas: int
    px: int
    py: int
    axis: float
    x: int
    y: int
    w: int
    h: int

    left, top, width, height, canvas = crop
    px, py = part["pivot"]
    if "mirror_of" in part:
        axis = part.get("mirror_axis_x", canvas / 2)
        px = 2 * axis - px
    x, y, w, h = box
    # Use the exact two resize ratios. Mirroring happens after pivot placement.
    return ({
        "x": x, "y": y, "w": w, "h": h,
        "px": (px - left) * w / width, "py": (py - top) * h / height,
        "width": width, "height": height,
    })


def sliceRig(folder, name, rig):
    cx: int
    cy: int
    height: int
    scale: float
    frames: dict
    rows: list
    crops: dict
    variant: str
    row: list
    part: dict
    key: str
    path: Path
    boxes: dict
    parts: list
    data: dict
    source: str
    root: int

    cx, cy, height = REST[name]
    scale = 300 / height
    frames = {}
    rows = []
    crops = {}
    for variant in ("file", "rage"):
        row = []
        for part in rig["parts"]:
            if "file" not in part:
                continue
            key = part["name"] + "_" + variant
            frames[key], crops[key] = cropPart(folder / part[variant], part["pivot"], scale)
            row.append(key)
        rows.append(row)
    path = ROOT / "assets" / "boss" / ("rig-" + name + ".png")
    _, boxes = packAtlas(frames, rows, path)
    print(path.name, path.stat().st_size, "bytes")
    parts = []
    for part in rig["parts"]:
        data = {"name": part["name"], "parent": part.get("parent")}
        if part["name"] == rig["root"]:
            root = len(parts)
            data["attach"] = part["pivot"]
        else:
            data["attach"] = SHOULDERS.get(part["name"], part["attach"])
        if "atlas_frame" in part:
            data.update(frame=part["atlas_frame"], size=part["size"], spin=part["spin"])
        else:
            data["mirror"] = "mirror_of" in part
            source = part.get("mirror_of", part["name"])
            for variant in ("file", "rage"):
                key = source + "_" + variant
                data[variant] = frameData(part, boxes[key], crops[key])
        parts.append(data)
    return ({"root": root, "center": [cx, cy], "scale": scale, "parts": parts})


def main():
    parser: ArgumentParser
    path: Path
    manifest: dict
    lines: list
    name: str
    rig: dict
    part: dict
    key: str
    value: object

    parser = ArgumentParser()
    parser.add_argument("manifest", type=Path)
    path = parser.parse_args().manifest.expanduser()
    manifest = json.loads(path.read_text(encoding="utf-8"))
    lines = []
    for name in REST:
        rig = sliceRig(path.parent, name, manifest[name])
        lines.append("    %s: {" % name)
        lines.append("        root: %d, center: %s, scale: %s," % (rig["root"], rig["center"], rig["scale"]))
        lines.append("        parts: [")
        for part in rig["parts"]:
            lines.append("            {")
            for key, value in part.items():
                lines.append("                %s: %s," % (key, json.dumps(value)))
            lines.append("            },")
        lines.append("        ],")
        lines.append("    },")
    writeTables(ROOT / "src" / "boss-rig-frames.js", "slice_rig.py",
                ["// python3 -I tools/sprites/slice_rig.py <manifest>",
                 "// px, py are in frame pixels. Attach points and draw sizes are in source pixels."],
                [("BOSS_RIGS", lines)])


if __name__ == "__main__":
    main()
