"""Slice dragon pose sheets into one sprite atlas and a frame table.

Usage:
  python3 -I tools/sprites/slice_dragon.py <skin> <sheet.png>:<cols>x<rows>:<name,name,...> [more sheets]

The first sheet must start with the standing pose "stand"; it sets the scale and the anchors.
A name written as "=pose" in a later sheet is a calibration copy of a pose from an earlier sheet:
it is used to match that sheet's scale and is not exported; "=pose*1.17" also applies a correction
factor when the copy is not drawn exactly alike (check head sizes by eye). A name "-" skips a grid cell.
Writes assets/dragon/<skin>.png and src/dragon-frames-<skin>.js.
"""
import os
import sys
from collections import deque

from PIL import Image

STEP = 4            # mask downsampling for component search
SCALE = 0.45        # atlas pixels per first-sheet pixel (about 1.3x oversampled at 3x DPR in play)
PAD = 2             # transparent border around each frame in the atlas
FOOT_BAND = 0.12    # bottom share of the standing pose used to find the feet
FLIGHT_PREFIXES = ("flap", "soar")


def components(alpha):
    width, height = alpha.size
    small_w = width // STEP
    small_h = height // STEP
    pixels = alpha.load()
    mask = [[False] * small_w for _ in range(small_h)]
    for y in range(small_h):
        for x in range(small_w):
            found = False
            for dy in range(STEP):
                for dx in range(STEP):
                    if pixels[x * STEP + dx, y * STEP + dy] > 40:
                        found = True
            mask[y][x] = found
    seen = [[False] * small_w for _ in range(small_h)]
    groups = []
    for y in range(small_h):
        for x in range(small_w):
            if not mask[y][x] or seen[y][x]:
                continue
            queue = deque([(x, y)])
            seen[y][x] = True
            box = [x, y, x, y]
            count = 0
            while queue:
                cx, cy = queue.popleft()
                count += 1
                box = [min(box[0], cx), min(box[1], cy), max(box[2], cx), max(box[3], cy)]
                for nx in range(cx - 2, cx + 3):
                    for ny in range(cy - 2, cy + 3):
                        if 0 <= nx < small_w and 0 <= ny < small_h and mask[ny][nx] and not seen[ny][nx]:
                            seen[ny][nx] = True
                            queue.append((nx, ny))
            groups.append((count, [v * STEP for v in box]))
    return groups


def poseCrops(sheet, cols, rows):
    width, height = sheet.size
    cells = [None] * (cols * rows)
    for count, box in components(sheet.getchannel("A")):
        if count < 40:
            continue
        centre_x = (box[0] + box[2]) / 2
        centre_y = (box[1] + box[3]) / 2
        index = min(rows - 1, int(centre_y / (height / rows))) * cols + min(cols - 1, int(centre_x / (width / cols)))
        if cells[index] is None:
            cells[index] = list(box)
        else:
            cells[index] = [min(cells[index][0], box[0]), min(cells[index][1], box[1]),
                            max(cells[index][2], box[2]), max(cells[index][3], box[3])]
    crops = []
    for box in cells:
        if box is None:
            crops.append(None)
            continue
        crop = sheet.crop((box[0], box[1], box[2] + STEP, box[3] + STEP))
        crops.append(crop.crop(crop.getbbox()))
    return crops


def cleanFrame(frame):
    alpha = frame.getchannel("A").point(lambda a: 0 if a < 24 else (255 if a > 232 else a))
    frame.putalpha(alpha)
    return frame


def footBand(frame):
    width, height = frame.size
    alpha = frame.load()
    top = int(height * (1 - FOOT_BAND))
    left = width
    right = 0
    total = 0
    weight = 0
    for y in range(top, height):
        for x in range(width):
            if alpha[x, y][3] > 128:
                left = min(left, x)
                right = max(right, x)
                total += x
                weight += 1
    return (total / weight, left, right)


def snout(frame):
    width, height = frame.size
    alpha = frame.load()
    right = 0
    row = 0
    for y in range(int(height * 0.6)):
        for x in range(width - 1, right, -1):
            if alpha[x, y][3] > 128:
                right = x
                row = y
                break
    return (right, row)


def parseSheet(spec):
    path, grid, names = spec.rsplit(":", 2)
    cols, rows = grid.split("x")
    return (path, int(cols), int(rows), names.split(","))


def main():
    skin = sys.argv[1]
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    named = {}
    order = []
    source_width = {}
    for sheet_index, spec in enumerate(sys.argv[2:]):
        path, cols, rows, names = parseSheet(spec)
        sheet = Image.open(os.path.expanduser(path)).convert("RGBA")
        crops = poseCrops(sheet, cols, rows)
        scale = SCALE
        for index, name in enumerate(names):
            if name.startswith("="):
                # Same pose drawn again on this sheet: its width ratio gives this sheet's scale.
                pose_name = name[1:]
                factor = 1.0
                if "*" in pose_name:
                    pose_name, factor_text = pose_name.split("*")
                    factor = float(factor_text)
                scale = SCALE * factor * source_width[pose_name] / crops[index].width
        for index, name in enumerate(names):
            if name == "-" or name.startswith("="):
                continue
            if crops[index] is None:
                sys.exit("sheet %d: pose %s not found" % (sheet_index + 1, name))
            source_width[name] = crops[index].width * scale / SCALE
            size = (max(1, round(crops[index].width * scale)), max(1, round(crops[index].height * scale)))
            named[name] = cleanFrame(crops[index].resize(size, Image.LANCZOS))
            order.append(name)
    stand = named["stand"]
    stand_centre, stand_left, stand_right = footBand(stand)
    # The head stays put when poses switch: frames are anchored at a fixed distance behind the snout,
    # taken from the standing pose where the leg centre is known.
    snout_to_centre = snout(stand)[0] - stand_centre
    # Flight frames have wings below the feet, so their feet line comes from the snout like the rising pose.
    rise = named["rise_open"]
    snout_to_feet = rise.height - snout(rise)[1]
    atlas_w = 0
    atlas_h = 0
    for name in order:
        atlas_w += named[name].width + 2 * PAD
        atlas_h = max(atlas_h, named[name].height + 2 * PAD)
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    lines = []
    x = 0
    for name in order:
        frame = named[name]
        nose_x, nose_y = snout(frame)
        foot_y = frame.height
        if name.startswith(FLIGHT_PREFIXES):
            foot_y = nose_y + snout_to_feet
        atlas.paste(frame, (x + PAD, PAD))
        lines.append("    %s: Object.freeze({ x: %d, y: %d, w: %d, h: %d, anchor_x: %.1f, foot_y: %.1f }),"
                     % (name, x + PAD, PAD, frame.width, frame.height, nose_x - snout_to_centre, foot_y))
        x += frame.width + 2 * PAD
    os.makedirs(os.path.join(root, "assets", "dragon"), exist_ok=True)
    # Cel-shaded art survives a 256-colour palette; it keeps the download small for phones.
    atlas = atlas.quantize(256, method=Image.Quantize.FASTOCTREE)
    atlas.save(os.path.join(root, "assets", "dragon", skin + ".png"), optimize=True)
    with open(os.path.join(root, "src", "dragon-frames-%s.js" % skin), "w", encoding="utf-8") as out:
        out.write("// Generated by tools/sprites/slice_dragon.py; do not edit by hand.\n")
        out.write("// Frame boxes in atlas pixels. anchor_x maps to the hitbox centre, foot_y (from the frame top)\n")
        out.write("// to the feet line. foot_span is the standing pose's front-to-hind foot width (= hitbox width).\n")
        out.write("export const DRAGON_FOOT_SPAN_%s = %d;\n" % (skin.upper(), stand_right - stand_left))
        out.write("export const DRAGON_FRAMES_%s = Object.freeze({\n" % skin.upper())
        out.write("\n".join(lines) + "\n});\n")
    print("atlas %dx%d, %d frames" % (atlas_w, atlas_h, len(order)))


main()
