"""The part of the map that people use: for every station its platforms, a footbridge from west to east, the lanes around it, homes, work, places to go, and the bus lines."""
import collections
import heapq
import math
import re

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

FAST = {"csmt", "byculla", "dadarc", "kurla", "ghatkopar", "mulund", "thane", "diva", "dombivli", "kalyan"}  # fast trains of the Central line stop here (FAST_C in railway.py): all four tracks need a platform
REACH = 2100  # metres along the lanes from the station
# Invented names: only what is public (stations, streets, parks, grounds, offices) carries its real name for the people who live here.
EAT = {"andheri": ("Cutting Corner Chai", "Andheri Dosa Junction"), "jogeshwari": ("Cave Road Chai", "Four Brothers Misal"), "rammandir": ("Footbridge Chai", "New Platform Poha"), "goregaon": ("Aarey Lassi Stop", "Exhibition Vada Pav"),
       "malad": ("Marve Road Chai", "Link Road Pav Bhaji"), "kandivali": ("Village Chai Point", "Hot Tawa Dosa"), "borivali2": ("Last Fast Chai", "Forest Gate Misal"), "dahisar": ("Check Naka Chai", "River Bank Bhel"),
       "miraroad": ("Mira Midnight Chai", "Kebab Lane Rolls"), "bhayandar": ("Salt Pan Chai", "Creek View Thali"), "naigaon": ("Island Chai Stop", "Naigaon Fish Plate"), "vasai": ("Fort Road Chai", "Vasai Banana Stall"),
       "nallasopara": ("Stupa Chai House", "Achole Vada Pav"), "virar": ("Terminus Chai", "Jivdani Snack Corner"),
       "churchgate": ("First Stop Chai", "Office Hour Sandwich"), "marinelines": ("Sea Breeze Chai", "Five Gardens Pav Bhaji"), "charniroad": ("Opera Corner Chai", "Pearl Lane Bhel"), "grantroad": ("Lamp Bazaar Chai", "Old Cinema Rolls"),
       "mumbaicentral": ("Night Express Chai", "Depot Road Thali"), "mahalaxmi": ("Dhobi Lane Chai", "Racecourse Vada Pav"), "lowerparel": ("Mill Gate Chai", "Weavers' Misal"), "prabhadevi": ("Chimney Chai", "Bridge End Poha"),
       "dadar2": ("Flower Lane Chai", "Kabutar Corner Misal"), "matungaroad": ("Banyan Chai", "Filter Coffee Dosa"), "mahim": ("Causeway Chai", "Fisher Lane Plate"), "bandra2": ("Hill Side Chai", "Reclamation Rolls"),
       "khar": ("Khar Danda Chai", "Linking Lane Sandwich"), "santacruz": ("Runway Chai", "Vakola Vada Pav"), "vileparle": ("Biscuit Lane Chai", "Hanuman Road Dosa"),
       "csmt": ("Clock Tower Chai", "Eighteen Platforms Pav Bhaji"), "masjid": ("Spice Market Chai", "Dry Fruit Lane Samosa"), "sandhurst": ("Upper Deck Chai", "Iron Bridge Vada Pav"), "sandhursth": ("High Platform Chai", "Dongri Corner Rolls"), "byculla": ("Zoo Gate Chai", "Mustafa Lane Kebab Rolls"),
       "chinchpokli": ("Drum Lane Chai", "Chawl Corner Poha"), "curreyroad": ("Mill Whistle Chai", "Racing Lane Misal"), "parel": ("Workshop Gate Chai", "Hospital Road Thali"), "dadarc": ("Platform Eight Chai", "Hindmata Vada Pav"), "matunga": ("Five Gardens Coffee", "Temple Street Dosa"),
       "sion": ("Fort Steps Chai", "Circle Pav Bhaji"), "kurla": ("Sixty Feet Chai", "Junction Biryani"), "vidyavihar": ("Campus Chai", "Hostel Vada Pav"), "ghatkopar": ("Metro Change Chai", "Khau Lane Dosa"), "vikhroli": ("Factory Gate Chai", "Park Site Misal"),
       "kanjurmarg": ("Powai Road Chai", "Hillside Poha"), "bhandup": ("Water Tank Chai", "Station Lane Bhel"), "nahur": ("New Halt Chai", "Quiet Corner Thali"), "mulund": ("Check Post Chai", "Panch Rasta Vada Pav"), "thane": ("First Train Chai", "Lake City Misal"),
       "kalwa": ("Creek Bank Chai", "Car Shed Poha"), "mumbra": ("Hill Shadow Chai", "Bypass Biryani"), "diva": ("Junction Lamp Chai", "Five Platforms Vada Pav"), "kopar": ("Upper Lower Chai", "Village Road Bhel"), "dombivli": ("Early Local Chai", "Phadke Lane Thali"),
       "thakurli": ("Power House Chai", "Ninety Feet Misal"), "kalyan": ("Two Ways Chai", "Durgadi Fort Bhaji"), "shahad": ("River Bend Chai", "Mohone Road Poha"), "ambivli": ("Kalu River Chai", "Green Field Vada Pav"), "titwala": ("Ganpati Road Chai", "Modak Corner Thali"),
       "khadavli": ("Bhatsa Bank Chai", "Picnic Point Misal"), "vithalwadi": ("Subway Side Chai", "Mandir Corner Vada Pav"), "ulhasnagar": ("Jeans Market Chai", "Camp Four Dal Pakwan"), "ambernath": ("Shiv Mandir Chai", "Match Factory Misal"), "badlapur": ("Barvi Dam Chai", "Jambhul Season Poha"), "digha": ("Lake Road Chai", "Parsik Foot Vada Pav"), "airoli": ("Knowledge Park Chai", "Flamingo Bay Dosa"), "rabale": ("Factory Gate Chai", "Shift Change Misal"), "ghansoli": ("Gaothan Corner Chai", "Sector Nine Pav Bhaji"),
       "koparkhairane": ("Station Garden Chai", "Creek Breeze Bhel"), "turbhe": ("Market Porters Chai", "Onion Lane Thali"), "targhar": ("Runway View Chai", "First Flight Dosa"), "bamandongri": ("Ulwe Node Chai", "New Town Misal"), "kharkopar": ("Creek Side Chai", "Shivaji Nagar Poha"),
       "gavan": ("Village Tank Chai", "Mango Grove Bhakri"), "shematikhar": ("Salt Pan Chai", "Fishing Boat Fry"), "nhavasheva": ("Container Yard Chai", "Harbour Crane Biryani"), "dronagiri": ("Hill Foot Chai", "Fort Path Misal"), "uran": ("Last Creek Chai", "Mora Jetty Fish Plate"),
       "vasind": ("Rice Field Chai", "Highway Side Dosa"), "asangaon": ("Last Local Chai", "Fort Trek Poha"), "dockyard": ("Ship Whistle Chai", "Mazgaon Fish Plate"), "reayroad": ("Stone Arch Chai", "Boat Yard Vada Pav"),
       "cottongreen": ("Bale Yard Chai", "Godown Lane Thali"), "sewri": ("Flamingo Chai", "Jetty Road Fish Plate"), "vadala": ("Four Platforms Chai", "Ram Temple Dosa"), "gtbnagar": ("Koliwada Chai", "Punjabi Camp Fish Fry"), "chunabhatti": ("Lime Kiln Chai", "Swadeshi Mill Misal"),
       "tilaknagar": ("Terminus Side Chai", "Colony Ground Bhel"), "chembur": ("Film Studio Chai", "Diamond Garden Dosa"), "govandi": ("Bridge Foot Chai", "Deonar Road Rolls"), "mankhurd": ("Last Island Chai", "Creek Gate Vada Pav"), "vashi": ("Station Towers Chai", "Sector Nine Thali"),
       "sanpada": ("Palm Lane Chai", "Market Yard Misal"), "juinagar": ("Shed Road Chai", "Sector Eleven Poha"), "nerul": ("Balaji Hill Chai", "Rock Garden Bhel"), "seawoods": ("Lakeside Chai", "Palm Beach Dosa"), "belapur": ("Office Hill Chai", "Fort Side Thali"),
       "kharghar": ("Valley View Chai", "Waterfall Road Misal"), "mansarovar": ("New Town Chai", "Metro Yard Poha"), "khandeshwar": ("Runway View Chai", "Temple Pond Vada Pav"), "panvel": ("Five Rivers Chai", "Old Town Misal")}
SELLS = [("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("lassi", 3, 30, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70), ("chai", 2, 40, 70)]
FILLS = [("dosa", 4, 26, 70), ("misal", 4, 26, 70), ("poha", 3, 26, 70), ("vada pav", 3, 30, 70), ("pav bhaji", 5, 24, 70), ("dosa", 4, 26, 70), ("misal", 4, 26, 70), ("bhel", 3, 26, 70), ("samosa", 3, 26, 70), ("thali", 5, 24, 70), ("fish", 5, 24, 70), ("fruit", 2, 30, 70), ("vada pav", 3, 30, 70), ("samosa", 3, 26, 70)]
# What must be found if it is there: the big names people expect.
WANT = {"goregaon": r"nesco", "andheri": r"infiniti mall|solitaire|mindspace", "malad": r"mindspace|infiniti", "jogeshwari": r"oberoi splendor|cave", "kandivali": r"growel|centrium", "borivali2": r"sky city|national park",
        "churchgate": r"nariman|eros|bombay high court", "marinelines": r"wankhede|gymkhana", "lowerparel": r"kamala mills|phoenix|peninsula", "bandra2": r"bandra kurla|hill road", "dadar2": r"shivaji park|star mall", "mahalaxmi": r"race ?course|nehru", "prabhadevi": r"one ?world|indiabulls|siddhivinayak",
        "csmt": r"municipal|times of india|crawford", "masjid": r"custom|port", "byculla": r"zoo|jijamata|botanical|mazgaon", "parel": r"kem|tata memorial|itc", "dadarc": r"hindmata|five gardens", "matunga": r"five gardens|vjti", "sion": r"sion (fort|hospital)|lokmanya", "kurla": r"phoenix|bkc|bandra kurla",
        "vidyavihar": r"somaiya|neelkanth", "ghatkopar": r"r ?city|r odeon", "vikhroli": r"godrej", "kanjurmarg": r"iit|naval", "mulund": r"nirmal|r ?mall", "thane": r"korum|viviana|talao|collector", "dombivli": r"savla|gymkhana", "kalyan": r"metro|apmc|durgadi", "titwala": r"ganesh|ganpati|siddhivinayak",
        "sewri": r"fort", "vadala": r"imax|ram mandir", "chembur": r"k ?star|cubic|diamond", "vashi": r"inorbit|raghuleela|apmc", "nerul": r"d ?y patil|balaji", "seawoods": r"grand central", "belapur": r"cidco|konkan bhavan|reserve bank", "kharghar": r"golf|central park|nift", "panvel": r"orion|bus"}


class Frame:
    """A station in its own measures: -x along the line, away from the terminus, +z to its left. The Western line keeps the measures of the world."""

    def __init__(self, x=0.0, z=0.0, ang=0.0):
        self.x, self.z, self.ang, self.c, self.s = x, z, ang, math.cos(ang), math.sin(ang)

    def w(self, x, z):
        return (self.x + x * self.c + z * self.s, self.z - x * self.s + z * self.c) if self.ang or self.x else (x, z)

    def l(self, x, z):
        x, z = x - self.x, z - self.z
        return x * self.c - z * self.s, x * self.s + z * self.c

    def out(self, g):
        return shapely.transform(g, lambda q: np.stack(self.w(q[:, 0], q[:, 1]), 1))

    def into(self, g):
        return shapely.transform(g, lambda q: np.stack(self.l(q[:, 0], q[:, 1]), 1))

    def face(self, f):
        return round(math.remainder(f + self.ang, math.tau), 3)


class Taken:
    """Every spot that is given away, so that two stations next to each other never use the same one."""

    def __init__(self):
        self.grid = collections.defaultdict(list)

    def append(self, q):
        self.grid[int(q[0] // 8), int(q[1] // 8)].append(q)

    def extend(self, qs):
        for q in qs:
            self.append(q)

    def free(self, x, z, gap):
        a, b, r = int(x // 8), int(z // 8), 1 + int((gap + 4) // 8)
        return all(math.hypot(x - p, z - q) > gap + g for i in range(a - r, a + r + 1) for j in range(b - r, b + r + 1) for p, q, g in self.grid.get((i, j), ()))


def build(ways, points, areas, roads, lines, road_tree, built, names, tree, ground, water, clear, zof, xs, stops, label, at, tile, log, kept=(), curves={}, rails=None):
    from __main__ import KEPT, line, number, seed, surface
    from regions import MORE, STATIONS
    r2 = lambda v: round(float(v), 2)
    plats = []
    for e in ways.values():
        if e["tags"].get("railway") == "platform":
            if e["nodes"][0] != e["nodes"][-1]:  # drawn as one line: give it a width, away from the nearest track
                g = LineString(line(e))
                c = g.interpolate(.5, normalized=True)
                k, side = min(curves.items(), key=lambda q: q[1].L.distance(c), default=(None, None))
                if side and side.L.distance(c) < 60:
                    q = side.at(side.where(c.x, c.y)[0], min(side.o[int(side.where(c.x, c.y)[0] // 25)], key=lambda o: abs(o - side.where(c.x, c.y)[1])))
                    d = math.dist(q, (c.x, c.y)) or 1
                    p = Polygon([*g.coords, *[(x + 5 * (c.x - q[0]) / d, z + 5 * (c.y - q[1]) / d) for x, z in reversed(g.coords)]]).buffer(0)
                else:
                    away = 1 if c.y > min((zof(i, c.x) for i in range(4)), key=lambda z: abs(z - c.y)) else -1
                    p = Polygon([*g.coords, *[(x, z + 5 * away) for x, z in reversed(g.coords)]]).buffer(0)
            else:
                p = surface(e)
            if p is not None and p.area > 60 and p.geom_type == "Polygon":
                plats.append(p)

    # --- the lanes as a graph. Every bend is a node; an edge knows how wide the lane is. ---
    # A lane that the map draws through a house is left out, or people would walk through walls.
    inside = {int(i) for i in tree.query(lines, "crosses")[0]} | {int(i) for i in tree.query(lines, "within")[0]}
    walkable = [i for i, r in enumerate(roads) if (r["c"] != 0 or not r["lift"]) and i not in inside]
    if rails is not None:  # nobody walks across the tracks: a footpath that does is not used
        over = {int(i) for i in rails.query(lines, "crosses")[0]}
        walkable = [i for i in walkable if not (i in over and roads[i]["c"] >= 6 and not roads[i]["lift"])]
    open_lanes = set(walkable)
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

    # Lanes that hang together for at least 9 km: a station must not end on a lone path beside the platform.
    whole, wide_net = {}, set()
    for n in G:
        if n in whole:
            continue
        whole[n], todo, comp, metres = n, [n], [n], 0.0
        while todo:
            a = todo.pop()
            for b, (d, _, _) in G[a].items():
                metres += d / 2
                if b not in whole:
                    whole[b] = n
                    todo.append(b), comp.append(b)
        if metres > 9000:
            wide_net |= {i for a in comp for _, _, i in G[a].values()}
    big = sorted(wide_net)
    big_tree = STRtree([lines[i] for i in big])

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

    taken = Taken()
    for a in (KEPT or dict(areas=()))["areas"]:
        taken.extend((q["x"], q["z"], .55) for v in (a["visit"], a["work"]) for l in v.values() for q in l)
        taken.extend((*h["door"], 1.2) for h in a["homes"])
        taken.extend((h["x"], h["z"], g) for k, g in (("plots", 3.3), ("nooks", 1.1)) for h in a[k])
        taken.extend((b[0], b[1], 1.9) for b in a["booths"])
        taken.extend((p["x"], p["z"], 1.7) for p in a["places"].values() if p["style"] == "stall")

    def on_line(corrs, near, F):
        """The tracks of a station in its own measures: {key: z at x}. A second corridor has its letter before the number."""
        T = {}
        for corr in corrs:
            c = curves[corr]
            s = c.where(*near)[0]
            q = np.clip(np.arange(s - 460, s + 461, 12.5), 0, c.end)
            for k in range(4):
                if k > 1 and abs(c.off(k, s) - c.off(k - 2, s)) < 1.5:
                    continue
                l = sorted(F.l(*c.at(v, c.off(k, v))) for v in q)
                T[k if corr == corrs[0] else f"{corr}{k}"] = (lambda X, Z: lambda x: float(np.interp(x, X, Z)))(*zip(*l))
        return T
    extra = []
    todo = [(sid, name, (at(72.85, lat)[0], 0), "W") for sid, name, lat in STATIONS] + MORE
    for num, (sid, name, near_pt, corrs) in enumerate(todo):
        if sid in kept:
            continue
        if corrs == "W":
            F, x0, T = Frame(), near_pt[0], {i: (lambda x, i=i: zof(i, x)) for i in range(4)}
            left = lambda x, z: z > zof(1, x)
        else:
            curve = curves[corrs[0]]
            s_at = curve.where(*near_pt)[0]
        for again in (0,) if corrs == "W" else (0, 1):
            if corrs != "W":
                F, x0 = Frame(*(float(v) for v in curve.at(s_at)), curve.ang(s_at)), 0.0
                T = on_line(corrs, near_pt, F)
                left = lambda x, z, c=curve: c.where(x, z)[1] > 0
            slow = [k for k in T if k in (0, 1) or str(k)[1:] in ("0", "1")]
            side_by = sorted(T, key=lambda k: -T[k](x0))  # from left to right
            here = Point(F.w(x0, 0)) if corrs != "W" else None
            mine = [F.into(p) for p in plats if corrs == "W" or p.distance(here) < 420]
            mine = [p for p in mine if abs(p.centroid.x - x0) < 330 and p.bounds[2] - p.bounds[0] > 60 and min(abs(p.centroid.y - T[i](p.centroid.x)) for i in T) < 28 and not any(p.buffer(-1.6).crosses(LineString([(x, t(x)) for x in np.arange(p.bounds[0], p.bounds[2], 12)])) for t in T.values() if corrs != "W" and p.bounds[2] - p.bounds[0] > 13)]
            # A platform that nobody has drawn yet is put where it must be: outside the outer track, or between two tracks that stand apart for it.
            def side_of(k, xq):
                z, c = T[k](xq), []
                for p in mine:
                    g = p.intersection(LineString([(xq, -9e4), (xq, 9e4)]))
                    if not g.is_empty:
                        c.append(min(abs(g.bounds[1] - z), abs(g.bounds[3] - z)))
                return min(c, default=99) < 7
            mid = sorted(p.centroid.x for p in mine)[len(mine) // 2] if mine else x0
            for k in (list(T) if sid in FAST else slow):
                if not side_of(k, mid):
                    X = np.arange(mid - 125, mid + 126, 10)
                    n = side_by.index(k)
                    gaps = [(min(T[side_by[i]](x) - T[side_by[i + 1]](x) for x in X) - 3.4, i) for i in (n - 1, n) if 0 <= i < len(side_by) - 1]
                    wide, i = max(gaps, default=(0, 0))
                    if wide > (3 if k in (2, 3) else 5):  # an island platform between two tracks
                        p = Polygon([*((x, T[side_by[i]](x) - 1.7) for x in X), *((x, T[side_by[i + 1]](x) + 1.7) for x in X[::-1])])
                    elif n == 0:
                        p = Polygon([*((x, T[k](x) + 1.7) for x in X), *((x, T[k](x) + 8.7) for x in X[::-1])])
                    elif n == len(side_by) - 1:
                        p = Polygon([*((x, T[k](x) - 1.7) for x in X), *((x, T[k](x) - 8.7) for x in X[::-1])])
                    else:
                        log("  no room for a platform beside track", k, "at", name, gaps)
                        continue
                    log("  drew a platform for track", k, "at", name)
                    for q in [q for q in mine if q.intersection(p).area > 5]:  # it touches one that is drawn: the two become one
                        u = q.union(p)
                        if u.geom_type == "Polygon":
                            mine.remove(q)
                            p = Polygon(u.exterior)
                    mine.append(p)
            # The middle of the stop is the middle of the platforms beside the slow tracks.
            near = sorted(mine, key=lambda p: min(abs(p.centroid.y - T[i](p.centroid.x)) for i in (0, 1)))[:2]
            lo, hi = max(p.bounds[0] for p in near), min(p.bounds[2] for p in near)
            if hi - lo < 120:
                lo, hi = near[0].bounds[0], near[0].bounds[2]
            if corrs != "W" and not again:
                s_at = min(max(curve.where(*F.w((lo + hi) / 2, 0))[0], 130.0), curve.end - 130)
        if corrs == "W":
            xc, half = (lo + hi) / 2, min(118, (hi - lo) / 2 - 8)
        else:
            xc, half = 0.0, min(118, max(60, min(hi, -lo) - 6))
        stop = {c: round(float(curves[c].where(*F.w(0, 0))[0]) if n else float(s_at), 1) for n, c in enumerate(corrs)} if corrs != "W" else {}
        centre = Point(F.w(xc, T[1](xc)))

        def band(p, x):
            g = p.intersection(LineString([(x, -9e4), (x, 9e4)]))
            return (g.bounds[1], g.bounds[3]) if not g.is_empty else None

        # For each track the platform beside it, and on which side of the train it is.
        beside = {}
        for k in T:
            z = T[k](xc)
            c = [(abs((b[0] if b[0] > z else b[1]) - z), j, 1 if b[0] > z else -1) for j, p in enumerate(mine) if (b := band(p, xc)) and not b[0] < z < b[1]]
            d, j, side = min(c, default=(99, None, 1))
            beside[k] = (j, side) if d < 7 else None
        if any(beside[k] is None for k in slow):
            raise SystemExit(f"no platform beside the slow tracks at {name}: {beside} {[(k, round(T[k](xc), 1)) for k in T]} {[(band(p, xc)) for p in mine]}")
        used = sorted({b[0] for b in beside.values() if b})

        # --- the footbridge: near the south end, where both ends come down close to a lane ---
        best = None
        for off, deep in [(o, 60) for o in range(10, 58, 4)] + [(o, 190) for o in range(10, int(half * 1.6), 6)]:
            if best and deep > 60:
                break
            bx = xc + half - off + 14
            zs = [T[i](x) for i in T for x in (bx, bx - 14)] + [v for p in mine for x in (bx, bx - 14) for v in band(p, x) or ()]  # the line may run at a slant
            ends = []
            for s in (1, -1):
                edge = max(zs) if s > 0 else min(zs)
                for d in range(5, deep, 5):
                    z = edge + s * d
                    foot = (bx - 14, z)
                    if len(tree.query(F.out(box(bx - 15, z - 1.6, bx + 2, z + 1.6)), "intersects")) or corrs != "W" and len(rails.query(F.out(box(bx - 15, z, bx + 2, z + .1)), "dwithin", distance=4)):
                        continue
                    foot = F.w(*foot)
                    j = road_tree.query_nearest(Point(foot), max_distance=170, all_matches=False) if corrs == "W" else [big[int(v)] for v in big_tree.query_nearest(Point(foot), max_distance=260, all_matches=False)]
                    for i in (int(v) for v in j):
                        if i not in open_lanes:
                            continue
                        q = lines[i].interpolate(lines[i].project(Point(foot)))
                        walls = len(tree.query(LineString([foot, (q.x, q.y)]), "intersects"))
                        cost = q.distance(Point(foot)) + d * .7 + walls * 60 + (500 if corrs != "W" and len(rails.query(LineString([foot, (q.x, q.y)]), "intersects")) else 0)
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
            a, b = add(("deck", s), F.w(bx, end[2])), add(("foot", s), F.w(fx, end[2]))
            link(a, b)
        deck = sorted([(end[2], ("deck", s)) for s, end in ((1, wend), (-1, eend))])
        feet = []
        for j in used:
            b = band(mine[j], fx) or band(mine[j], xc)
            z = (b[0] + b[1]) / 2
            feet.append(r2(z))
            deck.append((z, add(("deck", "p", j), F.w(bx, z))))
            link(add(("deck", "p", j), F.w(bx, z)), add(("pf", j), F.w(fx, z)))
            last = ("pf", j)
            for x in np.arange(fx - 14, xc - half, -14):
                if c := band(mine[j], x):
                    k = add(("pf", j, round(x)), F.w(x, (c[0] + c[1]) / 2))
                    link(last, k)
                    last = k
        deck.sort()
        for a, b in zip(deck, deck[1:]):
            link(a[1], b[1])
        station_nodes = len(nid)

        seen, prevs, first = {}, {}, {}
        for s, end in ((1, wend), (-1, eend)):
            i, foot = end[3], Point(F.w(fx, end[2]))
            k = min((n for n in (roads[i]["a"], roads[i]["b"], *[(i, q) for q in range(1, 60)]) if n in P), key=lambda n: math.dist(P[n], (foot.x, foot.y)))
            first[s] = k
            seen[s], prevs[s] = reach(k, REACH)
        cost = {n: min(seen[1].get(n, 1e9), seen[-1].get(n, 1e9)) for n in {*seen[1], *seen[-1]}}

        # --- places. A spot is beside a lane, clear of every wall. ---
        by_road = collections.defaultdict(list)
        for n in cost:
            for m, (_, _, i) in G[n].items():
                if m in cost:
                    by_road[i].append(cost[n])
        by_road = {i: min(v) for i, v in by_road.items()}
        free = taken.free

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
                benches.append([*map(r2, F.w(x, z)), F.face(0.0)])
                st_visit += [dict(zip("xz", map(r2, F.w(x + d, z))), face=F.face(0.0), pose="sit") for d in (-.42, .42)]
        outside = [spot(q) for s, end in ((1, wend), (-1, eend)) for q in spots_near(F.w(fx, end[2] + s * 6), 4, far=110)]
        key = f"{sid}_station"
        places[key] = dict(name=f"{name} Station", x=r2(centre.x), z=r2(centre.y), w=round(2 * half), d=30, face=0, style="station")
        visit[key], work[key] = st_visit + outside[::2], outside[1::2] or outside
        shops[key] = ("platform tea", 2, 40, 80)

        # Something to eat, one stall on each side.
        for kind, title, sells, s, end in (("chai", EAT[sid][0], SELLS[num % len(SELLS)], 1, wend), ("food", EAT[sid][1], FILLS[num % len(FILLS)], -1, eend)):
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
                got = spots_near(F.w(fx, end[2] + s * 5), 1, 1.9, 420, 2.2)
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
        parks = sorted(((dist(p), k, p, t) for k, p, t in named if k in ("grass", "pitch", "wood") and not re.search("salt|pan\\b|plot", label(t).lower()) and 500 < p.area < 200000 and p.distance(centre) < REACH), key=lambda q: q[0])
        for d, k, p, t in parks[:6]:
            if d < 1400 and "park" not in trades:
                c = p.exterior.interpolate(p.exterior.project(centre)) if p.geom_type == "Polygon" else p.centroid
                place("park", label(t, 44), (c.x, c.y), 40, 40, "open", 3, 5, 90)

        used_names = set()

        def pick(kind, match, title=None, best=None, sure=None, **kw):
            """The best named building or ground of a sort within reach."""
            c = []
            for p, t in things:
                n = label(t, 44)
                famous = bool(best and n and re.search(best, n.lower()))
                if n and n not in used_names and n.lower() != name.lower() and "railway station" not in n.lower() and (not sure or re.search(sure, n.lower())) and match(t, n.lower()) and (d := dist(p)) < (REACH - 60 if famous else 1400):
                    c.append((d - (2500 if famous else 0) - min(500, p.area / 12), n, p))
            for _, n, p in sorted(c, key=lambda q: q[:2])[:5]:
                q = p.centroid
                used_names.add(n)
                if place(kind, title or n, (q.x, q.y), 30, 24, "shop", far=max(60, math.sqrt(p.area) * .75 + 25), **kw):
                    return
        things = [(p, t) for k, p, t in ground if t.get("name")] + [(p, t) for p, t in names if p.distance(centre) < REACH]
        office = lambda t, n: t.get("office") or t.get("landuse") in ("commercial", "industrial") or t.get("building") in ("office", "commercial") or re.search(r"business|corporate|tech|it park|knowledge|industrial estate|nesco|chambers", n)
        pick("office", office, best=WANT.get(sid))
        pick("mall", lambda t, n: t.get("shop") in ("mall", "supermarket", "department_store") or re.search(r"\bmall\b|market|shopping|bazaar|plaza", n))
        pick("school", lambda t, n: t.get("amenity") in ("school", "college", "library") or t.get("building") in ("school", "college") or re.search(r"school|college|vidyala", n))
        pick("clinic", lambda t, n: t.get("amenity") in ("hospital", "clinic") or t.get("building") == "hospital" or "hospital" in n, sure=r"hospital|clinic|nursing|medical|health|dispensary|care|cent")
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
        cand = [int(j) for j in tree.query(centre, "dwithin", distance=1500)]
        rnd = seed(sid)
        rnd.shuffle(cand)
        cand.sort(key=lambda j: built[j][0].distance(centre) > 700)  # close ones first
        for want_west, far in [(w, 8) for w in (True, False) * 9] + [(w, f) for f in (22, 45) for w in (True, False) * 7]:  # in a village the houses stand back from the road
            if far > 8 and len(homes) >= 12:
                break
            for j in cand:
                p, kind, h = built[j]
                if kind > 2 or p.area < 34 or left(p.centroid.x, p.centroid.y) != want_west or p.distance(centre) < 60:
                    continue
                i = road_tree.query_nearest(p, max_distance=far, all_matches=False)
                if not len(i) or int(i[0]) not in by_road or by_road[int(i[0])] > (1700 if far == 8 else 2050) or roads[int(i[0])]["lift"] or roads[int(i[0])]["c"] in (0, 1):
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
                n = kn[int(j)]
                keep.update(way(prevs[1 if n in seen[1] else -1], n))  # with its way to the station, so that no lane stands alone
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
        for k in T:
            if beside[k] is None:
                continue
            j, side = beside[k]
            row = []
            for m in range(17, -18, -1):  # the doors of a train of twelve coaches that stops in the middle
                x = xc + 6.9 * (m + .5)
                if x < fx - 4 and x > xc - half + 2 and (c := band(mine[j], x)):
                    z = c[0] + .75 if side > 0 else c[1] - .75
                    row.append(dict(zip("xz", map(r2, F.w(x, z))), face=F.face(math.pi if side > 0 else 0.0), pose="stand"))
            doors[k] = row[:16]

        ox, oz = (xc, zof(1, xc)) if corrs == "W" else F.w(0, 0)
        out.append(dict(id=sid, name=name, x=r2(ox), z=r2(oz), **(dict(corr=corrs[0], ang=round(F.ang, 4), s=stop) if stop else {}), places=places, shops=shops, visit=visit, work=work, homes=homes, plots=plots, nooks=nooks, benches=benches, tables=tables, trades=trades, booths=booths, tickets=tickets,
                        doors=doors, graph=dict(n=[v for p in nodes.values() for v in p], e=[v for a, b, hw in edges for v in (a, b, round(hw * 10))], road=station_nodes, j=corners)))
        lb = [[*map(r2, F.l(b[0], b[1])), round(math.remainder(b[2] - F.ang, math.tau), 3), b[3]] for b in booths] if stop else booths
        stations.append(dict(id=sid, name={"dadarc": "Dadar", "sandhursth": "Sandhurst Road"}.get(sid, name), x=r2(ox), **(dict(z=r2(oz), corr=corrs[0], s=stop[corrs[0]], ang=round(F.ang, 4)) if stop else {}), half=r2(half), plats=[[[r2(a), r2(b)] for a, b in shapely.simplify(p, .3).exterior.coords[:-1]] for p in mine], bridge=dict(x=r2(bx), z=[r2(eend[2]), r2(wend[2])], feet=feet), booths=lb, name_side=[r2(wend[2]), r2(eend[2])]))
        for c in corrs[1:]:  # the other line that stops here: only its measures, the platforms stand in the first entry
            q = curves[c].at(stop[c])
            extra.append(dict(id=f"{sid}_{c.lower()}", area=sid, name=name, x=r2(q[0]), z=r2(q[1]), corr=c, s=stop[c], ang=round(curves[c].ang(stop[c]), 4), half=r2(half), plats=[], booths=[]))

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
                if ref in seen_ref or not mine_r or not any(i in mine_r for i in by_road if by_road[i] < 420 and left(*roads[i]["p"][0]) == (s > 0)):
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
                far = [n for n in b if isinstance(n, int) and (not rw or any(i in rw for _, _, i in G[n].values())) and any(roads[i]["c"] <= 4 for _, _, i in G[n].values()) and left(*P[n]) == (s > 0)]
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
        log(name, corrs, stop, "| slant", r2((T[1](xc - 60) - T[1](xc + 60)) / 120), "tracks", [(k, r2(T[k](xc)), bool(beside[k])) for k in side_by], "plats", len(mine), "half", r2(half), "x", r2(xc), "| places", len(places), "homes", len(homes), "plots", len(plots), "nooks", len(nooks), "| nodes", len(nid), "| bridge", r2(wend[2] - eend[2]), "m | buses", [(b["ref"], b["to"]) for b in buses if b["at"] == num], "|", [p["name"] for p in places.values()][3:])
    return dict(server=dict(areas=out), browser=dict(stations=stations + extra, buses=buses))
