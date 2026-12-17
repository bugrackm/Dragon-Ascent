"""Usage: python3 -I tools/sprites/slice_boss.py <boss-folder>"""
from argparse import ArgumentParser
from pathlib import Path
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, cleanFrame, frameLine, loadSheet, packAtlas, scaleFrame, writeTables

WARDENS = ("meander", "sailwing", "thunderanvil")
POSES = ("idle", "attack", "rage")
PROJECTILES = (
    ("fist", "rock", "ember"),
    ("shard", "chain", "gear"),
    ("bolt", "lightning", "fireball"),
)
# The Meander fist is drawn with the rig arm; its painted cell is sliced but not packed.
UNPACKED_PROJECTILES = ("fist",)
WARDEN_HEIGHT = 300
PROJECTILE_HEIGHT = 72
FIREBALL_HEIGHT = 56
OUTLINE = 2


def gridCuts(alpha, count):
    cuts: list
    search_radius: int
    index: int
    nominal: int
    best_cut: int
    best_score: tuple | None
    cut: int
    strip: Image.Image
    score: tuple

    # Painted silhouettes can cross the nominal grid even when the cells are equal.
    cuts = [0]
    search_radius = alpha.width // (4 * count)
    for index in range(1, count):
        nominal = round(index * alpha.width / count)
        best_cut = nominal
        best_score = None
        for cut in range(max(1, nominal - search_radius), min(alpha.width, nominal + search_radius + 1)):
            strip = alpha.crop((cut - 1, 0, cut + 1, alpha.height))
            score = (2 * alpha.height - strip.histogram()[0], abs(cut - nominal))
            if best_score is None or score < best_score:
                best_score = score
                best_cut = cut
        cuts.append(best_cut)
    cuts.append(alpha.width)
    return (cuts)


def sliceSheet(sheet, rows):
    frames: dict
    alpha: Image.Image
    x_cuts: list
    y_cuts: list
    row_index: int
    row: tuple | list
    col_index: int
    name: str
    cell: Image.Image
    bounds: tuple | None

    frames = {}
    alpha = cleanFrame(sheet).getchannel("A")
    x_cuts = gridCuts(alpha, len(rows[0]))
    y_cuts = gridCuts(alpha.transpose(Image.Transpose.TRANSPOSE), len(rows))

    for row_index, row in enumerate(rows):
        for col_index, name in enumerate(row):
            cell = sheet.crop((x_cuts[col_index], y_cuts[row_index], x_cuts[col_index + 1], y_cuts[row_index + 1]))
            bounds = cell.getchannel("A").getbbox()
            if bounds is None:
                raise ValueError("empty sprite cell: " + name)
            frames[name] = cell.crop(bounds)
    return (frames)


def bodyBounds(frame):
    mask: Image.Image
    seed: tuple
    bounds: tuple | None

    mask = frame.getchannel("A").point(lambda alpha: 255 if alpha > 90 else 0)
    seed = (frame.width // 2, frame.height // 2)
    bounds = None

    # Meander's torso is connected at the center while the fists float apart.
    if mask.getpixel(seed):
        ImageDraw.floodfill(mask, seed, 128)
        bounds = mask.point(lambda alpha: 255 if alpha == 128 else 0).getbbox()
    return (bounds)


def wardenFrames(folder):
    frames: dict
    rows: list
    bodies: dict
    row: list
    crops: dict
    scale: float
    warden: str
    pose: str
    name: str

    frames = {}
    rows = []
    bodies = {}
    for warden in WARDENS:
        row = []
        for pose in POSES:
            row.append(warden + "_" + pose)
        crops = sliceSheet(loadSheet(folder / ("warden-" + warden + ".png")), [row])
        scale = (WARDEN_HEIGHT - 2 * OUTLINE) / crops[row[0]].height
        for name in row:
            frames[name] = scaleFrame(crops[name], scale)
            if warden == "meander":
                bodies[name] = bodyBounds(frames[name])
        rows.append(row)
    return (frames, rows, bodies)


def projectileFrames(folder):
    frames: dict
    height: int
    name: str
    frame: Image.Image

    frames = sliceSheet(loadSheet(folder / "boss-projectiles.png"), PROJECTILES)
    for name in UNPACKED_PROJECTILES:
        del frames[name]
    for name, frame in frames.items():
        height = PROJECTILE_HEIGHT
        if name == "fireball":
            height = FIREBALL_HEIGHT
        frames[name] = scaleFrame(frame, height / frame.height)
    return (frames)


def packedRows(rows):
    packed: list
    row: tuple
    kept: list
    name: str

    packed = []
    for row in rows:
        kept = []
        for name in row:
            if name not in UNPACKED_PROJECTILES:
                kept.append(name)
        packed.append(tuple(kept))
    return (packed)


def wardenLines(boxes, bodies):
    lines: list
    name: str
    box: tuple
    bounds: tuple | None
    hurt_box: tuple
    left: int
    top: int
    right: int
    bottom: int

    lines = []
    for name, box in boxes.items():
        bounds = bodies.get(name)
        hurt_box = (0, 0, box[2], box[3])
        if bounds is not None:
            left, top, right, bottom = bounds
            hurt_box = (left + OUTLINE, top + OUTLINE, right - left, bottom - top)
        lines.append(frameLine(name, box, ", hurt_box: Object.freeze({ x: %d, y: %d, w: %d, h: %d })" % hurt_box))
    return (lines)


def projectileLines(boxes):
    lines: list
    name: str
    box: tuple

    lines = []

    for name, box in boxes.items():
        lines.append(frameLine(name, box))
    return (lines)


def main():
    parser: ArgumentParser
    args: object
    folder: Path
    atlases: Path
    wardens: dict
    rows: list
    bodies: dict
    projectiles: dict
    warden_boxes: dict
    projectile_boxes: dict

    parser = ArgumentParser()
    atlases = ROOT / "assets" / "boss"
    parser.add_argument("boss_folder", type=Path)
    args = parser.parse_args()
    folder = args.boss_folder.expanduser()
    wardens, rows, bodies = wardenFrames(folder)
    projectiles = projectileFrames(folder)
    _, warden_boxes = packAtlas(wardens, rows, atlases / "wardens.png", outline=OUTLINE)
    _, projectile_boxes = packAtlas(projectiles, packedRows(PROJECTILES), atlases / "projectiles.png")
    writeTables(
        ROOT / "src" / "boss-frames.js", "slice_boss.py",
        ["// python3 -I tools/sprites/slice_boss.py <boss-folder>",
         "// Hurt boxes use coordinates relative to their frame."],
        [("WARDEN_FRAMES", wardenLines(warden_boxes, bodies)),
         ("PROJECTILE_FRAMES", projectileLines(projectile_boxes))],
    )


if __name__ == "__main__":
    main()
