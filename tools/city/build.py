"""Turns the downloaded map into two things:

  web/public/city/<version>/x_z.bin   small tiles the browser loads around the viewer (buildings, roads, water, trees, boards)
  server/unscriptia/world/suburbs.json   what the server needs so that people can live there: stations, paths, homes, places, timetable

Run:  python tools/city/fetch.py   then   python tools/city/build.py     (needs numpy and shapely; see docs/MAP.md)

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
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
from regions import EAST, NORTH, SOUTH, WEST, at  # noqa: E402
from unscriptia.api.guards import bad, clean  # noqa: E402  the same filter that guards everything people write

RAW, OUT = ROOT / ".cache" / "osm" / "raw", ROOT / "web" / "public" / "city"
TILE, UNIT = 500, .05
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


EDGE = at(WEST, SOUTH)[0]  # the south edge of what is built
FAR = at(WEST, NORTH)[0]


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


def label(tags, limit=34):
    """A name that may be shown to everyone: English letters where there are any, and nothing the filter would stop."""
    n = clean(tags.get("name:en") or tags.get("name") or "", 60)
    if not n or not re.search(r"[A-Za-z]{2}", n) or bad(n) or re.search(r"\d{6}", n) or re.match(r"(dr|adv|mr|mrs|ms|shri|smt)\b\.?", n.lower()):  # no private persons
        return ""
    if len(n) > limit:
        n = n[:limit].rsplit(" ", 1)[0]
    return re.sub(r"(\s+(of|and|the|for|to|a|an|in|&|aka)|[\s,.\-(/&])+$", "", n, flags=re.I)


# --- the railway ---
def tracks(ways):
    """Four tracks, from the south edge to the north edge: slow north, slow south, fast north, fast south. z at every 25 m.

    Each one is followed from piece to piece along the real rails, always straight on, so it can never jump to its neighbour."""
    pieces, at_node = [], collections.defaultdict(list)
    for e in ways.values():
        t = e["tags"]
        if t.get("railway") == "rail" and "Freight" not in t.get("name", ""):
            p, n = line(e), e["nodes"]
            cost = {"yard": 60, "crossover": 60, "spur": 60, "siding": 30}.get(t.get("service"), 0) + (20 if "Harbour" in t.get("name", "") else 0 if "Western" in t.get("name", "") else 8)
            for i in range(len(p) - 1):  # every piece points north
                a, b = (i, i + 1) if p[i + 1][0] < p[i][0] else (i + 1, i)
                at_node[n[a]].append(len(pieces))
                pieces.append((p[a], p[b], n[b], cost))
    xs = np.arange(EDGE - 2, FAR + 2, -25.0)
    begin = sorted((i for i, (a, b, _, _) in enumerate(pieces) if a[0] >= xs[0] > b[0]), key=lambda i: -pieces[i][0][1])
    begin = [i for i in begin if pieces[i][3] == 0][:4]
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


SMALL, FLATS, TOWER, OFFICE, SHED, PUBLIC, TEMPLE = range(7)


def kind_and_height(t, p, land, slum):
    """What sort of building this is, and its height. Only few buildings have a real height on the map: the others get a likely one."""
    b, a, c = t.get("building", "yes"), p.area, p.centroid
    r = seed(round(c.x), round(c.y))
    lv, name = number(t.get("building:levels")), (t.get("name") or "").lower()
    kind = None
    if b in ("industrial", "warehouse", "shed", "hangar", "storage_tank", "greenhouse", "farm", "cowshed"):
        kind = SHED
    elif b in ("office", "commercial", "retail", "supermarket", "hotel") or t.get("office") or t.get("shop") or re.search(r"mall|plaza|business|corporate|tech|\bit park|centre|center|nesco|chambers|arcade|hotel", name):
        kind = OFFICE
    elif b in ("temple", "church", "mosque", "chapel", "shrine") or t.get("amenity") == "place_of_worship" or re.search(r"mandir|temple|church|masjid|mosque|derasar|gurudwara", name):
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
    if not h and lv:
        h = lv * FLOOR + .8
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
    h = min(h, 250)
    if kind in (FLATS, OFFICE) and h > 42:
        kind = TOWER if kind == FLATS else OFFICE
    return kind, h


WIDTH = {"motorway": 11, "trunk": 11, "primary": 9.5, "secondary": 8, "tertiary": 7.4, "unclassified": 6, "residential": 5.6, "living_street": 4.4, "service": 3.8, "pedestrian": 4.5, "track": 2.8, "footway": 2, "path": 1.4, "steps": 2.2,
         "motorway_link": 6, "trunk_link": 6, "primary_link": 6, "secondary_link": 5.6, "tertiary_link": 5.2, "cycleway": 2, "bridleway": 2, "corridor": 2}
CLASS = {"motorway": 0, "trunk": 0, "motorway_link": 1, "trunk_link": 1, "primary": 1, "primary_link": 1, "secondary": 2, "secondary_link": 2, "tertiary": 3, "tertiary_link": 3, "unclassified": 4, "residential": 4, "living_street": 5, "service": 5,
         "pedestrian": 6, "footway": 6, "steps": 6, "path": 7, "track": 7, "cycleway": 6, "bridleway": 7, "corridor": 6}
GROUND = dict(water=0, grass=1, wood=2, wetland=3, sand=4, pitch=5, paved=6, salt=7, dirt=8, homes=9)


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
    if l in ("construction", "quarry", "landfill", "brownfield"):
        return "dirt"
    if a in ("school", "college", "hospital") or l == "education":
        return "homes"
    return None


# --- tiles ---
class Tile:
    def __init__(self, ix, iz):
        self.x, self.z = ix * TILE + TILE / 2, iz * TILE + TILE / 2
        self.b, self.r, self.g, self.p, self.s = [], [], [], [], []

    def q(self, x, z):
        f = lambda v: max(-32768, min(32767, round(v / UNIT)))
        return struct.pack("<hh", f(x - self.x), f(z - self.z))

    def bytes(self):
        """Little endian. Counts first, then every list one after the other. See web/src/city/decode.ts."""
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

    xs, tr = tracks(ways)
    zof = lambda i, x: float(np.interp(-x, -xs, tr[i]))
    mid = lambda x: float(np.mean([zof(i, x) for i in range(4)]))
    log("tracks", np.round(tr[:, ::200], 1).tolist())
    west_edge, east_edge = at(WEST, SOUTH)[1], at(EAST, SOUTH)[1]
    frame = box(FAR, east_edge, EDGE, west_edge)
    rail_line = LineString([(x, mid(x)) for x in xs])
    corridor = Polygon([(x, zof(0, x) + 3.6) for x in xs] + [(x, zof(3, x) - 3.6) for x in xs[::-1]]).buffer(0)

    # --- the ground ---
    ground = []
    for e in list(ways.values()) + list(areas.values()):
        k = ground_kind(e["tags"])
        if k and (p := surface(e)):
            ground.append((k, p.intersection(frame), e["tags"]))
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
    # A bridge climbs from its ends. Height runs along the whole chain of bridge pieces that belong together.
    ends = collections.defaultdict(list)
    for r in roads:
        if r["lift"]:
            ends[r["a"]].append(r), ends[r["b"]].append(r)
    flat_nodes = {n for r in roads if not r["lift"] for n in (r["a"], r["b"])}
    # A footbridge also has stairs to the platforms, but over the railway it stays above the trains.
    line_zone = corridor.buffer(12)
    where = {n: q for r in roads if r["lift"] for n, q in ((r["a"], r["p"][0]), (r["b"], r["p"][-1]))}
    dist = {n: 0.0 for n in ends if n in flat_nodes and not (all(r["c"] >= 6 for r in ends[n]) and line_zone.contains(Point(where[n])))}
    heap = sorted((0.0, n) for n in dist)
    import heapq
    while heap:
        d, n = heapq.heappop(heap)
        if d > dist.get(n, 1e9):
            continue
        for r in ends[n]:
            m, L = r["b"] if r["a"] == n else r["a"], LineString(r["p"]).length
            if d + L < dist.get(m, 1e9):
                dist[m] = d + L
                heapq.heappush(heap, (d + L, m))
    for r in roads:
        if r["lift"]:
            p, L = LineString(r["p"]), LineString(r["p"]).length
            p = p.segmentize(9)
            r["p"] = list(p.coords)
            top, slope = 6.4 * r["lift"], .5 if r["c"] >= 6 else .062
            da, db = dist.get(r["a"], 200), dist.get(r["b"], 200)
            r["y"] = [round(min(top, min(da + s, db + L - s) * slope), 2) for s in (p.project(Point(q)) for q in p.coords)]

    # --- buildings: OpenStreetMap first, then open footprints wherever it has none ---
    land = [(e["tags"].get("landuse"), p, e["tags"]) for e in list(ways.values()) + list(areas.values()) if e["tags"].get("landuse") in ("industrial", "commercial", "retail", "residential") and (p := surface(e))]
    land_tree = STRtree([p for _, p, _ in land])

    def land_at(p):
        best = min((land[i] for i in land_tree.query(p, "within")), key=lambda q: q[1].area, default=None)
        if not best:
            return None, False
        slum = bool(re.search(r"nagar|chawl|pada|zopad|wadi|slum|gaothan", (best[2].get("name") or "").lower())) and not best[2].get("residential") == "apartments"
        return best[0], slum
    houses = []
    for e in bld.values():
        if e["tags"].get("building") in ("no", "construction", "roof") or e["tags"].get("location") == "underground" or number(e["tags"].get("layer")) < 0 or "building" not in e["tags"]:
            continue
        g = surface(e)
        for p in polys(g) if g is not None else ():
            if p.area > 6 and frame.contains(p.centroid):
                houses.append((p, e["tags"]))
    n_osm = len(houses)
    tree = STRtree([p for p, _ in houses])
    more = 0
    road_tree = STRtree([LineString(r["p"]) for r in roads if r["c"] < 5])
    shapely.prepare(water)
    extra = []
    for f in sorted(glob.glob(str(ROOT / ".cache" / "ms" / "*.gz"))):
        for row in gzip.open(f, "rt", encoding="utf8"):
            c = json.loads(row)["geometry"]["coordinates"][0]
            if SOUTH < c[0][1] < NORTH and WEST < c[0][0] < EAST:
                p = poly([at(*q) for q in c])
                if p is not None and p.area > 9:
                    extra.append(p)
    near = tree.query(np.array(extra, dtype=object), "intersects") if extra else np.empty((2, 0), int)
    over = collections.Counter()
    for i, j in near.T:
        over[i] += extra[i].intersection(houses[j][0]).area
    hits = {int(i) for i in road_tree.query(np.array(extra, dtype=object), "intersects")[0]} if extra else set()
    for i, p in enumerate(extra):
        if over[i] < p.area * .12 and i not in hits and not water.contains(p.centroid) and not corridor.intersects(p):
            houses.append((p, {}))
            more += 1
    log("buildings from OpenStreetMap", n_osm, "and open footprints", more, "of", len(extra))

    # No building may stand on the railway. Few do; they are station roofs or drawing mistakes.
    houses = [(p, t) for p, t in houses if not corridor.contains(p.centroid) and corridor.intersection(p).area < .25 * p.area]
    shapes = np.array([p for p, _ in houses], dtype=object)
    tree = STRtree(shapes)

    # A lane is never drawn through a wall: where houses stand close, it gets narrower.
    lines = np.array([LineString(r["p"]) for r in roads], dtype=object)
    for start in range(0, len(lines), 4000):
        idx, d = tree.query_nearest(lines[start:start + 4000], max_distance=14, return_distance=True, all_matches=False)
        for i, q in zip(idx[0], d):
            r = roads[start + i]
            if not r["lift"] and q > 0:
                r["w"] = max(1.3, min(r["w"], 2 * q - .5))
    log("widths done")

    stats = collections.Counter()
    built = []
    for p, t in houses:
        kind, h = kind_and_height(t, p, *land_at(p.centroid))
        stats[("small", "flats", "tower", "office", "shed", "public", "temple")[kind]] += 1
        q = shapely.simplify(p, .35 if p.area < 400 else .6)
        q = q if q.geom_type == "Polygon" and q.area > 4 else p
        ring = list(shapely.geometry.polygon.orient(q).exterior.coords)[:-1]
        if len(ring) > 60:
            ring = list(shapely.simplify(q, 2.5).exterior.coords)[:-1]
        T = tile(p.centroid.x, p.centroid.y)
        hole = [list(i.coords)[:-1] for i in q.interiors if Polygon(i).area > 25][:3]
        T.b.append(struct.pack("<BBBB", len(ring), kind | len(hole) << 4, min(255, round(h if h < 100 else 100 + (h - 100) / 2)), seed("c", ring[0]).randrange(256))
                   + b"".join(T.q(*c) for c in ring) + b"".join(struct.pack("<B", min(255, len(i))) + b"".join(T.q(*c) for c in i[:255]) for i in hole))
        built.append((q, kind, h))
    log("buildings", dict(stats))

    for r in roads:
        c = LineString(r["p"])
        p = r["p"] if r["lift"] else list(shapely.simplify(c, .25).coords)
        first = True
        while p:
            part, p = p[:200], p[199:] if len(p) > 200 else []
            m = part[len(part) // 2]
            T = tile(*m)
            ys = r["y"][:len(part)] if r["lift"] else []
            T.r.append(struct.pack("<BBBB", r["c"], (1 if r["one"] else 0) | (2 if r["lift"] else 0) | (4 if r["h"] == "steps" else 0) | (8 if first and "a" in r.get("zebra", ()) else 0) | (16 if not p and "b" in r.get("zebra", ()) else 0), min(255, round(r["w"] * 10)), len(part))
                       + b"".join(T.q(*c) for c in part) + bytes(min(255, round(y * 10)) for y in ys))
            first = False

    # --- the ground, cut into tiles ---
    order = ["homes", "paved", "dirt", "grass", "salt", "wetland", "wood", "sand", "water", "pitch"]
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
    rail_zone = corridor.buffer(4)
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
            no |= {int(a) for a, b, q in zip(i, j, d) if q < roads[b]["w"] / 2 + .5 and not roads[b]["lift"]} | {int(a) for a, b, q in zip(i, j, d) if roads[b]["lift"] and q < roads[b]["w"] / 2 + 1.5}
        wet = shapely.contains(water, g) | shapely.contains(rail_zone, g) | ~shapely.contains(frame, g)
        return [p for k, p in enumerate(pts) if k not in no and not wet[k]]

    TREE, PALM, LAMP, SIGNAL, STOP = range(5)
    put = []
    for r in roads:
        if r["c"] > 5 or r["lift"]:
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
    boards = []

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
            T = tile(*m)
            T.s.append([round(m[0] + nx * .12 - T.x, 1), round(max(1.9, y), 1), round(m[1] + nz * .12 - T.z, 1), round(math.atan2(nx, nz), 2), round(min(L * .8, 9 if big else 5), 1), kind, name])
            boards.append(name)
    named = set()
    for (p, t), (q, kind, h) in zip(houses, built):
        if name := label(t):
            board(q, h, kind, name, p.area > 350)
            named.add(name.lower())
    for e in points.values():
        t = e["tags"]
        k = OFFICE if t.get("office") or t.get("shop") or t.get("amenity") in ("bank", "restaurant", "cafe", "fast_food", "pharmacy", "cinema", "fuel") or t.get("tourism") else TEMPLE if t.get("amenity") == "place_of_worship" else PUBLIC if t.get("amenity") else None
        name = label(t)
        if k is None or not name or name.lower() in named and len(name) > 12:
            continue
        x, z = at(e["lon"], e["lat"])
        j = tree.query_nearest(Point(x, z), max_distance=18, all_matches=False)
        if len(j):
            board(built[j[0]][0], built[j[0]][2], k, name, False)
    for k, p, t in ground:  # grounds, parks, campuses and offices without a named building: a board at the gate
        name = label(t)
        if name and k != "water" and p.area > 200 and name.lower() not in named:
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
    data = people.build(ways, points, areas, roads, lines, road_tree, built, [(p, t) for p, t in houses if t.get("name")], tree, ground, water, clear, zof, xs, stops, label, at, tile, log)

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
    # Other tracks: yards, sidings and the harbour line. Only drawn.
    side = []
    for e in ways.values():
        t = e["tags"]
        if t.get("railway") == "rail" and len(p := line(e)) > 1:
            g = shapely.simplify(LineString(p), .15)
            q = g.interpolate(.5, True)
            if min(abs(q.y - zof(i, q.x)) for i in range(4)) > 2.4 and frame.contains(q):
                side.append([[round(a, 1), round(b, 1)] for a, b in g.coords])
    data["browser"]["sidings"] = side

    # --- write ---
    blobs = {k: gzip.compress(T.bytes(), 9, mtime=0) for k, T in tiles.items() if T.b or T.r or T.g or T.p}
    extra = gzip.compress(json.dumps(data["browser"], separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    version = hashlib.sha256(b"".join(blobs[k] for k in sorted(blobs)) + extra).hexdigest()[:10]
    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / version).mkdir(parents=True)
    for (ix, iz), b in blobs.items():
        (OUT / version / f"{ix}_{iz}.bin").write_bytes(b)
    (OUT / version / "lines.json").write_bytes(extra)
    data["server"]["city"] = dict(v=version, tile=TILE, x0=round(EDGE), x1=round(FAR), z0=round(east_edge), z1=round(west_edge), has=" ".join(f"{a}_{b}" for a, b in sorted(blobs)))
    (ROOT / "server" / "unscriptia" / "world" / "suburbs.json").write_text(json.dumps(data["server"], separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    size = sorted(len(b) for b in blobs.values())
    log("wrote", len(blobs), "tiles,", sum(size) // 1024, "kB in all, middle", size[len(size) // 2] // 1024, "kB, largest", size[-1] // 1024, "kB; lines", len(extra) // 1024, "kB; version", version)


if __name__ == "__main__":
    main()
