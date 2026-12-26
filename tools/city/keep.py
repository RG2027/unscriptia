"""Reads finished tiles back, and freezes what people already live on: run it once after a new part of the map is accepted.

  python tools/city/keep.py      -> tools/city/kept.json.gz

build.py never moves what is in that file: stations, paths, homes, places, tracks, bus lines, and the name boards that came from OpenStreetMap itself.
"""
import gzip
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KEPT, SERVER, CITY = Path(__file__).with_name("kept.json.gz"), ROOT / "server" / "unscriptia" / "world" / "suburbs.json", ROOT / "web" / "public" / "city"
TILE = 500


def read(folder):
    """Every tile of a build: {(ix, iz): dict(b=[(kind, height, [rings])], r=[(class, flags, width, points, heights)], g=[(kind, rings)], p=[(kind, value, x, z)], s=boards)}, in world metres."""
    out = {}
    for f in Path(folder).glob("*_*.bin"):
        ix, iz = map(int, f.stem.split("_"))
        d, o, X, Z = gzip.decompress(f.read_bytes()), 16, ix * TILE + TILE / 2, iz * TILE + TILE / 2
        _, nb, nr, ng, np_, _ = struct.unpack_from("<4sHHHHI", d)

        def ring(n):
            nonlocal o
            v = struct.unpack_from(f"<{n * 2}h", d, o)
            o += n * 4
            return [(X + v[i] / 20, Z + v[i + 1] / 20) for i in range(0, n * 2, 2)]
        T = out[ix, iz] = dict(b=[], r=[], g=[], p=[], s=[])
        for _ in range(nb):
            n, k, h, _ = d[o:o + 4]
            o += 4
            rings = [ring(n)]
            for _ in range(k >> 4):
                o += 1
                rings.append(ring(d[o - 1]))
            T["b"].append((k & 15, h if h <= 100 else 100 + (h - 100) * 2, rings))
        for _ in range(nr):
            c, fl, w, n = d[o:o + 4]
            o += 4
            p, y = ring(n), []
            if fl & 2:
                y = [v / 10 for v in d[o:o + n]]
                o += n
            T["r"].append((c, fl, w / 10, p, y))
        for _ in range(ng):
            k, n = d[o:o + 2]
            o += 2
            rings = []
            for _ in range(n):
                m = struct.unpack_from("<H", d, o)[0]
                o += 2
                rings.append(ring(m))
            T["g"].append((k, rings))
        for _ in range(np_):
            k, v, x, z = struct.unpack_from("<BBhh", d, o)
            o += 6
            T["p"].append((k, v, X + x / 20, Z + z / 20))
        T["s"] = [[round(s[0] + X, 1), s[1], round(s[2] + Z, 1), *s[3:]] for s in json.loads(d[o:].decode())]
    return out


def main():
    server = json.loads(SERVER.read_text(encoding="utf8"))
    folder = CITY / server["city"]["v"]
    lines = json.loads(gzip.decompress((folder / "lines.json").read_bytes()))
    old = json.loads(gzip.decompress(KEPT.read_bytes())) if KEPT.exists() else None
    tiles, homes = read(folder), []
    import shapely
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    b = [q for T in tiles.values() for q in T["b"]]
    tree = STRtree([Polygon(q[2][0]) for q in b])
    for a in server["areas"]:
        for h in a["homes"]:
            j = tree.nearest(Point(h["x"], h["z"]))
            homes.append([b[j][0], b[j][1], b[j][2][0]])
    data = dict(areas=server["areas"], stations=lines["stations"], buses=lines["buses"], tracks=lines["tracks"], **(dict(corridors=lines["corridors"]) if "corridors" in lines else {}), homes=homes, boards=old["boards"] if old else [s for T in tiles.values() for s in T["s"] if s[5] < 10])
    KEPT.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0))
    print(len(data["areas"]), "stations,", len(homes), "homes,", len(data["boards"]), "boards,", KEPT.stat().st_size // 1024, "kB")


if __name__ == "__main__":
    main()
