"""What people have added to OpenStreetMap since the last release of Overture, and the named points that Overture does not pass on: shops, hospitals, banks, schools, places of worship.

  python tools/city/bbbike.py fetch     -> $OVERTURE/bbbike.json.gz from the weekly extract of Mumbai on https://download.bbbike.org/osm/bbbike/Bombay/ (ODbL, 27 MB); needs osmium besides
overture.py convert adds it. Without this file the map is built as before. The extract ends in the north at 19.355 (Naigaon) and in the east at 73.155 (Ambernath road): it says nothing about Vasai, Virar and Titwala.
"""
import collections
import gzip
import hashlib
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

import numpy as np

import places

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
FILE, SITE = SAVE / "bbbike.json.gz", "https://download.bbbike.org/osm/bbbike/Bombay/"
KEEP = ("building", "building:levels", "height", "name", "name:en", "amenity", "shop", "office", "tourism", "religion", "addr:postcode", "layer", "location")

# The words of the map -> the words that the rest of the tools know. What is not here stays out: estate agents, coaching classes, workshops at home may be private people.
AMENITY = dict(hospital="hospital", clinic="clinic", dentist="clinic", doctors="clinic", restaurant="restaurant", cafe="cafe", bar="bar", pub="bar", fast_food="fast_food", ice_cream="fast_food", food_court="fast_food", bank="bank", pharmacy="pharmacy", school="school", kindergarten="school", college="college", university="college",
               police="police", post_office="post_office", bus_station="bus_station", fire_station="fire_station", cinema="cinema", theatre="theatre", library="library", community_centre="hall", events_venue="hall", marketplace="marketplace", place_of_worship="place_of_worship", fuel="fuel", social_centre="social_centre")
SHOP = dict(mall="mall", department_store="department_store", hairdresser="beauty", beauty="beauty", cosmetics="beauty", car_repair="car_repair", laundry="laundry", dry_cleaning="laundry", optician="optician", motorcycle="motorcycle")
TOURISM = dict(hotel="hotel", guest_house="hotel", hostel="hotel", attraction="attraction", museum="attraction", viewpoint="attraction", gallery="attraction", zoo="attraction", theme_park="attraction")
LEISURE = dict(park="park", garden="park", playground="park", fitness_centre="fitness_centre", sports_centre="sports_centre", stadium="sports_centre")
OFFICE = dict(government="government", company="company", it="company", diplomatic="company", telecommunication="company", financial="company", insurance="company", newspaper="company", courier="company")


def fetch():
    import osmium
    import shapely
    pbf = SAVE / "Bombay.osm.pbf"
    if not pbf.exists():
        pbf.write_bytes(urllib.request.urlopen(SITE + "Bombay.osm.pbf").read())
    said = urllib.request.urlopen(SITE + "CHECKSUM.txt").read().decode()
    if hashlib.md5(pbf.read_bytes()).hexdigest() not in said:
        raise SystemExit("the file is not the one that the site names")
    houses, points, wkb = [], [], osmium.geom.WKBFactory()

    class Read(osmium.SimpleHandler):
        def node(self, n):
            if len(n.tags) and ("name" in n.tags or "name:en" in n.tags):
                points.append([n.id, n.timestamp.year, {t.k: t.v for t in n.tags}, round(n.location.lon, 7), round(n.location.lat, 7)])

        def area(self, a):
            if a.tags.get("building", "no") != "no":
                try:
                    houses.append([("w" if a.from_way() else "r") + str(a.orig_id()), a.timestamp.year, {t.k: t.v for t in a.tags if t.k in KEEP}, wkb.create_multipolygon(a)])
                except RuntimeError:
                    pass  # an outline that does not close
    Read().apply_file(str(pbf), locations=True)
    FILE.write_bytes(gzip.compress(json.dumps(dict(houses=houses, points=points), ensure_ascii=False).encode(), 6))
    print("houses", len(houses), "points", len(points), "to", FILE, "with", shapely.__version__)


def read():
    return json.loads(gzip.decompress(FILE.read_bytes())) if FILE.exists() else dict(houses=[], points=[])


def floors(data):
    """{record of the map: {tag: value}}: how high a house is and how many floors it has."""
    return {i: t for i, _, h, _ in data["houses"] if (t := {k: h[k] for k in ("building:levels", "height") if re.match(r"\s*\d", h.get(k, ""))})}


def houses(data, have, here, known):
    """Houses that nobody had drawn at the last release: [(polygon in degrees, tags)]. have: every outline that people have drawn so far; known: their records."""
    import shapely
    new = [(t, g) for i, _, t, g in data["houses"] if i not in known]
    if not new:
        return []
    flat = lambda g: shapely.transform(g, lambda q: q * (105100, 110690))
    solid = lambda g: np.where(shapely.is_valid(g), g, shapely.buffer(g, 0))
    geo = shapely.from_wkb([g for _, g in new])
    a, b = solid(flat(geo)), solid(flat(have))
    i, j = shapely.STRtree(b).query(a, "intersects")
    over = np.zeros(len(a))
    np.add.at(over, i, shapely.area(shapely.intersection(a[i], b[j])))
    ok = (over < .12 * shapely.area(a)) & (shapely.area(a) > 6) & shapely.contains(here, shapely.centroid(geo))
    return [(geo[k], new[k][0]) for k in np.where(ok)[0]]


def tag_of(t):
    """(key, value) for a point, or None."""
    if t.get("shop") == "chemist":
        return "amenity", "pharmacy"
    for key, words in (("amenity", AMENITY), ("shop", SHOP), ("tourism", TOURISM), ("leisure", LEISURE), ("office", OFFICE)):
        if t.get(key):
            if key == "shop" and t[key] not in ("no", "vacant", "ticket", "travel_agency", "tailor"):
                return key, words.get(t[key], "yes")
            return (key, words[t[key]]) if t[key] in words else None
    if t.get("healthcare") in ("hospital", "clinic", "centre", "laboratory", "doctor", "dentist"):
        return "amenity", "hospital" if t["healthcare"] == "hospital" else "clinic"
    if t.get("historic") in ("monument", "memorial", "fort", "ruins", "castle"):
        return "tourism", "attraction"
    if t.get("building") in ("apartments", "residential"):
        return "building", "apartments"
    if t.get("building") in ("yes", "public", "commercial", "retail"):
        return "building", "yes"
    return ("landuse", "residential") if t.get("landuse") == "residential" else None


def points(data, taken, here):
    """Named places that the map lacks: [(id, tags, lon, lat)]. taken: [(name, lon, lat)] of everything that has a name already."""
    import shapely
    CELL = .0025  # about 260 m
    near, out, why = collections.defaultdict(list), [], collections.Counter()
    word = lambda n: places.fold(places.core(n)) or places.fold(n)

    def put(name, lon, lat):
        near[int(lon / CELL), int(lat / CELL)].append((word(name), set(places.plain(name).split()) - places.COMMON, lon, lat))

    def there(name, lon, lat, reach):
        w, s = word(name), set(places.plain(name).split()) - places.COMMON
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for v, r, a, b in near[int(lon / CELL) + i, int(lat / CELL) + j]:
                    d = float(np.hypot((a - lon) * 105100, (b - lat) * 110690))
                    if d < reach and (v == w or len(w) > 5 and len(v) > 5 and (places.slip(v, w) or v.startswith(w) or w.startswith(v)) or len(s & r) >= 2 or d < 60 and s and s == r):
                        return True
        return False
    for n in taken:
        put(*n)
    inside = shapely.contains_xy(here, [p[3] for p in data["points"]], [p[4] for p in data["points"]])
    for (i, year, t, lon, lat), ok in sorted(zip(data["points"], inside), key=lambda p: (-p[0][1], p[0][0])):  # the newest first
        k = ok and tag_of(t)
        if not k:
            continue
        name = places.english(dict(names=dict(primary=t.get("name") or t["name:en"], common=[("en", t["name:en"])] if t.get("name:en") else [])))
        if not name or not re.search(r"[A-Za-z]{3}|^[A-Z]{2}", name) or places.JUNK.search(name) or places.PERSON.search(name) and k[1] not in ("hospital", "school", "college") or places.LOUD.search(name) or re.search(r"\b(closed|demolished|proposed|under construction|toilet)\b", name, re.I):
            why["no name for a board"] += 1
        elif there(name, lon, lat, 120 if k[1] in ("bank", "yes", "fast_food", "cafe", "company") else 220):
            why["known already"] += 1
        else:
            pin = re.sub(r"\s", "", t.get("addr:postcode", ""))
            out.append((i, {k[0]: k[1], "name": name, "what": "osm", "sure": .8 if year > 2016 else .7, **({"addr:postcode": pin} if re.fullmatch(r"4\d{5}", pin) else {})}, lon, lat))
            put(name, lon, lat)
            why["new"] += 1
    return out, why


if __name__ == "__main__":
    fetch() if "fetch" in sys.argv else print(__doc__)
