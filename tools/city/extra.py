"""The places that everybody knows and that no station has beside it: Marine Drive, the Gateway, Juhu Beach. Also the shops of the older worlds.

  python tools/city/extra.py [folder of tiles] [--all]    -> server/unscriptia/world/extra.json

Reads the finished tiles, so run it after build.py. For every place it looks for free ground beside a lane, clear of houses, water and roads, and it joins
the lanes between there and the nearest station to the walking graph. Positions are from the map (find.json); nothing here moves what build.py made.
"""
import collections
import heapq
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

import keep

ROOT = Path(__file__).resolve().parents[2]
WORLD = ROOT / "server" / "unscriptia" / "world"
SEA = [(-6885.8, 316.4, -.3), (-7251.1, 246, -.09), (-7623, 251.3, .13)]  # pieces of the sea wall, as web/src/scene/real/landmarks.ts draws them: middle, turn
WATER, SAND, GREEN = 0, 4, (1, 5, 8)
# id: name, x, z, sort, what it sells (item, price, first stock, first till), seats, standing places, work places, keep out of these circles
P = {
    "promenade": ("Marine Drive", -7060, 280, "wall", None, 26, 5, 4, ()),
    "beach": ("Girgaon Chowpatty", -9300, 1500, "sand", ("bhel", 3, 14, 50), 0, 8, 2, ()),
    "cafe": ("Gulmohar Irani Café", -7040, 110, "stall", ("bun maska", 4, 12, 60), 4, 4, 2, ()),
    "cinema": ("Samudra Talkies", -6985, -215, "house", ("film ticket", 4, 30, 60), 0, 4, 2, ()),
    "hotel": ("Hotel Sagarika", -6950, 230, "house", ("thali", 6, 12, 60), 4, 3, 2, ()),
    "books": ("Second Page Books", -6840, -480, "stall", ("book", 6, 10, 60), 2, 4, 2, ()),
    "stall": ("Kaka's Vada Pav", -7230, -60, "stall", ("vada pav", 3, 16, 60), 0, 5, 1, ()),
    "hall": ("Ward Office", -6600, -390, "house", ("", 0, 0, 400), 2, 4, 5, ()),
    "workshop": ("Teak & Tool Works", -7330, -400, "stall", ("wood", 3, 24, 60), 0, 3, 3, ()),
    "market": ("Phool Galli Market", -7225, -430, "stall", ("mango", 2, 20, 60), 2, 6, 3, ()),
    "chai": ("Cutting Chai Corner", -6720, -140, "stall", ("chai", 1, 20, 40), 2, 5, 1, ()),
    "maidan": ("Azad Maidan", -7560, -470, "green", None, 6, 5, 4, ()),
    "gateway": ("Gateway of India", -5650, -835, "road", ("boat ride", 5, 24, 70), 2, 8, 2, ((-5644, -872, 27),)),
    "samrat": ("The Samrat Hotel", -5690, -780, "house", ("cake", 6, 14, 70), 0, 4, 2, ((-5641, -873, 27),)),
    "albatross": ("Café Albatross", -5740, -560, "stall", ("coffee", 3, 18, 70), 4, 3, 2, ()),
    "causeway": ("Colaba Causeway", -5640, -500, "stall", ("bangles", 4, 24, 70), 0, 6, 2, ()),
    "dock": ("Sassoon Dock", -4520, 110, "road", ("fish", 3, 18, 70), 2, 5, 3, ()),
    "cooperage": ("Cooperage Bandstand Garden", -6075, -245, "green", None, 6, 3, 2, ()),
    "park": ("Shivaji Park", -17290, -1270, "green", None, 8, 4, 3, ((-17361, -1156, 9),)),
    "phool": ("Dadar Flower Market", -16290, -1597, "stall", ("marigolds", 2, 30, 70), 0, 6, 3, ()),
    "misal": ("Aai's Misal House", -16800, -1400, "stall", ("misal", 4, 18, 70), 4, 3, 2, ()),
    "theatre": ("Natya Griha Theatre", -17220, -1690, "house", ("play ticket", 4, 30, 70), 0, 4, 2, ()),
    "dadar_beach": ("Dadar Chowpatty", -17190, -845, "road", None, 4, 5, 1, ()),
    "bandstand": ("Bandstand", -19650, 590, "road", ("coconut water", 2, 24, 70), 10, 4, 2, ()),
    "carter": ("Carter Road Promenade", -21780, 360, "road", None, 8, 4, 2, ()),
    "kettle": ("The Blue Kettle", -20230, -60, "stall", ("coffee", 4, 18, 70), 4, 3, 2, ()),
    "walls": ("The Painted Lane", -20110, -250, "road", ("print", 5, 16, 70), 0, 4, 3, ()),
    "bazaar": ("Hill Road Bazaar", -20420, -500, "stall", ("samosa", 2, 24, 70), 0, 6, 2, ()),
    "steps": ("Mount Mary Church", -19440, 340, "road", None, 6, 3, 1, ((-19437, 380, 24),)),
    "juhu": ("Juhu Beach", -25010, 60, "sand", ("kulfi", 2, 26, 70), 0, 11, 3, ()),
    "pavbhaji": ("Juhu Pav Bhaji", -25000, -120, "stall", ("pav bhaji", 5, 18, 70), 4, 4, 2, ()),
    "studio": ("Chandni Film Studio", -25560, -1560, "house", ("signed photo", 4, 20, 70), 0, 3, 3, ()),
    "forest": ("National Park Gate", -39890, -3950, "road", ("toy train ride", 2, 20, 70), 6, 5, 4, ((-39908, -3985, 12),)),
    "phoenix_gate": ("Phoenix Marketcity Gate", -23793, -6593, "road", None, 0, 5, 2, ()),
    "poha": ("Park Poha Corner", -39790, -3890, "stall", ("poha", 3, 24, 70), 4, 3, 2, ()),
}
LATER = {"phoenix_gate": "vidyavihar"}  # places that were added when all lines stood: the station whose lanes lead there
r2 = lambda v: round(float(v), 2)
turned = lambda f: round(math.remainder(f, math.tau), 3)


def main():
    server = json.loads((WORLD / "suburbs.json").read_text(encoding="utf8"))
    args = [a for a in sys.argv[1:] if a != "--all"]
    folder = Path(args[0]) if args else ROOT / "web" / "public" / "city" / server["city"]["v"]
    close = lambda x, z: any(math.hypot(x - q[1], z - q[2]) < 4200 for q in P.values())
    tiles = {k: T for k, T in keep.read(folder).items() if close(k[0] * keep.TILE + 250, k[1] * keep.TILE + 250)}
    houses = [Polygon(b[2][0]).buffer(0) for T in tiles.values() for b in T["b"]]
    tree = STRtree(houses)
    ground = {k: STRtree([Polygon(g[1][0], g[1][1:]).buffer(0) for T in tiles.values() for g in T["g"] if g[0] == k]) for k in (WATER, SAND, *GREEN)}
    on = lambda k, x, z, d=0.0: len(ground[k].query(Point(x, z), "dwithin", distance=d)) > 0

    # --- the lanes, as build.py joined them ---
    seen = {}

    def node(p):
        k = (round(p[0] * 4), round(p[1] * 4))
        for a in (0, -1, 1):
            for b in (0, -1, 1):
                if (k[0] + a, k[1] + b) in seen:
                    return seen[k[0] + a, k[1] + b]
        seen[k] = p
        return p
    roads = []
    for T in tiles.values():
        for c, flags, w, pts, high in T["r"]:
            if c == 0 or c <= 3 and high or len(pts) < 2:
                continue
            roads.append((c, w, [node(p) for p in pts], bool(high)))
    count = collections.Counter(p for r in roads for p in set(r[2])) + collections.Counter(p for r in roads for p in (r[2][0], r[2][-1]))
    G, segs = collections.defaultdict(dict), []
    for c, w, pts, high in roads:
        cut = [i for i, p in enumerate(pts) if count[p] > 1 or i in (0, len(pts) - 1)]
        for i, j in zip(cut, cut[1:]):
            part = [pts[i], *shapely.simplify(LineString(pts[i:j + 1]), .6).coords[1:-1], pts[j]]
            for a, b in zip(part, part[1:]):
                if math.dist(a, b) > .05 and not any(houses[int(h)].intersection(LineString([a, b])).length > .8 for h in tree.query(LineString([a, b]), "intersects")):
                    G[a][b] = G[b][a] = (math.dist(a, b), w / 2, c)
                    if not high:
                        segs.append((a, b, w / 2, c))
    lanes = STRtree([LineString(s[:2]) for s in segs])

    # --- the stations: which one a place belongs to, and how far every lane of its graph is from the trains ---
    A = {a["id"]: a for a in server["areas"] if a.get("corr", "W") == "W"}  # these places were given to Western stations before the other lines came, and saved worlds know them so
    A |= {a["id"]: a for a in server["areas"] if a["id"] in LATER.values()}
    later = [(P[k][1], P[k][2], A[v]) for k, v in LATER.items()]
    home = lambda x, z: next((a for u, w, a in later if math.hypot(u - x, w - z) < 400), None) or min((a for a in A.values() if a.get("corr", "W") == "W"), key=lambda a: math.hypot(a["x"] - x, a["z"] - z))
    taken = {}

    def start(a):
        g = a["graph"]
        pts, adj = list(zip(g["n"][::2], g["n"][1::2])), collections.defaultdict(list)
        for p, q, _ in zip(*[iter(g["e"])] * 3):
            adj[p].append(q)
            adj[q].append(p)
        best, heap = {0: 0.0}, [(0.0, 0)]
        while heap:
            d, p = heapq.heappop(heap)
            for q in adj[p] if d <= best[p] else ():
                if (e := d + math.dist(pts[p], pts[q])) < best.get(q, 1e9):
                    best[q] = e
                    heapq.heappush(heap, (e, q))
        taken[a["id"]] = [(s["x"], s["z"], .7) for v in [*a["visit"].values(), *a["work"].values(), a["tickets"]] for s in v] + [(s["x"], s["z"], 3.2) for s in [*a["plots"], *a["nooks"]]] + [(b[0], b[1], 2) for b in a["booths"]] + [
            (p["x"], p["z"], 2.2) for p in a["places"].values() if p["style"] == "stall"]
        return {node(pts[i]): (d, pts[i]) for i, d in best.items() if i >= g["road"]}

    def spread(old):
        best, prev, heap = {n: d for n, (d, _) in old.items()}, {}, [(d, n) for n, (d, _) in old.items()]
        heapq.heapify(heap)
        while heap:
            d, a = heapq.heappop(heap)
            for b, (w, _, _) in G[a].items() if d <= best[a] and d < 5200 else ():
                if d + w < best.get(b, 1e9):
                    best[b], prev[b] = d + w, a
                    heapq.heappush(heap, (d + w, b))
        return best, prev
    reach, out, more = {}, {}, {}
    for pid, (name, cx, cz, sort, shop, sits, stands, works, avoid) in P.items():
        a = home(cx, cz)
        sid = a["id"]
        if sid not in reach:
            old = start(a)
            reach[sid] = (old, *spread(old))
            more[sid] = set()
        old, best, prev = reach[sid]
        for _ in range(4 if sort in ("wall", "road", "sand") else 0):
            # A footpath beside the sea and the road next to it often meet only a kilometre away. People cross where a street comes in: there is a zebra crossing.
            near = [n for n in best if math.hypot(n[0] - cx, n[1] - cz) < 260 and any(c in (1, 2, 6) for _, _, c in G[n].values())]
            pairs = [(abs(best[n] - best[m]), n, m) for i, n in enumerate(near) for m in near[:i] if 3 < math.dist(n, m) < 24 and abs(best[n] - best[m]) > 260 and not len(tree.query(LineString([n, m]), "intersects"))]
            if not pairs:
                break
            _, n, m = max(pairs)
            G[n][m] = G[m][n] = (math.dist(n, m), 1.5, 5)
            best, prev = spread(old)
            reach[sid] = (old, best, prev)
        used, benches = taken[sid], []

        def lane(x, z, far=70):
            """The closest lane that leads to the station: distance to its middle, to its edge, the point, and the lane."""
            c = [(segs[int(i)], shapely.ops.nearest_points(LineString(segs[int(i)][:2]), Point(x, z))[0]) for i in lanes.query(Point(x, z), "dwithin", distance=far)]
            return min(((math.dist((q.x, q.y), (x, z)), (q.x, q.y), s) for s, q in c), key=lambda v: v[0], default=None)

        def free(x, z, gap, walk=True):
            if any(math.hypot(x - u, z - v) < gap + g for u, v, g in [*used, *avoid]) or len(tree.query(Point(x, z), "dwithin", distance=gap + .15)) or on(WATER, x, z, gap) or home(x, z) is not a:
                return False
            q = lane(x, z)
            if not q or q[2][0] not in best or any(math.dist(shapely.ops.nearest_points(LineString(segs[int(i)][:2]), Point(x, z))[0].coords[0], (x, z)) < segs[int(i)][2] + gap * .8 for i in lanes.query(Point(x, z), "dwithin", distance=14)):
                return False
            return not walk or not len(tree.query(LineString([(x, z), q[1]]), "intersects")) and not any(math.hypot(u - q[1][0], v - q[1][1]) < g for u, v, g in avoid)

        def beside(n, gap, off, far, apart, x=cx, z=cz, turn=0.0):
            """Free places beside the lanes around a point, nearest first; the face looks at the lane."""
            got, cand = [], []
            for i in lanes.query(Point(x, z), "dwithin", distance=far):
                p, q, hw, c = segs[int(i)]
                L = math.dist(p, q)
                if c in (0, 7) or p not in best:
                    continue
                for s in np.arange(.5, L, 1.6):
                    for side in (1, -1):
                        nx, nz = (q[1] - p[1]) / L * side, -(q[0] - p[0]) / L * side
                        X, Z = p[0] + (q[0] - p[0]) * s / L + nx * (hw + off), p[1] + (q[1] - p[1]) * s / L + nz * (hw + off)
                        cand.append((math.hypot(X - x, Z - z), X, Z, math.atan2(-nx, -nz)))
            for _, X, Z, f in sorted(cand):
                if len(got) < n and all(math.dist((X, Z), g[:2]) > apart for g in got) and free(X, Z, gap):
                    got.append((X, Z, f + turn))
                    used.append((X, Z, gap))
            return got

        def inside(n, kinds, gap, apart, x=cx, z=cz, far=150):
            """Free places on open ground, not deep inside it: the way from the lane must stay short."""
            g = [(math.hypot(u, v), x + u, z + v) for u in np.arange(-far, far, 3.7) for v in np.arange(-far, far, 3.7)]
            got = []
            for _, X, Z in sorted(g):
                if len(got) < n and any(on(k, X, Z) for k in kinds) and all(math.dist((X, Z), q[:2]) > apart for q in got) and free(X, Z, gap):
                    q = lane(X, Z)[1]
                    got.append((X, Z, math.atan2(X - q[0], Z - q[1])))  # looking away from the street, over the sand or the grass
                    used.append((X, Z, gap))
            return got

        def bench(x, z, f):
            benches.append([r2(x), r2(z), turned(f)])
            return [dict(x=r2(x + d * math.cos(f)), z=r2(z - d * math.sin(f)), face=turned(f), pose="sit") for d in (-.42, .42)]
        spot = lambda q, turn=0.0: dict(x=r2(q[0]), z=r2(q[1]), face=turned(q[2] + turn), pose="stand")
        place = dict(name=name, area=sid, x=r2(cx), z=r2(cz), w=40, d=30, face=0, style="open")
        if sort == "wall":  # on the sea wall, legs over the water; and on the footpath behind it
            visit, work, row = [], [], []
            for x0, z0, t in SEA:
                for k in range(-150, 151, 12):
                    row.append((x0 + k * math.cos(t), z0 - k * math.sin(t), t))
            row = [q for q in row if home(q[0], q[1]) is a and lane(q[0], q[1], 45)]
            row.sort(key=lambda q: abs(q[0] - cx))
            for x, z, t in row[:sits // 2]:
                visit += [dict(x=r2(x + d * math.cos(t)), z=r2(z - d * math.sin(t)), face=turned(t), pose="sit") for d in (-.5, .5)]
            for i, (x, z, t) in enumerate(row[1:2 * (stands + works):2]):
                (visit if i < stands else work).append(spot((x + 3 * math.cos(t) - 2.2 * math.sin(t), z - 3 * math.sin(t) - 2.2 * math.cos(t), t)))
        else:
            open_ = {"sand": (SAND,), "green": GREEN}.get(sort)
            if sort == "stall":
                got = beside(1, 1.75, 1.95, 160, 0)
                x, z, f = got[0]
                place.update(x=r2(x), z=r2(z), w=3, d=2.4, face=turned(f), style="stall")
                work = [dict(x=r2(x - .9 * math.sin(f)), z=r2(z - .9 * math.cos(f)), face=turned(f), pose="stand")] + [spot(q) for q in beside(works - 1, .55, 1, 60, 1.5, x, z)]
                visit = [spot(q, math.pi) for q in beside(stands, .55, 1, 60, 1.5, x, z)] + [s for q in beside(sits // 2, .95, 1.5, 90, 3, x, z) for s in bench(*q)]
            elif open_:
                visit = [s for q in inside(sits // 2, open_, .95, 7) for s in bench(*q)] + [spot(q) for q in inside(stands, open_, .6, 6)]
                work = [spot(q) for q in inside(works, open_, .7, 9)]
                if shop:  # a cart on the sand
                    q = work[0]
                    place["cart"] = [q["x"], q["z"], q["face"]]
            else:
                board = beside(1, .8, .9, 200, 0) if sort == "house" else []
                visit = [spot(q, math.pi) for q in beside(stands, .55, 1, 130, 2.5)] + [s for q in beside(sits // 2, .95, 1.5, 160, 6) for s in bench(*q)]
                work = [spot(q) for q in beside(works, .55, 1, 130, 3)]
                if sort == "house":  # its board stands beside the street, in front of it
                    x, z, f = board[0]
                    place.update(style="shop", w=30, d=24, board=[r2(x), r2(z), turned(f)])
            if sort in ("sand", "green"):
                s = visit[0]
                place.update(x=s["x"], z=s["z"])
        assert len(visit) >= 3 and len(work) == works, (pid, len(visit), len(work))
        for s in [*visit, *work]:  # the lanes around every spot, and the way there from the station
            q = lane(s["x"], s["z"], 80)
            assert q and q[2][0] in best, (pid, s)
            want = {q[2][0], q[2][1], *(n for i in lanes.query(Point(s["x"], s["z"]), "dwithin", distance=30) for n in segs[int(i)][:2] if n in best)}
            for n in want:
                while n in prev and n not in more[sid]:
                    more[sid].add(n)
                    n = prev[n]
                more[sid].add(n)
        out[pid] = dict(place=place, shop=shop, visit=visit, work=work, benches=benches)
        print(f"{pid:12} {sid:12} {best[lane(visit[0]['x'], visit[0]['z'], 80)[2][0]]:5.0f} m  {len(visit)} visit {len(work)} work", place["x"], place["z"])
    paths = {}
    for sid, new in more.items():
        old = reach[sid][0]
        names = {n: i for i, n in enumerate(sorted(new))}
        e = [v for a in names for b, (_, hw, c) in G[a].items() if b in names and a < b and not (a in old and b in old) for v in (names[a], names[b], round(hw * 10) + (1000 if c <= 3 else 0))]
        j = [v for n, i in names.items() if len(G[n]) > 2 and any(c <= 3 for _, _, c in G[n].values()) for v in (i, round(10 * max(hw for _, hw, _ in G[n].values())))]
        paths[sid] = dict(n=[r2(v) for n in names for v in (old[n][1] if n in old else n)], e=e, j=j)  # a lane that the station knows already keeps its very numbers
    f = WORLD / "extra.json"
    if "--all" not in sys.argv and f.exists():  # places that people know stay exactly where they are: only new ones are added
        old = json.loads(f.read_text(encoding="utf8"))
        out, paths = {k: old["places"].get(k, v) for k, v in out.items()}, {k: old["lanes"].get(k, v) for k, v in paths.items()}
    f.write_text(json.dumps(dict(places=out, lanes=paths), separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    print(f.stat().st_size // 1024, "kB", {k: len(v["n"]) // 2 for k, v in paths.items()})


if __name__ == "__main__":
    main()
