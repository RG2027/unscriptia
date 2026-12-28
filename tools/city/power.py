"""The high voltage lines of the city, mast by mast, and the water towers, tanks and chimneys, from OpenStreetMap.

  OVERTURE=<folder with Bombay.osm.pbf> python tools/city/power.py     -> web/src/scene/real/powerdata.ts      (needs osmium, shapely)

Where a mast stands, which way its line runs, the voltage and the number of wires are real where the map has them; the shape and the height of a mast follow from the voltage (our own design).
A water tower, a tank or a chimney has its real place and, where the map has its outline, its real width. The height is real only where the map gives one.
"""
import collections
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent)]
import keep  # noqa: E402
from regions import at  # noqa: E402

OUT = ROOT / "web" / "src" / "scene" / "real" / "powerdata.ts"
THINGS = ("water_tower", "storage_tank", "chimney", "silo", "gasometer")
# The four chimneys of the Trombay power station. Its tallest is 274 m (Wikipedia, "Trombay Thermal Power Station"); which of the four that is, and the height of the other three, is our guess.
KNOWN = [(-14636.8, -7635.0, 274), (-14665.5, -7513.2, 120), (-14570.0, -7380.8, 120), (-14526.3, -7378.7, 120)]
TAKE = 800  # metres beyond the map up to which a mast is kept: its wires reach the last one that is seen


def b36(n):
    d, s, m = "0123456789abcdefghijklmnopqrstuvwxyz", "", abs(n)
    while True:
        s = d[m % 36] + s
        m //= 36
        if not m:
            return ("-" if n < 0 else "") + s


def number(v):
    m = re.match(r"\s*(\d+(\.\d+)?)", v or "")
    return float(m[1]) if m else 0


def main():
    import osmium
    from shapely.strtree import STRtree
    from shapely.geometry import Point, Polygon
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    have = set(server["city"]["has"].split(" "))
    size = keep.TILE
    inside = lambda x, z, r=0: any(f"{math.floor((x + a) / size)}_{math.floor((z + b) / size)}" in have for a in ((0,) if not r else (-r, 0, r)) for b in ((0,) if not r else (-r, 0, r)))
    masts, lines, things = {}, [], []
    seen = set()
    for o in osmium.FileProcessor(str(Path(os.environ["OVERTURE"]) / "Bombay.osm.pbf")).with_locations().with_filter(osmium.filter.KeyFilter("power", "man_made", "building")):
        t = o.tags
        what = "mast" if t.get("tower:type") == "communication" and t.get("man_made") in ("tower", "communications_tower") else next((v for v in (t.get("man_made"), t.get("building")) if v in THINGS), None)
        if o.is_node():
            x, z = at(o.location.lon, o.location.lat)
            if t.get("power") in ("tower", "portal"):
                masts[o.id] = (x, z)
            elif what:
                things.append(dict(k=what, x=x, z=z, r=0, h=number(t.get("height")), n=t.get("name") or ""))
        elif o.is_way():
            pts = [(n.ref, *at(n.location.lon, n.location.lat)) for n in o.nodes if n.location.valid()]
            if t.get("power") == "line" and len(pts) > 1:
                lines.append((dict(t), pts))
            elif what and len(pts) > 3:
                p = Polygon([q[1:] for q in pts]).buffer(0)
                if p.area > 4 and o.id not in seen:
                    seen.add(o.id)
                    c = p.minimum_rotated_rectangle.exterior.coords
                    a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
                    things.append(dict(k=what, x=p.centroid.x, z=p.centroid.y, r=math.sqrt(p.area / math.pi), long=max(a, b) / min(a, b), h=number(t.get("height")), n=t.get("name") or ""))
    # --- the lines ---
    out, count, wires = [], set(), 0
    for t, pts in lines:
        kv = max((int(v) // 1000 for v in re.findall(r"\d{4,}", t.get("voltage") or "")), default=0)
        cables = int(number(t.get("cables"))) or 3 * int(number(t.get("circuits"))) or (6 if kv < 300 else 3)
        run = []
        for ref, x, z in [*pts, (None, 1e9, 1e9)]:
            if ref is not None and inside(x, z, TAKE):
                run.append((ref in masts, round(x), round(z)))
                continue
            if len(run) > 1 and any(inside(q[1], q[2]) for q in run):
                s, a, b = [], 0, 0
                for m, x_, z_ in run:
                    s.append(("" if m else "~") + b36(x_ - a) + "," + b36(z_ - b))
                    a, b = x_, z_
                    if m:
                        count.add((x_, z_))
                out.append(f"{kv},{min(cables, 12)}:" + " ".join(s))
                wires += sum(math.dist(p[1:], q[1:]) for p, q in zip(run, run[1:]))
            run = []
    print(len(out), "pieces of line,", len(count), "masts,", round(wires / 1000), "km;", len(lines), "lines on the map")
    # --- the tall round things ---
    good, why = [], collections.Counter()
    for q in sorted(things, key=lambda q: -q["r"]):
        if not inside(q["x"], q["z"]) or any(math.hypot(q["x"] - p["x"], q["z"] - p["z"]) < max(4, p["r"] * .7) for p in good):
            why["outside or twice"] += 1
            continue
        if q["k"] == "storage_tank" and q["r"] and (q["r"] < 1.6 or q.get("long", 1) > 1.35) or q["r"] > 60:
            why["not round or tiny"] += 1
            continue
        q["h"] = q["h"] if q["k"] in ("chimney", "mast") or q["h"] < 60 else 0  # a tank of 500 m is a slip of the pen
        q["h"] = next((h for x, z, h in KNOWN if q["k"] == "chimney" and math.hypot(q["x"] - x, q["z"] - z) < 9), q["h"])
        good.append(q)
    # A house of the map that is the tank itself, or a blur over several: it goes, unless it is much larger than what stands there.
    gone, stay, tiles = [], [], {}
    # where people of the city live, work and eat: such a house never goes
    homes = [q.get("place", q) for f in ("doors", "civic") for q in json.loads((ROOT / "server" / "unscriptia" / "world" / f"{f}.json").read_text(encoding="utf8"))["places"].values()]
    homes += [q for a in server["areas"] for row in (a.get("doors") or {}).values() for q in row]
    homes = STRtree([Point(q["x"], q["z"]) for q in homes if "x" in q])
    for q in good:
        i, j = math.floor(q["x"] / size), math.floor(q["z"] / size)
        if (i, j) not in tiles:
            f = keep.CITY / server["city"]["v"] / f"{i}_{j}.bin"
            tiles[i, j] = [(Polygon(b[2][0]).buffer(0), b[2][0]) for b in keep.read_tile(f)["b"]] if f.exists() else []
        r = q["r"] or {"water_tower": 5.2, "storage_tank": 4, "mast": 2.4}.get(q["k"], 2)
        over = [(h, ring) for h, ring in tiles[i, j] if h.intersects(Point(q["x"], q["z"]).buffer(r * .85))]
        far = [(h, (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))) for h, ring in over]
        far = [(h, m) for h, m in far if math.hypot(m[0] - q["x"], m[1] - q["z"]) >= max(2, r * .8)]
        if any(len(homes.query(h.buffer(3.5), "intersects")) for h, _ in over):
            why["a place of the city"] += 1
            continue
        if any(h.area > max(160, 3 * math.pi * r * r) for h, _ in far):
            why["in a large house"] += 1
            continue
        gone += [m for _, m in far]
        stay.append(q)
    good = stay
    code = {"water_tower": 0, "storage_tank": 1, "chimney": 2, "silo": 3, "gasometer": 1, "mast": 4}
    good.sort(key=lambda q: (q["x"], q["z"]))
    text = " ".join(f"{code[q['k']]},{b36(round(q['x'] * 2))},{b36(round(q['z'] * 2))},{b36(round(q['r'] * 10))},{b36(round(q['h']))}" for q in good)
    OUT.write_text("// Written by tools/city/power.py from OpenStreetMap. LINES: thousands of volts, number of wires, then every mast as metres from the one before, base 36; ~ is a bend without a mast.\n"
                   "// THINGS: 0 water tower, 1 tank, 2 chimney, 3 silo, 4 lattice mast; x and z in half metres, radius in tenths, height in metres (0: not known).\n"
                   "export const LINES = [\n" + "".join(f"  '{s}',\n" for s in out) + "]\nexport const THINGS = '" + text + "'\n// The middles of houses of the map that stood where a tank or a tower stands, in half metres.\nexport const GONE = '" + " ".join(f"{b36(round(x * 2))},{b36(round(z * 2))}" for x, z in gone) + "'\n", encoding="utf8")
    print(collections.Counter(q["k"] for q in good), dict(why), "with a height", sum(q["h"] > 0 for q in good), "houses that go", len(gone))
    print(OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
