"""The station buildings and ticket offices of the map, near each railway station: python tools/city/tickets.py <out.json>
OVERTURE: the folder with building.parquet. tools/city/tickets.mjs chooses among them and finds the door."""
import gzip
import json
import math
import os
import pathlib
import re
import sys

import pyarrow.parquet as pq
import shapely

ROOT = pathlib.Path(__file__).resolve().parents[2]
MX = 111320 * math.cos(math.radians(19.28))
raw = next((ROOT / "web/public/city").glob("*/lines.json")).read_bytes()
stations = json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)["stations"]


def frame(s):
    own = s.get("corr", "W") != "W"
    a = s.get("ang", 0) if own else 0
    return (s["x"] if own else 0), (s.get("z", 0) if own else 0), math.cos(a), math.sin(a)


boxes = []
for s in stations:
    p = [q for plat in s["plats"] for q in plat] or [[0, 0] if s.get("corr", "W") != "W" else [s["x"], s.get("z", 0)]]
    xs, zs = [q[0] for q in p], [q[1] for q in p]
    boxes.append((s, *frame(s), min(xs), max(xs), min(zs), max(zs)))
WORDS = re.compile(r"ticket|booking|reservation|railway station|station (building|west|east)", re.I)
NOT = re.compile(r"police|metro|flats|quarters|school|mall|parking|monorail|bus", re.I)
found = []
for batch in pq.ParquetFile(pathlib.Path(os.environ["OVERTURE"]) / "building.parquet").iter_batches(200000, columns=["geometry", "class", "names"]):
    cls, names, geo = batch["class"].to_pylist(), batch["names"].to_pylist(), batch["geometry"]
    for i, (c, n) in enumerate(zip(cls, names)):
        name = (n or {}).get("primary") or ""
        if c != "train_station" and not WORDS.search(name) or NOT.search(name):
            continue
        g = shapely.from_wkb(geo[i].as_py())
        g = max(g.geoms, key=lambda q: q.area) if g.geom_type == "MultiPolygon" else g
        ring = [(-1000 - (y - 18.88) * 110690, -2494.4 - (x - 72.85) * MX) for x, y in g.exterior.coords[:-1]]
        cx, cz = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
        for s, ox, oz, co, si, x0, x1, z0, z1 in boxes:
            u, v = cx - ox, cz - oz
            x, z = u * co - v * si, u * si + v * co
            d = math.hypot(max(0, x0 - x, x - x1), max(0, z0 - z, z - z1))
            if d < 75:
                found.append({"station": (s.get("corr") or "W") + s["id"], "name": s["name"], "said": name, "far": round(d), "ring": [round(q, 2) for p in ring for q in p]})
pathlib.Path(sys.argv[1]).write_text(json.dumps(found))
print(len(found), "buildings at", len({f["station"] for f in found}), "of", len(stations), "stations")
