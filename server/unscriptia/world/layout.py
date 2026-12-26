"""The city map. The server walks on it and the browser draws it, from this one source.

Units are metres. The city is a chain of areas along the coast. Each area is written in its own
coordinates (see world/areas) and moved to its place here. A face of 0 looks to the sea (+z).
"""
import heapq
import math

from .areas import bandra, borivali, colaba, dadar, fort, juhu

PI = math.pi
MAP = "mumbai"  # a saved world belongs to one map

# area, place along the coast. Only ever add to the end: saved worlds keep the numbers of homes and plots.
CHAIN = [(fort.AREA, 0), (colaba.AREA, 160), (dadar.AREA, -160), (bandra.AREA, -320), (juhu.AREA, -480), (borivali.AREA, -640)]
STEP = 160
# The timetable: seconds from station to station, seconds at the platform, and one train for every so many areas.
TRAINS = dict(leg=50, dwell=20, every=3)
TRACK = {1: -95.6, -1: -102.0}  # southbound, northbound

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
    "taxi driver": ("road", "wave", "calling for taxi passengers", "station"),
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
MAX_HOMES = len(HOMES)
SITES = {"plot": PLOTS, "nook": NOOKS, "bridge": BRIDGES}


def workplaces(job, x):
    """Every (place, label, shop) of a trade, nearest to x first."""
    place, _, label, shop = JOBS[job]
    return sorted([(place, label, shop), *ALSO.get(job, [])], key=lambda w: abs(WORK[w[0]][0]["x"] - x))


def next_train(area, way, t):
    """The number of the next train that can be caught, and when it opens its doors."""
    i, j = round(area["x"] / STEP), int(t // TRAINS["leg"])
    while (i - way * j) % TRAINS["every"] or t > j * TRAINS["leg"] + TRAINS["dwell"] - 4:
        j += 1
    return j, j * TRAINS["leg"]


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
    return dict(places=PLACES, homes=HOMES, plots=PLOTS, nooks=NOOKS, bridges=BRIDGES, benches=BENCHES, tables=TABLES,
                areas=[{k: a[k] for k in ("id", "name", "x", "platform")} for a in AREAS], trains=dict(TRAINS, tracks=[TRACK[1], TRACK[-1]]))
