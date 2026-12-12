"""Usage: python3 -I tools/sprites/slice_world.py <platforms.png> <coin-props.png> <enemies.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, scaleFrame, trimFrame, writeTables

# All three pieces share a vertical crop. Cut through the same part of the carving at each join.
# name, row bounds, left cut, repeat bounds, right cut
SLABS = [
    ("slate", 0, 205, 144, 480, 590, 1380),
    ("slate_brass", 205, 410, 173, 624, 739, 1359),
    ("sandstone", 410, 615, 172, 470, 582, 1384),
    ("crystal", 615, 816, 129, 806, 920, 1373),
    ("slate_tall", 816, 1024, 189, 677, 901, 1356),
]
PROPS = ["coin_front", "coin_turn", "coin_edge", "sparkle", "spring_up", "spring_down"]
ENEMY_SCALE = 0.60
ENEMY_DENSITY = 240 / 94


def scaledCrop(crop, scale, name, sources):
    sources[name] = crop.size
    return scaleFrame(crop, scale)


def slabFrames(sheet, frames, rows, sources):
    for name, y, bottom, left, start, end, right in SLABS:
        slab = cleanFrame(sheet.crop((0, y, sheet.width, bottom)), 45)
        x, top, last, low = slab.getbbox()
        parts = []
        for part, a, b in [("left", x, left), ("block", start, end), ("right", right, last)]:
            key = name + "_" + part
            frames[key] = scaledCrop(slab.crop((a, top, b, low)), 0.50, key, sources)
            parts.append(key)
        rows.append(parts)


def keyProp(cell, holes):
    # A connected mask protects white highlights enclosed by ink. The open coil also
    # encloses three islands of background between its turns.
    mask = Image.new("L", cell.size)
    pixels = []
    for r, g, b, alpha in cell.getdata():
        low = min(r, g, b)
        chroma = max(r, g, b) - low
        background = low > 148 and chroma < 45
        if alpha < 232 and low > 75 and chroma < 55:
            background = True
        pixels.append(0 if background else 255)
    mask.putdata(pixels)
    mask = ImageOps.expand(mask, 1, fill=0)
    for x, y in [(0, 0)] + holes:
        ImageDraw.floodfill(mask, (x, y), 128)
    mask = mask.crop((1, 1, cell.width + 1, cell.height + 1))
    mask = mask.point(lambda value: 0 if value == 128 else 255)
    cell.putalpha(mask.filter(ImageFilter.MinFilter(3)))
    return trimFrame(cell)


def propFrames(sheet, frames, rows, sources):
    width = sheet.width // 3
    height = sheet.height // 2
    for i, name in enumerate(PROPS):
        x = i % 3 * width
        y = i // 3 * height
        cell = sheet.crop((x, y, x + width, y + height))
        holes = []
        if name == "spring_up":
            holes = [(257, row - y + 1) for row in (708, 796, 884)]
        frames[name] = scaledCrop(keyProp(cell, holes), 0.15, name, sources)
    rows.append(PROPS)


def enemyFrames(sheet, frames, rows, anchors, sources):
    for kind in ("flyer", "bobber"):
        names = []
        for i in range(4):
            x = round(i * sheet.width / 4)
            right = round((i + 1) * sheet.width / 4)
            y = 0
            bottom = sheet.height // 2
            scale = ENEMY_SCALE
            if kind == "flyer":
                # Match the torso in cell coordinates before trimming the changing wings.
                offset = (0, 1, -4, 1)[i]
                x += offset
                right += offset
                anchor_x, anchor_y = (230, 225)
            else:
                y = bottom
                bottom = sheet.height
                scale = 0.55
                anchor_x, anchor_y = [(236, 627), (235, 618), (235, 627), (234, 627)][i]
                anchor_y -= y
            cell = cleanFrame(sheet.crop((x, y, right, bottom)))
            left, top, last, low = cell.getbbox()
            crop = cell.crop((left, top, last, low))
            name = "%s_%d" % (kind, i + 1)
            frame = scaledCrop(crop, scale, name, sources)
            frames[name] = frame
            anchors[name] = ((anchor_x - left) * frame.width / crop.width,
                             (anchor_y - top) * frame.height / crop.height, left, top)
            names.append(name)
        rows.append(names)


def brightness(rgb):
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]


def stripColors(atlas, box):
    x, y, w, h = box
    samples = []
    for row in range(y, y + h // 2):
        colors = []
        for col in range(x + 2, x + w - 2):
            pixel = atlas.getpixel((col, row))
            if pixel[3] > 230:
                colors.append(pixel[:3])
        if len(colors) >= w // 2:
            colors.sort(key=brightness)
            samples.append((row, colors[len(colors) // 2]))
    peak = max(samples, key=lambda s: brightness(s[1]))
    ink = min(samples[:samples.index(peak)], key=lambda s: brightness(s[1]))
    threshold = (brightness(ink[1]) + brightness(peak[1])) / 2
    for row, color in samples:
        if row > ink[0] and brightness(color) > threshold:
            return row, "#%02x%02x%02x" % ink[1], "#%02x%02x%02x" % peak[1]


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    frames = {}
    rows = []
    anchors = {}
    sources = {}
    slabFrames(loadSheet(sys.argv[1]), frames, rows, sources)
    propFrames(loadSheet(sys.argv[2]), frames, rows, sources)
    enemyFrames(loadSheet(sys.argv[3]), frames, rows, anchors, sources)
    atlas, boxes = packAtlas(frames, rows, ROOT / "assets/world/world.png")
    lines = []
    for name, box in boxes.items():
        fields = ", source_w: %d, source_h: %d" % sources[name]
        if name in anchors:
            fields += ", anchor_x: %.2f, anchor_y: %.2f, source_x: %d, source_y: %d" % anchors[name]
        lines.append(frameLine(name, box, fields))
    slabs = []
    pixels = atlas.convert("RGBA")
    for name, *_ in SLABS:
        top, ink, light = stripColors(pixels, boxes[name + "_block"])
        slabs.append("    %s: Object.freeze({" % name)
        for part in ("left", "block", "right"):
            slabs.append("        %s: WORLD_FRAMES.%s_%s," % (part, name, part))
        slabs.append("        top: %d, ink: '%s', light: '%s'," % (top, ink, light))
        slabs.append("    }),")
    header = ["// " + __doc__.removeprefix("Usage: "),
              "export const FLYER_DENSITY = %s;" % ENEMY_DENSITY]
    writeTables(ROOT / "src/world-frames.js", "slice_world.py", header,
                [("WORLD_FRAMES", lines), ("SLABS", slabs)])
    print("atlas %dx%d, %d frames" % (*atlas.size, len(frames)))


if __name__ == "__main__":
    main()
