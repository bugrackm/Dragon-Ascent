"""Usage: python3 -I tools/fonts/slim_font.py <font.ttf> <new family name> <out.ttf>

Keeps the outlines of the letters the hints use, empties every other glyph and drops
the layout tables. The new name honours the source font's reserved font name (OFL).
"""
from pathlib import Path
import struct
import sys

LETTERS = "".join(chr(code) for code in range(32, 127)) + "ÇçĞğİıÖöŞşÜüÂâÎîÛû·•–—‘’“”…←↑→↓"
KEPT = ("OS/2", "cvt ", "fpgm", "gasp", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "post", "prep")


def readTables(data):
    tables = {}
    for i in range(struct.unpack(">H", data[4:6])[0]):
        tag, _, start, size = struct.unpack(">4sLLL", data[12 + i * 16:28 + i * 16])
        tables[tag.decode()] = data[start:start + size]
    return (tables)


def readMap(cmap):
    """Format 4 covers every letter needed here."""
    for i in range(struct.unpack(">H", cmap[2:4])[0]):
        start = struct.unpack(">L", cmap[8 + i * 8:12 + i * 8])[0]
        if struct.unpack(">H", cmap[start:start + 2])[0] == 4:
            break
    else:
        sys.exit("No format 4 character map.")
    table = cmap[start:]
    half = struct.unpack(">H", table[6:8])[0]
    count = half // 2
    ends = struct.unpack(">%dH" % count, table[14:14 + half])
    starts = struct.unpack(">%dH" % count, table[16 + half:16 + half * 2])
    deltas = struct.unpack(">%dH" % count, table[16 + half * 2:16 + half * 3])
    offsets = struct.unpack(">%dH" % count, table[16 + half * 3:16 + half * 4])
    found = {}
    for letter in LETTERS:
        code = ord(letter)
        for i in range(count):
            if starts[i] <= code <= ends[i]:
                glyph = code
                if offsets[i]:
                    at = 16 + half * 3 + i * 2 + offsets[i] + (code - starts[i]) * 2
                    glyph = struct.unpack(">H", table[at:at + 2])[0]
                found[code] = (glyph + deltas[i]) % 65536
                break
        if not found.get(code):
            print("missing", repr(letter))
            found.pop(code, None)
    return (found)


def parts(glyph):
    """Accented letters are built from other glyphs."""
    if len(glyph) < 10 or struct.unpack(">h", glyph[:2])[0] >= 0:
        return ([])
    found = []
    at = 10
    more = True
    while more:
        flags, index = struct.unpack(">HH", glyph[at:at + 4])
        found.append(index)
        at += 4 + (4 if flags & 1 else 2)
        at += 2 if flags & 8 else 4 if flags & 64 else 8 if flags & 128 else 0
        more = flags & 32
    return (found)


def slimOutlines(tables, wanted):
    count = struct.unpack(">H", tables["maxp"][4:6])[0]
    if struct.unpack(">h", tables["head"][50:52])[0]:
        places = struct.unpack(">%dL" % (count + 1), tables["loca"])
    else:
        places = [place * 2 for place in struct.unpack(">%dH" % (count + 1), tables["loca"])]
    keep = {0, *wanted}
    queue = list(keep)
    while queue:
        index = queue.pop()
        for part in parts(tables["glyf"][places[index]:places[index + 1]]):
            if part not in keep:
                keep.add(part)
                queue.append(part)
    outlines = b""
    spots = []
    for i in range(count):
        spots.append(len(outlines))
        if i in keep:
            outlines += tables["glyf"][places[i]:places[i + 1]]
            outlines += b"\0" * (-len(outlines) % 4)
    spots.append(len(outlines))
    tables["glyf"] = outlines
    tables["loca"] = struct.pack(">%dL" % len(spots), *spots)
    tables["head"] = tables["head"][:50] + struct.pack(">h", 1) + tables["head"][52:]
    return (len(keep))


def buildMap(found):
    codes = sorted(found)
    groups = b"".join(struct.pack(">LLL", code, code, found[code]) for code in codes)
    body = struct.pack(">HHLLL", 12, 0, 16 + len(groups), 0, len(codes)) + groups
    return (struct.pack(">HHHHL", 0, 1, 3, 10, 12) + body)


def buildNames(family, licence):
    records = b""
    text = b""
    entries = {0: licence, 1: family, 2: "Bold", 4: family, 6: family.replace(" ", ""), 13: "SIL Open Font License 1.1"}
    for index, value in entries.items():
        value = value.encode("utf-16-be")
        records += struct.pack(">HHHHHH", 3, 1, 1033, index, len(value), len(text))
        text += value
    return (struct.pack(">HHH", 0, len(entries), 6 + len(records)) + records + text)


def checksum(data):
    data += b"\0" * (-len(data) % 4)
    return (sum(struct.unpack(">%dL" % (len(data) // 4), data)) % 2 ** 32)


def writeFont(tables, path):
    names = sorted(tables)
    power = 1
    while power * 2 <= len(names):
        power *= 2
    head = struct.pack(">LHHHH", 0x00010000, len(names), power * 16, power.bit_length() - 1, len(names) * 16 - power * 16)
    at = 12 + len(names) * 16
    body = b""
    for name in names:
        data = tables[name]
        head += struct.pack(">4sLLL", name.encode(), checksum(data), at + len(body), len(data))
        body += data + b"\0" * (-len(data) % 4)
    path.write_bytes(head + body)


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    source = readTables(Path(sys.argv[1]).read_bytes())
    found = readMap(source["cmap"])
    tables = {name: source[name] for name in KEPT if name in source}
    # Version 3 has no glyph names, which would list every glyph of the source.
    tables["post"] = struct.pack(">L", 0x00030000) + tables["post"][4:32]
    tables["head"] = tables["head"][:8] + b"\0" * 4 + tables["head"][12:]
    kept = slimOutlines(tables, found.values())
    tables["cmap"] = buildMap(found)
    tables["name"] = buildNames(sys.argv[2], "Copyright (c) 2010-2013 by tyPoland Lukasz Dziedzic. Reduced and renamed.")
    out = Path(sys.argv[3])
    writeFont(tables, out)
    print("%d glyphs, %d bytes" % (kept, out.stat().st_size))


if __name__ == "__main__":
    main()
