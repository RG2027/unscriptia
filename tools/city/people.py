"""The part of the map that people use: for every station its platforms, a footbridge from west to east, the lanes around it, homes, work, places to go, and the bus lines."""
import collections
import heapq
import math
import re

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

REACH = 2100  # metres along the lanes from the station
# Invented names: only what is public (stations, streets, parks, grounds, offices) carries its real name for the people who live here.
EAT = {"andheri": ("Cutting Corner Chai", "Andheri Dosa Junction"), "jogeshwari": ("Cave Road Chai", "Four Brothers Misal"), "rammandir": ("Footbridge Chai", "New Platform Poha"), "goregaon": ("Aarey Lassi Stop", "Exhibition Vada Pav"),
       "malad": ("Marve Road Chai", "Link Road Pav Bhaji"), "kandivali": ("Village Chai Point", "Hot Tawa Dosa"), "borivali2": ("Last Fast Chai", "Forest Gate Misal"), "dahisar": ("Check Naka Chai", "River Bank Bhel"),
       "miraroad": ("Mira Midnight Chai", "Kebab Lane Rolls"), "bhayandar": ("Salt Pan Chai", "Creek View Thali"), "naigaon": ("Island Chai Stop", "Naigaon Fish Plate"), "vasai": ("Fort Road Chai", "Vasai Banana Stall"),
       "nallasopara": ("Stupa Chai House", "Achole Vada Pav"), "virar": ("Terminus Chai", "Jivdani Snack Corner")}
SELLS = [("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("lassi", 3, 30, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70)]
FILLS = [("dosa", 4, 26, 70), ("misal", 4, 26, 70), ("poha", 3, 26, 70), ("vada pav", 3, 30, 70), ("pav bhaji", 5, 24, 70), ("dosa", 4, 26, 70), ("misal", 4, 26, 70), ("bhel", 3, 26, 70), ("samosa", 3, 26, 70), ("thali", 5, 24, 70), ("fish", 5, 24, 70), ("fruit", 2, 30, 70), ("vada pav", 3, 30, 70), ("samosa", 3, 26, 70)]
# What must be found if it is there: the big names people expect.
WANT = {"goregaon": r"nesco", "andheri": r"infiniti mall|solitaire|mindspace", "malad": r"mindspace|infiniti", "jogeshwari": r"oberoi splendor|cave", "kandivali": r"growel|centrium", "borivali2": r"sky city|national park"}


def build(ways, points, areas, roads, lines, road_tree, built, names, tree, ground, water, clear, zof, xs, stops, label, at, tile, log):
    from __main__ import line, number, seed, surface
    from regions import STATIONS
    r2 = lambda v: round(float(v), 2)
    plats = []
    for e in ways.values():
        if e["tags"].get("railway") == "platform":
            if e["nodes"][0] != e["nodes"][-1]:  # drawn as one line: give it a width, away from the nearest track
                g = LineString(line(e))
                c = g.interpolate(.5, normalized=True)
                away = 1 if c.y > min((zof(i, c.x) for i in range(4)), key=lambda z: abs(z - c.y)) else -1
                p = Polygon([*g.coords, *[(x, z + 5 * away) for x, z in reversed(g.coords)]]).buffer(0)
            else:
                p = surface(e)
            if p is not None and p.area > 60 and p.geom_type == "Polygon":
                plats.append(p)

    # --- the lanes as a graph. Every bend is a node; an edge knows how wide the lane is. ---
    walkable = [i for i, r in enumerate(roads) if r["c"] != 0 or not r["lift"]]
    G = collections.defaultdict(dict)  # node: {node: (metres, half width, road)}
    P = {}
    for i in walkable:
        r = roads[i]
        pts = list(shapely.simplify(lines[i], .6).coords)
        ids = [r["a"]] + [(i, k) for k in range(1, len(pts) - 1)] + [r["b"]]
        for k, q in zip(ids, pts):
            P[k] = (float(q[0]), float(q[1]))
        for (a, p), (b, q) in zip(zip(ids, pts), zip(ids[1:], pts[1:])):
            d = math.dist(p, q)
            if d > .05 and (b not in G[a] or G[a][b][0] > d):
                G[a][b] = G[b][a] = (d, r["w"] / 2, i)

    def reach(start, limit, weight=None):
        best, prev, heap = {start: 0.0}, {}, [(0.0, 0, start)]
        n = 0
        while heap:
            d, _, a = heapq.heappop(heap)
            if d > best[a]:
                continue
            for b, (w, _, i) in G[a].items():
                e = d + (weight(w, i) if weight else w)
                if e < limit and e < best.get(b, 1e9):
                    best[b], prev[b] = e, a
                    n += 1
                    heapq.heappush(heap, (e, n, b))
        return best, prev

    def way(prev, n):
        out = [n]
        while n in prev:
            n = prev[n]
            out.append(n)
        return out[::-1]

    out, stations, buses = [], [], []
    route_ways = {}
    for e in areas.values():
        if e["tags"].get("route") == "bus" and e["tags"].get("ref"):
            route_ways[e["id"]] = (e["tags"], {"w" + str(m["ref"]) for m in e["members"] if m["type"] == "way"})
    by_way = collections.defaultdict(set)
    for i, r in enumerate(roads):
        by_way[r["way"]].add(i)

    for num, (sid, name, lat) in enumerate(STATIONS):
        x0 = at(72.85, lat)[0]
        mine = [p for p in plats if abs(p.centroid.x - x0) < 330 and p.bounds[2] - p.bounds[0] > 60 and min(abs(p.centroid.y - zof(i, p.centroid.x)) for i in range(4)) < 28]
        # A platform that nobody has drawn yet is put where it must be: outside the slow northbound track, or between two tracks that stand apart for it.
        def side_of(k, xq):
            z, c = zof(k, xq), []
            for p in mine:
                g = p.intersection(LineString([(xq, -9e4), (xq, 9e4)]))
                if not g.is_empty:
                    c.append(min(abs(g.bounds[1] - z), abs(g.bounds[3] - z)))
            return min(c, default=99) < 7
        mid = sorted(p.centroid.x for p in mine)[len(mine) // 2] if mine else x0
        for k in (0, 1):
            if not side_of(k, mid):
                X = np.arange(mid - 125, mid + 126, 10)
                gaps = [(min(zof(i, x) - zof(i + 1, x) for x in X) - 3.4, i) for i in ({k - 1, k} & {0, 1, 2})]
                wide, i = max(gaps)
                if wide > 5:  # an island platform between two tracks
                    p = Polygon([*((x, zof(i, x) - 1.7) for x in X), *((x, zof(i + 1, x) + 1.7) for x in X[::-1])])
                elif k == 0:
                    p = Polygon([*((x, zof(0, x) + 1.7) for x in X), *((x, zof(0, x) + 8.7) for x in X[::-1])])
                else:
                    continue
                log("  drew a platform for track", k, "at", name)
                mine.append(p)
        # The middle of the stop is the middle of the platforms beside the slow tracks.
        near = sorted(mine, key=lambda p: min(abs(p.centroid.y - zof(i, p.centroid.x)) for i in (0, 1)))[:2]
        lo, hi = max(p.bounds[0] for p in near), min(p.bounds[2] for p in near)
        if hi - lo < 120:
            lo, hi = near[0].bounds[0], near[0].bounds[2]
        xc = (lo + hi) / 2
        half = min(118, (hi - lo) / 2 - 8)

        def band(p, x):
            g = p.intersection(LineString([(x, -9e4), (x, 9e4)]))
            return (g.bounds[1], g.bounds[3]) if not g.is_empty else None

        # For each track the platform beside it, and on which side of the train it is.
        beside = []
        for k in range(4):
            z = zof(k, xc)
            c = [(abs((b[0] if b[0] > z else b[1]) - z), j, 1 if b[0] > z else -1) for j, p in enumerate(mine) if (b := band(p, xc)) and not b[0] < z < b[1]]
            d, j, side = min(c, default=(99, None, 1))
            beside.append((j, side) if d < 7 else None)
        if beside[0] is None or beside[1] is None:
            raise SystemExit("no platform beside the slow tracks at " + name)
        used = sorted({b[0] for b in beside if b})

        # --- the footbridge: near the south end, where both ends come down close to a lane ---
        zs = [zof(i, xc) for i in range(4)] + [v for p in mine for v in (p.bounds[1], p.bounds[3])]
        best = None
        for off in range(10, 58, 4):
            bx = xc + half - off + 14
            ends = []
            for s in (1, -1):
                edge = max(zs) if s > 0 else min(zs)
                for d in range(5, 60, 5):
                    z = edge + s * d
                    foot = (bx - 14, z)
                    if len(tree.query(box(bx - 15, z - 1.6, bx + 2, z + 1.6), "intersects")):
                        continue
                    j = road_tree.query_nearest(Point(foot), max_distance=170, all_matches=False)
                    for i in (int(v) for v in j):
                        q = lines[i].interpolate(lines[i].project(Point(foot)))
                        walls = len(tree.query(LineString([foot, (q.x, q.y)]), "intersects"))
                        cost = q.distance(Point(foot)) + d * .7 + walls * 60
                        if roads[i]["lift"] or roads[i]["c"] in (0, 7):
                            cost += 150
                        ends.append((cost, s, z, i))
            w, e = min((q for q in ends if q[1] > 0), default=None), min((q for q in ends if q[1] < 0), default=None)
            if w and e and (best is None or w[0] + e[0] < best[0]):
                best = (w[0] + e[0], bx, w, e)
        if not best:
            raise SystemExit("no footbridge fits at " + name)
        _, bx, wend, eend = best
        fx = bx - 14

        # --- everything within reach of either foot, over the bridge ---
        nodes, nid = {}, {}

        def add(key, p):
            if key not in nid:
                nid[key] = len(nid)
                nodes[key] = (r2(p[0]), r2(p[1]))
            return key
        edges = []
        link = lambda a, b, hw=0.0: edges.append((nid[a], nid[b], hw))
        for s, end in ((1, wend), (-1, eend)):
            a, b = add(("deck", s), (bx, end[2])), add(("foot", s), (fx, end[2]))
            link(a, b)
        deck = sorted([(end[2], ("deck", s)) for s, end in ((1, wend), (-1, eend))])
        feet = []
        for j in used:
            b = band(mine[j], fx) or band(mine[j], xc)
            z = (b[0] + b[1]) / 2
            feet.append(r2(z))
            deck.append((z, add(("deck", "p", j), (bx, z))))
            link(add(("deck", "p", j), (bx, z)), add(("pf", j), (fx, z)))
            last = ("pf", j)
            for x in np.arange(fx - 14, xc - half, -14):
                if c := band(mine[j], x):
                    k = add(("pf", j, round(x)), (x, (c[0] + c[1]) / 2))
                    link(last, k)
                    last = k
        deck.sort()
        for a, b in zip(deck, deck[1:]):
            link(a[1], b[1])
        station_nodes = len(nid)

        seen, prevs, first = {}, {}, {}
        for s, end in ((1, wend), (-1, eend)):
            i, foot = end[3], Point(fx, end[2])
            k = min((n for n in (roads[i]["a"], roads[i]["b"], *[(i, q) for q in range(1, 60)]) if n in P), key=lambda n: math.dist(P[n], (foot.x, foot.y)))
            first[s] = k
            seen[s], prevs[s] = reach(k, REACH)
        west_side = lambda n: P[n][1] > zof(1, P[n][0])
        cost = {n: min(seen[1].get(n, 1e9), seen[-1].get(n, 1e9)) for n in {*seen[1], *seen[-1]}}

        # --- places. A spot is beside a lane, clear of every wall. ---
        by_road = collections.defaultdict(list)
        for n in cost:
            for m, (_, _, i) in G[n].items():
                if m in cost:
                    by_road[i].append(cost[n])
        by_road = {i: min(v) for i, v in by_road.items()}
        taken = []

        def free(x, z, gap):
            return all(math.hypot(x - a, z - b) > gap + g for a, b, g in taken)

        def beside_road(i, s, o, gap, side):
            L = lines[i]
            a, b = L.interpolate(s), L.interpolate(min(L.length, s + .5) if s + .5 < L.length else s - .5)
            t = 1 if s + .5 < L.length else -1
            d = a.distance(b) or 1
            nx, nz = (b.y - a.y) / d * t * side, -(b.x - a.x) / d * t * side
            x, z = a.x + nx * (roads[i]["w"] / 2 + o), a.y + nz * (roads[i]["w"] / 2 + o)
            return (x, z, math.atan2(-nx, -nz)) if free(x, z, gap) and clear([(x, z)], gap) else None

        def spots_near(c, n, gap=.55, far=60, o=1.0, min_apart=1.5, take=True):
            """Standing places beside the lanes around a point, nearest first."""
            got = []
            idx = [int(i) for i in road_tree.query(Point(c), "dwithin", distance=far) if int(i) in by_road and not roads[int(i)]["lift"] and roads[int(i)]["c"] in (1, 2, 3, 4, 5, 6)]
            cand = []
            for i in idx:
                for s in np.arange(1.5, max(1.6, lines[i].length - 1), 1.7):
                    q = lines[i].interpolate(s)
                    cand.append((math.hypot(q.x - c[0], q.y - c[1]), i, float(s)))
            for d, i, s in sorted(cand)[:400]:
                for side in (1, -1):
                    if len(got) < n and (q := beside_road(i, s, o, gap, side)) and all(math.dist(q[:2], g[:2]) > min_apart for g in got):
                        got.append(q)
                if len(got) >= n:
                    break
            if take:
                taken.extend((x, z, gap) for x, z, _ in got)
            return got
        spot = lambda q, pose="stand", turn=0.0: dict(x=r2(q[0]), z=r2(q[1]), face=round(math.remainder(q[2] + turn, math.tau), 3), pose=pose)
        places, visit, work, shops, benches, tables, trades = {}, {}, {}, {}, [], [], {}

        def seat_pair(c):
            """A bench beside a lane, for two."""
            q = spots_near(c, 1, .9, 90, 1.5)
            if not q:
                return []
            x, z, f = q[0]
            benches.append([r2(x), r2(z), round(f, 3)])
            return [dict(x=r2(x + d * math.cos(f)), z=r2(z - d * math.sin(f)), face=round(f, 3), pose="sit") for d in (-.42, .42)]

        def place(kind, title, c, w, d, style, sit=1, stand=5, far=60):
            v = [s for _ in range(sit) for s in seat_pair(c)] + [spot(q, turn=(0 if kind == "eat" else math.pi) if style != "open" else 0) for q in spots_near(c, stand, far=far)]
            wk = [spot(q) for q in spots_near(c, 3, far=far)]
            if len(v) < 3 or not wk:
                return None
            key = f"{sid}_{kind}"
            m = v[0]
            places[key] = dict(name=title, x=r2(c[0]), z=r2(c[1]), w=w, d=d, face=0, style=style)
            visit[key], work[key], trades[kind] = v, wk, key
            return key

        # The station: benches on the slow platform, and people who wait outside on both sides.
        pf = used[0]
        st_visit = []
        for n_, x in enumerate(np.arange(xc + half - 60, xc - half + 10, -26)):
            c = band(mine[pf], x)
            if c and len(st_visit) < 8:
                z = (c[0] + c[1]) / 2
                benches.append([r2(x), r2(z), 0.0])
                st_visit += [dict(x=r2(x + d), z=r2(z), face=0.0, pose="sit") for d in (-.42, .42)]
        outside = [spot(q) for s, end in ((1, wend), (-1, eend)) for q in spots_near((fx, end[2] + s * 6), 4, far=110)]
        key = f"{sid}_station"
        places[key] = dict(name=f"{name} Station", x=r2(xc), z=r2(zof(1, xc)), w=round(2 * half), d=30, face=0, style="station")
        visit[key], work[key] = st_visit + outside[::2], outside[1::2] or outside
        shops[key] = ("platform tea", 2, 40, 80)

        # Something to eat, one stall on each side.
        for kind, title, sells, s, end in (("chai", EAT[sid][0], SELLS[num], 1, wend), ("food", EAT[sid][1], FILLS[num], -1, eend)):
            c = (P[first[s]][0], P[first[s]][1])
            got = spots_near((c[0] - 14, c[1] + s * 25), 1, 1.7, 260, 1.9)
            if not got:
                continue
            x, z, f = got[0]
            k = f"{sid}_{kind}"
            places[k] = dict(name=title, x=r2(x), z=r2(z), w=3, d=2.4, face=round(f, 3), style="stall")
            around = spots_near((x, z), 7, .55, 40)
            visit[k] = [spot(q) for q in around] + seat_pair((x, z))
            work[k] = [dict(x=r2(x - .9 * math.sin(f)), z=r2(z - .9 * math.cos(f)), face=round(f, 3), pose="stand")]
            shops[k] = sells

        # A booking office on each side, and the police post. Nobody boards without a ticket.
        booths, tickets, police = [], [], None
        for s, end in ((1, wend), (-1, eend)):
            for kind in ("tickets", "police") if s > 0 else ("tickets",):
                got = spots_near((fx, end[2] + s * 5), 1, 1.9, 420, 2.2)
                if not got:
                    log("  no room for", kind, "at", name, s)
                    continue
                x, z, f = got[0]
                booths.append([r2(x), r2(z), round(f, 3), kind])
                row = [dict(x=r2(x + 1.75 * math.sin(f) + d * math.cos(f)), z=r2(z + 1.75 * math.cos(f) - d * math.sin(f)), face=round(math.remainder(f + math.pi, math.tau), 3), pose="stand") for d in (-.95, 0, .95)]
                if kind == "tickets":
                    tickets += row
                else:
                    k = police = f"{sid}_police"
                    places[k] = dict(name=f"{name} Police Post", x=r2(x), z=r2(z), w=3, d=2.4, face=round(f, 3), style="stall")
                    visit[k], work[k] = row, row[:1]
        named = [(k, p, t) for k, p, t in ground if label(t)]
        dist = lambda p: min((by_road[int(i)] for i in road_tree.query(p, "dwithin", distance=30) if int(i) in by_road), default=1e9)
        parks = sorted(((dist(p), k, p, t) for k, p, t in named if k in ("grass", "pitch", "wood") and not re.search("salt|pan\\b|plot", label(t).lower()) and 500 < p.area < 200000 and abs(p.centroid.x - xc) < REACH and p.distance(Point(xc, zof(1, xc))) < REACH), key=lambda q: q[0])
        for d, k, p, t in parks[:6]:
            if d < 1400 and "park" not in trades:
                c = p.exterior.interpolate(p.exterior.project(Point(xc, zof(1, xc)))) if p.geom_type == "Polygon" else p.centroid
                place("park", label(t, 44), (c.x, c.y), 40, 40, "open", 3, 5, 90)

        def pick(kind, match, title=None, best=None, **kw):
            """The best named building or ground of a sort within reach."""
            c = []
            for p, t in things:
                n = label(t, 44)
                famous = bool(best and n and re.search(best, n.lower()))
                if n and n.lower() != name.lower() and match(t, n.lower()) and (d := dist(p)) < (REACH - 60 if famous else 1400):
                    c.append((d - (2500 if famous else 0) - min(500, p.area / 12), n, p))
            for _, n, p in sorted(c, key=lambda q: q[:2])[:5]:
                q = p.centroid
                if place(kind, title or n, (q.x, q.y), 30, 24, "shop", far=max(60, math.sqrt(p.area) * .75 + 25), **kw):
                    return
        things = [(p, t) for k, p, t in ground if t.get("name")] + [(p, t) for p, t in names if p.distance(Point(xc, zof(1, xc))) < REACH]
        office = lambda t, n: t.get("office") or t.get("landuse") in ("commercial", "industrial") or t.get("building") in ("office", "commercial") or re.search(r"business|corporate|tech|it park|knowledge|industrial estate|nesco|chambers", n)
        pick("office", office, best=WANT.get(sid))
        pick("mall", lambda t, n: t.get("shop") in ("mall", "supermarket", "department_store") or re.search(r"\bmall\b|market|shopping|bazaar|plaza", n))
        pick("school", lambda t, n: t.get("amenity") in ("school", "college", "library") or t.get("building") in ("school", "college") or re.search(r"school|college|vidyala", n))
        pick("clinic", lambda t, n: t.get("amenity") in ("hospital", "clinic") or t.get("building") == "hospital" or "hospital" in n)
        pick("temple", lambda t, n: t.get("amenity") == "place_of_worship" or t.get("building") in ("temple", "church", "mosque") or re.search(r"mandir|temple|church|masjid|derasar", n))
        # The busiest named street: S.V. Road, Station Road and their like.
        street = collections.Counter()
        for i, d in by_road.items():
            if roads[i]["name"] and roads[i]["c"] in (1, 2, 3, 4) and d < 700:
                street[roads[i]["name"]] += lines[i].length * (3 if roads[i]["c"] < 4 else 1) / (200 + d)
        if street:
            title = street.most_common(1)[0][0]
            i = min((i for i in by_road if roads[i]["name"] == title), key=lambda i: by_road[i])
            q = lines[i].centroid
            place("street", title, (q.x, q.y), 60, 12, "open", 1, 6, 120)

        # --- homes, and places to build ---
        homes = []
        cand = [int(j) for j in tree.query(Point(xc, zof(1, xc)), "dwithin", distance=1500)]
        rnd = seed(sid)
        rnd.shuffle(cand)
        cand.sort(key=lambda j: built[j][0].distance(Point(xc, zof(1, xc))) > 700)  # close ones first
        for want_west in (True, False) * 9:
            for j in cand:
                p, kind, h = built[j]
                if kind > 2 or p.area < 34 or (p.centroid.y > zof(1, p.centroid.x)) != want_west or p.distance(Point(xc, zof(1, xc))) < 60:
                    continue
                i = road_tree.query_nearest(p, max_distance=8, all_matches=False)
                if not len(i) or int(i[0]) not in by_road or by_road[int(i[0])] > 1700 or roads[int(i[0])]["lift"] or roads[int(i[0])]["c"] in (0, 1):
                    continue
                L = lines[int(i[0])]
                a, b = shapely.ops.nearest_points(p, L)
                d = a.distance(b)
                if d < 1.3:
                    continue
                f = math.atan2(b.x - a.x, b.y - a.y)
                door = (a.x + math.sin(f) * .75, a.y + math.cos(f) * .75)
                if not free(*door, 6 if len(homes) < 8 else 3) or len(tree.query(Point(door), "dwithin", distance=.45)):
                    continue
                homes.append(dict(x=r2(a.x), z=r2(a.y), face=round(f, 3), door=[r2(door[0]), r2(door[1])]))
                taken.append((*door, 1.2))
                cand.remove(j)
                break
        homes = homes[:12]

        def sites(n, gap, o, out_, near_, spread):
            got = []
            order = sorted((d, i) for i, d in by_road.items() if near_ < d < 1000 and roads[i]["c"] in (3, 4, 5, 6) and not roads[i]["lift"] and lines[i].length > 8)
            for d, i in order:
                for s in np.arange(3, lines[i].length - 2, 5):
                    for side in (1, -1):
                        if q := beside_road(i, float(s), o, gap, side):
                            x, z, f = q
                            door = (x + math.sin(f) * out_, z + math.cos(f) * out_)
                            if all(math.dist((x, z), (g["x"], g["z"])) > spread for g in got):
                                got.append(dict(x=r2(x), z=r2(z), face=round(f, 3), door=[r2(door[0]), r2(door[1])]))
                                taken.append((x, z, gap))
                                break
                    if len(got) >= n:
                        return got
            return got
        plots = sites(7, 3.3, 3.9, 4.0, 60, 40)
        nooks = sites(10, 1.1, 1.5, 1.3, 40, 45)

        # --- the walking graph that the server gets: only the lanes that lead somewhere, and the main ones ---
        targets = [(s["x"], s["z"]) for v in [*visit.values(), *work.values()] for s in v] + [tuple(h["door"]) for h in [*homes, *plots, *nooks]]
        keep = set()
        kn = [n for n in cost]
        kt = STRtree([Point(P[n]) for n in kn])
        for n in kn:
            if cost[n] < 420:
                keep.add(n)
        for t in targets:
            for j in kt.query(Point(t), "dwithin", distance=45):
                keep.add(kn[int(j)])
            for s in (1, -1):
                n = min((kn[int(j)] for j in kt.query_nearest(Point(t))), key=lambda n: seen[s].get(n, 1e9))
                if n in seen[s]:
                    keep.update(way(prevs[s], n))
        for n in keep:
            add(("road", n), P[n])
        done = set()
        for n in keep:
            for m, (d, hw, i) in G[n].items():
                if m in keep and (m, n) not in done:
                    done.add((n, m))
                    link(("road", n), ("road", m), round(hw, 1) + (100 if roads[i]["c"] <= 3 else 0))
        # Corners with zebra crossings and signals.
        corners = [v for n in keep if isinstance(n, int) and len(G[n]) > 2 and any(roads[i]["c"] <= 3 for _, _, i in G[n].values()) for v in (nid[("road", n)], round(10 * max(hw for _, hw, _ in G[n].values())))]
        for s in (1, -1):
            link(("foot", s), ("road", first[s]))

        # Where people wait for a train, beside every track: offsets from the middle of the stop.
        doors = {}
        for k in range(4):
            if beside[k] is None:
                continue
            j, side = beside[k]
            row = []
            for m in range(17, -18, -1):  # the doors of a train of twelve coaches that stops in the middle
                x = xc + 6.9 * (m + .5)
                if x < fx - 4 and x > xc - half + 2 and (c := band(mine[j], x)):
                    z = c[0] + .75 if side > 0 else c[1] - .75
                    row.append(dict(x=r2(x), z=r2(z), face=round(math.pi if side > 0 else 0.0, 3), pose="stand"))
            doors[k] = row[:16]

        out.append(dict(id=sid, name=name, x=r2(xc), z=r2(zof(1, xc)), places=places, shops=shops, visit=visit, work=work, homes=homes, plots=plots, nooks=nooks, benches=benches, tables=tables, trades=trades, booths=booths, tickets=tickets,
                        doors=doors, graph=dict(n=[v for p in nodes.values() for v in p], e=[v for a, b, hw in edges for v in (a, b, round(hw * 10))], road=station_nodes, j=corners)))
        stations.append(dict(id=sid, name=name, x=r2(xc), half=r2(half), plats=[[[r2(a), r2(b)] for a, b in shapely.simplify(p, .3).exterior.coords[:-1]] for p in mine], bridge=dict(x=r2(bx), z=[r2(eend[2]), r2(wend[2])], feet=feet), booths=booths, name_side=[r2(wend[2]), r2(eend[2])]))

        # --- the buses: real lines that pass here, driven along the real streets ---
        wide = lambda w, i: w * (1 if roads[i]["c"] < 4 else 2.2 if roads[i]["c"] == 4 else 9)
        chosen = 0
        for s in (1, -1):
            start = min((n for n in seen[s] if isinstance(n, int) and any(roads[i]["c"] <= 4 and not roads[i]["lift"] for _, _, i in G[n].values())), key=lambda n: seen[s][n] + (0 if any(roads[i]["c"] <= 3 for _, _, i in G[n].values()) else 90), default=None)
            if start is None:
                continue
            lines_here, seen_ref = [], set()
            for tags, rw in route_ways.values():
                ref = str(tags["ref"])[:8]
                mine_r = set().union(*[by_way[w] for w in rw if w in by_way]) if rw else set()
                if ref in seen_ref or not mine_r or not any(i in mine_r for i in by_road if by_road[i] < 420 and (roads[i]["p"][0][1] > zof(1, roads[i]["p"][0][0])) == (s > 0)):
                    continue
                seen_ref.add(ref)
                lines_here.append((ref, label(dict(name=tags.get("to") or ""), 26), mine_r))
            lines_here = sorted(lines_here, key=lambda q: -len(q[2]))[:3]
            while len(lines_here) < 2:
                lines_here.append((None, "", set()))
            ways_used = []
            for ref, to, rw in lines_here:
                w = lambda d, i, rw=rw: wide(d, i) * (.25 if i in rw else 1)
                b, prev = reach(start, 3600, w)
                # Far from here, on its own streets, and not where the last line already goes.
                far = [n for n in b if isinstance(n, int) and (not rw or any(i in rw for _, _, i in G[n].values())) and any(roads[i]["c"] <= 4 for _, _, i in G[n].values()) and (P[n][1] > zof(1, P[n][0])) == (s > 0)]
                if not far:
                    continue
                score = lambda n: min(2600, math.dist(P[n], P[start])) + .6 * min([900] + [math.dist(P[n], q) for q in ways_used])
                n = max(far, key=score)
                path = way(prev, n)
                L = LineString([P[k] for k in path]) if len(path) > 1 else None
                if L is None or L.length < 500:
                    continue
                ways_used.append(P[n])
                hw = [G[a][b_][1] for a, b_ in zip(path, path[1:])]
                pts = shapely.simplify(L, .8)
                halts = []
                for x, z, title in stops:
                    q = Point(x, z)
                    if L.distance(q) < 16:
                        d = L.project(q)
                        if 130 < d < L.length - 90 and all(abs(d - g[0]) > 210 for g in halts):
                            halts.append((round(d), title))
                end = roads[min((i for _, _, i in G[n].values()), key=lambda i: roads[i]["c"])]["name"] or name + (" West" if s > 0 else " East")
                buses.append(dict(at=num, side=s, ref=ref or f"{name[:1].upper()}{len(buses) % 9 + 1}", to=to or end, real=bool(ref), path=[[r2(a), r2(b)] for a, b in pts.coords], half=round(float(np.median(hw)), 1), halts=[h[0] for h in sorted(halts)]))
                chosen += 1
        log(name, "| places", len(places), "homes", len(homes), "plots", len(plots), "nooks", len(nooks), "| nodes", len(nid), "| bridge", r2(wend[2] - eend[2]), "m | buses", [(b["ref"], b["to"]) for b in buses if b["at"] == num], "|", [p["name"] for p in places.values()][3:])
    return dict(server=dict(areas=out), browser=dict(stations=stations, buses=buses))
