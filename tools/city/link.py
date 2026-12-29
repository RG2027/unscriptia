"""The two roads of the Bandra-Worli Sea Link, with what leads to them: where one drives, how high, and how wide.

  OVERTURE=<folder of overture.py> python tools/city/link.py      -> web/src/scene/linkdata.ts

The names are in the raw map, the heights in the tiles (decks.py). Roads that lie on the named line are joined, and followed about 450 m further at both ends.
"""
import math
import os
import struct
import sys
from pathlib import Path

import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).parent))
import keep  # noqa: E402

sys.path.insert(0, str(keep.ROOT / "server"))
from unscriptia.world import layout  # noqa: E402

OUT = keep.ROOT / "web" / "src" / "scene" / "linkdata.ts"
KX = 111320 * math.cos(math.radians(19.28))


def named() -> list[list[tuple[float, float]]]:
    """The long lines with the name of the bridge, in metres of the city: first towards Bandra."""
    out = []
    for b in pq.ParquetFile(Path(os.environ["OVERTURE"]) / "segment.parquet").iter_batches(60000, columns=["geometry", "names"]):
        for r in b.to_pylist():
            if (r["names"] or {}).get("primary") != "Rajiv Gandhi Sea Link":
                continue
            g = r["geometry"]
            e = "<" if g[0] else ">"
            pts = [struct.unpack_from(e + "2d", g, 9 + 16 * i) for i in range(struct.unpack_from(e + "I", g, 5)[0])]
            line = [(-1000 - (y - 18.88) * 110690, -2494.4 - (x - 72.85) * KX) for x, y in pts]
            if sum(map(math.dist, line, line[1:])) > 3000:
                out.append(line)
    return sorted(out, key=lambda q: q[-1][0] - q[0][0])


def away(line, p) -> float:
    best = 1e9
    for a, c in zip(line, line[1:]):
        dx, dz = c[0] - a[0], c[1] - a[1]
        k = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
        best = min(best, math.dist(p, (a[0] + dx * k, a[1] + dz * k)))
    return best


def joined(roads, line):
    on = {id(r) for r in roads if all(away(line, q) < 1.5 for q in r[0])}
    first = min((r for r in roads if id(r) in on), key=lambda r: math.dist(r[0][0], line[0]))
    used, way = {id(first)}, [(*p, y, first[2]) for p, y in zip(first[0], first[1])]
    for ahead in (True, False):
        more = 0.0
        while more < 450:
            end, (a, b) = (way[-1], way[-2:]) if ahead else (way[0], way[:2])
            hx, hz, best = b[0] - a[0], b[1] - a[1], None
            for r in roads:
                if id(r) in used or math.dist(r[0][0] if ahead else r[0][-1], end[:2]) > .6:
                    continue
                p, q = r[0][:2] if ahead else r[0][-2:]
                ux, uz = q[0] - p[0], q[1] - p[1]
                bad = -(ux * hx + uz * hz) / (math.hypot(ux, uz) * math.hypot(hx, hz) or 1) + (0 if r[3] & 1 else .3) - (.5 if id(r) in on else 0) + r[4] * .05
                if best is None or bad < best[0]:
                    best = (bad, r)
            if best is None:
                break
            r = best[1]
            used.add(id(r))
            pts = [(*p, y, r[2]) for p, y in zip(r[0], r[1])]
            if id(r) not in on:
                more += sum(math.dist(p[:2], q[:2]) for p, q in zip(pts, pts[1:]))
            way = way + pts[1:] if ahead else pts[:-1] + way
    return [p for i, p in enumerate(way) if not i or math.dist(p[:2], way[i - 1][:2]) > .05]


def fewer(p, most):
    """Douglas-Peucker over the place, the height (three times as strict) and the width."""
    if len(p) < 3:
        return p
    a, b, far, k = p[0], p[-1], 0.0, 0
    d = [v - u for u, v in zip(a, b)]
    n = d[0] ** 2 + d[1] ** 2 or 1
    for i, q in enumerate(p[1:-1], 1):
        t = max(0, min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / n))
        e = math.sqrt(sum((q[j] - a[j] - d[j] * t) ** 2 * (1, 1, 9, .04)[j] for j in range(4)))
        if e > far:
            far, k = e, i
    return fewer(p[:k + 1], most)[:-1] + fewer(p[k:], most) if far > most else [a, b]


def main() -> None:
    roads = []
    for t in keep.read(keep.CITY / layout.CITY["v"]).values():
        for kind, flags, width, pts, high in t["r"]:
            if kind <= 2 and len(pts) > 1 and -20600 < pts[0][0] < -14600 and -1700 < pts[0][1] < 1900:
                roads.append(([tuple(q) for q in pts], list(high) if high else [0] * len(pts), width, flags, kind))
    ways = [fewer(joined(roads, line), .35) for line in named()]
    rows = "".join("  [" + ", ".join(f"{round(v, 1):g}" for p in w for v in p) + "],\n" for w in ways)
    OUT.write_text("// The two roads of the Bandra-Worli Sea Link with what leads to them, as they lie in the tiles: x, z, height and width, one corner after the other, in the way one drives. Made by tools/city/link.py from Overture Maps (OpenStreetMap). First towards Bandra, on the side of the open sea, then towards Worli.\nexport const LINK: number[][] = [\n" + rows + "]\n")
    for w in ways:
        print(len(w), "corners,", round(sum(math.dist(p[:2], q[:2]) for p, q in zip(w, w[1:]))), "m, up to", max(p[2] for p in w), "m high, from", w[0][:2], "to", w[-1][:2], "widths", sorted({p[3] for p in w}))


if __name__ == "__main__":
    main()
