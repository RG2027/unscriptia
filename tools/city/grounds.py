"""Where people can meet for cricket, a fair or a festival: the open grounds near every station.

  python tools/city/grounds.py      -> server/unscriptia/world/grounds.json

A ground is a maidan, a playing field or a beach that the map knows by name or by kind, with the largest free circle in it that no house, road or water touches. A cemetery is none.
Needs numpy, shapely, pyarrow; reads $OVERTURE (default ../overture) for the names, and the finished tiles for everything else.
"""
import json
import math
import re
import sys

import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

import check
import keep

sys.path.insert(0, str(keep.ROOT / "server"))
OUT = keep.SERVER.with_name("grounds.json")
FIELD = re.compile(r"maidan|\bground|gymkhana|stadium|turf|cricket|football|sports|chowpatty|beach|\bpitch|kridang", re.I)  # the browser draws these as open fields, without hedges
NOT = re.compile(r"cemetery|kabrastan|kabristan|smashan|grave|crematori|burial|school|vidya|college|convent|police|railway|naval|navy|army|military|golf|race ?course|swimming|private|club house|residen|society|chs\b|temple|masjid|church|chapel|colony|willingdon|\bbaug\b|sanctuary|\bwls\b|forest|airport|aerodrome|farm|nursery", re.I)
NEAR, SMALL, ROOM = 1300, 13, 26  # metres from the station, and the free circle: at least, and as much as an event needs


def main():
    from unscriptia.world import layout
    tiles = keep.read(keep.CITY / layout.CITY["v"])
    houses, roads, grounds = [], [], []
    for T in tiles.values():
        houses += [Polygon(b[2][0]) for b in T["b"]]
        roads += [LineString(r[3]).buffer(r[2] / 2 + 1.5) for r in T["r"] if len(r[3]) > 1]
        grounds += [(k, Polygon(g[0], [i for i in g[1:] if len(i) > 2]).buffer(0)) for k, g in T["g"] if len(g[0]) > 2]
    grounds = [g for g in grounds if not g[1].is_empty]
    ht, rt = STRtree(houses), STRtree(roads)
    water = [p for k, p in grounds if k == 0]
    wt = STRtree(water)
    names, bad = [], []
    for g, n, c in rows():
        p = shapely.transform(g, lambda q: back(q))
        (bad if c in ("cemetery", "grave_yard", "military", "school", "college", "university", "hospital", "religious") or n and NOT.search(n) else names).append((p, n, c))
    nt, bt = STRtree([p for p, _, _ in names]), STRtree([p for p, _, _ in bad])
    open_ = []
    for k, p in grounds:
        if k not in (1, 4, 5) or p.area < 500:
            continue
        c = p.representative_point()
        name, kind = next(((n, q) for i in nt.query(c, "within") for _, n, q in [names[i]] if n and FIELD.search(n)), ("", ""))
        if k == 1 and not name:  # a garden or a green: only where there is no open field
            k, name = 11, next((n for i in nt.query(c, "within") for _, n, q in [names[i]] if n), "")
        open_.append((k, p, name))
    # The pieces of one field lie in several tiles.
    whole = {}
    for k, p, n in open_:
        whole.setdefault((k, n) if n else (k, round(p.centroid.x / 400), round(p.centroid.y / 400)), []).append(p)
    fields = [(key[0], q, key[1] if isinstance(key[1], str) else "") for key, ps in whole.items() for q in (lambda u: getattr(u, "geoms", [u]))(unary_union([p.buffer(.2) for p in ps]))]
    ft, out = STRtree([p for _, p, _ in fields]), {}
    for a in layout.AREAS:
        at, best = Point(a["platform"]["x"], a["platform"]["z"]), []
        for i in ft.query(at, "dwithin", distance=NEAR):
            k, p, name = fields[int(i)]
            p = p.intersection(at.buffer(NEAR))
            for tree, things, gap in ((ht, houses, 2.5), (rt, roads, 1), (wt, water, 3)):
                hit = [things[int(j)] for j in tree.query(p, "intersects")]
                if hit:
                    p = p.difference(unary_union(hit).buffer(gap))
            for q in getattr(p, "geoms", [p]):
                if q.geom_type != "Polygon" or q.area < 450:
                    continue
                hit = [bad[int(j)][0] for j in bt.query(q, "intersects")]
                if hit:
                    q = q.difference(unary_union(hit))
                    q = max(getattr(q, "geoms", [q]), key=lambda g: g.area) if not q.is_empty else q
                    if q.is_empty or q.area < 450:
                        continue
                line = shapely.maximum_inscribed_circle(q, tolerance=1)
                c, r = Point(line.coords[0]), line.length
                near = layout.STREETS[a["id"]].nearest((c.x, c.y))
                if r < (SMALL + 1 if k == 11 else SMALL) or not near or near[0] > max(150, r * 1.6):
                    continue
                way = LineString([near[2], (c.x, c.y)])  # the last steps go straight: not through a wall
                if any(houses[int(j)].intersection(way).length > .5 for j in ht.query(way, "intersects")) or any(water[int(j)].intersection(way).length > .5 for j in wt.query(way, "intersects")):
                    continue
                best.append((min(r, ROOM) * (1.25 if name else 1) - (100 if k == 11 else 0) - at.distance(c) / 60, name, round(c.x, 1), round(c.y, 1), round(r, 1), k))
        best.sort(reverse=True)
        take = []
        for s, name, x, z, r, k in best:
            if all(math.dist((x, z), (t["x"], t["z"])) > 90 for t in take) and len(take) < 3 and not (k == 11 and any(t["kind"] != "garden" for t in take)):
                take.append(dict(name=name, x=x, z=z, r=r, kind={1: "grass", 4: "sand", 5: "pitch", 11: "garden"}[k]))
        out[a["id"]] = take
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", encoding="utf8")
    print("stations", len(out), "with a ground", sum(bool(v) for v in out.values()), "grounds", sum(map(len, out.values())), "named", sum(bool(g["name"]) for v in out.values() for g in v))
    print("without:", " ".join(k for k, v in out.items() if not v))


def rows():
    import pyarrow.parquet as pq
    t = pq.read_table(check.SAVE / "land_use.parquet")
    print(t.column_names, t.num_rows)
    for q in t.to_pylist():
        n = q.get("names") or q.get("name")
        yield shapely.from_wkb(q["geometry"]), (n.get("primary") if isinstance(n, dict) else n) or "", q.get("class") or q.get("subtype") or ""


def back(q):
    """Degrees to metres of the world (docs/MAP.md)."""
    import numpy as np
    return np.column_stack([-1000 - (q[:, 1] - 18.88) * 110690, -2494.4 - (q[:, 0] - 72.85) * 111320 * math.cos(math.radians(19.28))])


if __name__ == "__main__":
    main()
