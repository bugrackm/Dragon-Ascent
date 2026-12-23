"""Usage: python3 -I tools/sprites/slice_kor.py <kor-tongues.png> <kor-bed.png>"""
from pathlib import Path
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import ROOT, frameLine, loadSheet, packAtlas, writeTables

TONGUE_HEIGHT = 190
BED_WIDTH = 830
BED_HEIGHT = 210
SEAM = 150
DEEP_SCALE = 0.75
EMBER = "#d24a12"
# One empty spot per cell edge, so haze trapped between neighbours is reached as well.
CORNERS = [(x, y) for x in (0, 511, 1023, 1535) for y in (0, 511, 1023)]
OUTPUT = ROOT / "assets" / "fire" / "kor.webp"


def liftHaze(sheet, seeds, strand, solid_from):
    """Both sheets carry a pale haze around the paint. Grey is haze, colour is fire: unmix the white."""
    page = Image.new("RGBA", sheet.size, "white")
    page.alpha_composite(sheet)
    red, green, blue, _ = page.split()
    low = ImageChops.darker(ImageChops.darker(red, green), blue)
    high = ImageChops.lighter(ImageChops.lighter(red, green), blue)
    colour = ImageChops.subtract(high, low)
    alpha = colour.point(lambda value: min(255, round(max(0, value - 14) * 1.75)))
    # Pale or dark paint inside the fire is walled in by saturated strands; only haze touches the outside.
    wall = colour.point(lambda value: 255 if value > strand else 0).filter(ImageFilter.MaxFilter(3))
    ImageDraw.Draw(wall).rectangle((0, solid_from, sheet.width, sheet.height), fill=255)
    for seed in seeds:
        ImageDraw.floodfill(wall, seed, 128)
    body = wall.point(lambda value: 0 if value == 128 else 255)
    body = body.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.6))
    # Milk trapped between the strands turns into plain ember; yellowish white is real heat and stays.
    heat = ImageChops.subtract(green, blue).point(lambda value: min(255, max(0, (value - 7) * 9)))
    dark = high.point(lambda value: min(255, max(0, (165 - value) * 5)))
    paint = ImageChops.lighter(ImageChops.lighter(alpha, heat), dark).filter(ImageFilter.GaussianBlur(0.7))
    ember = Image.new("RGBA", sheet.size, EMBER)
    page = Image.composite(page, ember, ImageChops.lighter(paint, ImageChops.invert(body)))
    alpha = ImageChops.lighter(alpha, body)
    source = page.load()
    cover = alpha.load()
    lifted = Image.new("RGBA", sheet.size)
    target = lifted.load()
    for y in range(sheet.height):
        for x in range(sheet.width):
            a = cover[x, y]
            if a > 8:
                paint = [max(0, min(255, round(255 - (255 - source[x, y][i]) * 255 / a))) for i in range(3)]
                target[x, y] = (*paint, a)
    return (lifted)


def fadeFoot(tongue):
    """The foot sinks into the bed instead of ending on a line."""
    ramp = Image.new("L", tongue.size, 255)
    draw = ImageDraw.Draw(ramp)
    foot = round(tongue.height * 0.16)
    for i in range(foot):
        draw.line((0, tongue.height - 1 - i, tongue.width, tongue.height - 1 - i), fill=round(255 * i / foot))
    tongue.putalpha(ImageChops.multiply(tongue.getchannel("A"), ramp))
    return (tongue)


def cutTongues(sheet):
    width = sheet.width // 3
    height = sheet.height // 2
    frames = {}
    for index in range(6):
        x = index % 3 * width
        y = index // 3 * height
        cell = sheet.crop((x, y, x + width, y + height))
        solid = cell.getchannel("A").point(lambda value: 255 if value > 40 else 0)
        cell = cell.crop(solid.getbbox())
        scale = TONGUE_HEIGHT / 330
        cell = cell.resize((round(cell.width * scale * 0.72), round(cell.height * scale * 0.72)), Image.Resampling.LANCZOS)
        frames[f"tongue_{index}"] = fadeFoot(cell)
    return (frames)


def deepTongue(tongue):
    """A cooler, smaller copy for the row behind."""
    red, green, blue, alpha = tongue.split()
    deep = Image.merge("RGBA", (red.point(lambda value: value * 86 // 100), green.point(lambda value: value * 58 // 100),
                                blue.point(lambda value: value * 50 // 100), alpha))
    return (deep.resize((round(deep.width * DEEP_SCALE), round(deep.height * DEEP_SCALE)), Image.Resampling.LANCZOS))


def tileBed(sheet):
    """Fold the right end over the left one so the strip repeats without a seam."""
    crest = sheet.getchannel("A").point(lambda value: 255 if value > 60 else 0).getbbox()[1]
    # Premultiplied, or the empty pixels' black bleeds into the fold.
    sheet = sheet.crop((0, crest, sheet.width, sheet.height)).convert("RGBa")
    width = sheet.width - SEAM
    tile = sheet.crop((0, 0, width, sheet.height))
    tail = sheet.crop((width, 0, sheet.width, sheet.height))
    ramp = Image.linear_gradient("L").rotate(90).resize((SEAM, sheet.height))
    tile.paste(Image.composite(tile.crop((0, 0, SEAM, sheet.height)), tail, ramp), (0, 0))
    return (tile.resize((BED_WIDTH, BED_HEIGHT), Image.Resampling.LANCZOS).convert("RGBA"))


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    frames = cutTongues(liftHaze(loadSheet(sys.argv[1]), CORNERS, 70, 1024))
    for index in range(6):
        frames[f"deep_{index}"] = deepTongue(frames[f"tongue_{index}"])
    frames["bed"] = tileBed(liftHaze(loadSheet(sys.argv[2]), [(0, 0)], 165, 440))
    rows = [[f"{layer}_{index}" for index in range(6)] for layer in ("tongue", "deep")] + [["bed"]]
    atlas, boxes = packAtlas(frames, rows, OUTPUT)
    lines = [frameLine(name, boxes[name]) for row in rows for name in row]
    header = ["// " + __doc__.removeprefix("Usage: ")]
    writeTables(ROOT / "src" / "kor-frames.js", "slice_kor.py", header, [("KOR_FRAMES", lines)])
    print("atlas %dx%d, %d bytes" % (*atlas.size, OUTPUT.stat().st_size))


if __name__ == "__main__":
    main()
