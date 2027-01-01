"""The city map. The server walks on it and the browser draws it, from this one source.

Units are metres: -x is north, +z is west, a face of 0 looks west, to the sea. Everything stands where it stands in Mumbai.
tools/city makes suburbs.json (stations, lanes, homes) and extra.json (the famous places that no station has beside it).
"""
import collections
import functools
import json
import math
from pathlib import Path

from . import metro, prices, railway, streets

MAP = "mumbai"  # a saved world belongs to one map
MAIN = "churchgate"  # where a new world begins, and the first choice of whoever arrives

FOOD = {"vada pav": 45, "bun maska": 40, "chai": 14, "thali": 70, "bhel": 38, "mango": 28, "platform tea": 14, "fish": 45, "bread": 42, "soup": 55, "fruit": 26,
        "cake": 45, "pie": 48, "tea": 18, "coffee": 18, "dosa": 50, "idli": 40, "biryani": 65, "samosa": 34, "kulfi": 26, "lassi": 26, "juice": 20,
        "misal": 50, "tiffin": 60, "pav bhaji": 62, "coconut water": 18, "poha": 44, "pizza": 62, "sandwich": 44, "mithai": 32}
FUN = {"book": 15, "film ticket": 22, "play ticket": 22, "boat ride": 20, "print": 14, "bangles": 10, "marigolds": 9, "signed photo": 12, "toy train ride": 20,
       "arcade game": 20, "toy": 12, "flute": 16, "perfume": 12, "saree": 20, "kurta": 16, "shirt": 14, "jeans": 14, "children's clothes": 14, "chappals": 12, "cricket bat": 20, "bag": 14, "watch": 20, "sunglasses": 14, "headphones": 18}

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
    "sweeper": ("hall", "sweep", "sweeping the street of the Ward Office", "hall"),
    "porter": ("churchgate_station", "serve", "helping travellers with their bags", "churchgate_station"),
    "projectionist": ("cinema", "write", "getting the next film ready", "cinema"),
    "taxi driver": ("churchgate_station", "wave", "calling for passengers", "churchgate_station"),
    "boatman": ("gateway", "wave", "calling for boat passengers", "gateway"),
    "dabbawala": ("churchgate_street", "serve", "sorting two hundred lunch boxes", "churchgate_station"),
    "street painter": ("walls", "write", "painting a wall", "walls"),
    "film extra": ("studio", "wave", "waiting to walk past the hero", "studio"),
    "teacher": ("maidan", "serve", "teaching a class on the grass", "hall"),
    "doctor": ("hall", "write", "seeing patients at the free clinic", "hall"),
    "nurse": ("hall", "serve", "helping at the free clinic", "hall"),
    "student": ("books", "write", "reading for an exam", "hall"),
    "programmer": ("hall", "write", "fixing the Ward Office computer", "hall"),
    "writer": ("promenade", "write", "writing by the sea", "books"),
    "singer": ("promenade", "wave", "singing by the sea wall", "cinema"),
    "tailor": ("market", "write", "sewing a shirt", "market"),
    "traffic police": ("churchgate_street", "wave", "directing the traffic", "hall"),
    "watchman": ("hotel", None, "watching the hotel gate", "hotel"),
    "lawyer": ("court_highcourt", "write", "preparing a case in the bar room of the High Court", "hall"),
    "actor": ("studio", "wave", "learning lines at Chandni Film Studio", "studio"),
    "director": ("studio", "write", "drawing the next scene at Chandni Film Studio", "studio"),
    "judge": ("court_highcourt", "write", "reading files at the High Court", "hall"),
    "reporter": ("lowerparel_desk", "write", "writing at the news desk of The Lamplight", "hall"),
    "editor": ("lowerparel_desk", "write", "reading tomorrow's paper twice at The Lamplight", "hall"),
    "paper seller": ("churchgate_station", "serve", "selling the morning paper at Churchgate Station", "churchgate_station"),
}
CHOSEN = ("judge",)  # nobody takes this up by themselves
ASKED = (*CHOSEN, "reporter", "editor", "paper seller", "director")  # the city needs only a few of these, and asks for them when one is missing (press.py, bolly.py)
# The same trade elsewhere: place, label, shop that pays. People work nearest to their home.
ALSO = {
    "cook": [("albatross", "serving at Café Albatross", "albatross"), ("kettle", "serving at the Blue Kettle", "kettle")],
    "street cook": [("misal", "ladling out misal", "misal"), ("pavbhaji", "mashing pav bhaji", "pavbhaji"), ("poha", "tossing poha in a wide pan", "poha"), ("bazaar", "frying samosas", "bazaar")],
    "chaiwala": [("bandstand", "cutting coconuts on the Bandstand", "bandstand")],
    "bhel seller": [("juhu", "selling kulfi on Juhu Beach", "juhu")],
    "fruit seller": [("phool", "stringing marigolds", "phool"), ("causeway", "selling bangles on the Causeway", "causeway")],
    "hotel keeper": [("samrat", "looking after guests at the Samrat", "samrat")],
    "gardener": [("cooperage", "watering the garden", "hall"), ("park", "rolling the cricket pitch", "hall"), ("forest", "looking after the trees at the National Park", "forest")],
    "fisher": [("dock", "mending nets on the dock", "dock")],
    "boatman": [("forest", "calling for passengers of the toy train", "forest")],
    "teacher": [("cooperage", "teaching a class in the garden", "hall"), ("park", "teaching a class in the park", "hall"), ("steps", "teaching on the church steps", "hall")],
    "student": [("cooperage", "reading for an exam", "hall"), ("park", "reading for an exam", "hall"), ("steps", "reading for an exam", "hall")],
    "programmer": [("kettle", "writing code at the Blue Kettle", "kettle"), ("albatross", "writing code at Café Albatross", "albatross")],
    "writer": [("cooperage", "writing in the garden", "books"), ("steps", "writing on the church steps", "books"), ("juhu", "writing on the beach", "books"), ("carter", "writing by the sea on Carter Road", "books")],
    "singer": [("bandstand", "singing on the Bandstand", "bandstand"), ("theatre", "practising for tonight's show", "theatre")],
    "tailor": [("causeway", "sewing a shirt", "causeway"), ("bazaar", "sewing a wedding blouse", "bazaar")],
    "watchman": [("samrat", "watching the Samrat's gate", "samrat"), ("studio", "watching the studio gate", "studio"), ("forest", "keeping an eye out for the leopard", "forest")],
    "projectionist": [("theatre", "setting the lights for tonight's play", "theatre")],
}
STROLL = ["promenade", "promenade", "beach", "maidan", "market", "books", "cinema", "gateway", "gateway", "causeway", "dock", "cooperage", "park", "park", "phool", "theatre", "dadar_beach",
          "bandstand", "bandstand", "carter", "walls", "bazaar", "steps", "juhu", "juhu", "studio", "forest", "forest"]
REST = ["promenade", "maidan", "cooperage", "park", "dadar_beach", "bandstand", "carter", "steps", "forest"]
SEATS = REST + ["cafe", "hotel", "albatross", "misal", "kettle", "pavbhaji", "poha"]

PLACES, SHOPS, VISIT, WORK, HOMES, PLOTS, NOOKS, BENCHES, AREAS = {}, {}, {}, {}, [], [], [], [], []

# --- the real map, both sides of the line, from OpenStreetMap ---
_load = lambda name: json.loads((Path(__file__).parent / name).read_text(encoding="utf8"))
_REAL, _EXTRA = _load("suburbs.json"), _load("extra.json")
# --- floors ---
# The city is a plane, x and z. The other floors of a building lie on the same plane, but a thousand kilometres to the north for each: so nobody upstairs is ever near to somebody downstairs,
# and every rule about distances, ways and places holds there too. floor() and flat() take a point back; the browser does the same (web/src/net.ts).
STOREY = 1_000_000
CELLAR = 9  # the storey below the ground has this number on the plane


def floor(x):
    """The floor of a point: 0 is the ground, -1 the parking below it."""
    n = round(-x / STOREY)
    return -1 if n == CELLAR else n


def upstairs(x, k):
    """The same point on floor k."""
    return x - (CELLAR if k < 0 else k) * STOREY


def flat(p):
    """A point as seen from above, whatever floor it is on."""
    n = round(-p[0] / STOREY)
    return (round(p[0] + n * STOREY, 2), p[1]) if n else (p[0], p[1])


def apart(p, q):
    """Metres between two points. A floor counts like 60 metres."""
    k = floor(p[0]) - floor(q[0])
    return math.dist(p, q) if not k else math.dist(flat(p), flat(q)) + 60 * abs(k)


def _raised(p):
    """A floor of a mall with all its points moved to where they lie on the plane."""
    k = p.get("floor", 0)
    if not k:
        return p
    up = lambda x: round(upstairs(x, k), 2)
    spot = lambda s: dict(s, x=up(s["x"]))
    spots = lambda q: [spot(s) for s in q]
    shops = {i: dict(spot(q), visit=spots(q["visit"]), work=spots(q["work"])) for i, q in p["shops"].items()}
    return dict(spot(p), outline=[up(v) if i % 2 == 0 else v for i, v in enumerate(p["outline"])], door=[up(p["door"][0]), p["door"][1]], visit=spots(p["visit"]), work=spots(p["work"]), lifts=spots(p["lifts"]), shops=shops,
                links=[dict(q, p=[[up(c[0]), c[1]] for c in q["p"]]) for q in p["links"]])


_INSIDE = _load("insides.json")  # the homes and the mall that one can go into (tools/city/inside.py)
_INSIDE["places"] = {k: _raised(p) for k, p in _INSIDE["places"].items()}
MALLS = [k for k, p in _INSIDE["places"].items() if p["kind"] == "mall" and "floor" not in p]
CITY = dict({k: v for k, v in _REAL["city"].items() if k != "sea"}, inside=_INSIDE["v"])
STREETS = {}
# What people do there for a living: kind of place, trade, words, and who pays (the office pays for schools and clinics).
_TRADES = [("chai", "chaiwala", "pouring chai at {}", "chai"), ("food", "street cook", "cooking at {}", "food"), ("food", "cook", "serving at {}", "food"), ("office", "programmer", "fixing a program at {}", "office"),
           ("office", "clerk", "working through the files at {}", "office"), ("office", "watchman", "watching the gate of {}", "office"), ("mall", "tailor", "taking measurements at {}", "office"),
           ("mall", "fruit seller", "selling mangoes near {}", "food"), ("school", "teacher", "teaching at {}", "office"), ("school", "student", "studying at {}", "office"), ("clinic", "doctor", "seeing patients at {}", "office"),
           ("clinic", "nurse", "helping patients at {}", "office"), ("park", "gardener", "watering the trees of {}", "office"), ("park", "writer", "writing in {}", "chai"), ("park", "singer", "singing in {}", "chai"),
           ("temple", "street painter", "painting a wall near {}", "office"), ("temple", "bookseller", "selling books near {}", "food"), ("street", "sweeper", "sweeping {}", "office"), ("street", "traffic police", "directing the traffic on {}", "office"),
           ("police", "traffic police", "on duty at the {}", "office"), ("station", "porter", "helping travellers at {}", "station"), ("station", "taxi driver", "calling for rickshaw passengers at {}", "station"), ("street", "bhel seller", "mixing bhel on {}", "food"),
           ("mall", "fisher", "selling the night's catch near {}", "food"), ("street", "boatman", "mending a boat engine beside {}", "office"), ("station", "dabbawala", "sorting two hundred lunch boxes at {}", "station"), ("park", "film extra", "waiting for the film crew in {}", "office"),
           ("office", "projectionist", "setting up the screen at {}", "office"), ("office", "hotel keeper", "looking after guests near {}", "office"), ("street", "carpenter", "sawing planks beside {}", "office")]
CLINIC, POLICE = {}, {}
GRAVE = ("_police", "_clinic", "_ward", "_desk")  # nobody meets a friend there for fun


def cab(x, z):
    """What one hires here: auto-rickshaws may not drive in the old city, south of Mahim and Sion. The same line as in web/src/net.ts."""
    return "taxi" if x > -19300 and z > -7500 else "rickshaw"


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
            ALSO.setdefault(job, []).append((k, (words.replace("rickshaw ", "") if cab(a["x"], a["z"]) == "taxi" else words).format(PLACES[k]["name"]), till))
    STROLL.extend(k for k in a["places"] if not k.endswith(("_police", "_clinic")))
    seats = [k for k in a["places"] if any(s["pose"] == "sit" for s in VISIT[k])]
    REST.extend(k for k in seats if k.endswith(("_station", "_park", "_street")))
    SEATS.extend(seats)
    AREAS.append(dict(id=sid, name=a["name"], x=a["x"], corr=a.get("corr", "W"), ang=a.get("ang", 0.0), s=a.get("s"), platform=dict(x=a["x"], z=a["z"], name=a["name"]), real=True, tickets=a["tickets"], doors={int(k) if k.isdigit() else k: v for k, v in a["doors"].items() if v}))
    STREETS[sid] = streets.Streets(a)
    CLINIC[sid] = f"{sid}_clinic" if f"{sid}_clinic" in PLACES else f"{sid}_station"
    POLICE[sid] = f"{sid}_police" if f"{sid}_police" in PLACES else f"{sid}_station"


def _add_famous(k, q):
    PLACES[k] = q["place"]
    VISIT[k], WORK[k] = q["visit"], q["work"]
    BENCHES.extend(tuple(b) for b in q["benches"])
    if q["shop"]:
        SHOPS[k] = tuple(q["shop"])


def _join(g, more):
    """New lanes for the walking graph of an area. A point that is there already is the same corner."""
    pts = list(zip(g["n"][::2], g["n"][1::2]))
    n, at, known = {p: i for i, p in enumerate(pts) if i >= g["road"]}, [], set(g["j"][::2])
    for p in zip(more["n"][::2], more["n"][1::2]):
        if p not in n:
            n[p] = len(pts)
            pts.append(p)
        at.append(n[p])
    return dict(g, n=[v for p in pts for v in p], e=g["e"] + [v for a, b, w in zip(*[iter(more["e"])] * 3) for v in (at[a], at[b], w)],
                j=g["j"] + [v for i, w in zip(more["j"][::2], more["j"][1::2]) if at[i] not in known for v in (at[i], w)])


def _open(g, links):
    """The ways inside a building for the walking graph of an area. They count as platforms do: nobody drives there. Each way begins outside, where it meets the nearest lane."""
    pts = list(zip(g["n"][::2], g["n"][1::2]))
    new, edges, old = {}, [], [list(e) for e in zip(*[iter(g["e"])] * 3)]
    for q in links:
        ids = [new.setdefault(tuple(p), len(new)) for p in q["p"]]
        edges += [(a, b, q["hw"]) for a, b in zip(ids, ids[1:]) if a != b]
    k, joints = len(new), []
    for way in {tuple(q["p"][0]) for q in links if q.get("street")}:
        best = None
        for e in old:
            (ax, az), (bx, bz) = pts[e[0]], pts[e[1]]
            if min(e[0], e[1]) < g["road"]:
                continue
            dx, dz = bx - ax, bz - az
            f = max(0.0, min(1.0, ((way[0] - ax) * dx + (way[1] - az) * dz) / (dx * dx + dz * dz or 1)))
            d = math.dist(way, (ax + dx * f, az + dz * f))
            if best is None or d < best[0]:
                best = d, e, (round(ax + dx * f, 2), round(az + dz * f, 2))
        _, e, c = best
        near = min((e[0], e[1]), key=lambda n: math.dist(pts[n], c))
        if math.dist(pts[near], c) > 1:  # a corner of its own in that lane
            pts.append(c)
            near = len(pts) - 1
            old += [[near, e[1], e[2]]]
            e[1] = near
        joints.append((new[way], k + near, 24))
    return dict(g, n=[v for p in (*new, *pts) for v in p], e=[v for e in (*edges, *joints) for v in e] + [v for a, b, w in old for v in (a + k, b + k, w)],
                road=g["road"] + k, **{"in": len(new)}, j=[v if i % 2 else v + k for i, v in enumerate(g["j"])])


def _ways(area):
    """What of this area can be entered: the pieces of way inside, the ones that begin at a street marked."""
    return [dict(q, p=[tuple(c) for c in q["p"]], street=tuple(q["p"][0]) in {tuple(d) for d in _begins(p)}) for p in _INSIDE["places"].values() if p["area"] == area for q in p["links"]]


def _begins(p):
    """Where the ways of a place begin: in front of its doors."""
    return [d[2:] for d in p["doors"]] if p["kind"] == "mall" else [p["links"][0]["p"][0]]


def _add_inside(k, p):
    """A home or a mall that can be entered. A shop in a mall is a place of its own."""
    base = dict(area=p["area"], inside=k)
    if "floor" in p:
        base["floor"] = p["floor"]
    PLACES[k] = dict(base, name=p["name"], x=p["x"], z=p["z"], w=8, d=8, face=p["face"], style=p["kind"], r=p["r"], outline=p["outline"], doors=p.get("doors") or [[p["x"], p["z"], *p["door"]]])
    VISIT[k], WORK[k] = p["visit"], p["work"] or p["visit"][-1:]
    if p["kind"] == "home":
        HOMES[p["home"]].update(x=p["x"], z=p["z"], face=p["face"], door=p["door"], inside=k, beds=p["beds"], stove=p["stove"])
        return
    for i, q in p["shops"].items():
        PLACES[i] = dict(base, name=q["name"], x=q["x"], z=q["z"], w=q["w"], d=q["d"], face=q["face"], style="shop")
        VISIT[i], WORK[i] = q["visit"], q["work"]
        SHOPS[i] = (q["item"], q["price"], 40, 90)
        if q["sort"] in ("cafe", "bakery", "ice", "juice", "food", "sweets", "court"):
            FOOD.setdefault(q["item"], min(70, 18 + 7 * q["price"]))
        elif q["item"] not in FOOD:
            FUN.setdefault(q["item"], min(20, 9 + q["price"]))
    if "floor" in p:  # upstairs everybody has staff of their own, and the watchmen stand at the doors below
        return
    SHOPS[k] = ("", 0, 0, 140)
    ALSO.setdefault("watchman", []).append((k, f"watching the doors of {p['name']}", k))
    for i, q in p["shops"].items():
        if not q.get("more"):  # the other shops have their own staff: else half the trades of the city would work in one mall
            ALSO.setdefault(q["job"], []).append((i, q["words"], i))
    STROLL.append(k)
    SEATS.extend([k, *(i for i, q in p["shops"].items() if not q.get("more") and any(s["pose"] == "sit" for s in q["visit"]))])
    REST.append(k)


def _add_door(k, q):
    """A restaurant, a cafe, a shop, a hospital (H) or an office (O) in a street: one stands at its door on the lane and is inside from there on (tools/city/eating.py)."""
    PLACES[k] = q["place"]
    VISIT[k], WORK[k] = q["visit"], q["work"]
    if q["place"]["trade"] in "HO":
        for job, words in q["jobs"]:
            ALSO.setdefault(job, []).append((k, words, till if (till := f"{q['place']['area']}_office") in SHOPS else "hall"))  # paid like the schools
        if q["place"]["trade"] == "H":
            CLINIC[q["place"]["area"]] = k
        return
    item, price = q["shop"]
    SHOPS[k] = (item, price, 40, 90)
    ALSO.setdefault(q["job"], []).append((k, q["words"], k))
    if q["place"]["trade"] in "rcqk":
        FOOD.setdefault(item, min(70, 18 + 7 * price))
        TABLES.append(k)
    else:
        FUN.setdefault(item, min(20, 9 + price))


ACTING, SETS = [], []  # the acting schools, and the Film City
CIVIC = {}  # courts: what they hear, and whom they serve


def _add_civic(k, q):
    """A court: one stands at its door on the lane and is inside from there on (tools/city/civic.py)."""
    PLACES[k], VISIT[k], WORK[k] = q["place"], q["visit"], q["work"]
    if q["place"]["trade"] == "F":
        return _add_film(k, q)
    if q["place"]["trade"] != "J":
        return _add_venue(k, q["place"])
    CIVIC[k] = dict(hears=q["hears"], serves=q["serves"])
    if "magistrate" in q["hears"] or "sessions" in q["hears"]:
        ALSO.setdefault("lawyer", []).append((k, f"reading files in the bar room of the {q['place']['name']}", "hall"))
        ALSO.setdefault("judge", []).append((k, f"reading files at the {q['place']['name']}", "hall"))


def _add_film(k, q):
    """An acting school, or the gate of the Film City (bolly.py)."""
    name = q["place"]["name"]
    if q["film"] == "set":
        ALSO.setdefault("film extra", []).append((k, f"waiting for the next scene in the {name}", "studio"))
        return SETS.append(k)
    ACTING.append(k)
    ALSO.setdefault("teacher", []).append((k, f"teaching how to cry on time at {name}", "hall"))
    ALSO.setdefault("actor", []).append((k, f"practising a scene at {name}", "studio"))


def _add_venue(k, p):
    """A real cinema, market, police station, museum or hotel. They work like everything else in the city: with a till, with people who work there, and with opening hours."""
    name, fish = p["name"], "fish" in p["name"].lower()
    kind = {"C": "cinema", "M": "market", "P": "police", "U": "museum", "L": "hotel"}[p["trade"]]
    VENUES[k] = kind
    if kind == "cinema":
        SHOPS[k] = ("film ticket", 4, 30, 50)
        ALSO.setdefault("projectionist", []).append((k, f"starting the film at {name}", k))
    elif kind == "market":
        SHOPS[k] = ("fresh fish" if fish else "vegetables", 3, 40, 60)
        FUN.setdefault(SHOPS[k][0], 11)
        ALSO.setdefault("fisher" if fish else "fruit seller", []).append((k, f"calling out the prices at {name}", k))
    elif kind == "hotel":
        SHOPS[k] = ("hotel dinner", 9, 30, 60)
        FOOD.setdefault("hotel dinner", 70)
        TABLES.append(k)
        for job, words in (("hotel keeper", "at the front desk of"), ("cook", "cooking in the kitchen of"), ("sweeper", "making the rooms ready at")):
            ALSO.setdefault(job, []).append((k, f"{words} {name}", k))
    elif kind == "police":
        POLICE[p["area"]] = k
        ALSO.setdefault("traffic police", []).append((k, f"writing the daily report at {name}", till if (till := f"{p['area']}_office") in SHOPS else "hall"))
    else:
        STROLL.append(k)
        ALSO.setdefault("watchman", []).append((k, f"watching the rooms of {name}", till if (till := f"{p['area']}_office") in SHOPS else "hall"))


VENUES = {}  # the real cinemas, markets, police stations, museums and hotels, and what each is
_CIVIC = _load("civic.json")


def _graph(a):
    g = _join(a["graph"], _EXTRA["lanes"][a["id"]]) if a["id"] in _EXTRA["lanes"] else a["graph"]
    g = _join(g, _CIVIC["lanes"][a["id"]]) if a["id"] in _CIVIC["lanes"] else g
    ways = _ways(a["id"])
    return _open(g, ways) if ways else g


for _area in _REAL["areas"]:
    _add_real(dict(_area, graph=_graph(_area)))
for _k, _q in _EXTRA["places"].items():
    _add_famous(_k, _q)
for _k, _q in _INSIDE["places"].items():
    _add_inside(_k, _q)
TABLES = []  # where one sits down to a meal in the streets
for _k, _q in _load("doors.json")["places"].items():
    _add_door(_k, _q)
for _k, _q in _CIVIC["places"].items():
    _add_civic(_k, _q)
MAX_HOMES = len(HOMES)
# The map says how dear a shop is, from 1 to 20. Here that becomes rupees.
_dear = {}
for _i, _p, *_ in SHOPS.values():
    _dear.setdefault(_i, []).append(_p)
_usual = {i: sorted(p)[len(p) // 2] for i, p in _dear.items()}
for _k, (_i, _p, _s, _t) in SHOPS.items():
    SHOPS[_k] = (_i, prices.of(_i, _p, _usual[_i]) if _i else 0, _s, _t * prices.COIN)
AT = {}  # the shops of each part of the city, without those upstairs
for _k in SHOPS:
    if "floor" not in PLACES.get(_k, {}):
        AT.setdefault(PLACES.get(_k, {}).get("area"), []).append(_k)
WHOLE = {}  # all shops of a building with floors
for _k, _p in PLACES.items():
    if _k in SHOPS and "floor" in _p:
        WHOLE.setdefault(_INSIDE["places"][_p["inside"]].get("base", _p["inside"]), []).append(_k)
SITS = {*SEATS, *(k for k, v in VISIT.items() if "floor" in PLACES[k] and any(s["pose"] == "sit" for s in v))}  # wherever there is a seat; SEATS are those that come to mind in the street
SITES = {"plot": PLOTS, "nook": NOOKS}
AREA = {a["id"]: a for a in AREAS}

# Open grounds where people meet for cricket and festivals, real ones from the same map (tools/city/grounds.py), and the wide places above.
GROUNDS = {k: [dict(g, area=k) for g in v] for k, v in _load("grounds.json").items()}
for _k in ("juhu", "beach", "park", "maidan"):
    _s = min((s for s in VISIT[_k] if s["pose"] == "stand"), key=lambda s: math.dist((s["x"], s["z"]), (PLACES[_k]["x"], PLACES[_k]["z"])))
    GROUNDS[PLACES[_k]["area"]].insert(0, dict(name=PLACES[_k]["name"], x=_s["x"], z=_s["z"], r=26, kind="open", area=PLACES[_k]["area"]))
# The Lamplight (press.py) has rooms in office houses of a few parts of the city, and a stand at every station where a porter works.
for _k, _n in (("csmt_desk", "Fort"), ("andheri_desk", "Andheri"), ("borivali2_desk", "Borivali"), ("virar_desk", "Virar"), ("ghatkopar_desk", "Ghatkopar"), ("thane_desk", "Thane"), ("vashi_desk", "Vashi")):
    if _k in WORK:
        ALSO.setdefault("reporter", []).append((_k, f"writing at the {_n} office of The Lamplight", "hall"))
        ALSO.setdefault("editor", []).append((_k, f"reading tomorrow's paper twice at the {_n} office of The Lamplight", "hall"))
ALSO["paper seller"] = [(k, words.replace("helping travellers", "selling the morning paper"), shop) for k, words, shop in ALSO["porter"] if k.endswith("_station")]
CIRCLE = [(round(math.sin(k * math.tau / n + n) * r, 2), round(math.cos(k * math.tau / n + n) * r, 2)) for r, n in ((1.5, 5), (3.0, 11)) for k in range(n)]  # where the people stand who come

# --- which part of the city a point belongs to ---
_CELL = 6
_SPOTS = {}  # every point that belongs to one part, in cells: stations of two lines stand so close that the distance alone would mix them up


def _mine(area, *points):
    for x, z in points:
        _SPOTS.setdefault((int(x // _CELL), int(z // _CELL)), []).append((x, z, area))


for _k, _p in PLACES.items():
    _mine(AREA[_p["area"]], *((_s["x"], _s["z"]) for _s in (*VISIT[_k], *WORK[_k], _p)))
for _gs in GROUNDS.values():
    for _g in _gs:
        _mine(AREA[_g["area"]], (_g["x"], _g["z"]), *((_g["x"] + x, _g["z"] + z) for x, z in CIRCLE))
for _h in (*HOMES, *PLOTS, *NOOKS):
    _mine(AREA[_h["area"]], tuple(_h["door"]), (_h["x"], _h["z"]))
for _a in AREAS:
    _g = STREETS[_a["id"]]
    _mine(_a, *((_s["x"], _s["z"]) for _s in (*_a["tickets"], *(s for v in _a["doors"].values() for s in v))), *_g.p[:_g.rail])  # booths, doors of the trains, platforms and footbridge


@functools.lru_cache(maxsize=60000)
def _spot(x, z):
    """The parts of the city that have something within 3 m of here, the closest first. A mall between two stations belongs to both."""
    i, j = int(x // _CELL), int(z // _CELL)
    near = [(d, a["id"]) for p in (i - 1, i, i + 1) for q in (j - 1, j, j + 1) for u, v, a in _SPOTS.get((p, q), ()) if (d := math.hypot(u - x, v - z)) < 3]
    return tuple(AREA[k] for k in dict.fromkeys(k for _, k in sorted(near)))


@functools.lru_cache(maxsize=60000)
def _lane(area, x, z):
    """Metres to the next lane of an area."""
    d = STREETS[area].nearest((x, z), rings=2)
    return d[0] if d else 999


def covers(area, x, z):
    """True if the lanes of this part of the city lead to the point."""
    return _lane(area["id"], x, z) < 12 or area in _spot(x, z)[:2]


@functools.lru_cache(maxsize=60000)
def _around(x, z):
    x, z = flat((x, z))
    near = sorted(AREAS, key=lambda a: math.hypot(a["x"] - x, a["platform"]["z"] - z))[:5]
    return next((a for a in near if covers(a, x, z)), near[0])


def area_at(x, z):
    """The part of the city that a point belongs to: that of the spot there, else of the nearest station whose lanes lead there."""
    return next(iter(_spot(x, z)), None) or _around(x, z)


def between(p, q):
    """The parts of the city of two points. They are the same one when its lanes lead to both, as at the edge of two stations: then nobody needs a train."""
    a, b = area_at(*p), area_at(*q)
    both = a is not b and _both(a["id"], b["id"], tuple(p), tuple(q))
    return (AREA[both], AREA[both]) if both else (a, b)


@functools.lru_cache(maxsize=20000)
def _both(a, b, p, q):
    """Which of two parts leads to both points, and the shorter way if both do."""
    ok = [c for c in (a, b) if covers(AREA[c], *p) and covers(AREA[c], *q)]
    return min(ok, key=lambda c: streets.timeline(STREETS[c].path(p, q)[0], (), 1)) if len(ok) > 1 else ok[0] if ok else None


def _on_foot(a, b):
    """The corner where the lanes of two stations meet best, on the way from one to the other, and the metres between their platforms."""
    p, q = STREETS[a], STREETS[b]
    s, g = ((AREA[k]["platform"]["x"], AREA[k]["platform"]["z"]) for k in (a, b))
    both = {n for i, n in enumerate(p.p) if i >= p.rail} & {n for i, n in enumerate(q.p) if i >= q.rail}
    best = min(((streets.timeline(p.path(s, n)[0], (), 1) + streets.timeline(q.path(n, g)[0], (), 1), n) for n in sorted(both, key=lambda n: math.dist(n, s) + math.dist(n, g))[:24]), default=None)
    return best and (best[1], best[0])


# Where two lines meet in two stations, people change on foot, through the street between them.
MEET = {k: v for k in (("dadar2", "dadarc"), ("prabhadevi", "parel"), ("sandhurst", "sandhursth")) if (v := _on_foot(*k))}
METRO = metro.Metro(railway.Config().start_hour, {a: name for a, name in (("andheri", "Andheri"), ("ghatkopar", "Ghatkopar")) if a in AREA})


def _to_metro(a):
    """Seconds from the trains of a station to the platform of its metro."""
    p, s = AREA[a]["platform"], METRO.stops[METRO.links[a]]["1"]["stairs"][0][0]
    return round(streets.timeline(STREETS[a].path((p["x"], p["z"]), s)[0], (), 1.25) + 45)


RAIL = railway.Railway([(a["id"], a["platform"]["x"]) for a in sorted(AREAS, key=lambda a: -a["x"]) if a["corr"] == "W"], [(a["id"], a["s"]) for a in AREAS if a["corr"] != "W"],
                       [(a, b, round(m / 1.25 + 20)) for (a, b), (_, m) in MEET.items()], {a["id"] for a in AREAS if a["doors"].get(2) and a["doors"].get(3)}, metro=METRO, foot={a: _to_metro(a) for a in METRO.links} if len(METRO.links) > 1 else None)


@functools.lru_cache(maxsize=300)
def _corners(a, b):
    """The corners that the lanes of two stations share."""
    p, q = (STREETS[k] for k in (a, b))
    return sorted(set(p.p[p.rail:]) & set(q.p[q.rail:]))


@functools.lru_cache(maxsize=20000)
def _next_door(a, b, p, q):
    way = lambda n: streets.timeline(STREETS[a].path(p, n)[0], (), 1) + streets.timeline(STREETS[b].path(n, q)[0], (), 1)
    d, n = min(((way(n), n) for n in sorted(_corners(a, b), key=lambda n: math.dist(p, n) + math.dist(n, q))[:6]), default=(9e9, None))
    return n if d < 900 else None


def meet(a, b, p, q):
    """The corner where people go over from one part of the city to another on foot: between two stations that belong together, or when the way is short. Else None: take the train."""
    near = _next_door(a["id"], b["id"], tuple(p), tuple(q)) if math.dist(p, q) < 400 else None
    return near or (MEET.get((a["id"], b["id"])) or MEET.get((b["id"], a["id"])) or (None,))[0]


def is_open(k, hour):
    """Shops sleep from eleven to six. The tea on the platforms does not. A mall opens at eleven and closes at ten, and a restaurant or a shop in a street keeps the hours of its trade."""
    p = PLACES.get(k, {})
    if "hours" in p:
        return p["hours"][0] <= hour < p["hours"][1]
    if p.get("inside") and p["style"] != "home":
        return 11 <= hour < 22
    return 6 <= hour < 23 or p.get("style") == "station"


def workplaces(job, at):
    """Every (place, label, shop) of a trade: first those in the same part of the city, the nearest first."""
    (place, _, label, shop), here = JOBS[job], area_at(*at)["id"]
    return sorted([(place, label, shop), *ALSO.get(job, [])], key=lambda w: (PLACES[w[0]]["area"] != here) * 1e6 + apart((WORK[w[0]][0]["x"], WORK[w[0]][0]["z"]), at))


# --- trains at a station ---
def track_of(area, line):
    """The name of the track of a train at a station: a second line has its letter before the number. Beyond Kalyan the fast trains use the only two tracks."""
    if line.corr == area["corr"] and line.track > 1 and line.track not in area["doors"] and area["corr"] != "W":
        return line.track - 2
    return line.track if line.corr == area["corr"] else f"{line.corr}{line.track}"


def doors(area, line):
    """Where people wait for a train of this line. Never empty: the loop below looks at every stop of every train."""
    return area["doors"][track_of(area, line)]


for _l in RAIL.lines:
    for _s in _l.stops:
        assert track_of(AREA[_s["area"]], _l) in AREA[_s["area"]]["doors"], f"{_l.name} stops at {_s['area']}, where no platform lies beside its track"


def in_train(area, spot):
    """How far along the platform a spot is, towards Churchgate or CSMT."""
    dx, dz = spot["x"] - area["platform"]["x"], spot["z"] - area["platform"]["z"]
    return dx * math.cos(area["ang"]) - dz * math.sin(area["ang"])


def before(k):
    """A spot in front of the door of a place that can be entered."""
    p = _INSIDE["places"][building(k)]
    return dict(x=p["door"][0], z=p["door"][1], face=p["face"], pose="stand")


def meeting_place(k):
    """Can two people who hardly know each other meet there? Not in a home; in a mall they meet in its halls."""
    return PLACES[k].get("inside", k) == k and PLACES[k]["style"] != "home" and VENUES.get(k) not in ("police", "hotel", "market")


def shops_in(mall):
    """The open shops of a mall, those on the floor of the given one first."""
    whole = building(mall)
    return [i for k in sorted((k for k, p in _INSIDE["places"].items() if building(k) == whole), key=lambda k: k != mall) for i in _INSIDE["places"][k].get("shops") or ()]


def building(k):
    """The mall that a floor of it belongs to; any other place is its own building."""
    return _INSIDE["places"][k].get("base", k) if k in _INSIDE["places"] else k


def stairs(p, q):
    """The way by moving stairs from the floor of one point towards that of another: (where one gets on, where one gets off, floors up). Both spots are None for points on one floor, or when no stairs lead there."""
    f, g = floor(p[0]), floor(q[0])
    k = inside_of(p) if f else inside_of(q)
    if f == g and (not f or inside_of(p) == inside_of(q)) or k is None:
        return None
    whole = building(k)
    if f and (g == f or not g or building(inside_of(q) or "") != whole):
        g = 0  # out of this building: down to the street first
    floors = {p_.get("floor", 0): p_["lifts"] for p_ in _INSIDE["places"].values() if p_.get("base") == whole or p_ is _INSIDE["places"][whole]}
    at = flat(p) if f else flat(q)
    i = min(range(len(floors[f])), key=lambda i: math.dist(flat((floors[f][i]["x"], floors[f][i]["z"])), at))
    return floors[f][i], floors[g][i], g - f


def inside_of(at):
    """The mall that a point lies in, or None. A home is no matter: its rooms are no places."""
    x, z = at
    for k, p in _INSIDE["places"].items():
        if p["kind"] != "mall" or math.dist(at, (p["x"], p["z"])) > p["r"] * 2.2:
            continue
        o = p["outline"]
        c = list(zip(o[::2], o[1::2]))
        if sum((c[i][1] > z) != (c[i - 1][1] > z) and x < (c[i - 1][0] - c[i][0]) * (z - c[i][1]) / (c[i - 1][1] - c[i][1]) + c[i][0] for i in range(len(c))) % 2:
            return k
    return None


SHOPS_SEEN = 24  # so many shops of a mall somebody in it has in mind


def around(at, most=44):
    """The places that somebody at a point would think of: their own part of the city, its neighbours, and every station. Of a mall its shops only for those who are in it."""
    far = lambda p: apart(at, (p["x"], p["z"]))
    here = building(inside_of(at) or "")
    near = {a["id"] for a in sorted(AREAS, key=lambda a: far(a["platform"]))[:3]}
    list_ = sorted((k for k, p in PLACES.items() if (p["area"] in near or p["style"] == "station") and (p.get("inside", k) in (k, here) if "floor" not in p else building(p["inside"]) == here)), key=lambda k: far(PLACES[k]))
    if not here:
        return list_[:most]
    shops = [k for k in list_ if PLACES[k].get("inside", k) != k or "floor" in PLACES[k]]  # the nearest shops, but not only shops: there is a city outside
    rest = set(shops[SHOPS_SEEN:])
    return [k for k in list_ if k not in rest][:most]


def act_at(act):
    """Where somebody is, or is walking to."""
    return tuple(act["path"][-1][:2]) if act.get("path") else (act["x"], act["z"])


def path_between(start, goal, t=0.0, speed=1.3, ride=False, area=None):
    """The way inside one part of the city, or over to the station of the other line, and the waits at red lights: points, [[metres, seconds], ...]."""
    here, there = (area, area) if area else between(start, goal)
    if here is not there and not ride and (corner := meet(here, there, start, goal)):
        one, w1 = STREETS[here["id"]].path(start, corner, t, speed)
        two, w2 = STREETS[there["id"]].path(corner, goal, t + streets.timeline(one, w1, speed), speed)
        return one + two[1:], w1 + [[round(length(one) + m, 2), s] for m, s in w2]
    return STREETS[here["id"]].path(start, goal, t, speed, ride)


_HALTS = collections.defaultdict(list)
for _h in json.loads((Path(__file__).parent / "halts.json").read_text()):
    _HALTS[int(_h[1] // 500), int(_h[2] // 500)].append((_h[0], _h[1], _h[2]))


def halts(p, reach=400):
    """The bus stops around a point, the nearest first: [name, x, z]."""
    cx, cz = int(p[0] // 500), int(p[1] // 500)
    near = [(math.dist(p, h[1:]), h) for i in (cx - 1, cx, cx + 1) for j in (cz - 1, cz, cz + 1) for h in _HALTS.get((i, j), ())]
    return [h for d, h in sorted(near) if d < reach]


def bus_way(area, start, goal, t, speed, tries=12):
    """From which stop to which one takes the bus: (stop, stop, points, waits, the road before the first stop), or None. One waits on the left of the road, and never walks 420 m to a stop or from it: from there on people hire a rickshaw."""
    lane, here, there = STREETS[area["id"]], halts(start, 400)[:6], halts(goal, 400)[:5]
    foot = functools.cache(lambda p, q: length(lane.path(p, q)[0]))
    if here and math.dist(here[0][1:], start) < 4:
        here = here[:1]  # he stands there already
    second = None
    for a, b in sorted(((a, b) for a in here for b in there if a is not b), key=lambda q: math.dist(q[0][1:], start) + math.dist(q[1][1:], goal))[:tries]:
        if math.dist(a[1:], b[1:]) < 450 or not (way := lane.bus(a[1:], b[1:], t, speed)) or length(way[0]) < 600 or not way[2] or not way[3] or max(foot(start, a[1:]), foot(b[1:], goal)) > 410:
            continue
        if way[4]:
            return a, b, *way[:3]
        second = second or (a, b, *way[:3])
    return second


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
    low = lambda p: dict(p, x=flat((p["x"], 0))[0], **(dict(outline=[flat((v, 0))[0] if i % 2 == 0 else v for i, v in enumerate(p["outline"])], lifts=[[flat((q["x"], 0))[0], q["z"], q["face"]] for q in _INSIDE["places"][p["inside"]]["lifts"]]) if "outline" in p and p["style"] == "mall" else {}))
    return dict(places={k: low(p) if "inside" in p else p for k, p in PLACES.items()}, homes=HOMES, plots=PLOTS, nooks=NOOKS, seats=BENCHES, areas=[{k: a[k] for k in ("id", "name", "x", "platform", "real", "corr", "ang")} for a in AREAS], trains=RAIL.for_browser(), city=dict(CITY, grounds=[[g["x"], g["z"], g["r"]] for v in GROUNDS.values() for g in v]))
