"""The sea where no tile of the city reaches: the harbour out to Elephanta and to Mandwa, and the water beyond the edges of the map. Without it the browser draws meadows there.

  python tools/city/harbour.py <water.parquet of Overture Maps> ...      adds tiles that hold water only; run it after build.py, twice does no harm

The coast is that of OpenStreetMap, as Overture Maps hands it out (docs/ASSETS.md). The version folder keeps its name: its other files stay as they are.
"""
import gzip
import json
import math
import struct
import sys
from pathlib import Path

import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, MultiPoint, box
from shapely.ops import transform, unary_union

ROOT, TILE = Path(__file__).resolve().parents[2], 500
SERVER, CITY = ROOT / "server/unscriptia/world/suburbs.json", ROOT / "web/public/city"
MX = 111320 * math.cos(math.radians(19.28))
# How far the sea goes on beyond the city, and along the way of the ferry to Elephanta.
ROUND, BESIDE = 1500, 2600
FERRY = [(18.92178, 72.83472), (18.91906, 72.83879), (18.945, 72.88), (18.97241, 72.93096)]
MANDWA = [(18.92292, 72.83452), (18.91894, 72.83843), (18.80899, 72.88421), (18.80804, 72.88321)]
# Around Elephanta island one looks as far to every side.
ISLE = 18.96221, 72.93312, 2700


def place(lat, lon):
    return -1000 - (lat - 18.88) * 110690, -2494.4 - (lon - 72.85) * MX


def pack(polygons, X, Z):
    g = []
    for p in polygons:
        rings = [p.exterior, *p.interiors]
        g.append(struct.pack("<BB", 0, len(rings)) + b"".join(struct.pack("<H", len(r.coords) - 1) + b"".join(struct.pack("<hh", round((x - X) * 20), round((z - Z) * 20)) for x, z in r.coords[:-1]) for r in rings))
    return gzip.compress(struct.pack("<4sHHHHI", b"USC1", 0, 0, len(g), 0, 2) + b"".join(g) + b"[]", 9, mtime=0)


def main():
    text = SERVER.read_text(encoding="utf8")
    server = json.loads(text)
    folder, has = CITY / server["city"]["v"], server["city"]["has"].split()
    # Tiles that this tool made before hold nothing but water: they are made again.
    ours = set(server["city"].get("sea", "").split())
    have = {tuple(map(int, k.split("_"))) for k in has if k not in ours}
    rows = [r for f in sys.argv[1:] for r in pq.read_table(f, filters=[("subtype", "=", "ocean")], columns=["geometry"]).to_pylist()]
    sea = shapely.make_valid(unary_union([transform(lambda x, y: place(y, x), shapely.from_wkb(r["geometry"]).intersection(box(72.6, 18.7, 73.1, 19.6))) for r in rows]))
    near = unary_union([MultiPoint([(a * TILE + 250, b * TILE + 250) for a, b in have]).buffer(ROUND + 250), *(LineString([place(*q) for q in way]).buffer(BESIDE) for way in (FERRY, MANDWA)), shapely.Point(place(*ISLE[:2])).buffer(ISLE[2])])
    x0, z0, x1, z1 = near.bounds
    made, land = [], 0
    for a in range(int(x0 // TILE), int(x1 // TILE) + 1):
        for b in range(int(z0 // TILE), int(z1 // TILE) + 1):
            X, Z = a * TILE + 250, b * TILE + 250
            if (a, b) in have or not near.intersects(shapely.Point(X, Z)):
                continue
            wet = sea.intersection(box(X - 250, Z - 250, X + 250, Z + 250)).simplify(.4)
            parts = [p for p in getattr(wet, "geoms", [wet]) if p.geom_type == "Polygon" and p.area > 60]
            if not parts:
                land += 1
                continue
            made.append(f"{a}_{b}")
            (folder / f"{a}_{b}.bin").write_bytes(pack(parts, X, Z))
    for k in ours - set(made):
        (folder / f"{k}.bin").unlink(missing_ok=True)
    server["city"]["has"] = " ".join([k for k in has if k not in ours] + sorted(made))
    server["city"]["sea"] = " ".join(sorted(made))
    SERVER.write_text(json.dumps(server, separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    size = sum((folder / f"{k}.bin").stat().st_size for k in made)
    print(len(made), "tiles of water,", size // 1024, "kB in all,", land, "cells there are land")


if __name__ == "__main__":
    main()
