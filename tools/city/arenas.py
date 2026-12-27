"""The stadiums: where their stands and playing fields lie, from the outlines of the map.

  python tools/city/arenas.py      -> web/src/scene/real/arenalist.ts

Each stand is kept as two lines, the front row and the back wall, with as many points in both. How high it is, how many tiers it has and whether there is a roof is written below by hand, after what is known of the place in public; the seats themselves are our own drawing (web/src/scene/real/bowl.ts).
Needs numpy, shapely, pyarrow; reads $OVERTURE (default ../overture).
"""
import json
import math
import os
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points, unary_union

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
OUT = ROOT / "web/src/scene/real/arenalist.ts"
MY, MX = 110690, 111320 * math.cos(math.radians(19.28))  # as in regions.py
STEP = 5  # metres between two points of a stand

# id, name, sport, middle of the field, stands: a point in the outline (or several that belong together), rows to the top, tiers, deepest, roof (share of the depth), colours of the seats
PLACES = [
    ("wankhede", "Wankhede Stadium", "cricket", (-7520, 51), [([(-7520, 51)], 27, 3, 34, .8, "blue")]),
    ("brabourne", "Brabourne Stadium", "cricket", (-6767, 150), [([(-6837, 179)], 13, 2, 26, .45, "cream"), ([(-6747, 72)], 13, 2, 26, .45, "cream")]),
    ("dypatil", "DY Patil Stadium", "cricket", (-18935, -21062), [([(-18961, -21068)], 28, 2, 40, .72, "blue")]),
    ("andheri", "Mumbai Football Arena", "football", (-28580, -960), [([(-28551, -979)], 7.5, 1, 14, 0, "mixed"), ([(-28626, -934)], 8, 1, 14, 1, "blue")]),
    ("hockey", "Mahindra Hockey Stadium", "hockey", (-7381, -10), [([(-7381, 32)], 8, 1, 16, .9, "blue")]),
    ("cooperage", "Cooperage Football Ground", "football", (-5920, -245), [([(-5966, -212), (-5941, -212), (-5923, -212), (-5905, -212), (-5880, -212)], 5, 1, 12, .9, "green")]),
    ("university", "University Sports Pavilion", "football", (-7718, 70), [([(-7697, 135)], 6, 1, 13, .9, "cream")]),
    ("thane", "Dadoji Konddev Stadium", "cricket", (-35570, -16130), [([(-35596, -16138)], 7, 1, 18, 0, "mixed"), ([(-35505, -16105)], 9, 1, 20, .9, "blue")]),
    ("mumbra", "Maulana Abul Kalam Azad Stadium", "football", (-33070, -21720), [([(-33060, -21640)], 6, 1, 12, .9, "green")]),
]


def plane(g):
    return shapely.transform(g, lambda q: np.stack([-1000 - (q[:, 1] - 18.88) * MY, -2494.4 - (q[:, 0] - 72.85) * MX], 1))


def corners(run):
    """Without the short side of the outline that one sees at the end of a stand."""
    way = [math.atan2(q.y - p.y, q.x - p.x) for p, q in zip(run, run[2:])]
    for i in range(min(24, len(way) // 3), 2, -1):  # 48 m from the end at most
        a, b = way[max(0, i - 3)], way[i + 1]
        if abs(math.atan2(math.sin(b - a), math.cos(b - a))) > .75:
            return run[i + 1:]
    return run


def chain(stand, field, deep):
    """The edge of a stand that faces the field, and how far the stand reaches behind each of its points."""
    if stand.interiors and max((Polygon(r) for r in stand.interiors), key=lambda p: p.area).area > 4000:
        r = LineString(max(stand.interiors, key=lambda q: Polygon(q).area).coords)
        n = max(12, round(r.length / STEP))
        pts, closed = [r.interpolate(i / n, normalized=True) for i in range(n)], True
    else:
        r = LineString(stand.exterior.coords)
        n = round(r.length / 2)
        pts = [r.interpolate(i / n, normalized=True) for i in range(n)]
        inner = stand.buffer(-.3)
        ok = [not LineString([p, nearest_points(p, field)[1]]).intersects(inner) for p in pts]
        best = (0, 0)
        for i in range(n):
            if ok[i] and not ok[i - 1]:
                k = 0
                while k < n and ok[(i + k) % n]:
                    k += 1
                best = max(best, (k, i))
        k, i = best
        run = [pts[(i + j) % n] for j in range(k)]
        run = corners(corners(run)[::-1])[::-1]
        run = LineString(run)
        m = max(3, round(run.length / STEP) + 1)
        pts, closed = [run.interpolate(j / (m - 1), normalized=True) for j in range(m)], False
    P = np.array([(p.x, p.y) for p in pts])
    n = len(P)
    for _ in range(3 if closed or n > 14 else 0):  # corners of the outline become curves
        Q = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
        P = Q if closed else np.vstack([P[:1], Q[1:-1], P[-1:]])
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not closed:
        T[0], T[-1] = P[1] - P[0], P[-1] - P[-2]
    N = np.stack([T[:, 1], -T[:, 0]], 1) / np.hypot(*T.T)[:, None]
    c = np.array(nearest_points(Point(P[n // 2]), field)[1].coords[0])
    if np.dot(N[n // 2], P[n // 2] - c) < 0:
        N = -N
    full = []
    for p, d in zip(P, N):
        cut = LineString([p + d * .5, p + d * 70]).intersection(stand)
        cut = min(getattr(cut, "geoms", [cut]), key=lambda g: g.distance(Point(p))) if not cut.is_empty else None
        full.append(min(deep, cut.length + .5 + cut.distance(Point(p + d * .5)) if cut is not None else 0))
    full = np.array(full)
    keep = np.median(full)
    full = np.clip(full, keep * .8, keep * 1.15)
    for _ in range(4):
        full = (np.roll(full, 1) + 2 * full + np.roll(full, -1)) / 4 if closed else np.concatenate([full[:1], (full[:-2] + 2 * full[1:-1] + full[2:]) / 4, full[-1:]])
    return P, P + N * full[:, None], closed


def main():
    t = pq.read_table(SRC / "land_use.parquet")
    fields = [(plane(shapely.from_wkb(r["geometry"])), r["class"]) for r in t.filter(pc.is_in(t["class"], value_set=pa.array(["pitch"]))).to_pylist()]
    b = pq.read_table(SRC / "building.parquet", columns=["geometry"])
    geo = shapely.from_wkb(np.array(b["geometry"].to_pylist(), dtype=object))
    box = shapely.bounds(geo)
    X, Z = -1000 - ((box[:, 1] + box[:, 3]) / 2 - 18.88) * MY, -2494.4 - ((box[:, 0] + box[:, 2]) / 2 - 72.85) * MX
    out = []
    for id, name, sport, (x, z), stands in PLACES:
        near = [plane(geo[i]) for i in np.where(np.hypot(X - x, Z - z) < 260)[0]]
        near = [q for g in near for q in getattr(g, "geoms", [g])]
        own = [p for f, _ in fields for p in getattr(f, "geoms", [f]) if p.distance(Point(x, z)) < 40 and p.area > 1500]
        field = max(own, key=lambda p: p.area) if own else None
        shapes, gone = [], []
        for spots, *_ in stands:
            got = []
            for s in spots:
                q = min(near, key=lambda g: g.distance(Point(s)) if g.area > 60 else 1e9)
                if q not in got:
                    got.append(q)
            gone += [round(float(v), 1) for g in got for v in ((g.bounds[0] + g.bounds[2]) / 2, (g.bounds[1] + g.bounds[3]) / 2, *np.array(g.exterior.coords[:-1]).mean(0))]
            shapes.append(got[0] if len(got) == 1 else unary_union([g.buffer(7, join_style=2) for g in got]).buffer(-7, join_style=2))
        if id == "wankhede":  # the outline has the field as a hole
            field = Polygon(max(shapes[0].interiors, key=lambda r: Polygon(r).area))
        if sport == "cricket":  # an outline of a few corners becomes round
            for _ in range(3):
                q = np.array(field.exterior.coords[:-1])
                nxt = np.roll(q, -1, 0)
                field = Polygon(np.stack([q * .75 + nxt * .25, q * .25 + nxt * .75], 1).reshape(-1, 2))
        r = field.minimum_rotated_rectangle.exterior.coords
        (ax, az), (bx, bz), (cx, cz) = r[0], r[1], r[2]
        long = (bx - ax, bz - az) if math.hypot(bx - ax, bz - az) > math.hypot(cx - bx, cz - bz) else (cx - bx, cz - bz)
        mx, mz = field.minimum_rotated_rectangle.centroid.coords[0]
        turn = math.atan2(long[0], long[1]) % math.pi if sport != "cricket" else math.pi / 2  # cricket is played from north to south, so that nobody looks into the low sun
        L, W = sorted((math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)), reverse=True)
        row = dict(id=id, name=name, sport=sport, x=round(mx, 1), z=round(mz, 1), turn=round(turn, 3), long=round(L, 1), wide=round(W, 1),
                   field=[round(v, 1) for p in field.simplify(.12).exterior.coords[:-1] for v in (p[0] - mx, p[1] - mz)], gone=[], stands=[])
        row["gone"] = [round(v - (mz if i % 2 else mx), 1) for i, v in enumerate(gone)]
        for shape, (_, high, tiers, deep, roof, tone) in zip(shapes, stands):
            A, B, closed = chain(shape, field, deep)
            row["stands"].append(dict(high=high, tiers=tiers, roof=roof, tone=tone, closed=closed, a=[round(float(v), 1) for p in A for v in (p[0] - mx, p[1] - mz)], b=[round(float(v), 1) for p in B for v in (p[0] - mx, p[1] - mz)]))
        out.append(row)
        print(id, row["x"], row["z"], row["turn"], row["long"], row["wide"], [(len(s["a"]) // 2, s["closed"]) for s in row["stands"]])
    OUT.write_text("// Made by tools/city/arenas.py from the outlines of OpenStreetMap (Overture). Do not edit.\n/** A stadium. x, z: the middle of the field in the world. turn: the way its long side runs, as a direction (0 is +z). Everything else is seen from there: the field, and each stand with its front row (a) and its back wall (b), x and z in turn.  roof: how much of its depth is covered. */\n"
                   "export type Arena = { id: string; name: string; sport: 'cricket' | 'football' | 'hockey'; x: number; z: number; turn: number; long: number; wide: number; field: number[]; /** The middles of the houses of the map that these stands are. */ gone: number[]; stands: { high: number; tiers: number; roof: number; tone: 'blue' | 'cream' | 'mixed' | 'green'; closed: boolean; a: number[]; b: number[] }[] }\n"
                   "export const ARENAS: Arena[] = [\n" + "".join("  " + json.dumps(r, separators=(",", ":")) + ",\n" for r in out) + "]\n", encoding="utf8")


if __name__ == "__main__":
    main()
