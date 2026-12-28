"""The houses of the city that its people have to go to, and the lanes that lead there: courts, cinemas, markets, police stations, museums and hotels.

  node tools/city/rooms.mjs points.json rooms.json; python tools/city/civic.py --rooms rooms.json      the points: [[x, z, 1700], ...] of the stations; everything but the courts
  python tools/city/civic.py      -> server/unscriptia/world/civic.json          needs numpy and shapely; run it after build.py, extra.py and touch.py

The list of the courts, and which part of the city each one serves, follows what the courts say themselves:
  https://cmmmumbai.dcourts.gov.in/about-department/history   the sixteen places of the magistrates
  https://cccmumbai.dcourts.gov.in/?p=5859                     City Civil and Sessions Court: Fort for Colaba to Mahim and Mulund, Dindoshi for Bandra to Dahisar
  https://sccmumbai.dcourts.gov.in/?p=5859                     Small Causes: Dhobi Talao for Colaba to Mahim, Mulund and Mankhurd, Bandra for Mahim to Dahisar
Which station belongs to which magistrate is our own estimate, by distance. The court of Shahapur is drawn, but the map joins no lane from a station to it: its people go to Kalyan. Where they stand comes from the map. A place that is there already stays exactly where it is, unless --all is given.
"""
import collections
import heapq
import json
import math
import multiprocessing
import re
import sys
from pathlib import Path

import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

import keep

OUT = keep.ROOT / "server/unscriptia/world/civic.json"
SPOTS = 10  # how many can come at a time
SOUTH = "churchgate marinelines charniroad grantroad mumbaicentral mahalaxmi csmt masjid sandhurst sandhursth byculla dockyard reayroad"
MIDDLE = "chinchpokli curreyroad parel lowerparel prabhadevi dadar2 dadarc matungaroad matunga mahim sion cottongreen sewri vadala gtbnagar"
WEST = "bandra2 khar santacruz vileparle andheri jogeshwari rammandir goregaon malad kandivali borivali2 dahisar"
EAST = "kurla vidyavihar ghatkopar vikhroli kanjurmarg bhandup nahur mulund chunabhatti tilaknagar chembur govandi mankhurd"
VASAI = "naigaon vasai nallasopara virar"
KALYAN, SHAHAPUR = "dombivli thakurli kalyan ambivli titwala vithalwadi ulhasnagar ambernath badlapur", "khadavli vasind asangaon"
THANE, NAVI, PANVEL = "thane kalwa mumbra diva kopar miraroad bhayandar", "vashi sanpada juinagar nerul seawoods belapur digha airoli rabale ghansoli koparkhairane turbhe", "kharghar mansarovar khandeshwar panvel targhar bamandongri kharkopar gavan shematikhar nhavasheva dronagiri uran"
ALL = "magistrate sessions civil rent family"
# id: name, x and z of its door (what the page finds there: web/src/scene/civics.ts), what it hears, whom it serves
COURTS = {
    "highcourt": ("Bombay High Court", -6671.97, -411.62, "appeal", " ".join((SOUTH, MIDDLE, WEST, EAST, VASAI, KALYAN, SHAHAPUR, THANE, NAVI, PANVEL, "shahad"))),
    "sessions": ("City Civil and Sessions Court, Fort", -6270.59, -399.51, "sessions civil", " ".join((SOUTH, MIDDLE, EAST))),
    "dindoshi": ("City Civil and Sessions Court, Dindoshi", -33784.35, -4322.92, "sessions civil", WEST),
    "smallcauses": ("Court of Small Causes, Dhobi Talao", -8220.17, -384.81, "rent", " ".join((SOUTH, MIDDLE, EAST))),
    "smallbandra": ("Court of Small Causes, Bandra", -20415.45, -2045.57, "rent", WEST),
    "family": ("Family Court, Bandra", -20447.64, -2646.59, "family", " ".join((SOUTH, MIDDLE, WEST, EAST))),
    "labour": ("Labour Court, Bandra", -21065.1, -2492.2, "work", " ".join((SOUTH, MIDDLE, WEST, EAST))),
    "labourthane": ("Labour Court, Thane", -34894.39, -13592.6, "work", " ".join((VASAI, KALYAN, SHAHAPUR, THANE, NAVI, PANVEL, "shahad"))),
    "esplanade": ("Esplanade Court", -7833.82, -714.77, "magistrate", "churchgate marinelines csmt masjid"),
    "girgaon": ("Girgaon Court", -9760.53, 718.35, "magistrate", "charniroad grantroad mumbaicentral mahalaxmi lowerparel"),
    "mazgaon": ("Mazgaon Court", -10896.63, -1189.55, "magistrate", "sandhurst sandhursth byculla dockyard reayroad cottongreen chinchpokli"),
    "bhoiwada": ("Bhoiwada Court", -14989.2, -1940.72, "magistrate", "curreyroad parel prabhadevi sewri vadala"),
    "shindewadi": ("Shindewadi Court, Dadar", -15594.78, -1741.69, "magistrate", "dadar2 dadarc matungaroad matunga mahim sion gtbnagar"),
    "kurlacourt": ("Kurla Court", -21332.4, -4941.4, "magistrate", "kurla vidyavihar chunabhatti tilaknagar chembur govandi mankhurd"),
    "vikhrolicourt": ("Vikhroli Court", -27251.53, -11676.65, "magistrate", "ghatkopar vikhroli kanjurmarg"),
    "mulundcourt": ("Mulund Court", -33737.6, -13847.58, "magistrate", "bhandup nahur mulund"),
    "bandracourt": ("Bandra Court", -20466.88, -1971.12, "magistrate", "bandra2 khar santacruz"),
    "parlecourt": ("Vile Parle Court", -25032, -1626.63, "magistrate", "vileparle"),
    "andhericourt": ("Andheri Court", -27479.28, -2425.4, "magistrate", "andheri jogeshwari rammandir"),
    "borivalicourt": ("Borivali Court", -39669.04, -3014.55, "magistrate", "goregaon malad kandivali borivali2 dahisar"),
    "csmtrail": ("Railway Court, CSMT", -7801.22, -1136.41, "ticket", " ".join((EAST, KALYAN, SHAHAPUR, THANE, NAVI, PANVEL, "shahad csmt masjid sandhurst sandhursth byculla dockyard reayroad chinchpokli curreyroad parel dadarc matunga sion cottongreen sewri vadala gtbnagar"))),
    "mctrail": ("Railway Court, Mumbai Central", -10919.87, 609.82, "ticket", " ".join((WEST, VASAI, "churchgate marinelines charniroad grantroad mumbaicentral mahalaxmi lowerparel prabhadevi dadar2 matungaroad mahim miraroad bhayandar"))),
    "thanecourt": ("Thane District Court", -36149.72, -16003.37, ALL, THANE),
    "kalyancourt": ("Kalyan Court", -40602.67, -32106.01, ALL, KALYAN + " " + SHAHAPUR),
    "ulhascourt": ("Ulhasnagar Court", -40158.35, -34555.54, ALL, "shahad"),
    "vasaicourt": ("Vasai Court", -51434.92, 1992.55, ALL, VASAI),
    "belapurcourt": ("Belapur Court", -15100.46, -21566.01, ALL, NAVI),
    "panvelcourt": ("Panvel Court", -13589.6, -29761.6, ALL, PANVEL),
}
# The film trade, where the map shows it: schools for actors, casting offices, and the gate of the Film City.
FILM = {
    "barryjohn": ("Barry John Acting Studio", -29280, -668, "school"), "roshantaneja": ("Roshan Taneja School of Acting", -29469, 322, "school"), "kishorenamit": ("Kishore Namit Kapoor Acting Institute", -29770, 707, "school"),
    "kreating": ("Kreating Charakters", -29361, 696, "school"), "jeffgoldberg": ("Jeff Goldberg Studio", -21784, -726, "school"), "mumbaischool": ("Mumbai School of Drama", -25704, -1958, "school"),
    "dramaschool": ("Drama School Mumbai", -9064, 653, "school"), "crafters": ("The Crafters Acting School", -28181, -636, "school"), "whistlingwoods": ("Whistling Woods International", -32308, -6319, "school"),
    "filmcity": ("Dadasaheb Phalke Film City", -32380.6, -6341.6, "set"),
}
r2 = lambda v: round(float(v), 2)


def dijkstra(start, near):
    best, prev, heap = dict(start), {}, [(d, n) for n, d in start.items()]
    heapq.heapify(heap)
    while heap:
        d, a = heapq.heappop(heap)
        for b, w in near(a) if d <= best[a] and d < 9000 else ():
            if d + w < best.get(b, 1e12):
                best[b], prev[b] = d + w, a
                heapq.heappush(heap, (d + w, b))
    return best, prev


def town(folder, x0, z0, x1, z1):
    """The houses and the lanes of a piece of the map, the lanes joined as build.py joins them."""
    T = [keep.read_tile(f) for i in range(int(x0 // 500), int(x1 // 500) + 1) for j in range(int(z0 // 500), int(z1 // 500) + 1) if (f := folder / f"{i}_{j}.bin").exists()]
    houses = [Polygon(b[2][0]).buffer(0) for t in T for b in t["b"]]
    tree, seen = STRtree(houses), {}

    def node(p):
        k = (round(p[0] * 4), round(p[1] * 4))
        for a in (0, -1, 1):
            for b in (0, -1, 1):
                if (k[0] + a, k[1] + b) in seen:
                    return seen[k[0] + a, k[1] + b]
        seen[k] = p
        return p
    roads = [(c, w, [node(p) for p in pts], bool(high)) for t in T for c, flags, w, pts, high in t["r"] if c and not (c <= 3 and high) and len(pts) > 1]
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
    return houses, tree, G, segs, node


def main():
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    folder = keep.CITY / server["city"]["v"]
    had = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() and "--all" not in sys.argv else dict(places={}, lanes={})
    doors = json.loads((OUT.parent / "doors.json").read_text(encoding="utf8"))["places"]
    extra = json.loads((OUT.parent / "extra.json").read_text(encoding="utf8"))
    full = [(s["x"], s["z"]) for q in (*doors.values(), *extra["places"].values(), *had["places"].values()) for s in (*q["visit"], *q["work"])]
    full += [(s["x"], s["z"]) for a in server["areas"] for k in ("visit", "work") for v in a[k].values() for s in v]
    out, new = dict(had["places"]), collections.defaultdict(lambda: ({}, {}))  # area: its new points, its new lanes
    for sid, q in had["lanes"].items():
        pts = [tuple(p) for p in zip(q["n"][::2], q["n"][1::2])]
        new[sid][0].update({p: p for p in pts})
        new[sid][1].update({(pts[a], pts[b]): w for a, b, w in zip(*[iter(q["e"])] * 3)})
    todo = [("court_" + k, *q) for k, q in COURTS.items()] + [("film_" + k, *q, None) for k, q in FILM.items()]
    for k, name, x, z, hears, serves in todo:
        if k in out:
            if serves is not None:  # a court that is there keeps its door; which stations it serves may grow
                out[k].update(hears=hears.split(), serves=serves.split())
            continue
        near = [a for a in sorted(server["areas"], key=lambda a: math.hypot(a["x"] - x, a["z"] - z))[:4] if math.hypot(a["x"] - x, a["z"] - z) < 7000]
        box = [min(x, *(a["x"] for a in near)) - 700, min(z, *(a["z"] for a in near)) - 700, max(x, *(a["x"] for a in near)) + 700, max(z, *(a["z"] for a in near)) + 700]
        houses, tree, G, segs, node = town(folder, *box)
        lanes = STRtree([LineString(s[:2]) for s in segs])
        best = None
        for a in near:
            g = a["graph"]
            pts, adj = list(zip(g["n"][::2], g["n"][1::2])), collections.defaultdict(list)
            for p, q, _ in zip(*[iter(g["e"])] * 3):
                adj[p].append((q, math.dist(pts[p], pts[q])))
                adj[q].append((p, math.dist(pts[p], pts[q])))
            far, _ = dijkstra({0: 0.0}, lambda n: adj[n])
            old = {node(pts[i]): (d, pts[i]) for i, d in far.items() if i >= g["road"]}
            way, prev = dijkstra({n: d for n, (d, _) in old.items()}, lambda n: ((b, w[0]) for b, w in G[n].items()))
            got, cand = [], []
            for i in lanes.query(Point(x, z), "dwithin", distance=130):
                p, q, hw, c = segs[int(i)]
                L = math.dist(p, q)
                if p not in way or c == 7:
                    continue
                for s in range(int(L / 1.6) + 1):
                    t = min(L, .5 + s * 1.6) / L
                    for side in (1, -1):
                        o = max(.25, hw - .35) * side
                        X, Z = p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) / L * o, p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) / L * o
                        cand.append((math.hypot(X - x, Z - z), X, Z, p, q))
            for d, X, Z, p, q in sorted(cand):
                if all(math.hypot(X - u, Z - v) > 1.25 for u, v in full) and all(math.hypot(X - s[1], Z - s[2]) > 1.3 for s in got) and not len(tree.query(Point(X, Z), "dwithin", distance=.35)):
                    got.append((d, X, Z, p, q))
                    if len(got) == SPOTS:
                        break
            if len(got) == SPOTS and (best is None or way[got[0][3]] + 4 * got[0][0] < best[0]):
                best = way[got[0][3]] + 4 * got[0][0], a, got, prev, old
        if not best:
            print("no way to", name)
            continue
        length, a, got, prev, old = best
        points, links = new[a["id"]]
        for _, _, _, *ends in got:
            for n in ends:
                while n in prev and n not in old:
                    m = prev[n]
                    for p in (n, m):
                        points[p] = old[p][1] if p in old else (r2(p[0]), r2(p[1]))
                    _, hw, c = G[n][m]
                    links[points[n], points[m]] = round(hw * 10) + (1000 if c <= 3 else 0)
                    n = m
            p, q = ends
            for n in ends:
                points[n] = old[n][1] if n in old else (r2(n[0]), r2(n[1]))
            if not (p in old and q in old):
                links[points[p], points[q]] = round(G[p][q][1] * 10) + (1000 if G[p][q][2] <= 3 else 0)
        spots = [dict(x=r2(X), z=r2(Z), face=round(math.atan2(x - X, z - Z), 3), pose="stand") for _, X, Z, _, _ in got]
        full += [(s["x"], s["z"]) for s in spots]
        if serves is None:
            out[k] = dict(place=dict(area=a["id"], name=name, x=x, z=z, w=6, d=8, face=0, style="shop", trade="F", hours=[8, 22]), visit=spots[3:], work=spots[:3], film=hears)
        else:
            out[k] = dict(place=dict(area=a["id"], name=name, x=x, z=z, w=6, d=8, face=0, style="shop", trade="J", hours=[9.5, 18]), visit=spots[3:], work=spots[:3], hears=hears.split(), serves=serves.split())
        print(f"{name:42} {a['id']:14} {length:6.0f} m, the door {got[0][0]:4.0f} m from the lane")
    save(out, new)


# --- cinemas, markets, police stations, museums and hotels: of each one in every part of the city, if one stands there ---
KINDS = dict(C=("cinema", r"cinema|talkies|inox|pvr|cinemax|miraj|carnival|multiplex|theatre"), M=("market", r"market|mandi|bazaa?r"), P=("police", r"police"), U=("museum", r"museum|gallery|aquarium|sangrahalay"), L=("hotel", r"hotel|residency|resort|inn\b"))
ODD = re.compile(r"school|office|corporate|business|luggage|\bbag\b|coin|academy|near|studio|amphi|centre for|oyo|collection|treebo|fabhotel|[;/|]|\d{2}", re.I)
FAR, NEW = 2300, 700  # metres from the station on the lanes, and metres of lanes that the city did not know yet


def named(name):
    name = re.sub(r"\s+", " ", re.sub(r"\(.*?\)", " ", name)).strip(" ,.-")
    if m := re.match(r"Police Station\s*-\s*(.+)", name):
        name = m[1] + " Police Station"
    return name.title() if name.islower() or name.isupper() and len(name) > 5 else name


def part(job):
    """Of one part of the city: the nearest house of every kind that one can walk to."""
    folder, a, rooms, full = job
    houses, tree, G, segs, node = town(folder, a["x"] - 1900, a["z"] - 1900, a["x"] + 1900, a["z"] + 1900)
    lanes = STRtree([LineString(s[:2]) for s in segs])
    g = a["graph"]
    pts, adj = list(zip(g["n"][::2], g["n"][1::2])), collections.defaultdict(list)
    for p, q, _ in zip(*[iter(g["e"])] * 3):
        adj[p].append((q, math.dist(pts[p], pts[q])))
        adj[q].append((p, math.dist(pts[p], pts[q])))
    far, _ = dijkstra({0: 0.0}, lambda n: adj[n])
    old = {node(pts[i]): (d, pts[i]) for i, d in far.items() if i >= g["road"]}
    way, prev = dijkstra({n: d for n, (d, _) in old.items()}, lambda n: ((b, w[0]) for b, w in G[n].items()))
    out, points, links = {}, {}, {}
    for code, (kind, right) in KINDS.items():
        for name, _, x, z, face, *_ in sorted((r for r in rooms if r[1] == code and re.search(right, r[0], re.I) and not ODD.search(r[0])), key=lambda r: math.hypot(r[2] - a["x"], r[3] - a["z"])):
            cand, got = [], []
            for i in lanes.query(Point(x, z), "dwithin", distance=70):
                p, q, hw, c = segs[int(i)]
                L = math.dist(p, q)
                if p not in way or c == 7 or way[p] > FAR:
                    continue
                for s in range(int(L / 1.6) + 1):
                    u = min(L, .5 + s * 1.6) / L
                    for side in (1, -1):
                        o = max(.25, hw - .35) * side
                        X, Z = p[0] + (q[0] - p[0]) * u - (q[1] - p[1]) / L * o, p[1] + (q[1] - p[1]) * u + (q[0] - p[0]) / L * o
                        if math.hypot(X - x, Z - z) < 34:
                            cand.append((math.hypot(X - x, Z - z), X, Z, p, q))
            for d, X, Z, p, q in sorted(cand):
                if all(math.hypot(X - u, Z - v) > 1.25 for u, v in full) and all(math.hypot(X - s[1], Z - s[2]) > 1.3 for s in got) and not len(tree.query(Point(X, Z), "dwithin", distance=.35)):
                    got.append((d, X, Z, p, q))
                    if len(got) == SPOTS:
                        break
            if len(got) < SPOTS:
                continue
            mine, road = {}, {}
            for _, _, _, *ends in got:
                for n in ends:
                    while n in prev and n not in old:
                        m = prev[n]
                        for p in (n, m):
                            mine[p] = old[p][1] if p in old else (r2(p[0]), r2(p[1]))
                        road[mine[n], mine[m]] = (G[n][m][0], round(G[n][m][1] * 10) + (1000 if G[n][m][2] <= 3 else 0))
                        n = m
                p, q = ends
                for n in ends:
                    mine[n] = old[n][1] if n in old else (r2(n[0]), r2(n[1]))
                if not (p in old and q in old):
                    road[mine[p], mine[q]] = (G[p][q][0], round(G[p][q][1] * 10) + (1000 if G[p][q][2] <= 3 else 0))
            if sum(d for k, (d, _) in road.items() if k not in links and k[::-1] not in links) > NEW:
                continue
            points.update(mine)
            links.update({k: w for k, (_, w) in road.items()})
            spots = [dict(x=r2(X), z=r2(Z), face=round(math.atan2(x - X, z - Z), 3), pose="stand") for _, X, Z, _, _ in got]
            full = [*full, *((s["x"], s["z"]) for s in spots)]
            out[f"{kind}_{a['id']}"] = dict(place=dict(area=a["id"], name=named(name), x=x, z=z, w=6, d=8, face=face, style="shop", trade=code, hours=HOURS[code]), visit=spots[2:], work=spots[:2])
            break
    return a["id"], out, points, links


HOURS = dict(C=[10, 24.6], M=[5, 22], P=[0, 24], U=[10, 18.2], L=[0, 24])  # the same as web/src/scene/hours.ts


def venues(file):
    """python tools/city/civic.py --rooms rooms.json, with the rooms that node tools/city/rooms.mjs has found around every station."""
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    had = json.loads(OUT.read_text(encoding="utf8"))
    rooms = [r for r in json.loads(Path(file).read_text(encoding="utf8")) if r[1] in KINDS]
    doors, extra = (json.loads((OUT.parent / n).read_text(encoding="utf8")) for n in ("doors.json", "extra.json"))
    out = {k: q for k, q in had["places"].items() if q["place"]["trade"] in "JF"}
    full = [(s["x"], s["z"]) for q in (*doors["places"].values(), *extra["places"].values(), *out.values()) for s in (*q["visit"], *q["work"])]
    full += [(s["x"], s["z"]) for a in server["areas"] for k in ("visit", "work") for v in a[k].values() for s in v]
    spoken = [(w, a["x"], a["z"]) for a in server["areas"] for w in [re.sub(r"\W*(road|west|east|\d)$", "", a["name"].lower())]] + [("colaba", -4900, 0), ("worli", -13600, 700), ("juhu", -26500, 300)]
    wrong = lambda r: any(re.search(rf"\b{re.escape(w)}\b", r[0].lower()) and math.hypot(x - r[2], z - r[3]) > 3300 for w, x, z in spoken)  # a board that names another part of the city hangs in the wrong place
    rooms, jobs = [r for r in rooms if not wrong(r)], []
    for r in rooms:  # each belongs to the station that is nearest
        r.append(min(server["areas"], key=lambda a: math.hypot(a["x"] - r[2], a["z"] - r[3]))["id"])
    for a in server["areas"]:
        close = lambda x, z: math.hypot(a["x"] - x, a["z"] - z) < 2100
        jobs.append((keep.CITY / server["city"]["v"], a, [r for r in rooms if r[-1] == a["id"] and close(r[2], r[3])], [p for p in full if close(*p)]))
    new = collections.defaultdict(lambda: ({}, {}))
    for sid, q in had["lanes"].items():
        pts = [tuple(p) for p in zip(q["n"][::2], q["n"][1::2])]
        new[sid][0].update({p: p for p in pts})
        new[sid][1].update({(pts[a], pts[b]): w for a, b, w in zip(*[iter(q["e"])] * 3)})
    with multiprocessing.Pool(3) as pool:
        for sid, got, points, links in pool.imap_unordered(part, jobs):
            out.update(got)
            if links:
                new[sid][0].update({p: p for p in points.values()})
                new[sid][1].update(links)
            print(sid, {k.split("_")[0]: q["place"]["name"] for k, q in got.items()}, flush=True)
    out.update({k: q for k, q in had["places"].items() if k not in out})  # saved worlds know the places that are there
    many = collections.Counter(q["place"]["name"] for q in (*out.values(), *doors["places"].values()))
    for q in out.values():
        if many[q["place"]["name"]] > 1:
            q["place"]["name"] += ", " + next(a["name"] for a in server["areas"] if a["id"] == q["place"]["area"])
    save(dict(sorted(out.items(), key=lambda x: (x[1]["place"]["trade"] != "J", x[0]))) if had["places"] else out, new)


def save(out, new):
    lanes = {}
    for sid, (points, links) in new.items():
        pts = sorted(set(points.values()) | {p for e in links for p in e})
        n = {p: i for i, p in enumerate(pts)}
        done = {}
        for (p, q), w in links.items():
            if p != q:
                done[min(n[p], n[q]), max(n[p], n[q])] = w
        lanes[sid] = dict(n=[v for p in pts for v in p], e=[v for (p, q), w in sorted(done.items()) for v in (p, q, w)], j=[])
    OUT.write_text(json.dumps(dict(places=out, lanes=lanes), separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    print(len(out), "places,", OUT.stat().st_size // 1024, "kB,", {k: len(v["n"]) // 2 for k, v in lanes.items()})


if __name__ == "__main__":
    venues(sys.argv[2]) if "--rooms" in sys.argv else main()
