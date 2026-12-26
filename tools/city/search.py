"""The index of the address search: web/public/city/<version>/find.json. Everything in it comes from the map; nothing is made up.

{ v: 1, kinds: [...], areas: [[name, x, z, pin, [pin East, pin West]]] (pin only when both sides share it), roads: [[name, area, side, [[x, z], ...up to 4]]],
  items: [[name, kind, x, z, area, side (0 none, 1 East, 2 West), road or -1, pin, house number]] }
"""
import collections
import json
import math
import re
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Point
from shapely.strtree import STRtree

KINDS = ["station", "area", "road", "building", "flats", "office", "shop", "food", "school", "hospital", "temple", "park", "hotel", "bank", "mall", "bus", "site", "other"]
# Localities that people name together with the bigger one beside the railway.
INSIDE = {"Charkop": "Kandivali", "Thakur Village": "Kandivali", "Malwani": "Malad", "Orlem": "Malad", "Marve": "Malad", "Madh": "Malad", "Bangur Nagar": "Goregaon", "Dindoshi": "Malad", "Film City": "Goregaon", "Aarey Milk Colony": "Goregaon", "Versova": "Andheri",
          "Dadabhai Naoroji Nagar": "Andheri", "MIDC": "Andheri", "Saki Naka": "Andheri", "Oshiwara": "Jogeshwari", "Danda": "Khar", "Golibar": "Santacruz", "Kalina": "Santacruz", "Kherwadi": "Bandra", "Bandra Kurla Complex": "Bandra", "Juhu": "", "Kashimira": "Mira Road"}
SAY = {"MIDC": "MIDC", "Dadabhai Naoroji Nagar": "D N Nagar", "Khar": "Khar", "Mahalakshmi": "Mahalaxmi", "Mira": "Mira Road", "Bhayander": "Bhayandar", "Nallasopara": "Nallasopara", "Nala Sopara": "Nallasopara", "Lal Baug": "Lalbaug", "Marve": "Marve", "Danda": "Khar Danda", "Vidya Vihar": "Vidyavihar"}
SIDED = {"Dadar", "Matunga", "Bandra", "Khar", "Santacruz", "Vile Parle", "Andheri", "Jogeshwari", "Goregaon", "Malad", "Kandivali", "Borivali", "Dahisar", "Mira Road", "Bhayandar", "Naigaon", "Vasai Road", "Nallasopara", "Virar", "Byculla", "Kurla", "Sion", "Vidyavihar", "Prabhadevi", "Grant Road", "Mahim"}
LONE = {"Juhu", "Kalina", "Bandra Kurla Complex"}  # they have no side of the railway
CENTRAL = {"Byculla", "Sion", "Kurla", "Vidyavihar", "Ghatkopar", "Vikhroli", "Kanjurmarg", "Bhandup", "Nahur", "Mulund", "Thane", "Kalwa", "Mumbra", "Diva", "Kopar", "Dombivli", "Thakurli", "Kalyan", "Shahad", "Ambivli", "Titwala", "Khadavli", "Vasind", "Asangaon"}  # their East and West are the sides of the Central line
SIDED |= CENTRAL - {"Mumbra", "Diva", "Shahad", "Khadavli"}
SAY.update({"Dombivali": "Dombivli", "Kanjur Marg": "Kanjurmarg", "Kalva": "Kalwa", "Vikroli": "Vikhroli", "Ambivali": "Ambivli", "Asangaon": "Asangaon", "Chuna Bhatti": "Chunabhatti", "Belapur": "CBD Belapur"})


def kind_of(t, k=None):
    n, a, b = (t.get("name:en") or t.get("name") or "").lower(), t.get("amenity"), t.get("building")
    if t.get("landuse") == "construction":
        return "site"
    if t.get("shop") == "mall" or re.search(r"\bmall\b", n):
        return "mall"
    if a in ("restaurant", "cafe", "bar", "fast_food"):
        return "food"
    if a in ("school", "college", "library", "kindergarten", "university") or b in ("school", "college", "university", "kindergarten") or t.get("landuse") == "education" or re.search(r"\bschool\b|college|vidyala", n):
        return "school"
    if a in ("hospital", "clinic", "pharmacy") or b == "hospital" or "hospital" in n:
        return "hospital"
    if a in ("place_of_worship",) or b in ("temple", "church", "mosque", "chapel", "cathedral", "shrine") or re.search(r"\b(mandir|temple|church|masjid|mosque|derasar|gurudwara|dargah)\b", n):
        return "temple"
    if a == "bank":
        return "bank"
    if t.get("tourism") == "hotel" or b == "hotel":
        return "hotel"
    if t.get("leisure") or t.get("landuse") in ("recreation_ground", "cemetery", "forest") or t.get("natural") in ("wood", "beach"):
        return "park"
    if t.get("shop") or b in ("retail", "supermarket"):
        return "shop"
    if t.get("office") or b in ("office", "commercial", "industrial", "warehouse") or t.get("landuse") in ("commercial", "industrial"):
        return "office"
    if a in ("bus_station",) or t.get("highway") == "bus_stop":
        return "bus"
    if b in ("apartments", "residential", "house", "terrace", "dormitory", "bungalow", "detached") or t.get("landuse") == "residential" or re.search(r"\b(chs|apartments?|society|co-?op|tower|heights|niwas|villa|residency|kunj|sadan)\b", n):
        return "flats"
    return "building" if b else "other"


def make(houses, built, points, ground, roads, lines, stops, stations, label, at, mid, person, log, central=None):
    div = json.loads((Path(__file__).resolve().parents[2] / ".cache" / "osm" / "divisions.json").read_text(encoding="utf8"))
    r1 = lambda v: int(round(v))
    # --- areas: the big localities, each side of the railway for itself, so that the side is always the real one ---
    seeds, names = [], []

    def area_name(raw):
        side = 2 if re.search(r"\bWest$", raw) else 1 if re.search(r"\bEast$", raw) else 0
        n = re.sub(r"\s+(East|West)$", "", raw).strip()
        n = SAY.get(n, n)
        up = INSIDE.get(re.sub(r"\s+(East|West)$", "", raw).strip(), "")
        return (f"{n}, {up}" if up else n), side, up or n
    for d in div:
        if d["kind"] == "macrohood" or d["cls"] == "village" or d["name"] in ("Dharavi", "Manori", "Gorai", "Uttan", "Naigaon"):
            n, side, base = area_name(d["name"])
            if re.search(r"Ward|^Vasai$", d["name"]) and d["cls"] != "village":
                continue
            if n in ("Dongri", "Versova") and d["lat"] > 19.2:  # villages in the north that share their name with a part of the city
                n = base = f"{n}, {'Uttan' if n == 'Dongri' else 'Ghodbunder'}"
            seeds.append((*at(d["lon"], d["lat"]), n, side, base))
    have = {(s[2], s[3]) for s in seeds}
    for s in stations:  # every station has its two sides
        n = s["name"].replace("Khar Road", "Khar")
        if "area" in s or n in ("Ram Mandir", "Matunga Road", "Sandhurst Road Harbour", "GTB Nagar"):  # stations, but nobody has them in an address
            continue
        for side in (1, 2) if n in SIDED else (0,):
            if (n, side) not in have:
                a, d = s.get("ang", 0), 420 if side == 2 else -420 if side else 0
                seeds.append((s["x"] + d * math.sin(a), s.get("z", mid(s["x"])) + d * math.cos(a), n, side, n))
    for s in seeds:
        if s[2] not in names:
            names.append(s[2])
    sx = np.array([(s[0], s[1]) for s in seeds])

    def place(x, z):
        """The locality of a point and its side."""
        west, cent = 2 if z > mid(x) else 1, None
        d = np.hypot(sx[:, 0] - x, sx[:, 1] - z)
        for i in np.argsort(d)[:12]:
            s = seeds[i]
            if s[4] in CENTRAL and cent is None and central:
                cent = 2 if central.where(x, z)[1] > 0 else 1
            side = cent if s[4] in CENTRAL and cent else west
            if s[3] in (0, side) or s[4] in LONE:
                return names.index(s[2]), side if s[4] in SIDED and s[4] not in LONE else s[3]
        return names.index(seeds[int(np.argmin(d))][2]), 0

    # --- named roads: one entry for each area that a road runs through ---
    by = collections.defaultdict(list)
    for i, r in enumerate(roads):
        if r["name"] and r["c"] <= 6 and r["h"] != "steps":
            m = lines[i].interpolate(.5, normalized=True)
            by[(r["name"], *place(m.x, m.y))].append((m.x, m.y, lines[i].length, i))
    out_roads, road_of = [], {}
    for (n, a, s), v in sorted(by.items()):
        far = max(v, key=lambda q: math.dist(q[:2], v[0][:2]))
        v = sorted(v, key=lambda q: math.dist(q[:2], far[:2]))
        k = sorted({round(j * (len(v) - 1) / 3) for j in range(4)}) if len(v) > 3 else range(len(v))
        for q in v:
            road_of[q[3]] = len(out_roads)
        out_roads.append([n, a, s, [[r1(v[j][0]), r1(v[j][1])] for j in k]])
    ids = sorted(road_of)
    tree = STRtree([lines[i] for i in ids])

    # --- everything with a name ---
    items, near, pins = [], collections.defaultdict(list), collections.defaultdict(collections.Counter)
    raw = []
    for s in stations:
        if "area" not in s:
            raw.append((0, s["name"] + " Station", "station", s["x"], s.get("z", mid(s["x"])), ""))
    for d in div:
        if d["kind"] in ("neighborhood", "microhood") or d["kind"] == "locality" and "Ward" not in d["name"]:
            raw.append((1, label(dict(name=d["name"])), "area", *at(d["lon"], d["lat"]), ""))
    for (p, t), (q, kind, h) in zip(houses, built):
        if t.get("name"):
            c = p.representative_point()
            raw.append((2, label(t, 60), kind_of(t), c.x, c.y, t.get("addr:postcode", "")))
    for k, p, t in ground:
        if t.get("name") and k != "water" and p.area > 150 and t.get("aeroway") != "line":
            c = p.representative_point()
            raw.append((3, label(t, 60), kind_of(t), c.x, c.y, t.get("addr:postcode", "")))
    for x, z, n in stops:
        if n:
            raw.append((4, n, "bus", x, z, ""))
    for e in sorted(points.values(), key=lambda e: (-e["tags"].get("sure", 2), e["id"])):
        t = e["tags"]
        if t.get("highway") or t.get("natural") == "tree" or t.get("railway") or t.get("barrier") or not t.get("name") or t.get("what") and person.search(t["name"]) or not any(t.get(k) for k in ("shop", "office", "amenity", "tourism", "leisure", "building")):
            continue
        raw.append((5, label(t, 60), kind_of(t), *at(e["lon"], e["lat"]), t.get("addr:postcode", "")))
        if t.get("addr:postcode"):
            pins[place(*raw[-1][3:5])][t["addr:postcode"]] += 1
    seen = collections.defaultdict(list)
    for o, n, k, x, z, pin in sorted(raw, key=lambda r: r[0]):
        key = re.sub(r"[^a-z0-9]", "", n.lower())
        if not key or any(math.hypot(x - a, z - b) < 160 for a, b in seen[key]):
            continue
        seen[key].append((x, z))
        a, s = place(x, z)
        j = tree.query_nearest(Point(x, z), max_distance=220, all_matches=False)
        items.append([n, KINDS.index(k), r1(x), r1(z), a, s, road_of[ids[int(j[0])]] if len(j) else -1, pin, ""])
    # The PIN code of an area: only where most of the places there that state one agree.
    first = {}
    areas = []
    for i, n in enumerate(names):
        mine = [s for s in seeds if s[2] == n]
        def agreed(votes):
            top = votes.most_common(1)
            return top[0][0] if top and top[0][1] >= 6 and top[0][1] > .6 * sum(votes.values()) else ""
        east, west = agreed(pins[i, 1]), agreed(pins[i, 2])
        one = agreed(sum((pins[i, s] for s in (0, 1, 2)), collections.Counter())) if not pins[i, 1] or not pins[i, 2] or east == west else ""
        areas.append([n, r1(sum(s[0] for s in mine) / len(mine)), r1(sum(s[1] for s in mine) / len(mine)), one, [east, west]])
        for s in (0, 1, 2):
            if sum(pins[i, s].values()) > 25:
                first[n, s] = pins[i, s].most_common(3)
    log("search:", len(areas), "areas,", len(out_roads), "roads,", len(items), "items", dict(collections.Counter(KINDS[i[1]] for i in items)), "with a PIN", sum(bool(i[7]) for i in items))
    log("PINs by area and side", first)
    return dict(v=1, kinds=KINDS, areas=areas, roads=out_roads, items=items)
