"""Turns the downloaded map into two things:

  web/public/city/<version>/x_z.bin   small tiles the browser loads around the viewer (buildings, roads, water, trees, boards)
  server/unscriptia/world/suburbs.json   what the server needs so that people can live there: stations, paths, homes, places, timetable
  web/public/city/<version>/find.json    the index of the address search

What tools/city/kept.json.gz holds (stations and everything people live on there) is taken over exactly as it is.
Run:  python tools/city/overture.py fetch, then convert, then python tools/city/build.py [--try folder]     (needs numpy, shapely, pyarrow; see docs/MAP.md)

World axes, in metres: -x is north along the railway, +z is west (towards the sea), as in the older part of the city.
"""
import collections
import glob
import gzip
import hashlib
import json
import math
import random
import re
import shutil
import struct
import sys
import time
from pathlib import Path

import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
import keep  # noqa: E402
from regions import MORE, TILE, at, region  # noqa: E402
from unscriptia.api.guards import bad, clean  # noqa: E402  the same filter that guards everything people write

RAW, OUT = ROOT / ".cache" / "osm" / "raw", ROOT / "web" / "public" / "city"
UNIT = .05
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:5.0f}s]", *a, flush=True)


def load(kind):
    out = {}
    for f in sorted(glob.glob(str(RAW / "*" / f"{kind}-*.json"))):
        for e in json.load(open(f, encoding="utf8"))["elements"]:
            e.setdefault("tags", {})
            out[e["type"][0] + str(e["id"])] = e
    return out


KEPT = json.loads(gzip.decompress(keep.KEPT.read_bytes())) if keep.KEPT.exists() else None  # what may never move
REGION = region()
FAR, _, EDGE, _ = REGION.bounds  # the north and the south edge of what is built


def line(e):
    return [at(p["lon"], p["lat"]) for p in e.get("geometry", ()) if p]


def poly(pts):
    if len(pts) < 4:
        return None
    p = Polygon(pts)
    if not p.is_valid:
        p = shapely.make_valid(p)
        parts = [g for g in getattr(p, "geoms", [p]) if g.geom_type in ("Polygon", "MultiPolygon")]
        p = max((q for g in parts for q in getattr(g, "geoms", [g])), key=lambda g: g.area, default=None)
    return p if p is not None and p.area > .5 else None


def surface(e):
    """The polygon of a way or of a relation with several rings, or None."""
    if e["type"] == "way":
        return poly(line(e))
    rings = {"outer": [], "inner": []}
    for m in e.get("members", ()):
        if m["type"] == "way" and m.get("geometry"):
            pts = [at(p["lon"], p["lat"]) for p in m["geometry"] if p]
            if len(pts) > 1:
                rings["inner" if m["role"] == "inner" else "outer"].append(LineString(pts))
    build = lambda ls: unary_union(list(polygonize(unary_union(ls)))) if ls else Polygon()
    p = build(rings["outer"]).difference(build(rings["inner"]))
    return p if p.area > .5 else None


def polys(g):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > .5]


def seed(*k):
    return random.Random(int(hashlib.md5(repr(k).encode()).hexdigest()[:12], 16))


# What is named after somebody, or after a god, is no private person.
PUBLIC_NAME = re.compile(r"\b(road|rd|marg|path|chowk|circle|lane|bridge|flyover|nagar|school|college|university|vidyalaya?|institute|hospital|museum|library|memorial|stadium|garden|udyan|park|maidan|bhavan|bhawan|market|station|hall|sabhagruha?|natyagruha?|peeth|peetha|haveli|gurudwara|church|masjid|dargah|temple|templ|mandir|math|matha|derasar|deras|jinalay|devasthan|devasthanam|samsthan|sansthan|kendra|ashram|sangh|trust|dham|devi|deva|mata|ganesh|ganpati|ganapati|vinayaka?|siddhivinayak|hanuman|maruti|ram|shiv|shiva|sai|datta|datt|krishna|swami|swaminarayan|mahadev|mahadeo|vitthal|vithal|balaji|murugan|durga|kalika|laxmi|jagdamba|jagadamba|parshwanath|digambar|shwetamber|jain)\b", re.I)


def label(tags, limit=34):
    """A name that may be shown to everyone: English letters where there are any, and nothing the filter would stop."""
    n = clean(tags.get("name:en") or tags.get("name") or "", 60)
    if not n or not re.search(r"[A-Za-z]{2}", n) or bad(n) or re.search(r"\d{6}", n) or re.match(r"(dr|adv|mr|mrs|ms|shri|smt)\b\.?", n.lower()) and not PUBLIC_NAME.search(n):  # no private persons
        return ""
    if len(n) > limit:
        n = n[:limit].rsplit(" ", 1)[0]
    return re.sub(r"(\s+(of|and|the|for|to|a|an|in|&|aka)|[\s,.\-(/&|])+$", "", n, flags=re.I)


# --- the railway ---
def tracks(ways, kept=None):
    """Four tracks, from the south end to the north edge: slow north, slow south, fast north, fast south. z at every 25 m.
    With `kept`, those tracks stay, and are followed south from where they begin, to the end of the line.

    Each one is followed from piece to piece along the real rails, always straight on, so it can never jump to its neighbour."""
    if kept and abs(kept["x0"]) < 7200:  # they already begin at Churchgate
        return kept["x0"] - 25.0 * np.arange(len(kept["z"][0])), np.array(kept["z"]) / 10
    pieces, at_node = [], collections.defaultdict(list)
    for e in ways.values():
        t = e["tags"]
        if t.get("railway") == "rail" and "Freight" not in t.get("name", ""):
            p, n = [(-x, z) for x, z in line(e)] if kept else line(e), e["nodes"]
            cost = {"yard": 60, "crossover": 60, "spur": 60, "siding": 30}.get(t.get("service"), 0) + (20 if re.search("Harbour|Central", t.get("name", "")) else 0 if re.search("Western ?R|Delhi", t.get("name", "")) else 8)
            for i in range(len(p) - 1):  # every piece points north
                a, b = (i, i + 1) if p[i + 1][0] < p[i][0] else (i + 1, i)
                at_node[n[a]].append(len(pieces))
                pieces.append((p[a], p[b], n[b], cost))
    xs = np.arange(EDGE - 2, FAR + 2, -25.0)
    begin = sorted((i for i, (a, b, _, _) in enumerate(pieces) if a[0] >= xs[0] > b[0]), key=lambda i: -pieces[i][0][1])
    begin = [i for i in begin if pieces[i][3] == 0][:4]
    if kept:
        x0, old = kept["x0"], np.array(kept["z"]) / 10
        begin = [min((i for i, (a, b, _, _) in enumerate(pieces) if a[0] >= -x0 > b[0]), key=lambda i: abs(np.interp(x0, [-pieces[i][0][0], -pieces[i][1][0]], [pieces[i][0][1], pieces[i][1][1]]) - z)) for z in old[:, 0]]
    lines4, taken = [], set()
    for i in begin:
        a, b, n, c = pieces[i]
        pts = [a, b]
        while True:
            # Look ahead: of the ways on from here, the one that bends least over the next 60 metres and does not run into another of the four.
            back = next((q for q in reversed(pts[:-1]) if math.dist(q, pts[-1]) > 25), pts[0])
            h = math.atan2(pts[-1][1] - back[1], back[0] - pts[-1][0])
            best = None
            for j in at_node[n]:
                stack = [(j, pieces[j][3], 0.0, None)]
                while stack:
                    k, cost, far, turn = stack.pop()
                    q = pieces[k]
                    far += math.dist(q[0], q[1])
                    cost += 40 if k in taken else 0
                    if turn is None and (far >= 60 or not at_node[q[2]]):
                        turn = abs(math.atan2(q[1][1] - pts[-1][1], pts[-1][0] - q[1][0]) - h) * 57.3
                    more = at_node[q[2]] if far < 420 else ()
                    if more:
                        stack += [(m, cost + pieces[m][3] * .1, far, turn) for m in more]
                    else:
                        turn += cost + (150 if far < 420 else 0)
                        if best is None or turn < best[0]:
                            best = (turn, j)
            if best is None:  # a gap in the drawing: go on with the nearest rail a few metres ahead
                e = pts[-1]
                gap = [(abs(q[0][1] - e[1]) + abs(q[0][0] - e[0]) * .1, j) for j, q in enumerate(pieces) if -60 < q[0][0] - e[0] < 0 and abs(q[0][1] - e[1]) < 9 and j not in taken and q[3] < 20]
                if not gap:
                    break
                best = (0, min(gap)[1])
            taken.add(best[1])
            _, b, n, _ = pieces[best[1]]
            pts.append(b)
        lines4.append(pts)
        log("track", len(lines4), "goes", round(pts[0][0]), "to", round(pts[-1][0]))
    if kept:
        n = int((min(-pts[-1][0] for pts in lines4) - x0) // 25)
        xs, more = x0 + 25.0 * np.arange(n, 0, -1), []
        for pts, z in zip(lines4, old[:, 0]):
            p = np.array(pts)[::-1]
            q = np.interp(-xs, p[:, 0], p[:, 1])
            more.append(q + (z - np.interp(-x0, p[:, 0], p[:, 1])) * np.clip(1 - (xs - x0) / 400, 0, 1))
        m, k = np.array(more), np.ones(3) / 3
        m = -np.sort(-m, axis=0)  # where two of them change places over points, each keeps its side
        m = np.array([np.convolve(np.pad(r, 1, mode="edge"), k, "valid") for r in m])
        return np.concatenate([xs, x0 - 25.0 * np.arange(old.shape[1])]), np.concatenate([m, old], 1)
    out = []
    for pts in lines4:
        p = np.array(pts)
        out.append(np.interp(-xs, -p[:, 0], p[:, 1]))
    # Where a track ends early (the far side of Virar) it goes on beside its neighbour.
    for i, pts in enumerate(lines4):
        end = pts[-1][0]
        if end > xs[-1] + 30:
            j = max(range(4), key=lambda j: -lines4[j][-1][0] if j != i else -9e9)
            k = int(np.argmax(xs < end))
            out[i][k:] = out[j][k:] + (out[i][k - 1] - out[j][k - 1])
    m = np.array(out)
    k = np.ones(3) / 3
    for i in range(4):
        m[i] = np.convolve(np.pad(m[i], 1, mode="edge"), k, "valid")
    return xs, m


# --- heights ---
FLOOR = 3.1


def number(v):
    m = re.match(r"\s*(\d+(\.\d+)?)", str(v or ""))
    return float(m[1]) if m else 0


VILLAGES = 6000  # metres of the world: everything further south is on the Alibag side
SMALL, FLATS, TOWER, OFFICE, SHED, PUBLIC, TEMPLE, FRAME = range(8)  # FRAME: under construction, a skeleton of concrete


def kind_and_height(t, p, land, slum):
    """What sort of building this is, and its height. Only few buildings have a real height on the map: the others get a likely one."""
    if t.get("shrine"):
        return TEMPLE, 3.4 if p.area < 60 else 5.5
    b, a, c = t.get("building", "yes"), p.area, p.centroid
    r = seed(round(c.x), round(c.y))
    lv, name = number(t.get("building:levels")), (t.get("name") or "").lower()
    kind = None
    if b in ("industrial", "warehouse", "shed", "hangar", "storage_tank", "greenhouse", "farm", "cowshed"):
        kind = SHED
    elif b in ("office", "commercial", "retail", "supermarket", "hotel") or t.get("office") or t.get("shop") or re.search(r"mall|plaza|business|corporate|tech|\bit park|centre|center|nesco|chambers|arcade|hotel", name):
        kind = OFFICE
    elif b in ("temple", "church", "mosque", "chapel", "shrine", "cathedral", "monastery") or t.get("amenity") == "place_of_worship" or re.search(r"mandir|temple|church|masjid|mosque|derasar|gurudwara", name):
        kind = TEMPLE
    elif b in ("school", "college", "hospital", "university", "train_station", "transportation", "fire_station", "stadium", "sports_centre", "public", "civic", "government") or t.get("amenity") in ("school", "college", "hospital", "police", "townhall") or re.search(r"school|college|hospital|vidyala", name):
        kind = PUBLIC
    elif b in ("house", "detached", "bungalow", "hut", "cabin", "toilets", "service", "garage", "kiosk", "roof"):
        kind = SMALL
    elif land == "industrial" and a > 120:
        kind = SHED if a > 260 or r.random() < .5 else OFFICE
    elif land == "commercial" and a > 150:
        kind = OFFICE
    elif slum or a < 62:
        kind = SMALL
    else:
        kind = FLATS
    h = number(t.get("height"))
    if c.x > VILLAGES and kind in (FLATS, OFFICE) and not h and not lv:  # across the harbour, at Mandwa, there are villages, cafés and villas and no blocks of flats
        kind, lv = SMALL, 1 if a < 110 or r.random() < .45 else 2
    if lv > 90 or h and lv and h > lv * 7 + 15 and h > 60 and not re.search(r"palais", name):  # a slip of the pen on the map: 123 floors in a lane, 500 m with 21 floors
        h, lv = 0, lv if lv <= 90 else lv // 10
    if not h and lv:
        h = lv * FLOOR + .8
    up = t.get("up")  # measured from above in 2023: the height, the middle height, how sure
    if h and h < 5 and not lv and up and up[2] > .6 and up[1] > 11:  # the map says "one floor" and there stands a tower
        h = 0
    if not h and up and up[2] >= .25 and up[0] >= 2.5:
        h = up[0] if a > 150 else min(up[0], up[1] + 3)
        h = min(h, 4 * math.sqrt(a)) if a < 400 else h  # small houses beside a tower are measured too high
        if kind == SMALL and a > 45 and h > 11 and not slum:
            kind = FLATS
        if kind == TEMPLE:
            h = min(h, 9 if a < 250 else 16)
        elif kind in (SMALL, FLATS, PUBLIC):
            h = max(1, round((h - .6) / FLOOR)) * FLOOR + .6
        h = max(h, 3.2)
    if not h:
        block = seed("block", c.x // 260, c.y // 260).random()  # neighbours are built in the same years
        floors = {SMALL: 1 if a < 26 else r.choice((1, 1, 2, 2)) if a < 90 else r.choice((1, 2, 2, 3)), SHED: r.choice((2, 2, 3)), OFFICE: 2 + int(min(7, a / 260) * (.5 + r.random())), PUBLIC: 2 + int(r.random() * 3), TEMPLE: 2}.get(kind)
        if kind == FLATS:
            old = 3 + int(r.random() * 2) + (a > 180) * int(r.random() * 3)
            floors = old if block < .62 or a < 150 else 7 + int(r.random() * 6)
            if 240 < a < 1100 and block > .86 and r.random() < .55:
                floors = 15 + int(r.random() * 13)
        if re.search(r"tower|heights|skyline|sky ", name) and kind == FLATS and a > 200:
            floors = max(floors, 14 + int(r.random() * 10))
        h = floors * (4.2 if kind == SHED else 3.7 if kind == OFFICE else 2.9 if kind == SMALL else FLOOR) + .6
    h = min(h, 410)
    if kind in (FLATS, OFFICE) and h > 42:
        kind = TOWER if kind == FLATS else OFFICE
    return kind, h


# Towers that the map draws without their height: latitude, longitude, metres, how many of them. Heights: Wikipedia, List of tallest buildings in Mumbai.
TALL = [(18.9685, 72.8198, 262, 1), (18.9714, 72.8129, 256, 1), (18.9706, 72.8129, 256, 1), (19.0099, 72.8233, 267, 1), (19.0092, 72.8234, 267, 1), (19.0124, 72.8226, 258, 2), (18.9945, 72.8355, 260, 1), (19.0119, 72.8254, 250, 1), (19.0187, 72.8295, 270, 2),
        (19.0101, 72.8310, 260, 3), (18.9876, 72.8276, 301, 1), (19.0045, 72.8496, 239, 3), (18.9993, 72.8512, 225, 2), (18.9826, 72.8357, 235, 2), (18.9826, 72.8264, 279, 1)]


def tree_of(houses, tree):
    """Pairs (house, thing in the tree) that touch."""
    return tree.query(np.array([p for p, _ in houses], dtype=object), "intersects").T.tolist()


def known_towers(houses):
    t = STRtree([p for p, _ in houses])
    for lat, lon, h, n in TALL:
        c = Point(at(lon, lat))
        near = sorted((houses[int(j)][0].distance(c), int(j)) for j in t.query(c, "dwithin", distance=50) if 230 < houses[int(j)][0].area < 4000 and (not houses[int(j)][1].get("name") or houses[int(j)][0].distance(c) < 5))
        for _, j in near[:n]:
            houses[j] = (houses[j][0], dict({k: v for k, v in houses[j][1].items() if k != "building:levels"}, height=str(h), building="apartments"))
        log("tower of", h, "m at", lat, lon, [(round(d), houses[j][1].get("name")) for d, j in near[:n]])
    return houses


WIDTH = {"motorway": 11, "trunk": 11, "primary": 9.5, "secondary": 8, "tertiary": 7.4, "unclassified": 6, "residential": 5.6, "living_street": 4.4, "service": 3.8, "pedestrian": 4.5, "track": 2.8, "footway": 2, "path": 1.4, "steps": 2.2,
         "motorway_link": 6, "trunk_link": 6, "primary_link": 6, "secondary_link": 5.6, "tertiary_link": 5.2, "cycleway": 2, "bridleway": 2, "corridor": 2}
CLASS = {"motorway": 0, "trunk": 0, "motorway_link": 1, "trunk_link": 1, "primary": 1, "primary_link": 1, "secondary": 2, "secondary_link": 2, "tertiary": 3, "tertiary_link": 3, "unclassified": 4, "residential": 4, "living_street": 5, "service": 5,
         "pedestrian": 6, "footway": 6, "steps": 6, "path": 7, "track": 7, "cycleway": 6, "bridleway": 7, "corridor": 6}
GROUND = dict(water=0, grass=1, wood=2, wetland=3, sand=4, pitch=5, paved=6, salt=7, dirt=8, homes=9, site=10)


def ground_kind(t):
    n, l, s, a = t.get("natural"), t.get("landuse"), t.get("leisure"), t.get("amenity")
    if n == "water" or l in ("basin", "reservoir") or s == "swimming_pool":
        return "water"
    if n == "wetland":
        return "wetland"
    if l == "salt_pond":
        return "salt"
    if n in ("wood", "scrub") or l == "forest":
        return "wood"
    if n in ("beach", "sand"):
        return "sand"
    if s in ("pitch", "track"):
        return "pitch"
    if s in ("park", "garden", "playground", "common", "golf_course", "nature_reserve", "recreation_ground") or l in ("grass", "meadow", "recreation_ground", "village_green", "farmland", "greenfield", "cemetery", "orchard", "plant_nursery") or a == "grave_yard":
        return "grass"
    if a in ("parking", "bus_station", "fuel", "marketplace") or l in ("commercial", "retail", "industrial", "railway"):
        return "paved"
    if l == "construction":
        return "site"
    if t.get("aeroway") in ("runway", "taxiway", "apron", "helipad"):
        return "paved"
    if l in ("quarry", "landfill", "brownfield") or t.get("aeroway") == "aerodrome":
        return "dirt"
    if a in ("school", "college", "hospital") or l in ("education", "religious"):
        return "homes"
    return None


PERSON = re.compile(r"\b(dr|adv|advocate|ca|astrologer|tutor|agent|consultant|mr|mrs)\b\.?|\b(home|house|residence|bungalow) of\b|\d{5}|'s (home|house)\b", re.I)  # words that point to one person, not to a shop


def blocked():
    """Everything that people of the kept stations need free: lanes, doors, stalls, benches."""
    zone = []
    for a in KEPT["areas"] if KEPT else ():
        n, e = a["graph"]["n"], a["graph"]["e"]
        zone += [LineString([(n[p * 2], n[p * 2 + 1]), (n[q * 2], n[q * 2 + 1])]).buffer(max(.35, w % 1000 / 10 + .1), quad_segs=2) for p, q, w in zip(e[::3], e[1::3], e[2::3]) if n[p * 2:p * 2 + 2] != n[q * 2:q * 2 + 2]]
        zone += [Point(s["x"], s["z"]).buffer(.5) for v in (a["visit"], a["work"], a["doors"]) for l in v.values() for s in l]
        zone += [Point(h["door"]).buffer(.45) for k in ("homes", "plots", "nooks") for h in a[k]] + [Point(h["x"], h["z"]).buffer(r) for k, r in (("plots", 3.2), ("nooks", 1.05)) for h in a[k]] + [Point(b[:2]).buffer(1.8) for b in a["booths"]]
        zone += [Point(p["x"], p["z"]).buffer(1.6) for p in a["places"].values() if p["style"] == "stall"] + [Point(b[:2]).buffer(.8) for b in a["benches"]]
    famous = json.loads((ROOT / "server/unscriptia/world/extra.json").read_text(encoding="utf8")) if KEPT else dict(lanes={}, places={})  # Marine Drive, Juhu Beach and the others, and the lanes that lead there
    for g in famous["lanes"].values():
        n, e = g["n"], g["e"]
        zone += [LineString([(n[p * 2], n[p * 2 + 1]), (n[q * 2], n[q * 2 + 1])]).buffer(max(.35, w % 1000 / 10 + .1), quad_segs=2) for p, q, w in zip(e[::3], e[1::3], e[2::3]) if n[p * 2:p * 2 + 2] != n[q * 2:q * 2 + 2]]
    for q in famous["places"].values():
        zone += [Point(s["x"], s["z"]).buffer(.5) for s in (*q["visit"], *q["work"])] + [Point(b[:2]).buffer(.8) for b in q["benches"]] + ([Point(q["place"]["x"], q["place"]["z"]).buffer(1.6)] if q["place"]["style"] == "stall" else [])
    return zone


def around_people(houses):
    """The kept stations were built on an older drawing of the map. No house may now stand on their paths, doors and stalls, and every home keeps its house."""
    if not KEPT:
        return houses
    zone = blocked()
    zt = STRtree(zone)
    keepers = [(Polygon(r).buffer(0), dict({"as": (k, h)})) for k, h, r in KEPT["homes"]]
    kt, out, cut, gone, back = STRtree([p for p, _ in keepers]), [], 0, 0, 0
    doors = {}
    homes = [h for a in KEPT["areas"] for h in a["homes"]]
    ht = STRtree([p for p, _ in houses])
    for i, h in enumerate(homes):  # a home needs a wall behind its door
        w = Point(h["x"], h["z"])
        doors[i] = any(houses[int(j)][0].exterior.distance(w) < .35 for j in ht.query(w, "dwithin", distance=.35))
    need = [i for i, ok in doors.items() if not ok]
    nt = STRtree([keepers[i][0] for i in need]) if need else None
    for p, t in houses:
        if nt is not None and any(keepers[need[int(j)]][0].intersection(p).area > min(4, p.area * .15) for j in nt.query(p, "intersects")):
            back += 1
            continue
        hit = zt.query(p, "intersects")
        if len(hit):
            q = max(polys(p.difference(unary_union([zone[int(j)] for j in hit]))), key=lambda g: g.area, default=None)
            if q is not None and len(q.interiors) > len(p.interiors):  # somebody stands in the middle of it: open it to the nearest side, a yard of a man's size would be closed again
                for i in q.interiors:
                    i = Polygon(i)
                    if i.area < 25 and not any(Polygon(o).contains(i.centroid) for o in p.interiors):
                        a = p.exterior.interpolate(p.exterior.project(i.centroid))
                        q = q.difference(LineString([i.centroid, (a.x * 1.3 - i.centroid.x * .3, a.y * 1.3 - i.centroid.y * .3)]).buffer(1.1, cap_style="square"))
                q = max(polys(q), key=lambda g: g.area, default=None)
            if q is None or q.area < max(8, p.area * .45):
                gone += 1
                continue
            cut += q.area < p.area - .05
            p, t = q, dict(t, cut=1)
        out.append((p, t))
    log("around the people: houses cut", cut, "taken away", gone, "| homes that get their old house back", len(need), "in place of", back)
    seen = set()
    for i in need:
        p, t = keepers[i]
        if p.wkb not in seen:
            seen.add(p.wkb)
            q = max(polys(p.difference(unary_union([zone[int(j)] for j in zt.query(p, "intersects")]))), key=lambda g: g.area, default=p)
            out.append((q if q.exterior.distance(Point(homes[i]["x"], homes[i]["z"])) < .1 else p, t))
    return out


def own_names(houses, points):
    """A society, hospital, school, mall, hotel or estate that the source knows by a point gives its name to the house in which the point lies, or to the nearest one without a name. The surest first. Such points are marked as done."""
    tree, n, far = STRtree([p for p, _ in houses]), collections.Counter(), {"amenity=hospital": 30, "amenity=school": 30, "amenity=college": 35, "shop=mall": 60, "amenity=cinema": 40, "tourism=hotel": 18, "building=apartments": 14, "building=retail": 16, "building=house": 12, "building=yes": 14, "office=industrial": 25, "amenity=police": 20, "amenity=fire_station": 30, "amenity=post_office": 12, "amenity=hall": 18, "amenity=theatre": 25, "amenity=marketplace": 25, "office=government": 20, "leisure=sports_centre": 25, "amenity=library": 15}
    sort = {"shop=mall": dict(building="retail"), "amenity=hospital": dict(amenity="hospital"), "amenity=school": dict(amenity="school"), "amenity=college": dict(amenity="college"), "building=apartments": dict(building="apartments"), "building=retail": dict(building="retail"), "tourism=hotel": dict(building="hotel")}
    said = collections.defaultdict(list)
    for p, t in houses:
        if t.get("name"):
            said[t["name"].lower()].append(p.centroid)
    for e in sorted((e for e in points.values() if e["tags"].get("what") is not None), key=lambda e: (e["tags"].get("amenity") not in ("hospital", "school", "college", "cinema") and e["tags"].get("shop") != "mall", e["tags"].get("building") is not None, -e["tags"].get("sure", 0), e["id"])):  # what has a house of its own comes first
        t = e["tags"]
        k = next((f"{a}={t[a]}" for a in ("amenity", "shop", "tourism", "office", "building", "leisure") if f"{a}={t.get(a)}" in far), None)
        name = k and label(t, 60)
        if not name:
            continue
        c = Point(at(e["lon"], e["lat"]))
        if any(q.distance(c) < 220 for q in said[name.lower()]):
            e["done"] = 1
            continue
        big = k in ("shop=mall", "amenity=hospital", "amenity=college", "amenity=cinema")
        own = sorted((houses[int(j)][0].distance(c) - (min(25, houses[int(j)][0].area ** .5 * .4) if big else 0), int(j)) for j in tree.query(c, "dwithin", distance=far[k]))
        own = [j for _, j in own if not houses[j][1].get("name") and "as" not in houses[j][1] and "shrine" not in houses[j][1] and houses[j][0].area > (400 if k == "shop=mall" else 45 if k == "building=house" else 70)]
        if not own or k == "tourism=hotel" and t.get("sure", 0) < .9 and not re.search(r"hotel|inn|resort|palace|residency|lodge|suites|regency|plaza", name, re.I):
            continue
        p, h = houses[own[0]]
        more = sort.get(k) or dict(building="industrial" if re.search(r"indu?s|udyog|gala|wareh|logist", name, re.I) else "office") if k == "office=industrial" else sort.get(k, {})
        if k == "tourism=hotel" and p.area < 160:
            more = {}
        houses[own[0]] = (p, dict(h, **more, name=name, **({"also": t["also"]} if t.get("also") else {})))
        said[name.lower()].append(c)
        e["done"] = 1
        n[k] += 1
    log("houses that got the name of the place in them", sum(n.values()), dict(n))
    return houses


def under_construction(houses, ground, road_tree, corridor):
    """A footprint on land that is tagged as a building site is a skeleton. An empty site gets one or a few, in a likely size."""
    sites = [(p, t) for k, g, t in ground if k == "site" for p in polys(g)]
    if not sites:
        return houses
    st, on = STRtree([p for p, _ in sites]), collections.defaultdict(float)
    n = 0
    for i, (p, t) in enumerate(houses):
        for j in st.query(p.centroid, "within"):
            on[int(j)] += p.area
            if "as" not in t and p.area > 90 and not (t.get("name") and t.get("building") not in ("yes", None)):
                a = p.area
                h = number(t.get("height")) or number(t.get("building:levels")) * FLOOR or FLOOR * (4 + int(seed("up", round(p.centroid.x)).random() * (5 if a < 250 else 14 if a < 900 else 22)))
                houses[i] = (p, dict(t, **{"as": (FRAME, h)}))
                n += 1
    tree, new = STRtree([p for p, _ in houses]), []
    for j, (p, t) in enumerate(sites):
        if on[j] > p.area * .06 or p.area < 700 or p.area > 120000 or re.search(r"metro|road|rail|bridge|coastal|station|link|highway|flyover", (t.get("name") or "").lower()):
            continue
        r = seed("site", round(p.centroid.x), round(p.centroid.y))
        inner, box_ = p.buffer(-3.5), p.minimum_rotated_rectangle
        if inner.is_empty or box_.geom_type != "Polygon":
            continue
        c = list(box_.exterior.coords)
        e = max(zip(c, c[1:]), key=lambda q: math.dist(*q))
        turn, (x0, z0, x1, z1), here = math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]), p.bounds, []
        want = 1 + (p.area > 3500) + (p.area > 8000) + (p.area > 16000) * 2
        for go in range(240):
            if len(here) >= want:
                break
            f = 1 if go < 90 else .8 if go < 160 else .62
            w, d = (18 + r.random() * 14) * f, (13 + r.random() * 6) * f
            q = Point(p.centroid.x, p.centroid.y) if not go else Point(x0 + r.random() * (x1 - x0), z0 + r.random() * (z1 - z0))
            b = shapely.affinity.rotate(box(q.x - w / 2, q.y - d / 2, q.x + w / 2, q.y + d / 2), turn, use_radians=True)
            if inner.contains(b) and not len(tree.query(b, "dwithin", distance=3)) and not len(road_tree.query(b, "dwithin", distance=4)) and not corridor.intersects(b) and all(b.distance(o) > 11 for o in here) and not (ZONE is not None and len(ZONE.query(b, "dwithin", distance=2))):
                here.append(b)
        floors = 5 + int(r.random() * (6 if p.area < 1500 else 16 if p.area < 6000 else 26))
        new += [(b, {"as": (FRAME, FLOOR * max(2, floors - int(r.random() * 5)))}) for b in here]
    log("building sites", len(sites), "| footprints there now skeletons", n, "| added", len(new))
    return houses + new


ZONE = STRtree([LineString([(a["graph"]["n"][p * 2], a["graph"]["n"][p * 2 + 1]), (a["graph"]["n"][q * 2], a["graph"]["n"][q * 2 + 1])]) for a in KEPT["areas"] for p, q in zip(a["graph"]["e"][::3], a["graph"]["e"][1::3])]) if KEPT else None


# --- tiles ---
class Tile:
    def __init__(self, ix, iz):
        self.x, self.z = ix * TILE + TILE / 2, iz * TILE + TILE / 2
        self.b, self.r, self.g, self.p, self.s = [], [], [], [], []

    def q(self, x, z):
        f = lambda v: max(-32768, min(32767, round(v / UNIT)))
        return struct.pack("<hh", f(x - self.x), f(z - self.z))

    def bytes(self):
        """Little endian. Counts first, then every list one after the other. See web/src/scene/real/tile.worker.ts."""
        text = json.dumps(self.s, separators=(",", ":"), ensure_ascii=False).encode()
        head = struct.pack("<4sHHHHI", b"USC1", len(self.b), len(self.r), len(self.g), len(self.p), len(text))
        # Sorted, so that equal bytes stand together: the files get a good deal smaller.
        return b"".join([head, *self.b, *self.r, *self.g, *sorted(self.p), text])


tiles = {}


def tile(x, z):
    k = (math.floor(x / TILE), math.floor(z / TILE))
    if k not in tiles:
        tiles[k] = Tile(*k)
    return tiles[k]


def main():
    ways, bld, areas, points = load("ways"), load("buildings"), load("areas"), load("points")
    log("loaded", len(ways), "ways", len(bld), "buildings", len(areas), "areas", len(points), "points")

    xs, tr = tracks(ways, KEPT and KEPT["tracks"])
    zof = lambda i, x: float(np.interp(-x, -xs, tr[i]))
    mid = lambda x: float(np.mean([zof(i, x) for i in range(4)]))
    log("tracks", np.round(tr[:, ::200], 1).tolist())
    _, east_edge, _, west_edge = REGION.bounds
    frame = REGION
    shapely.prepare(frame)
    rail_line = LineString([(x, mid(x)) for x in xs])
    corridor = Polygon([(x, zof(0, x) + 3.6) for x in xs] + [(x, zof(3, x) - 3.6) for x in xs[::-1]]).buffer(0)
    west_line = corridor.buffer(1)
    import corridors as lay
    R = lay.rails(ways, line)
    stand = lambda k: lay.Curve(dict(KEPT["corridors"][k], o=np.array(KEPT["corridors"][k]["o"]) / 10))
    curves = dict(H=stand("H") if KEPT and "corridors" in KEPT else lay.Curve(lay.corridor("H", R, log)))
    curves["C"] = stand("C") if KEPT and "corridors" in KEPT else lay.Curve(lay.corridor("C", R, log, dict(p=curves["H"].p, o=curves["H"].o)))
    for k in sorted({*lay.THROUGH} - {*curves}, key=lambda k: (k in lay.BRANCH, k)):  # first the lines of their own, then those that leave them
        on = curves[lay.BRANCH[k][0]] if k in lay.BRANCH else None
        curves[k] = stand(k) if KEPT and k in KEPT.get("corridors", {}) else lay.Curve(lay.corridor(k, R, log, on and dict(p=on.p, o=on.o), [curves["H"], curves["C"]] if k in "TVU" else ()))
    high = [LineString(line(e)) for e in ways.values() if e["tags"].get("railway") == "rail" and e["tags"].get("bridge") and len(line(e)) > 1]
    for k, c in curves.items():
        c.heights(high, [c.where(*p)[0] for i, _, p, on in MORE if (k in on or i in lay.HUBS.get(k, ())) and i != "sandhursth"] + ([c.where(*lay.BRANCH[k][1])[0]] if k in lay.BRANCH else []))
    corridor = unary_union([corridor, *[c.track(k).buffer(3.6) for c in curves.values() for k in range(4)]])
    # --- the ground ---
    ground = []
    for e in list(ways.values()) + list(areas.values()):
        k = ground_kind(e["tags"])
        if k and (p := surface(e)):
            ground.append((k, p.intersection(frame), e["tags"]))
        elif e["tags"].get("aeroway") in ("runway", "taxiway") and len(p := line(e)) > 1:
            ground.append(("paved", LineString(p).buffer(23 if e["tags"]["aeroway"] == "runway" else 10, cap_style="flat").intersection(frame), dict(aeroway="line")))
    coast = [LineString(line(e)) for e in ways.values() if e["tags"].get("natural") == "coastline" and len(line(e)) > 1]
    if coast:
        for p in polygonize(unary_union([frame.exterior, *[c.intersection(frame.buffer(500)) for c in coast]])):
            # Water is on the right of a coastline. North is -x and west is +z here, so right of (dx, dz) is (-dz, dx).
            vote = 0
            for c in coast:
                for a, b in zip(c.coords, c.coords[1:]):
                    d = math.dist(a, b) or 1
                    side = Point((a[0] + b[0]) / 2 - (b[1] - a[1]) / d * .8, (a[1] + b[1]) / 2 + (b[0] - a[0]) / d * .8)
                    if p.contains(side):
                        vote += d
                    elif p.contains(Point(2 * (a[0] + b[0]) / 2 - side.x, (a[1] + b[1]) - side.y)):
                        vote -= d
            if vote > 0:
                ground.append(("water", p.intersection(frame), dict(name="sea")))
    for e in ways.values():
        w = e["tags"].get("waterway")
        if w and e["tags"].get("tunnel") is None and len(p := line(e)) > 1:
            ground.append(("water", LineString(p).buffer({"river": 9, "canal": 4, "stream": 2.2, "drain": 1.6}.get(w, 1.5), cap_style="flat").intersection(frame), dict(line=1)))
    water = unary_union([p for k, p, t in ground if k == "water" and p.area > 40])
    log("ground", collections.Counter(k for k, _, _ in ground), "water km2", round(water.area / 1e6, 1))

    # --- roads ---
    roads, use = [], collections.Counter()
    for e in ways.values():
        h = e["tags"].get("highway")
        if h in WIDTH and e["tags"].get("area") != "yes" and e["tags"].get("tunnel") not in ("yes", "building_passage"):
            for i in set(e.get("nodes", ())):
                use[i] += 1
            use[e["nodes"][0]] += 2
            use[e["nodes"][-1]] += 2
    for key, e in ways.items():
        t, h = e["tags"], e["tags"].get("highway")
        if h not in WIDTH or t.get("area") == "yes" or t.get("tunnel") in ("yes", "building_passage"):
            continue
        pts, ids, one = line(e), e["nodes"], t.get("oneway") == "yes"
        w = WIDTH[h] * (1 if one or h.endswith("_link") else 1.45 if CLASS[h] < 3 else 1.1 if CLASS[h] == 3 else 1)
        if number(t.get("lanes")):
            w = max(3, min(24, number(t["lanes"]) * 3.2))
        lift = 0
        if t.get("bridge") and t["bridge"] != "no":
            lift = max(1, min(3, int(number(t.get("layer")) or 1)))
        cut = [0] + [i for i in range(1, len(ids) - 1) if use[ids[i]] > 1] + [len(ids) - 1]
        for a, b in zip(cut, cut[1:]):
            p = pts[a:b + 1]
            if len(p) > 1 and math.dist(p[0], p[-1]) + len(p) > 2.5:
                roads.append(dict(p=p, a=ids[a], b=ids[b], w=w, c=CLASS[h], one=one, lift=lift, h=h, name=label(t), way=key, i=a))
    log("road pieces", len(roads))
    down = {n for e in ways.values() if e["tags"].get("tunnel") == "yes" and CLASS.get(e["tags"].get("highway"), 9) <= 4 for n in (e["nodes"][0], e["nodes"][-1])}
    meet = collections.Counter(n for r in roads if r["c"] <= 5 for n in (r["a"], r["b"]))
    for r in roads:  # where a road goes below the ground: subways under the railway, tunnels
        r["mouth"] = [r["c"] <= 4 and n in down and meet[n] == 1 for n in (r["a"], r["b"])]
    log("mouths of subways and tunnels", sum(sum(r["mouth"]) for r in roads))
    # Zebra crossings: at every junction of a road with traffic, a few steps back from the corner. Sidewalks and signals use the same places.
    arms = collections.defaultdict(list)
    for i, r in enumerate(roads):
        if not r["lift"] and r["c"] <= 5:
            arms[r["a"]].append(i), arms[r["b"]].append(i)
    for n_, at_ in arms.items():
        if len(at_) >= 3:
            for i in at_:
                r = roads[i]
                if r["c"] <= 3 and LineString(r["p"]).length > 16:
                    r.setdefault("zebra", set()).update(e for e, k in (("a", r["a"]), ("b", r["b"])) if k == n_)
    log("zebra crossings", sum(len(r.get("zebra", ())) for r in roads))
    import decks
    log("big roads made as wide as they are", decks.widths(roads, [Point(b[:2]) for a in KEPT["areas"] for b in a["booths"]] + [Point(p["x"], p["z"]) for a in KEPT["areas"] for p in a["places"].values() if p["style"] == "stall"] if KEPT else []))
    level_rails = [LineString(line(e)) for e in ways.values() if e["tags"].get("railway") == "rail" and not e["tags"].get("tunnel") and not e["tags"].get("bridge") and not number(e["tags"].get("layer")) and len(e["geometry"]) > 1]
    decks.climb(roads, level_rails, corridor.buffer(12), frame.boundary, log)

    # --- buildings: OpenStreetMap first, then open footprints wherever it has none ---
    land = [(e["tags"].get("landuse"), p, e["tags"]) for e in list(ways.values()) + list(areas.values()) if e["tags"].get("landuse") in ("industrial", "commercial", "retail", "residential") and (p := surface(e))]
    land_tree = STRtree([p for _, p, _ in land])

    def land_at(p):
        best = min((land[i] for i in land_tree.query(p, "within")), key=lambda q: q[1].area, default=None)
        if not best:
            return None, False
        slum = bool(re.search(r"nagar|chawl|pada|zopad|wadi|slum|gaothan", (best[2].get("name") or "").lower())) and not best[2].get("residential") == "apartments"
        return best[0], slum
    houses, extra, extra_tags = [], [], []
    for e in bld.values():
        if e["tags"].get("building") in ("no", "roof") or e["tags"].get("location") == "underground" or number(e["tags"].get("layer")) < 0 or "building" not in e["tags"]:
            continue
        g, seen = surface(e), "src" not in e["tags"]
        for p in polys(g) if g is not None else ():
            if p.area > (6 if seen else 9) and frame.contains(p.centroid):
                if seen:
                    houses.append((p, e["tags"]))
                else:
                    extra.append(p), extra_tags.append(e["tags"])
    n_osm = len(houses)
    bld.clear()  # a million outlines as text: three gigabytes that nobody needs any more
    tree = STRtree([p for p, _ in houses])
    more = 0
    road_tree = STRtree([LineString(r["p"]) for r in roads if r["c"] < 5])
    shapely.prepare(water)
    for f in sorted(glob.glob(str(ROOT / ".cache" / "ms" / "*.gz"))):
        for row in gzip.open(f, "rt", encoding="utf8"):
            c = json.loads(row)["geometry"]["coordinates"][0]
            p = poly([at(*q) for q in c])
            if p is not None and p.area > 9:
                if frame.contains(p.centroid):
                    extra.append(p), extra_tags.append({})
    near = tree.query(np.array(extra, dtype=object), "intersects") if extra else np.empty((2, 0), int)
    over = collections.Counter()
    for i, j in near.T:
        over[i] += extra[i].intersection(houses[j][0]).area
    # A road through a footprint: a machine took the houses on both sides of a lane for one, or drew a house a step too far. The lane stays open, and each side that is still a house stays.
    # First the whole width of the lane is kept free. Where that would eat the house, only the middle of it is: then the map has the lane, or the house, a little off.
    ground_roads = [r for r in roads if r["c"] < 8]
    middles = [LineString(r["p"]) for r in ground_roads]
    whole_lane = [m.buffer(r["w"] / 2 + (.6 if r.get("y") else .15), cap_style="flat", quad_segs=2) for m, r in zip(middles, ground_roads)]
    on = collections.defaultdict(list)
    for i, j in STRtree(whole_lane).query(np.array(extra, dtype=object), "intersects").T if extra else ():
        on[int(i)].append(int(j))

    def sides(p, cut):
        return sorted((g if len(g.interiors) == len(p.interiors) else Polygon(g.exterior) for g in polys(p.difference(unary_union(cut))) if g.area > max(9, min(20, p.area * .45)) and not g.buffer(-1.2).is_empty), key=lambda g: -g.area)
    hits = set()
    for i, js in list(on.items()):
        p = extra[i]
        q = sides(p, [whole_lane[j] for j in js])
        if sum(g.area for g in q) < .6 * p.area:
            js = [j for j in js if (r := ground_roads[j])["c"] < 5 or r.get("y") or r["c"] == 5 and extra_tags[i].get("src") == "seen"]
            js = [ground_roads[j]["y"] and whole_lane[j] if ground_roads[j].get("y") else middles[j].buffer(1.4 if ground_roads[j]["c"] < 5 else .9, cap_style="flat") for j in js]
            js = [g for g in js if g.intersects(p)]
            if not js:
                continue
            q = sides(p, js)
            if not q or sum(g.area for g in q) < p.area * .3:
                hits.add(i)
                continue
        extra[i] = q[0]
        for g in q[1:]:
            over[len(extra)] = sum(g.intersection(houses[j][0]).area for j in tree.query(g, "intersects")) if over[i] else 0
            extra.append(g), extra_tags.append(extra_tags[i])
        if over[i]:
            over[i] = sum(q[0].intersection(houses[j][0]).area for j in tree.query(q[0], "intersects"))
    aloft = STRtree([LineString(line(e)) for e in ways.values() if e["tags"].get("railway") in ("subway", "monorail", "light_rail") and not e["tags"].get("tunnel") and len(e["geometry"]) > 1])
    hits |= {int(i) for i in aloft.query(np.array(extra, dtype=object), "dwithin", distance=4)[0] if extra_tags[i].get("src") == "seen"} if extra else set()  # what looks like a house along a metro line is the line
    shapely.prepare(corridor)
    rails = STRtree([LineString(line(e)) for e in ways.values() if e["tags"].get("railway") == "rail" and not e["tags"].get("tunnel") and len(e["geometry"]) > 1])
    hits |= {int(i) for i in rails.query(np.array(extra, dtype=object), "dwithin", distance=1.2)[0]} if extra else set()
    # A footprint of a machine over a house that people have drawn: what sticks out of it by a room or more stays, as a wing of its own.
    wings = 0
    for i in [i for i, a in over.items() if i not in hits and extra[i].area * .12 <= a < extra[i].area * .75 and extra[i].area > 45]:
        q = extra[i].difference(unary_union([houses[j][0] for j in tree.query(extra[i], "intersects")]).buffer(.4, join_style="mitre")).buffer(-1.9, join_style="mitre").buffer(1.9, join_style="mitre")
        q = max(polys(q), key=lambda g: g.area, default=None)
        if q is not None and q.area > 28 and not q.interiors:
            extra[i], over[i] = shapely.simplify(q, .3), 0
            wings += 1
    log("wings beside drawn houses", wings)
    # Two footprints of machines over each other: the smaller one goes, or loses what lies in the larger one.
    et, twice = STRtree(extra), collections.defaultdict(list)
    for i, j in et.query(np.array(extra, dtype=object), "intersects").T if extra else ():
        if (extra[i].area, i) < (extra[j].area, j) and i not in hits and j not in hits:
            twice[int(i)].append(int(j))
    double = set()
    for i, js in twice.items():
        a = extra[i].intersection(unary_union([extra[j] for j in js])).area
        if a > .4 * extra[i].area:
            double.add(i)
        elif a > .04 * extra[i].area:
            q = max(polys(extra[i].difference(unary_union([extra[j] for j in js]).buffer(.05))), key=lambda g: g.area, default=None)
            if q is not None and q.area > max(9, extra[i].area * .5) and not q.interiors:
                extra[i] = shapely.simplify(q, .1)
    left = collections.Counter()
    for i, p in enumerate(extra):
        why = "a double" if i in double else "a drawn house stands there" if over[i] >= p.area * .12 else "on a lane, a rail or a metro line" if i in hits else "in water" if water.contains(p.centroid) else "on the tracks" if corridor.intersects(p) else None
        if why is None:
            houses.append((p, extra_tags[i]))
            more += 1
        else:
            left[why, "under 40 m2" if p.area < 40 else "larger"] += 1
    log("footprints left out", dict(left))
    extra.clear(), extra_tags.clear(), on.clear()
    log("buildings from OpenStreetMap", n_osm, "and open footprints", more)

    # No building may stand on the railway. Few do; they are station roofs or drawing mistakes.
    cells = [box(x, z, x + TILE, z + TILE).intersection(corridor) for x in range(int(FAR), int(EDGE), TILE) for z in range(int(east_edge), int(west_edge), TILE) if corridor.intersects(box(x, z, x + TILE, z + TILE))]
    over = collections.defaultdict(float)
    for i, j in STRtree(cells).query(np.array([p for p, _ in houses], dtype=object), "intersects").T:
        over[i] += cells[j].intersection(houses[i][0]).area
    houses = [h for i, h in enumerate(houses) if i not in over or over[i] < .25 * h[0].area and not corridor.contains(h[0].centroid)]
    log("houses on the tracks looked at", len(over))
    plats = [p for e in [*ways.values(), *areas.values()] if e["tags"].get("railway") == "platform" and (p := surface(e)) is not None and p.area > 60]
    if plats:  # what stands on a platform is its roof, not a house
        pt = STRtree(plats)
        on = {i for i, j in tree_of(houses, pt) if houses[i][0].intersection(plats[j]).area > .3 * houses[i][0].area}
        houses = [h for i, h in enumerate(houses) if i not in on]
        log("houses on platforms left out", len(on))
    # Station buildings of Navi Mumbai span the tracks. What stands beside the platforms stays, the hall itself is open.
    lay_near = unary_union([c.L.buffer(70) for c in curves.values()])
    shapely.prepare(lay_near)
    open_ = [c.intersection(lay_near) for c in cells] + [p.buffer(1.2) for p in plats if lay_near.intersects(p)]
    open_ = [g for g in open_ if not g.is_empty and not g.intersects(west_line)]
    hit = collections.defaultdict(list)
    for i, j in STRtree(open_).query(np.array([p for p, _ in houses], dtype=object), "intersects").T:
        hit[int(i)].append(open_[j])
    houses = [q for i, (p, t) in enumerate(houses) for q in ([(p, t)] if i not in hit else [(g, t) for g in polys(p.difference(unary_union(hit[i]))) if g.area > 25 and g.buffer(-1.2).area > 4])]
    log("houses cut back from platforms and tracks", len(hit))
    # Where the map draws a house over a street with traffic, the street stays open: it is a gate, a toll plaza or a slip of the pen.
    open_road = [LineString(r["p"]).buffer(min(r["w"] / 2, 5) + .5, cap_style="flat") for r in roads if r["c"] <= 4 and not r.get("y")]
    through, hit = STRtree([LineString(r["p"]) for r in roads if r["c"] <= 4 and not r.get("y")]), collections.defaultdict(list)
    for i, j in through.query(np.array([p.buffer(-.25) for p, _ in houses], dtype=object), "intersects").T:
        hit[int(i)].append(open_road[j])
    houses = [q for i, (p, t) in enumerate(houses) for q in ([(p, t)] if i not in hit else [(g, t if not k else {a: b for a, b in t.items() if not a.startswith("name")}) for k, g in enumerate(sorted(polys(p.difference(unary_union(hit[i]))), key=lambda g: -g.area)) if g.area > 25 and g.buffer(-1.2).area > 4])]
    log("houses opened for a street", len(hit))
    houses = around_people(known_towers(houses))
    houses = under_construction(houses, ground, road_tree, corridor)
    import worship
    houses = worship.place(houses, points, ground, roads, blocked(), [(h["x"], h["z"]) for a in KEPT["areas"] for h in a["homes"]] if KEPT else [], [*rails.geometries, *plats, corridor], label, at, frame, lambda p, t: kind_and_height(t, p, None, False)[1], log)
    import looks
    houses = looks.known(own_names(houses, points), points, at, log)
    shapes = np.array([p for p, _ in houses], dtype=object)
    tree = STRtree(shapes)

    # A lane is never drawn through a wall: where houses stand close, it gets narrower.
    lines = np.array([LineString(r["p"]) for r in roads], dtype=object)
    for start in range(0, len(lines), 4000):
        idx, d = tree.query_nearest(lines[start:start + 4000], max_distance=14, return_distance=True, all_matches=False)
        for i, q in zip(idx[0], d):
            r = roads[start + i]
            if not r.get("y") and q > 0:
                r["w"] = max(1.3, min(r["w"], 2 * q - .5))
    log("widths done")

    import search
    import tidy
    stats = collections.Counter()
    built = []
    crowd, dressed = looks.crowd(houses), collections.Counter()
    walls = STRtree([Point(h["x"], h["z"]) for a in KEPT["areas"] for h in a["homes"]]) if KEPT else STRtree([])  # these walls carry doors: they stay as they are
    for p, t in houses:
        c, look = p.centroid, None
        land_, slum = land_at(c)
        kind, h = t["as"] if "as" in t else kind_and_height(t, p, land_, slum)
        if t.get("frame"):
            kind = FRAME
        elif "look" in t:
            kind, high_, words_ = t["look"]
            h = high_ or h
            look = looks.seed_of(words_, kind, c.x, round(c.x * 7 + c.y))
        elif kind not in (FRAME, TEMPLE):
            kind, look = looks.choose(t, p, kind, h, c.x, c.y, looks.zone(c.x, c.y, at), crowd(c.x, c.y), land_)
        stats[("small", "flats", "tower", "office", "shed", "public", "temple", "frame")[kind]] += 1
        q = shapely.simplify(p, .12 if t.get("cut") else (.35 if p.area < 400 else .6) if len(walls.query(p, "dwithin", distance=1)) else .5 if p.area < 400 else .8)
        q = q if q.geom_type == "Polygon" and q.area > 4 else p
        r5 = Polygon([(round(x * 20) / 20, round(z * 20) / 20) for x, z in q.exterior.coords], [i.coords for i in q.interiors])  # as the tile will hold it
        if not r5.is_valid and (fair := max(polys(shapely.make_valid(r5)), key=lambda g: g.area, default=None)) is not None and fair.area > .8 * q.area:  # a needle at a corner, which a wall cannot have
            q = fair
            stats["corners put right"] += 1
        ring = list(shapely.geometry.polygon.orient(q).exterior.coords)[:-1]
        if len(ring) > 60:
            ring = list(shapely.simplify(q, 2.5).exterior.coords)[:-1]
        T = tile(p.centroid.x, p.centroid.y)
        hole = [list(i.coords)[:-1] for i in q.interiors if Polygon(i).area > 25][:3]
        if kind == SMALL and p.area > 120 and h < 8.5 and not hole and "as" not in t and not t.get("name") and crowd(c.x, c.y)[0] > 62 and not len(walls.query(p, "dwithin", distance=1)) and (row := looks.rooms(q, h, c.x, c.y)):
            for g, high_, look_ in row:
                ring = list(shapely.geometry.polygon.orient(shapely.simplify(g, .3)).exterior.coords)[:-1]
                T.b.append(struct.pack("<BBBB", len(ring), SMALL, round(high_), look_) + b"".join(T.q(*c) for c in ring))
            stats["rooms"] += len(row)
            built.append((q, kind, h))
            continue
        T.b.append(struct.pack("<BBBB", len(ring), kind | len(hole) << 4, min(255, round(h if h < 100 else 100 + (h - 100) / 2)), seed("c", ring[0]).randrange(256) if look is None else look)
                   + b"".join(T.q(*c) for c in ring) + b"".join(struct.pack("<B", min(255, len(i))) + b"".join(T.q(*c) for c in i[:255]) for i in hole))
        built.append((q, kind, h))
    log("buildings", dict(stats))

    for r in roads:
        c = LineString(r["p"])
        p, ys = r["p"] if r.get("y") else list(shapely.simplify(c, .25).coords), r.get("y") or []
        first = True
        while p:
            part, p = p[:200], p[199:] if len(p) > 200 else []
            y, ys = ys[:200], ys[199:]
            m = part[len(part) // 2]
            T = tile(*m)
            T.r.append(struct.pack("<BBBB", r["c"], (1 if r["one"] else 0) | (2 if y else 0) | (4 if r["h"] == "steps" else 0) | (8 if first and "a" in r.get("zebra", ()) else 0) | (16 if not p and "b" in r.get("zebra", ()) else 0) | (32 if first and r["mouth"][0] and not y else 0) | (64 if not p and r["mouth"][1] and not y else 0), min(255, round(r["w"] * 10)), len(part))
                       + b"".join(T.q(*c) for c in part) + bytes(min(255, round(y * 10)) for y in y))
            first = False

    # --- the ground, cut into tiles ---
    order = ["homes", "paved", "dirt", "site", "grass", "salt", "wetland", "wood", "sand", "water", "pitch"]
    by = collections.defaultdict(list)
    for k, p, t in ground:
        by[k] += polys(p)
    for k in order:
        whole = by[k]
        if k in ("water", "wood", "wetland"):
            whole = polys(unary_union(whole))
        for p in whole:
            p = shapely.simplify(p, .8 if p.area > 2000 else .3)
            x0, z0, x1, z1 = p.bounds
            for ix in range(math.floor(x0 / TILE), math.floor(x1 / TILE) + 1):
                for iz in range(math.floor(z0 / TILE), math.floor(z1 / TILE) + 1):
                    for c in polys(p.intersection(box(ix * TILE, iz * TILE, (ix + 1) * TILE, (iz + 1) * TILE))):
                        if c.area < 4:
                            continue
                        T = tile(ix * TILE + 1, iz * TILE + 1)
                        rings = [c.exterior] + [i for i in c.interiors if Polygon(i).area > 12][:200]
                        T.g.append(struct.pack("<BB", GROUND[k], len(rings)) + b"".join(struct.pack("<H", len(i.coords) - 1) + b"".join(T.q(*v) for v in list(i.coords)[:-1]) for i in rings))
    log("ground cut")

    # --- trees, lamps and signals ---
    road_tree = STRtree(lines)
    ground_rails = [LineString(line(e)) for e in ways.values() if e["tags"].get("railway") == "rail" and not e["tags"].get("tunnel") and not e["tags"].get("bridge") and len(e["geometry"]) > 1]
    rail_zone = unary_union([corridor.buffer(4), *[g.buffer(3.4, quad_segs=1) for g in ground_rails]])
    shapely.prepare(rail_zone)

    def clear(pts, gap, road=True):
        """The points that touch no house, no road, no water and no track."""
        if not pts:
            return []
        g = shapely.points(np.array(pts))
        no = {int(i) for i in tree.query(g, "dwithin", distance=gap)[0]}
        if road:
            i, j = road_tree.query(g, "dwithin", distance=13)
            d = shapely.distance(g[i], lines[j]) if len(i) else []
            no |= {int(a) for a, b, q in zip(i, j, d) if q < roads[b]["w"] / 2 + .5 and not roads[b].get("y")} | {int(a) for a, b, q in zip(i, j, d) if roads[b].get("y") and q < roads[b]["w"] / 2 + 1.5}
        wet = shapely.contains(water, g) | shapely.contains(rail_zone, g) | ~shapely.contains(frame, g)
        return [p for k, p in enumerate(pts) if k not in no and not wet[k]]
    still = STRtree(shapely.points(np.array([(s["x"], s["z"]) for a in KEPT["areas"] for v in (a["visit"], a["work"], {0: a["homes"]}, {0: a["nooks"]}) for l in v.values() for s in l] + [b[:2] for a in KEPT["areas"] for b in a["booths"]]))) if KEPT else None

    TREE, PALM, LAMP, SIGNAL, STOP = range(5)
    put = []
    for r in roads:
        if r["c"] > 5 or r.get("y"):
            continue
        L, rnd = LineString(r["p"]), seed(r["way"], r["i"])
        s = 6 + rnd.random() * 14
        while s < L.length - 5:
            a, b = L.interpolate(s), L.interpolate(s + .5)
            nx, nz = (b.y - a.y) * 2, -(b.x - a.x) * 2
            side = rnd.choice((1, -1))
            o = r["w"] / 2 + 1.1
            if rnd.random() < (.75 if r["c"] < 4 else .42):
                put.append((TREE if rnd.random() < .84 else PALM, a.x + nx * o * side, a.y + nz * o * side, rnd.randrange(256)))
            if r["c"] < 4 or rnd.random() < .5:
                q = L.interpolate(min(L.length, s + 5))
                put.append((LAMP, q.x - nx * (o - .4) * side, q.y - nz * (o - .4) * side, round(math.atan2(nx * side, nz * side) / math.tau * 255) % 256))
            s += (22 if r["c"] < 4 else 30) * (.7 + rnd.random() * .6)
    for k, p, t in ground:
        rate = dict(wood=1 / 190, grass=1 / 420, wetland=1 / 330).get(k)
        if not rate or t.get("landuse") in ("farmland", "greenfield", "meadow"):
            continue
        for q in polys(p):
            rnd, (x0, z0, x1, z1) = seed("t", q.bounds), q.bounds
            n = min(9000, int((x1 - x0) * (z1 - z0) * rate))
            pts = [(x0 + rnd.random() * (x1 - x0), z0 + rnd.random() * (z1 - z0)) for _ in range(n)]
            inside = shapely.contains(q, shapely.points(np.array(pts))) if pts else []
            put += [(TREE if rnd.random() < .9 else PALM, *c, rnd.randrange(256)) for c, ok in zip(pts, inside) if ok]
    for e in points.values():
        if e["tags"].get("natural") == "tree":
            put.append((TREE, *at(e["lon"], e["lat"]), e["id"] % 256))
    ok = set(clear([(x, z) for _, x, z, _ in put], 1.2))
    if still is not None and ok:  # no tree grows where somebody stands
        ok = list(ok)
        no = {int(i) for i in still.query(shapely.points(np.array(ok)), "dwithin", distance=1.1)[0]}
        ok = {p for i, p in enumerate(ok) if i not in no}
    n = collections.Counter()
    for k, x, z, v in put:
        if (x, z) in ok:
            T = tile(x, z)
            T.p.append(struct.pack("<BB", k, v) + T.q(x, z))
            n[k] += 1
    stops = []
    for e in points.values():
        h = e["tags"].get("highway")
        if h in ("bus_stop", "traffic_signals"):
            x, z = at(e["lon"], e["lat"])
            if not frame.contains(Point(x, z)):
                continue
            j = road_tree.nearest(Point(x, z))
            q = lines[j].interpolate(lines[j].project(Point(x, z)))
            dx, dz = x - q.x, z - q.y
            d = math.hypot(dx, dz) or 1
            o = roads[j]["w"] / 2 + 1.3
            if d > 25:
                continue
            x, z = q.x + dx / d * o, q.y + dz / d * o
            T = tile(x, z)
            T.p.append(struct.pack("<BB", STOP if h == "bus_stop" else SIGNAL, round(math.atan2(-dx, -dz) / math.tau * 255) % 256) + T.q(x, z))
            n[h] += 1
            if h == "bus_stop":
                stops.append((x, z, label(e["tags"])))
    log("points", dict(n))

    # --- boards with the real names, on the wall that faces the street ---
    boards, wall = [], collections.defaultdict(list)
    if KEPT:  # the boards that stand, wherever their wall still stands
        old = shapely.points(np.array([(b[0], b[2]) for b in KEPT["boards"]]))
        for i in sorted({int(i) for i in tree.query(old, "dwithin", distance=.5)[0]}):
            x, y, z, turn, w, kind, name = KEPT["boards"][i]
            T = tile(x, z)
            T.s.append([round(x - T.x, 1), y, round(z - T.z, 1), turn, w, kind, name])
            wall[round(x / 30), round(z / 30)].append((x, z, y, w / 2, name.lower()))
            boards.append(name)
        log("boards that stay", len(boards), "of", len(old))
    free_wall = lambda x, z, y, half, name: all(math.hypot(x - a, z - b) > half + g or abs(y - c) > .9 and n != name for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, c, g, n in wall[round(x / 30) + i, round(z / 30) + j]) and not any(n == name and math.hypot(x - a, z - b) < 40 for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, c, g, n in wall[round(x / 30) + i, round(z / 30) + j])

    def shop_board(p, h, kind, name, pt):
        """The board of one shop of many in a house: on the wall next to its place, facing a street, where there is still room."""
        ring = list(shapely.geometry.polygon.orient(p).exterior.coords)
        best = None
        for a, b in zip(ring, ring[1:]):
            L = math.dist(a, b)
            if L < 2.6:
                continue
            nx, nz, w = (b[1] - a[1]) / L, -(b[0] - a[0]) / L, min(3.4, L * .8)
            for k in range(int((L - w) / 1.7) + 1):
                s = w / 2 + k * 1.7 + ((L - w) % 1.7) / 2
                x, z = a[0] + (b[0] - a[0]) * s / L + nx * .12, a[1] + (b[1] - a[1]) * s / L + nz * .12
                c = math.hypot(x - pt[0], z - pt[1])
                if c < 26 and (best is None or c < best[0]) and free_wall(x, z, 3.2, w / 2, name.lower()):
                    q = Point(x + nx * 7, z + nz * 7)
                    if road_tree.query(q, "dwithin", distance=9).size and not tree.query(Point(x + nx * 1.2, z + nz * 1.2), "intersects").size:
                        best = (c, x, z, nx, nz, w)
        if best:
            _, x, z, nx, nz, w = best
            T, y = tile(x, z), max(1.9, min(h - .6, 3.2))
            T.s.append([round(x - T.x, 1), round(y, 1), round(z - T.z, 1), round(math.atan2(nx, nz), 2), round(w, 1), kind, name])
            wall[round(x / 30), round(z / 30)].append((x, z, y, w / 2, name.lower()))
            boards.append(name)
            return True

    def board(p, h, kind, name, big):
        c = p.centroid
        j = road_tree.query_nearest(p, max_distance=60, all_matches=False)
        ring = list(shapely.geometry.polygon.orient(p).exterior.coords)
        goal = lines[j[0]].interpolate(lines[j[0]].project(c)) if len(j) else Point(c.x, c.y + 50)
        best = None
        for a, b in zip(ring, ring[1:]):
            L = math.dist(a, b)
            if L < 2.4:
                continue
            m, (nx, nz) = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((b[1] - a[1]) / L, -(b[0] - a[0]) / L)
            d = math.hypot(goal.x - m[0], goal.y - m[1]) or 1
            v = ((goal.x - m[0]) * nx + (goal.y - m[1]) * nz) / d * 12 + min(L, 14) * .5 - d * .15
            if best is None or v > best[0]:
                best = (v, m, nx, nz, L)
        if best:
            _, m, nx, nz, L = best
            y = min(h - .6, 3.5 if not big else max(3.5, min(h - 1, 7)))
            if not free_wall(*m, max(1.9, y), min(L * .8, 9 if big else 5) / 2, name.lower()):
                return False
            wall[round(m[0] / 30), round(m[1] / 30)].append((*m, max(1.9, y), min(L * .8, 9 if big else 5) / 2, name.lower()))
            T = tile(*m)
            T.s.append([round(m[0] + nx * .12 - T.x, 1), round(max(1.9, y), 1), round(m[1] + nz * .12 - T.z, 1), round(math.atan2(nx, nz), 2), round(min(L * .8, 9 if big else 5), 1), kind, name])
            boards.append(name)
            return True
    named = set()
    named_at = collections.defaultdict(list)
    first = lambda t: not (t.get("amenity") in ("hospital", "school", "college", "university", "cinema", "police", "fire_station") or t.get("shop") == "mall")  # visitors look for these: they get their wall before the houses and shops around them
    for (p, t), (q, kind, h) in sorted(zip(houses, built), key=lambda b: (b[1][1] != TEMPLE, first(b[0][1]))):
        if name := label(t):
            if board(q, h, kind, name, p.area > 350) or shop_board(q, h, kind, name, (p.centroid.x, p.centroid.y)):
                named_at[name.lower()].append(p.centroid)
            named.add(name.lower())
    for e in sorted(points.values(), key=lambda e: (first(e["tags"]), -e["tags"].get("sure", 2), e["id"])):
        t = e["tags"]
        if e.get("done") and any(q.distance(Point(at(e["lon"], e["lat"]))) < 230 for q in named_at[(label(t, 60) or "").lower()] + named_at[(label(t) or "").lower()]) or t.get("amenity") in ("festival", "atm") or t.get("sure", 2) < .7 and t.get("what") is not None and (t.get("shop") or t.get("amenity") in ("restaurant", "cafe", "bar", "clinic", "pharmacy")):
            continue  # its house has the name already, or it has no board, or it is not sure enough for one
        k = OFFICE if t.get("office") or t.get("shop") or t.get("amenity") in ("bank", "restaurant", "cafe", "bar", "fast_food", "pharmacy", "cinema", "fuel", "clinic") or t.get("tourism") else TEMPLE if t.get("amenity") == "place_of_worship" else PUBLIC if t.get("amenity") else None
        name = label(t)
        x, z = at(e["lon"], e["lat"])
        if k is None or not name or len(name) > 12 and any(q.distance(Point(x, z)) < 300 for q in named_at[name.lower()]) or t.get("what") and PERSON.search(name) and not PUBLIC_NAME.search(name):
            continue
        if k in (PUBLIC, TEMPLE) and t.get("amenity") != "library" or t.get("shop") == "mall" or t.get("amenity") == "cinema":  # a house of its own: the one at the point, or the nearest that has no other name
            own = sorted((built[int(j)][0].distance(Point(x, z)), int(j)) for j in tree.query(Point(x, z), "dwithin", distance=40) if built[int(j)][0].area > 60 and built[int(j)][1] != FRAME)
            own = [j for d, j in own if d < 1 or not houses[j][1].get("name")][:4]
            if any(board(built[j][0], built[j][2], k, name, built[j][0].area > 350) or shop_board(built[j][0], built[j][2], k, name, (x, z)) for j in own):
                named_at[name.lower()].append(Point(x, z))
                continue
        j = tree.query_nearest(Point(x, z), max_distance=18, all_matches=False)
        if len(j) and built[j[0]][1] != FRAME:
            (shop_board(*(built[j[0]][0], built[j[0]][2]), k, name, (x, z)) if t.get("what") else board(built[j[0]][0], built[j[0]][2], k, name, False))
    for k, p, t in ground:  # grounds, parks, campuses and offices without a named building: a board at the gate
        name = label(t)
        if name and k != "water" and t.get("aeroway") != "line" and p.area > 200 and name.lower() not in named:
            c = p.representative_point()
            j = road_tree.nearest(c)
            q = lines[j].interpolate(lines[j].project(c))
            e = p.exterior if p.geom_type == "Polygon" else max(polys(p), key=lambda g: g.area).exterior
            g = e.interpolate(e.project(q))
            f = math.atan2(q.x - g.x, q.y - g.y) if g.distance(q) > .2 else 0
            if not clear([(g.x, g.y)], .8, False):
                continue
            T = tile(g.x, g.y)
            T.s.append([round(g.x - T.x, 1), 0, round(g.y - T.z, 1), round(f, 2), 4.5, 10 + GROUND[k], name])
            boards.append(name)
            named.add(name.lower())
    log("boards", len(boards))

    import people
    old = KEPT or dict(areas=[], stations=[], buses=[])
    data = people.build(ways, points, areas, roads, lines, road_tree, built, [(p, t) for p, t in houses if t.get("name")], tree, ground, water, clear, zof, xs, stops, label, at, tile, log, {a["id"] for a in old["areas"]}, curves, STRtree(ground_rails))

    data["server"]["areas"] = old["areas"] + data["server"]["areas"]
    data["browser"]["stations"] = sorted(old["stations"] + data["browser"]["stations"], key=lambda s: "area" in s)  # the second entry of a station with two lines comes last: buses count stations
    data["browser"]["buses"] = old["buses"] + [dict(b, at=b["at"]) for b in data["browser"]["buses"]]

    # --- metro: the real viaducts ---
    metro = []
    for e in ways.values():
        if e["tags"].get("railway") == "subway" and not e["tags"].get("tunnel") and e["tags"].get("service") is None and number(e["tags"].get("layer")) >= 0 and len(p := line(e)) > 1:
            L = LineString(p).intersection(frame)
            for g in getattr(L, "geoms", [L]):
                if g.geom_type == "LineString" and g.length > 5:
                    metro.append(g)
    m = linemerge(metro)
    data["browser"]["metro"] = [[[round(a, 1), round(b, 1)] for a, b in shapely.simplify(g, .4).coords] for g in getattr(m, "geoms", [m]) if g.length > 300]
    data["browser"]["tracks"] = dict(x0=float(xs[0]), step=25, z=[[round(float(z) * 10) for z in t] for t in tr])
    data["browser"]["corridors"] = {k: dict(n=4 if k in "CK" else 2, step=25, p=[[round(float(v), 1) for v in q] for q in c.p], o=[[round(float(v) * 10) for v in q] for q in c.o], y=[round(float(v), 1) for v in c.y], **(dict(on=lay.BRANCH[k][0]) if k in lay.BRANCH else {})) for k, c in sorted(curves.items())}
    data["browser"]["metrostops"] = lay.metro_stops([LineString(g) for g in data["browser"]["metro"]], label, at, [(LineString(line(e)), e["tags"].get("name", "")) for e in ways.values() if e["tags"].get("railway") == "subway" and len(line(e)) > 1])
    ours = STRtree([c.track(k) for c in curves.values() for k in range(4)])
    # Other tracks: yards, sidings and long-distance lines. Only drawn.
    side = []
    for e in ways.values():
        t = e["tags"]
        if t.get("railway") == "rail" and len(p := line(e)) > 1:
            g = shapely.simplify(LineString(p), .15)
            q = g.interpolate(.5, True)
            if min(abs(q.y - zof(i, q.x)) for i in range(4)) > 2.4 and frame.contains(q) and not len(ours.query(q, "dwithin", distance=2.4)):
                side.append([[round(a, 1), round(b, 1)] for a, b in g.coords])
    data["browser"]["sidings"] = side

    # --- write ---
    blobs = {k: gzip.compress(T.bytes(), 9, mtime=0) for k, T in tiles.items() if (T.b or T.r or T.g or T.p) and frame.contains(Point(T.x, T.z))}
    if old_tiles := next((Path(v) for v in sys.argv if v.startswith("--stay=")), None):  # tiles that stand and that nothing new touches keep their bytes
        stay = json.loads(Path(str(old_tiles)[7:]).read_text())
        folder, near, same = Path(stay["folder"]), corridor.difference(west_line).buffer(150), 0
        shapely.prepare(near)
        for k in [tuple(k) for k in stay["tiles"]]:
            f = folder / f"{k[0]}_{k[1]}.bin"
            if k in blobs and f.exists() and not near.intersects(box(k[0] * TILE, k[1] * TILE, k[0] * TILE + TILE, k[1] * TILE + TILE)):
                blobs[k], same = f.read_bytes(), same + 1
        log("tiles that keep their bytes", same)
    extra = gzip.compress(json.dumps(data["browser"], separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    raw = search.make(houses, built, points, ground, roads, lines, stops, data["browser"]["stations"], label, at, mid, PERSON, log, curves["C"], lambda x, z: frame.contains(Point(x, z)))
    (RAW.parent / "find-raw.json").write_bytes(gzip.compress(json.dumps(raw, ensure_ascii=False).encode(), 5))  # tidy.py can be run again from here
    find = gzip.compress(json.dumps(tidy.tidy(raw, mid, log, lambda x, z: curves["C"].where(x, z)[1] > 0), separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    version = hashlib.sha256(b"".join(blobs[k] for k in sorted(blobs)) + extra + find).hexdigest()[:10]
    out, server = (Path(sys.argv[2]) / "city", Path(sys.argv[2]) / "suburbs.json") if sys.argv[1:2] == ["--try"] else (OUT, ROOT / "server" / "unscriptia" / "world" / "suburbs.json")
    shutil.rmtree(out, ignore_errors=True)
    (out / version).mkdir(parents=True)
    for (ix, iz), b in blobs.items():
        (out / version / f"{ix}_{iz}.bin").write_bytes(b)
    (out / version / "lines.json").write_bytes(extra)
    (out / version / "find.json").write_bytes(find)
    data["server"]["city"] = dict(v=version, tile=TILE, x0=round(EDGE), x1=round(FAR), z0=round(east_edge), z1=round(west_edge), has=" ".join(f"{a}_{b}" for a, b in sorted(blobs)))
    server.write_text(json.dumps(data["server"], separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    size = sorted(len(b) for b in blobs.values())
    log("wrote", len(blobs), "tiles,", sum(size) // 1024, "kB in all, middle", size[len(size) // 2] // 1024, "kB, largest", size[-1] // 1024, "kB; lines", len(extra) // 1024, "kB; search index", len(find) // 1024, "kB; version", version)


if __name__ == "__main__":
    main()
