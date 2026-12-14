"""Usage: python3 -I tools/sprites/slice_world.py <platforms.png> <coin-props.png> <enemies.png>"""
from argparse import ArgumentParser, ArgumentTypeError
from math import ceil
from pathlib import Path
from statistics import median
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
REGIONS = ("clouds", "sunset", "storm", "night", "aurora", "space", "nebula")
REGION_ROWS = (("", "slate", 20), ("_brass", "slate_brass", 20),
               ("_cracked", "sandstone", 20), ("_tall", "slate_tall", 36))
REGION_RIMS = {
    "sunset_cracked": ("#1b1009", 0.72, True),
    "space": ("#bde8ff", 0.42, False),
    "nebula": ("#eee1ed", 0.42, False),
}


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


def regionBands(sheet):
    alpha = sheet.getchannel("A")
    bands = []
    start = None
    for y in range(sheet.height + 1):
        count = 0
        if y < sheet.height:
            count = sum(alpha.crop((0, y, sheet.width, y + 1)).histogram()[45:])
        if count >= sheet.width / 100:
            if start is None:
                start = y
        elif start is not None:
            if y - start >= sheet.height / 50:
                bands.append(trimFrame(cleanFrame(sheet.crop((0, start, sheet.width, y)), 45)))
            start = None
    return bands


def columnBounds(alpha):
    bounds = []
    for x in range(alpha.width):
        box = alpha.crop((x, 0, x + 1, alpha.height)).getbbox()
        bounds.append((box[1], box[3]) if box else (alpha.height, 0))
    return bounds


def capEdge(bounds, height, clamped):
    width = len(bounds)
    middle = bounds[width // 4:3 * width // 4]
    top = median([top for top, _ in middle])
    bottom = median([bottom for _, bottom in middle])
    tolerance = max(2, height / 25)
    stable = 0
    target = max(3, height // 10)
    for x in range(width // 5):
        first, last = bounds[x]
        if abs(first - top) <= tolerance and (not clamped or abs(last - bottom) <= tolerance):
            stable += 1
            if stable == target:
                return x - stable + 1
        else:
            stable = 0
    raise ValueError("could not find a flat platform body between the caps")


def seamDistance(first, second):
    return sum(abs(a - b) for a, b in zip(first, second))


def closestCap(columns, low, high, step, edge):
    return min(range(low, high + 1, step), key=lambda x: seamDistance(columns[x], edge))


def regionCuts(slab, suffix, draw_height, atlas_height):
    width, height = slab.size
    step = max(1, width // 250)
    bounds = columnBounds(slab.getchannel("A"))
    clamped = suffix == "_brass"
    left = capEdge(bounds, height, clamped)
    right = capEdge(bounds[::-1], height, clamped)
    cap_limit = round(height * 34 / draw_height)
    # Keep enough texels in a cap for pixel rounding to preserve its aspect ratio.
    cap_min = ceil(25 * height / atlas_height)
    if not suffix:
        # Spring coils share the normal slab and need a full landing spot at both ends.
        cap_min = max(cap_min, ceil(height * 15 / draw_height))
    left = max(left, cap_min)
    right = max(right, cap_min)
    if max(left, right) > cap_limit:
        raise ValueError("platform caps leave too little room for a repeat block")
    # Match the painted profiles at the joins once the alpha silhouette locates the caps.
    preview = slab.convert("RGBa").resize((width, 20), Image.Resampling.BOX)
    columns = [preview.crop((x, 0, x + 1, preview.height)).tobytes() for x in range(width)]
    best_score = float("inf")
    best = None
    for start in range(width // 4, width // 2 - width // 16, step):
        cap_left = closestCap(columns, left, cap_limit, step, columns[start])
        first_end = max(width // 2 + width // 16, start + width // 8)
        last_end = min(3 * width // 4, start + width // 3)
        for end in range(first_end, last_end, step):
            score = seamDistance(columns[start], columns[end - 1])
            score += seamDistance(columns[cap_left], columns[start])
            if score >= best_score:
                continue
            cap_right = closestCap(columns, width - cap_limit, width - right, step, columns[end - 1])
            score += seamDistance(columns[end - 1], columns[cap_right])
            if score < best_score:
                best_score = score
                best = (cap_left + 1, start, end, cap_right)
    if best is None:
        raise ValueError("could not match a repeat block to the caps")
    return best


def regionFrames(sheet, zone, valley, frames, rows, sources):
    bands = regionBands(sheet)
    if len(bands) != len(REGION_ROWS):
        raise ValueError("expected four platform rows, found %d" % len(bands))
    names = []
    for slab, (suffix, reference, draw_height) in zip(bands, REGION_ROWS):
        name = zone + suffix
        atlas_height = valley[reference + "_block"].height
        left, start, end, right = regionCuts(slab, suffix, draw_height, atlas_height)
        scale = atlas_height / slab.height
        parts = []
        for part, a, b in (("left", 0, left), ("block", start, end), ("right", right, slab.width)):
            key = name + "_" + part
            frames[key] = scaledCrop(slab.crop((a, 0, b, slab.height)), scale, key, sources)
            parts.append(key)
        if name in REGION_RIMS:
            tintRim(frames, parts, *REGION_RIMS[name])
        rows.append(parts)
        names.append(name)
    return names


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


def stripSamples(atlas, box):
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
    return samples


def stripColors(atlas, box):
    samples = stripSamples(atlas, box)
    peak = max(samples, key=lambda s: brightness(s[1]))
    ink = min(samples[:samples.index(peak)], key=lambda s: brightness(s[1]))
    threshold = (brightness(ink[1]) + brightness(peak[1])) / 2
    for row, color in samples:
        if row > ink[0] and brightness(color) > threshold:
            return row, "#%02x%02x%02x" % ink[1], "#%02x%02x%02x" % peak[1]


def edgeSamples(atlas, box):
    samples = stripSamples(atlas, box)
    first = samples[0][0]
    return [(row, color) for row, color in samples if row < first + max(3, box[3] // 5)]


def sampleBrightness(sample):
    return brightness(sample[1])


def tintRim(frames, parts, tint, mix, shadow):
    block = frames[parts[1]]
    samples = edgeSamples(block, (0, 0, block.width, block.height))
    if shadow:
        y, _ = min(samples, key=sampleBrightness)
    else:
        y, _ = max(samples, key=sampleBrightness)
    for name in parts:
        frame = frames[name]
        band = frame.crop((0, y, frame.width, y + 2))
        rim = Image.blend(band, Image.new("RGBA", band.size, tint), mix)
        rim.putalpha(band.getchannel("A"))
        frame.paste(rim, (0, y))


def regionStrip(atlas, box):
    edge = edgeSamples(atlas, box)
    _, ink = min(edge, key=sampleBrightness)
    _, light = max(edge, key=sampleBrightness)
    return edge[0][0] + 1, "#%02x%02x%02x" % ink, "#%02x%02x%02x" % light


def frameLines(boxes, sources, anchors, region=False):
    lines = []
    for name, box in boxes.items():
        fields = ", source_w: %d, source_h: %d" % sources[name]
        if name in anchors:
            fields += ", anchor_x: %.2f, anchor_y: %.2f, source_x: %d, source_y: %d" % anchors[name]
        if region:
            fields += ", region: true"
        lines.append(frameLine(name, box, fields))
    return lines


def slabLines(atlas, boxes, names, sample):
    slabs = []
    pixels = atlas.convert("RGBA")
    for name in names:
        top, ink, light = sample(pixels, boxes[name + "_block"])
        slabs.append("    %s: Object.freeze({" % name)
        for part in ("left", "block", "right"):
            slabs.append("        %s: WORLD_FRAMES.%s_%s," % (part, name, part))
        slabs.append("        top: %d, ink: '%s', light: '%s'," % (top, ink, light))
        slabs.append("    }),")
    return slabs


def regionInput(value):
    zone, separator, path = value.partition("=")
    if not separator or zone not in REGIONS or not path:
        raise ArgumentTypeError("expected ZONE=PATH for one of: " + ", ".join(REGIONS))
    return zone, path


def main():
    parser = ArgumentParser()
    parser.add_argument("platforms")
    parser.add_argument("props")
    parser.add_argument("enemies")
    parser.add_argument("--region", action="append", type=regionInput, default=[], metavar="ZONE=PATH")
    args = parser.parse_args()
    region_inputs = dict(args.region)
    if len(region_inputs) != len(args.region):
        parser.error("each region may be supplied once")
    frames = {}
    rows = []
    anchors = {}
    sources = {}
    slabFrames(loadSheet(args.platforms), frames, rows, sources)
    propFrames(loadSheet(args.props), frames, rows, sources)
    enemyFrames(loadSheet(args.enemies), frames, rows, anchors, sources)
    region_frames = {}
    region_rows = []
    region_sources = {}
    names = []
    for zone in REGIONS:
        if zone not in region_inputs:
            continue
        try:
            names.extend(regionFrames(loadSheet(region_inputs[zone]), zone, frames, region_frames,
                                      region_rows, region_sources))
        except (OSError, ValueError) as error:
            parser.error("%s: %s" % (zone, error))
    path = ROOT / "assets/world/world.png"
    atlas, boxes = packAtlas(frames, rows, path)
    lines = frameLines(boxes, sources, anchors)
    slabs = slabLines(atlas, boxes, [name for name, *_ in SLABS], stripColors)
    print("%s: %dx%d, %d frames, %d bytes" % (path.name, *atlas.size, len(frames), path.stat().st_size))
    if names:
        # A separate palette keeps the original atlas pixels and coordinates byte-identical.
        path = path.with_name("regions.png")
        atlas, boxes = packAtlas(region_frames, region_rows, path)
        lines.extend(frameLines(boxes, region_sources, {}, region=True))
        slabs.extend(slabLines(atlas, boxes, names, regionStrip))
        print("%s: %dx%d, %d frames, %d bytes" % (path.name, *atlas.size, len(region_frames), path.stat().st_size))
    header = ["// " + __doc__.removeprefix("Usage: "),
              "export const FLYER_DENSITY = %s;" % ENEMY_DENSITY]
    writeTables(ROOT / "src/world-frames.js", "slice_world.py", header,
                [("WORLD_FRAMES", lines), ("SLABS", slabs)])


if __name__ == "__main__":
    main()
