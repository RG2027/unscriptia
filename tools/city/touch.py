"""Small corrections to the files that are built, without building the map again. The version folder keeps its name. Run it after build.py, too: every step may run twice."""
import gzip
import json
import math
import re
import struct
from pathlib import Path

import keep
import tidy

ROOT = Path(__file__).parents[2] / "web/public/city"
LOUD = re.compile(r"near me|\bbest\b.*\b(in|near)\b", re.I)
# Where the way to the street goes on from the foot of a footbridge, in the frame of the station: Sandhurst Road (Harbour) stands on a viaduct between two railways, and its eastern stairs come down in the yard.
WALK = {"sandhursth": [111.98, 5.25]}

# Courts of the city's own list (https://cmmmumbai.dcourts.gov.in/about-department/history) that the free maps leave out or hang in the air. The addresses are public; which house it is, is known for Vile Parle.
# For the other three it is the likeliest house at that address: the municipal school at Shindewadi, and the railway compounds of the two termini. name, x, z, and how far the house may be.
COURTS = [("Metropolitan Magistrate Court, Vile Parle", -25009, -1621, 40), ("Shindewadi Magistrate Court", -15571, -1735, 30), ("CSMT Railway Court", -7802, -1144, 30), ("Mumbai Central Railway Court", -11000, 700, 140)]
# There is one High Court in Mumbai, in Fort. Three more stood on the map by mistake; and the board of Vile Parle hung in a yard.
WRONG = [("Bombay High Court", -32843, -3458, 40), ("Bombay High Court", -7534, -1165, 40), ("Bombay high court churchgate", -14874, -940, 40), ("Metropolitan Magistrate Court", -24985, -1614, 6)]


def edit(path, change):
    d = json.loads(gzip.decompress(path.read_bytes())); n = change(d)
    if n:
        path.write_bytes(gzip.compress(json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0))
    print(path.name, n, "changed")


def names(d):
    n = 0
    for i in d["items"]:
        if LOUD.search(i[0]) and (new := tidy.better_name(i[0])) and new != i[0]:
            print("  ", i[0], "->", new); i[0] = new; n += 1
    return n


def walks(d):
    n = 0
    for s in d["stations"]:
        if s["id"] in WALK and s["bridge"].get("walk") != WALK[s["id"]]:
            s["bridge"]["walk"] = WALK[s["id"]]; n += 1
    return n


def is_wrong(name, x, z):
    return any(name == n and math.hypot(x - u, z - v) < r for n, u, v, r in WRONG)


def courts_found(d):
    """The search knows the courts by the same names."""
    n = len(d["items"])
    d["items"] = [i for i in d["items"] if not (i[1] == 5 and is_wrong(i[0], i[2], i[3]))]
    n -= len(d["items"])
    have = {i[0] for i in d["items"]}
    for name, x, z, _ in COURTS:
        if name not in have:
            near = min((i for i in d["items"] if i[4] is not None and len(i) > 7), key=lambda i: math.hypot(i[2] - x, i[3] - z))
            d["items"].append([name, 5, x, z, near[4], near[5], near[6], near[7], "", 0])
            n += 1
    return n


def courts(folder):
    """Boards for the courts: in the middle of the longest wall that looks at a street."""
    for name, x, z, far in COURTS:
        i, j = x // keep.TILE, z // keep.TILE
        put(folder, name, x, z, far, folder / f"{i}_{j}.bin")
    for name, x, z, r in WRONG:
        f = folder / f"{x // keep.TILE}_{z // keep.TILE}.bin"
        signs(f, lambda s, X, Z: [q for q in s if not is_wrong(q[6], q[0] + X, q[2] + Z)])


def signs(f, change):
    """Changes only the name boards of one tile: they are the last part of its file."""
    d = gzip.decompress(f.read_bytes())
    at = len(d) - struct.unpack_from("<I", d, 12)[0]
    X, Z = (int(v) * keep.TILE + keep.TILE / 2 for v in f.stem.split("_"))
    old = json.loads(d[at:].decode())
    new = change([list(q) for q in old], X, Z)
    if new != old:
        text = json.dumps(new, separators=(",", ":"), ensure_ascii=False).encode()
        f.write_bytes(gzip.compress(d[:12] + struct.pack("<I", len(text)) + d[16:at] + text, 9, mtime=0))
        print(f.name, len(old), "->", len(new), "boards")


def put(folder, name, x, z, far, f):
    i, j = map(int, f.stem.split("_"))
    T = keep.read_tile(f)
    X, Z = i * keep.TILE + keep.TILE / 2, j * keep.TILE + keep.TILE / 2
    if any(q[6] == name for q in T["s"]):
        return
    size = lambda g: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(g, g[1:] + g[:1]))) / 2
    mid = lambda g: (sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g))
    ways = [p for r in T["r"] if r[0] for p in r[3]]
    house = min((b for b in T["b"] if 150 < size(b[2][0]) < 2600 and b[1] >= 6 and math.dist(mid(b[2][0]), (x, z)) < far), key=lambda b: math.dist(mid(b[2][0]), (x, z)))
    g = house[2][0]
    turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(g, g[1:] + g[:1])) > 0 else -1
    best = None
    for a, b in zip(g, g[1:] + g[:1]):
        L = math.dist(a, b)
        if L < 4:
            continue
        nx, nz = (b[1] - a[1]) / L * turn, -(b[0] - a[0]) / L * turn
        m = ((a[0] + b[0]) / 2 + nx * .1, (a[1] + b[1]) / 2 + nz * .1)
        street = min((math.dist(m, w) for w in ways if (w[0] - m[0]) * nx + (w[1] - m[1]) * nz > 0), default=99)
        if best is None or street - L * .4 < best[0]:
            best = street - L * .4, m, math.atan2(nx, nz), L
    _, m, face, L = best
    signs(f, lambda s, X, Z: s + [[round(m[0] - X, 1), 3.4, round(m[1] - Z, 1), round(face, 2), round(min(6, L - 1), 1), 5, name]])


if __name__ == "__main__":
    for folder in (p for p in ROOT.iterdir() if p.is_dir()):
        edit(folder / "find.json", names); edit(folder / "find.json", courts_found); courts(folder); edit(folder / "lines.json", walks)
