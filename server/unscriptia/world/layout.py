"""The city map. The server walks on it and the browser draws it, from this one source.

Units are metres. The city is a chain of areas along the coast. Each area is written in its own
coordinates (see world/areas) and moved to its place here. A face of 0 looks to the sea (+z).
"""
import heapq
import json
import math
from pathlib import Path

from . import railway, streets
from .areas import bandra, borivali, colaba, dadar, fort, juhu

PI = math.pi
MAP = "mumbai"  # a saved world belongs to one map

# area, place along the coast. Only ever add to the end: saved worlds keep the numbers of homes and plots.
CHAIN = [(fort.AREA, 0), (colaba.AREA, 160), (dadar.AREA, -160), (bandra.AREA, -320), (juhu.AREA, -480), (borivali.AREA, -640)]
STEP = 160
TRACK = {1: -95.6, -1: -102.0}  # southbound, northbound, in the older part

FOOD = {"vada pav": 45, "bun maska": 40, "chai": 14, "thali": 70, "bhel": 38, "mango": 28, "platform tea": 14, "fish": 45, "bread": 42, "soup": 55, "fruit": 26,
        "cake": 45, "pie": 48, "tea": 18, "coffee": 18, "dosa": 50, "idli": 40, "biryani": 65, "samosa": 34, "kulfi": 26, "lassi": 26, "juice": 20,
        "misal": 50, "tiffin": 60, "pav bhaji": 62, "coconut water": 18, "poha": 44}
FUN = {"book": 15, "film ticket": 22, "play ticket": 22, "boat ride": 20, "print": 14, "bangles": 10, "marigolds": 9, "signed photo": 12, "toy train ride": 20}

JOBS = {  # job: place, animation, label, shop that pays and is restocked
    "chaiwala": ("chai", "serve", "pouring cutting chai", "chai"),
    "cook": ("cafe", "serve", "serving at the Irani café", "cafe"),
    "street cook": ("stall", "knead", "frying vada pav", "stall"),
    "bhel seller": ("beach", "serve", "mixing bhel on the beach", "beach"),
    "fruit seller": ("market", "serve", "selling mangoes and marigolds", "market"),
    "carpenter": ("workshop", "hammer", "sawing and hammering", "workshop"),
    "hotel keeper": ("hotel", "serve", "looking after hotel guests", "hotel"),
    "bookseller": ("books", "write", "sorting second-hand books", "books"),
    "clerk": ("hall", "write", "writing in very thick files", "hall"),
    "gardener": ("maidan", "water", "watering the Maidan", "hall"),
    "fisher": ("promenade", "fish", "fishing from the sea wall", "market"),
    "sweeper": ("hall", "sweep", "sweeping Station Road", "hall"),
    "porter": ("station", "serve", "helping travellers with their bags", "station"),
    "projectionist": ("cinema", "write", "getting the next film ready", "cinema"),
    "taxi driver": ("road", "wave", "calling for passengers", "station"),
    "boatman": ("gateway", "wave", "calling for boat passengers", "gateway"),
    "dabbawala": ("dadar_station", "serve", "sorting two hundred lunch boxes", "dadar_station"),
    "street painter": ("walls", "write", "painting a wall", "walls"),
    "film extra": ("studio", "wave", "waiting to walk past the hero", "studio"),
    "teacher": ("maidan", "serve", "teaching a class under the big tree", "hall"),
    "doctor": ("hall", "write", "seeing patients at the free clinic", "hall"),
    "nurse": ("hall", "serve", "helping at the free clinic", "hall"),
    "student": ("books", "write", "reading for an exam", "hall"),
    "programmer": ("hall", "write", "fixing the Ward Office computer", "hall"),
    "writer": ("promenade", "write", "writing by the sea", "books"),
    "singer": ("promenade", "wave", "singing by the sea wall", "cinema"),
    "tailor": ("market", "write", "sewing a shirt", "market"),
    "traffic police": ("road", "wave", "directing the traffic", "hall"),
    "watchman": ("hotel", None, "watching the hotel gate", "hotel"),
}
# The same trade in other areas: place, label, shop that pays. People work nearest to their home.
ALSO = {
    "cook": [("albatross", "serving at Café Albatross", "albatross"), ("kettle", "serving at the Blue Kettle", "kettle")],
    "street cook": [("misal", "ladling out misal", "misal"), ("pavbhaji", "mashing pav bhaji", "pavbhaji"), ("poha", "tossing poha in a wide pan", "poha"), ("bazaar", "frying samosas", "bazaar")],
    "chaiwala": [("bandstand", "cutting coconuts on the Bandstand", "bandstand")],
    "bhel seller": [("juhu", "selling kulfi on Juhu Beach", "juhu")],
    "fruit seller": [("phool", "stringing marigolds", "phool"), ("causeway", "selling bangles on the Causeway", "causeway")],
    "hotel keeper": [("samrat", "looking after guests at the Samrat", "samrat")],
    "gardener": [("cooperage", "watering the garden", "hall"), ("park", "rolling the cricket pitch", "hall"), ("grove", "looking after the palms", "grove"), ("lake", "looking after the lotus lake", "lake")],
    "fisher": [("dock", "mending nets on the dock", "dock"), ("mangroves", "catching crabs in the creek", "poha")],
    "boatman": [("lake", "pushing out the swan boats", "lake")],
    "porter": [("colaba_station", "helping travellers with their bags", "station"), ("bandra_station", "helping travellers with their bags", "station"), ("juhu_station", "helping travellers with their bags", "station"), ("borivali_station", "helping travellers with their bags", "station")],
    "teacher": [("cooperage", "teaching a class in the garden", "hall"), ("park", "teaching a class in the park", "hall"), ("steps", "teaching on the church steps", "hall"), ("caves", "teaching a class at the Old Caves", "hall")],
    "doctor": [("dadar_station", "seeing patients at the station clinic", "hall"), ("bandra_station", "seeing patients at the station clinic", "hall")],
    "nurse": [("dadar_station", "helping at the station clinic", "hall"), ("bandra_station", "helping at the station clinic", "hall")],
    "student": [("cooperage", "reading for an exam", "hall"), ("park", "reading for an exam", "hall"), ("steps", "reading for an exam", "hall")],
    "programmer": [("kettle", "writing code at the Blue Kettle", "kettle"), ("albatross", "writing code at Café Albatross", "albatross")],
    "writer": [("cooperage", "writing in the garden", "books"), ("steps", "writing on the church steps", "books"), ("juhu", "writing on the beach", "books"), ("lake", "writing beside the lake", "books")],
    "singer": [("bandstand", "singing on the Bandstand", "bandstand"), ("theatre", "practising for tonight's show", "theatre")],
    "tailor": [("causeway", "sewing a shirt", "causeway"), ("bazaar", "sewing a wedding blouse", "bazaar")],
    "watchman": [("samrat", "watching the Samrat's gate", "samrat"), ("studio", "watching the studio gate", "studio"), ("caves", "keeping an eye out for the leopard", "lake")],
    "projectionist": [("theatre", "setting the lights for tonight's play", "theatre")],
}
STROLL = ["promenade", "promenade", "beach", "maidan", "market", "station", "books", "cinema",
          "gateway", "gateway", "causeway", "dock", "cooperage", "park", "park", "phool", "theatre", "dadar_beach", "mill", "bandstand", "bandstand", "walls", "bazaar", "steps", "juhu", "juhu", "mehfil", "studio", "grove", "mangroves", "mangroves", "pagoda", "caves", "caves", "lake"]
REST = ["promenade", "maidan", "station", "cooperage", "park", "dadar_beach", "bandstand", "steps", "grove", "lake"]
SEATS = REST + ["cafe", "hotel", "albatross", "misal", "kettle", "pavbhaji", "poha"]

PLACES, SHOPS, VISIT, WORK, HOMES, PLOTS, NOOKS, BRIDGES, BENCHES, TABLES, AREAS, _LINES = {}, {}, {}, {}, [], [], [], [], [], [], [], []


def _add(area, ox):
    move = lambda p: dict(p, x=p["x"] + ox, **({"door": [p["door"][0] + ox, p["door"][1]]} if "door" in p else {}))
    PLACES.update({k: dict(move(p), area=area["id"]) for k, p in area["places"].items()})
    SHOPS.update(area["shops"])
    VISIT.update({k: [move(p) for p in v] for k, v in area["visit"].items()})
    WORK.update({k: [move(p) for p in v] for k, v in area["work"].items()})
    for name, out in (("homes", HOMES), ("plots", PLOTS), ("nooks", NOOKS), ("bridges", BRIDGES)):
        out += [dict(move(p), area=area["id"], **(dict(ends=area["bridge_ends"]) if name == "bridges" else {})) for p in area[name]]
    BENCHES.extend((x + ox, z, f) for x, z, f in area["benches"])
    TABLES.extend((x + ox, z) for x, z in area["tables"])
    _LINES.extend(((a[0] + ox, a[1]), (b[0] + ox, b[1])) for a, b in area["lines"])
    AREAS.append(dict(id=area["id"], name=area["name"], x=ox, platform=move(area["platform"]), bands=area["bands"]))


for _area, _ox in CHAIN:
    _add(_area, _ox)
# The footpaths go on from one area into the next.
for _a, _b in zip(sorted(a["x"] for a in AREAS), sorted(a["x"] for a in AREAS)[1:]):
    _LINES.extend(((_a + 76, z), (_b - 76, z)) for z in (26, 4, -44, -60))
for _a in AREAS:  # a ticket window in the front wall of every older station house
    _z = -65.2 if _a["id"] == "fort" else -66.9
    _a["tickets"] = [dict(x=_a["x"] + v, z=_z, face=round(PI, 3), pose="stand") for v in (8.4, 9.5, 10.6)]
    _a["real"] = False

# --- the real map: Andheri to Virar, both sides of the line. tools/city makes the file from OpenStreetMap. ---
_REAL = json.loads((Path(__file__).parent / "suburbs.json").read_text(encoding="utf8"))
CITY = _REAL["city"]
STREETS = {}
# What people do there for a living: kind of place, trade, words, and who pays (the office pays for schools and clinics).
_TRADES = [("chai", "chaiwala", "pouring chai at {}", "chai"), ("food", "street cook", "cooking at {}", "food"), ("food", "cook", "serving at {}", "food"), ("office", "programmer", "fixing a program at {}", "office"),
           ("office", "clerk", "working through the files at {}", "office"), ("office", "watchman", "watching the gate of {}", "office"), ("mall", "tailor", "taking measurements at {}", "office"),
           ("mall", "fruit seller", "selling mangoes near {}", "food"), ("school", "teacher", "teaching at {}", "office"), ("school", "student", "studying at {}", "office"), ("clinic", "doctor", "seeing patients at {}", "office"),
           ("clinic", "nurse", "helping patients at {}", "office"), ("park", "gardener", "watering the trees of {}", "office"), ("park", "writer", "writing in {}", "chai"), ("park", "singer", "singing in {}", "chai"),
           ("temple", "street painter", "painting a wall near {}", "office"), ("temple", "bookseller", "selling books near {}", "food"), ("street", "sweeper", "sweeping {}", "office"), ("street", "traffic police", "directing the traffic on {}", "office"),
           ("police", "traffic police", "on duty at the {}", "office"), ("station", "porter", "helping travellers at {}", "station"), ("station", "taxi driver", "calling for rickshaw passengers at {}", "station"), ("street", "bhel seller", "mixing bhel on {}", "food"),
           ("office", "projectionist", "setting up the screen at {}", "office"), ("office", "hotel keeper", "looking after guests near {}", "office"), ("street", "carpenter", "sawing planks beside {}", "office")]
CLINIC, POLICE = {}, {}


def _neat(name):
    """Some names stand on the map in capitals only, or without any. In a sentence they read better like the others."""
    return name.title().replace("'S", "'s") if (name.isupper() and len(name) > 9) or name[:1].islower() else name


def _add_real(a):
    sid = a["id"]
    PLACES.update({k: dict(p, area=sid, name=_neat(p["name"])) for k, p in a["places"].items()})
    SHOPS.update({k: tuple(v) for k, v in a["shops"].items()})
    pays = f"{sid}_office" if f"{sid}_office" in a["places"] else f"{sid}_station"
    SHOPS.setdefault(pays, ("", 0, 0, 140))
    VISIT.update(a["visit"])
    WORK.update(a["work"])
    for name, out in (("homes", HOMES), ("plots", PLOTS), ("nooks", NOOKS)):
        out += [dict(p, area=sid) for p in a[name]]
    BENCHES.extend(tuple(b) for b in a["benches"])
    for kind, job, words, shop in _TRADES:
        k = f"{sid}_{kind}"
        if k in PLACES:
            till = pays if shop == "office" else f"{sid}_{shop}" if f"{sid}_{shop}" in SHOPS else pays
            ALSO.setdefault(job, []).append((k, words.format(PLACES[k]["name"]), till))
    STROLL.extend(k for k in a["places"] if not k.endswith(("_police", "_clinic")))
    seats = [k for k in a["places"] if any(s["pose"] == "sit" for s in VISIT[k])]
    REST.extend(k for k in seats if k.endswith(("_station", "_park", "_street")))
    SEATS.extend(seats)
    AREAS.append(dict(id=sid, name=a["name"], x=a["x"], platform=dict(x=a["x"], z=a["z"], name=a["name"]), bands=(), real=True, tickets=a["tickets"], doors={int(k): v for k, v in a["doors"].items()}))
    STREETS[sid] = streets.Streets(a)
    CLINIC[sid] = f"{sid}_clinic" if f"{sid}_clinic" in PLACES else f"{sid}_station"
    POLICE[sid] = f"{sid}_police" if f"{sid}_police" in PLACES else f"{sid}_station"


for _a in AREAS:
    CLINIC[_a["id"]] = POLICE[_a["id"]] = "hall" if _a["id"] == "fort" else f"{_a['id']}_station"
for _area in _REAL["areas"]:
    _add_real(_area)
MAX_HOMES = len(HOMES)
SITES = {"plot": PLOTS, "nook": NOOKS, "bridge": BRIDGES}
AREA = {a["id"]: a for a in AREAS}
RAIL = railway.Railway([(a["id"], a["platform"]["x"]) for a in sorted(AREAS, key=lambda a: -a["x"])])


def workplaces(job, x):
    """Every (place, label, shop) of a trade, nearest to x first."""
    place, _, label, shop = JOBS[job]
    return sorted([(place, label, shop), *ALSO.get(job, [])], key=lambda w: abs(WORK[w[0]][0]["x"] - x))


def doors(area, track):
    """Where people wait for a train. In the older stations the train is short and always stops at the same mark."""
    if area["real"]:
        return area["doors"].get(track, [])
    z = -99.9 if track in (railway.SLOW_N, railway.FAST_N) else -93.1
    return [dict(x=round(area["platform"]["x"] + c * 12.6 + d, 1), z=z, face=round(PI, 3), pose="stand") for c in (0, 1, 2) for d in (-3.6, 0, 3.6)]


def around(x, most=44):
    """The places that somebody at x would think of: their own part of the city, its neighbours, and every station."""
    here = area_at(x)
    if not here["real"]:
        near = {a["id"] for a in AREAS if not a["real"]}
    else:
        near = {a["id"] for a in sorted((a for a in AREAS if a["real"]), key=lambda a: abs(a["x"] - x))[:3]}
    keys = [k for k, p in PLACES.items() if p["area"] in near or p["style"] == "station"]
    return sorted(keys, key=lambda k: abs(PLACES[k]["x"] - x))[:most]


def act_x(act):
    """Where on the coast somebody is, or is walking to."""
    return act["path"][-1][0] if act.get("path") else act["x"]


def area_at(x):
    """The area nearest to a point on the coast."""
    return min(AREAS, key=lambda a: abs(a["x"] - x))


class Nav:
    """A small walking graph with A*."""

    def __init__(self, bridges=()):
        self.adj = {}
        lines = _LINES + [((b["x"], b["ends"][0]), (b["x"], b["ends"][1])) for b in BRIDGES if b["x"] in bridges]
        for a, b in lines:
            horizontal = a[1] == b[1]
            k, fixed = (0, a[1]) if horizontal else (1, a[0])
            lo, hi = sorted((a[k], b[k]))
            cuts = {lo, hi}
            for c, d in lines:
                if (c[1] == d[1]) != horizontal:
                    at, o0, o1 = c[k], *sorted((c[1 - k], d[1 - k]))
                    if lo <= at <= hi and o0 <= fixed <= o1:
                        cuts.add(at)
            n = max(1, round((hi - lo) / 3))
            pts = sorted(cuts | {round(lo + (hi - lo) * i / n, 2) for i in range(n + 1)})
            nodes = [((p, fixed) if horizontal else (fixed, p)) for p in pts]
            for p, q in zip(nodes, nodes[1:]):
                self._link(p, q)

    def _link(self, p, q):
        p, q = (float(p[0]), float(p[1])), (float(q[0]), float(q[1]))
        d = math.dist(p, q)
        self.adj.setdefault(p, {})[q] = d
        self.adj.setdefault(q, {})[p] = d

    def path(self, start, goal):
        """Points from start to goal, both included."""
        start, goal = (float(start[0]), float(start[1])), (float(goal[0]), float(goal[1]))
        if math.dist(start, goal) < 5 and self._same_side(start, goal):
            return [list(start), list(goal)]
        near = lambda p: heapq.nsmallest(3, self.adj, key=lambda n: math.dist(n, p))
        ends = {n: math.dist(n, goal) * 1.6 for n in near(goal)}
        heap, best, prev = [], {}, {}
        for n in near(start):
            g = math.dist(n, start) * 1.6  # prefer the closest way on and off the path
            best[n] = g
            heapq.heappush(heap, (g + math.dist(n, goal), g, n, False))
        while heap:
            _, g, n, done = heapq.heappop(heap)
            if done:
                out = [n]
                while n in prev:
                    n = prev[n]
                    out.append(n)
                return self._tidy([start, *reversed(out), goal])
            if g > best.get(n, 1e9):
                continue
            if n in ends:
                heapq.heappush(heap, (g + ends[n], g + ends[n], n, True))
            for m, d in self.adj[n].items():
                if g + d < best.get(m, 1e9):
                    best[m], prev[m] = g + d, n
                    heapq.heappush(heap, (g + d + math.dist(m, goal), g + d, m, False))
        return [list(start), list(goal)]

    @staticmethod
    def _same_side(p, q):
        # Never cut across a building row, a road or the water.
        bands = area_at(p[0])["bands"]
        band = lambda z: sum(z > b for b in bands)
        return band(p[1]) == band(q[1])

    @staticmethod
    def _tidy(pts):
        out = []
        for p in pts:
            if out and math.dist(out[-1], p) < .05:
                continue
            if len(out) > 1:
                (ax, az), (bx, bz) = out[-2], out[-1]
                if (abs((bx - ax) * (p[1] - bz) - (bz - az) * (p[0] - bx)) < 1e-6
                        and (bx - ax) * (p[0] - bx) + (bz - az) * (p[1] - bz) > 0):
                    out.pop()  # straight on: drop the middle point
            out.append(p)
        return [[round(x, 2), round(z, 2)] for x, z in out]


def path_between(nav, start, goal, t=0.0, speed=1.3, ride=False):
    """The way inside one part of the city, and the waits at red lights: points, [[metres, seconds], ...]."""
    area = area_at(start[0])
    if area["real"]:
        return STREETS[area["id"]].path(start, goal, t, speed, ride)
    path = nav.path(start, goal)
    return path, _old_waits(path, t, speed)


# The two halves of the sea road and of Station Road in the older part.
_HALVES = ((6.4, 12.4), (13.6, 19.4), (-51.6, -46.6), (-56.8, -51.8))


def red_light(x, t):
    """Seconds since the traffic had to stop at a crossing of the older part. Below 11 people may cross."""
    return (t + x * .37) % 46


def _old_waits(path, t, speed):
    waits, dist, late = [], 0.0, 0.0
    for a, b in zip(path, path[1:]):
        d = math.dist(a, b)
        if d and abs(b[1] - a[1]) > .9 * d:
            up = b[1] > a[1]
            for lo, hi in sorted(_HALVES, reverse=not up):
                kerb, far = (lo, hi) if up else (hi, lo)
                if min(a[1], b[1]) <= lo and max(a[1], b[1]) >= hi:
                    at = dist + abs(kerb - a[1])
                    s = red_light(round(a[0]), t + at / speed + late)
                    if s > max(1.5, 11 - (hi - lo) / speed):
                        waits.append([round(at, 2), round(46 - s, 2)])
                        late += 46 - s
        dist += d
    return waits


def length(path):
    return sum(math.dist(a, b) for a, b in zip(path, path[1:]))


def along(path, dist):
    """Position and heading after walking dist metres."""
    face = 0.0
    for a, b in zip(path, path[1:]):
        d = math.dist(a, b)
        if d:
            face = math.atan2(b[0] - a[0], b[1] - a[1])
            if dist <= d:
                k = dist / d
                return a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, face
        dist -= d
    return path[-1][0], path[-1][1], face


def for_browser():
    old = [a for a in AREAS if not a["real"]]
    return dict(places=PLACES, homes=HOMES, plots=PLOTS, nooks=NOOKS, bridges=BRIDGES, benches=[b for b in BENCHES if b[0] > railway.GAP[0]], seats=[b for b in BENCHES if b[0] < railway.GAP[0]], tables=TABLES, tickets=[a["tickets"][1] for a in old],
                areas=[{k: a[k] for k in ("id", "name", "x", "platform", "real")} for a in AREAS], trains=dict(RAIL.for_browser(), tracks=[TRACK[1], TRACK[-1]]), city=CITY)
