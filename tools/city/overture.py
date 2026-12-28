"""Fetches Overture Maps (OpenStreetMap plus open footprints, ODbL and CDLA) and turns it into the element format that build.py reads.

  python tools/city/overture.py fetch     only the row groups inside BOX, into $OVERTURE (default ../overture)
  python tools/city/overture.py convert   -> .cache/osm/raw/overture/{buildings,ways,areas,points}-<n>.json and .cache/osm/divisions.json
Needs pyarrow and shapely.
"""
import collections
import concurrent.futures as cf
import hashlib
import io
import json
import math
import os
import re
import struct
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq
import shapely

import bbbike
import openb

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
BASE, RELEASE = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/", "2026-12-16.0"
BOX = (72.74, 18.86, 73.36, 19.49)  # west, south, east, north: Colaba to Asangaon, Panvel and Virar
TYPES = ["divisions/division", "divisions/division_area", "base/water", "base/land_use", "base/land", "base/infrastructure", "places/place", "buildings/building", "buildings/building_part", "transportation/segment"]


def get(url, start=None, end=None):
    r = urllib.request.Request(url, headers={"Range": f"bytes={start}-{end}"} if start is not None else {})
    for go in range(6):
        try:
            return urllib.request.urlopen(r, timeout=60).read()
        except Exception as e:
            err = e
    raise err


class Remote(io.RawIOBase):
    """A file far away, read in ranges."""

    def __init__(self, url, size):
        self.url, self.size, self.at, self.parts = url, size, 0, {}

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.at

    def seek(self, n, how=0):
        self.at = n + (0, self.at, self.size)[how]
        return self.at

    def read(self, n=-1):
        n = self.size - self.at if n < 0 else min(n, self.size - self.at)
        a = self.at
        self.at += n
        for s, d in self.parts.items():
            if s <= a and a + n <= s + len(d):
                return d[a - s:a - s + n]
        return get(self.url, a, a + n - 1) if n else b""


def listing(kind):
    out, more, prefix = [], "", f"release/{RELEASE}/theme={kind.split('/')[0]}/type={kind.split('/')[1]}/"
    while True:
        t = get(BASE + "?" + urllib.parse.urlencode({"list-type": 2, "prefix": prefix, **({"continuation-token": more} if more else {})})).decode()
        out += [(k, int(s)) for k, s in re.findall(r"<Key>(.*?)</Key>.*?<Size>(\d+)</Size>", t)]
        more = (re.findall(r"<NextContinuationToken>(.*?)</Next", t) or [""])[0]
        if not more:
            return out


def groups(job):
    """The file with its row groups that touch BOX. The footer has the box of every group."""
    key, size = job
    f = Remote(BASE + key, size)
    tail = get(f.url, size - 65536, size - 1)
    n = struct.unpack("<I", tail[-8:-4])[0] + 8
    if n > len(tail):
        tail = get(f.url, size - n, size - 1)
    f.parts[size - len(tail)] = tail
    p, hit = pq.ParquetFile(f), []
    m = p.metadata
    names = [m.row_group(0).column(i).path_in_schema for i in range(m.num_columns)]
    c = [names.index("bbox." + k) for k in ("xmin", "ymin", "xmax", "ymax")]
    for g in range(m.num_row_groups):
        s = [m.row_group(g).column(i).statistics for i in c]
        if not all(s) or s[0].min <= BOX[2] and s[2].max >= BOX[0] and s[1].min <= BOX[3] and s[3].max >= BOX[1]:
            hit.append(g)
    return key, size, n, hit, p, f


def pull(p, f, g):
    m = p.metadata.row_group(g)
    cols = [m.column(i) for i in range(m.num_columns)]
    a = min(c.dictionary_page_offset or c.data_page_offset for c in cols)
    b = max((c.dictionary_page_offset or c.data_page_offset) + c.total_compressed_size for c in cols)
    q = Remote(f.url, f.size)
    q.parts = {**f.parts, a: get(f.url, a, b - 1)}
    t = pq.ParquetFile(q, metadata=p.metadata).read_row_group(g)
    x = lambda k: pc.struct_field(t["bbox"], k)
    return t.filter(pc.and_(pc.and_(pc.less_equal(x("xmin"), BOX[2]), pc.greater_equal(x("xmax"), BOX[0])), pc.and_(pc.less_equal(x("ymin"), BOX[3]), pc.greater_equal(x("ymax"), BOX[1])))), b - a


def fetch():
    SAVE.mkdir(parents=True, exist_ok=True)
    for kind in TYPES:
        out = SAVE / (kind.split("/")[1] + ".parquet")
        if out.exists():
            continue
        jobs = listing(kind)
        with cf.ThreadPoolExecutor(24) as ex:
            found = [r for r in ex.map(groups, jobs)]
            foot = sum(r[2] for r in found)
            tasks = [(p, f, g) for _, _, _, hit, p, f in found for g in hit]
            print(kind, len(jobs), "files, footers", foot // 10**6, "MB,", len(tasks), "row groups to read", flush=True)
            parts = list(ex.map(lambda a: pull(*a), tasks[:]))
        t = pa.concat_tables([p for p, _ in parts], promote_options="permissive")
        pq.write_table(t, out, compression="zstd")
        print("  ", t.num_rows, "rows,", sum(n for _, n in parts) // 10**6, "MB read,", out.stat().st_size // 10**6, "MB kept", flush=True)


# --- from Overture to the element format of build.py ---
BUILDING = dict(residential="yes", education="school", religious="religious", medical="hospital", commercial="commercial", industrial="industrial", transportation="transportation", civic="civic", outbuilding="shed", service="service", entertainment="public", agricultural="farm", military="public")
# What a place is, in the words of OpenStreetMap. Everything else (agents, tutors, lawyers, sellers without a shop) may be a private person and is left out.
PLACE = {"shop": "shopping fashion_and_apparel_store hardware_home_and_garden_store electronics_store food_and_beverage_store specialty_store flowers_and_gifts_store arts_crafts_and_hobby_store personal_care_and_beauty_store warehouse_club_store sporting_goods_store books_music_and_video_store convenience_store toys_and_games_store office_supply_store musical_instrument_and_pro_audio_store animal_and_pet_store second_hand_store vehicle_parts_store auto_dealer",
         "shop=mall": "shopping_mall", "shop=department_store": "department_store", "office": "corporate_or_business_office government_office research_institute b2b_science_and_technology_service telecommunications_service embassy courthouse media_service",
         "amenity=restaurant": "restaurant casual_eatery fast_food_restaurant food_service food_and_drink", "amenity=cafe": "cafe coffee_shop smoothie_juice_bar non_alcoholic_beverage_venue", "amenity=bar": "bar lounge dance_club", "amenity=bank": "bank_or_credit_union", "amenity=pharmacy": "pharmacy_and_drug_store",
         "amenity=fuel": "gas_station", "amenity=cinema": "movie_theater", "amenity=theatre": "theatre_venue performing_arts_venue music_venue", "amenity=hospital": "hospital emergency_or_urgent_care_facility surgery", "amenity=clinic": "outpatient_care_facility diagnostics_imaging_or_lab_service specialized_medical_facility primary_care_or_general_clinic",
         "amenity=school": "high_school elementary_school preschool campus_building place_of_learning", "amenity=college": "college_university", "amenity=library": "library", "amenity=police": "police_station", "amenity=fire_station": "fire_station", "amenity=townhall": "community_center",
         "amenity=place_of_worship": "hindu_place_of_worship christian_place_of_worship muslim_place_of_worship buddhist_place_of_worship place_of_worship", "tourism=hotel": "hotel lodging resort bed_and_breakfast", "tourism=attraction": "monument museum historic_site stadium_arena amusement_park beach art_gallery cultural_center",
         "leisure=park": "park playground", "leisure=sports_centre": "sport_or_fitness_facility swimming_pool", "building=apartments": "condominium apartment"}
PLACE = {c: k for k, v in PLACE.items() for c in v.split()}


def named(r, tags):
    n = r.get("names") or {}
    if n.get("primary"):
        tags["name"] = n["primary"]
        en = dict(n.get("common") or ()).get("en")
        if en:
            tags["name:en"] = en
        also = [v for w in n.get("rules") or () if w["variant"] in ("alternate", "official", "short") and w["value"] for v in w["value"].split(";") if re.search(r"[A-Za-z]{2}", v)]
        if also:
            tags["also"] = list(dict.fromkeys(v.strip() for v in also))[:4]
    return tags


def num(*k):
    return int(hashlib.md5(repr(k).encode()).hexdigest()[:13], 16)


def ll(coords):
    return [dict(lon=round(c[0], 7), lat=round(c[1], 7)) for c in coords]


def area(i, g, tags):
    """One element for a polygon; with holes or several parts it becomes a relation."""
    ps = [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon"]
    if len(ps) == 1 and not ps[0].interiors:
        return dict(type="way", id=i, tags=tags, geometry=ll(ps[0].exterior.coords), nodes=[i] + list(range(1, len(ps[0].exterior.coords) - 1)) + [i])
    return dict(type="relation", id=i, tags=tags, members=[dict(type="way", ref=0, role=role, geometry=ll(q.coords)) for p in ps for role, qs in (("outer", [p.exterior]), ("inner", p.interiors)) for q in qs])


def rows(kind, box, inside=None):
    t = pq.read_table(SAVE / f"{kind}.parquet")
    x = lambda k: pc.struct_field(t["bbox"], k)
    t = t.filter(pc.and_(pc.and_(pc.less_equal(x("xmin"), box[2]), pc.greater_equal(x("xmax"), box[0])), pc.and_(pc.less_equal(x("ymin"), box[3]), pc.greater_equal(x("ymax"), box[1]))))
    geo = shapely.from_wkb(np.array(t["geometry"].to_pylist(), dtype=object)) if t.num_rows else []
    if inside is not None and len(geo):
        ok = shapely.intersects(inside, geo)
        t, geo = t.filter(pa.array(ok)), geo[ok]
    return zip(t.drop_columns(["geometry", "bbox"]).to_pylist(), geo)


def way_parts(r, g):
    """A road or track, cut where a bridge, a tunnel or a level begins. Connectors become shared nodes."""
    pts = list(g.coords)
    leng = [0.0]
    for a, b in zip(pts, pts[1:]):
        leng.append(leng[-1] + math.hypot((b[0] - a[0]) * .944, b[1] - a[1]))
    L = leng[-1] or 1
    at_ = {s / L: (p, None) for s, p in zip(leng, pts)}
    rules = [(w["between"] or [0, 1], f, None) for w in (r.get("road_flags") or []) + (r.get("rail_flags") or []) for f in w["values"]] + [(w["between"] or [0, 1], "level", w["value"]) for w in r.get("level_rules") or []]
    marks = [(c["at"], num("c", c["connector_id"])) for c in r.get("connectors") or []] + [(b, None) for w, _, _ in rules for b in w if 0 < b < 1]
    for a, node in marks:
        k = min(at_, key=lambda q: abs(q - a))
        if abs(k - a) * L > 4e-6:  # half a metre
            i = max(j for j in range(len(leng)) if leng[j] / L <= a or j == 0)
            i = min(i, len(pts) - 2)
            f = (a * L - leng[i]) / ((leng[i + 1] - leng[i]) or 1)
            at_[a] = ((pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f), node)
        elif node:
            at_[k] = (at_[k][0], node)
    order = sorted(at_)
    ids = [at_[k][1] or num(r["id"], j) for j, k in enumerate(order)]
    cuts = sorted({0, len(order) - 1, *(min(range(len(order)), key=lambda j: abs(order[j] - b)) for w, _, _ in rules for b in w)})
    for n, (a, b) in enumerate(zip(cuts, cuts[1:])):
        m = (order[a] + order[b]) / 2
        on = {f: v for w, f, v in rules if w[0] <= m <= w[1]}
        yield n, [at_[k][0] for k in order[a:b + 1]], ids[a:b + 1], on


def convert():
    from regions import at, back, region
    here = shapely.transform(region().buffer(400, quad_segs=2), lambda q: np.stack(back(q[:, 0], q[:, 1]), 1))
    shapely.prepare(here)
    box = here.bounds
    out = ROOT / ".cache" / "osm" / "raw" / "overture"
    out.mkdir(parents=True, exist_ok=True)
    bld, ways, areas, points, shapes = [], [], [], [], []
    newer = bbbike.read()
    floors, known, drawn = bbbike.floors(newer), set(), []

    parts = {}
    for r, g in rows("building_part", box, here):
        if r.get("height"):
            parts.setdefault(r.get("building_id"), []).append(r["height"])
    for r, g in rows("building", box, here):
        src = r["sources"][0]
        t = named(r, {"building": r["class"] or BUILDING.get(r["subtype"], "yes")})
        if t["building"] == "religious":
            t.update({"building": "yes", "amenity": "place_of_worship"})
        h = max([r["height"] or 0, *parts.get(r["id"], ())])
        if h:
            t["height"] = str(round(h, 1))
        if r["num_floors"]:
            t["building:levels"] = str(r["num_floors"])
        record = (src["record_id"] or "").split("@")[0]
        for k, v in floors.get(record, {}).items():
            t.setdefault(k, v)
        if r["is_underground"]:
            t["location"] = "underground"
        if r["roof_material"] == "roof_tiles" or r["roof_material"] == "metal":
            t["roofm"] = r["roof_material"]
        if r["roof_color"]:
            t["roofc"] = r["roof_color"]
        if src["dataset"] != "OpenStreetMap":
            t["src"] = "open"  # a footprint seen by a machine: it gives way to roads, water and rails
        else:
            known.add(record)
            drawn.append(g)
        bld.append(area(num(r["id"]), g, t))
        shapes.append(g)
    n = 0
    for g, t in bbbike.houses(newer, np.array(drawn, dtype=object), here, known):  # drawn by people since the last release
        bld.append(area(num("bb", g.wkb), g, t))
        shapes.append(g)
        n += 1
    print("houses of the newer map", n, flush=True)
    if (openb.SAVE / "footprints.parquet").exists():
        for g, c in openb.missing(np.array(shapes, dtype=object), here):
            bld.append(area(num("ob", g.wkb), g, {"building": "yes", "src": "seen"}))
            shapes.append(g)
        for g, c in openb.unseen(np.array(shapes, dtype=object), here):
            bld.append(area(num("pic", g.wkb), g, {"building": "yes", "src": "seen"}))
            shapes.append(g)
        for e, (h, mid, p) in zip(bld, openb.measure(np.array(shapes, dtype=object)).tolist()):
            e["tags"]["up"] = [round(h, 1), round(mid, 1), round(p, 2)]

    for r, g in rows("segment", box, here):
        if r["subtype"] == "water" or g.geom_type != "LineString":
            continue
        c, sub = r["class"], r["subclass"]
        for n, pts, ids, on in way_parts(r, g):
            if "is_abandoned" in on or "is_disused" in on:
                continue
            t = named(r, {})
            if "is_bridge" in on:
                t["bridge"] = "yes"
            if "is_tunnel" in on:
                t["tunnel"] = "yes"
            if on.get("level"):
                t["layer"] = str(on["level"])
            if r["subtype"] == "rail":
                t["railway"] = "construction" if "is_under_construction" in on else {"standard_gauge": "rail", "unknown": "rail"}.get(c, c)
                if "is_freight" in on:
                    t["usage"] = "freight"
            else:
                if "is_under_construction" in on or r["sources"][0]["dataset"] != "OpenStreetMap" and c == "unknown":
                    continue
                t["highway"] = "service" if c == "unknown" else c + "_link" if (sub == "link" or "is_link" in on) and c in ("motorway", "trunk", "primary", "secondary", "tertiary") else c
                for a in r["access_restrictions"] or ():
                    w = a["when"] or {}
                    if a["access_type"] == "denied" and w.get("heading") and not w.get("mode") and not w.get("vehicle") and not w.get("using") and not w.get("during"):
                        t["oneway"] = "yes"
                        if w["heading"] == "forward":
                            pts, ids = pts[::-1], ids[::-1]
            ways.append(dict(type="way", id=num(r["id"], n), tags=t, geometry=ll(pts), nodes=ids))

    KEEP = ("natural", "landuse", "leisure", "amenity", "aeroway", "waterway", "residential", "railway", "highway", "barrier", "construction", "addr:postcode", "public_transport")
    for kind in ("water", "land", "land_use", "infrastructure"):
        for r, g in rows(kind, box, here):
            tags = dict(r["source_tags"] or ())
            t = named(r, {k: tags[k] for k in KEEP if k in tags})
            if r["subtype"] == "ocean":
                t = dict(natural="water", name="sea")
            elif r["class"] == "salt_pond":
                t["landuse"] = "salt_pond"
            elif r["class"] == "religious" and "Polygon" in g.geom_type:
                t["landuse"] = "religious"
            elif r["subtype"] in ("physical", "reef") and kind != "land" or r["subtype"] == "land":
                continue
            if r["level"] and r["level"] < 0 and kind != "infrastructure":
                continue
            i = num(r["id"])
            if g.geom_type == "Point":
                if t:
                    points.append(dict(type="node", id=i, tags=t, lon=g.x, lat=g.y))
            elif "Polygon" in g.geom_type:
                e = area(i, g, t)
                (ways if e["type"] == "way" else areas).append(e)
            elif g.geom_type == "LineString":
                if t.get("tunnel") or r["class"] == "bridge" or t.get("highway"):
                    continue
                ways.append(dict(type="way", id=i, tags=t, geometry=ll(g.coords), nodes=[num(i, j) for j in range(len(g.coords))]))

    import places
    div = list(rows("division", box))
    P = places.load()
    folk, more, why, said = places.folk(P, [(r["names"]["primary"], *at(g.x, g.y)) for r, g in div if r["subtype"] != "county"], PLACE)
    print("places:", dict(why), "| houses known only from addresses", said, "| neighbourhoods", len(folk["areas"]), "| roads with other names", len(folk["roads"]), flush=True)
    for i, t, x, z in more:
        lon, lat = back(x, z)
        points.append(dict(type="node", id=num(i), tags=t, lon=float(lon), lat=float(lat)))
    taken = [(t.get("name:en") or t["name"], e.get("lon") or e["geometry"][0]["lon"], e.get("lat") or e["geometry"][0]["lat"]) for e in (*points, *ways, *(b for b in bld if b["type"] == "way")) if (t := e["tags"]).get("name") and "highway" not in t]
    taken += [(e["tags"].get("name:en") or e["tags"]["name"], e["members"][0]["geometry"][0]["lon"], e["members"][0]["geometry"][0]["lat"]) for e in (*areas, *(b for b in bld if b["type"] != "way")) if e["tags"].get("name")]
    new, why = bbbike.points(newer, taken, here)
    print("places of the newer map:", dict(why), dict(collections.Counter(next(f"{k}={v}" for k, v in t.items()) for _, t, _, _ in new).most_common(40)), flush=True)
    points += [dict(type="node", id=num("bb", i), tags=t, lon=lon, lat=lat) for i, t, lon, lat in new]
    n = len(more)
    (out.parent.parent / "folk.json").write_text(json.dumps(folk, ensure_ascii=False), encoding="utf8")

    for f in out.glob("*.json"):
        f.unlink()
    for k, v in dict(buildings=bld, ways=ways, areas=areas, points=points).items():
        v.sort(key=lambda e: e["id"], reverse=True)
        print(k, len(v), flush=True)
        for i in range(math.ceil(len(v) / 100000)):  # in parts, each forgotten once it is written: the houses of the whole region fill the memory
            (out / f"{k}-{i}.json").write_text(json.dumps(dict(elements=v[:-100001:-1]), ensure_ascii=False), encoding="utf8")
            del v[-100000:]
    div = [dict(name=(dict(r["names"]["common"] or ()).get("en") or r["names"]["primary"]), kind=r["subtype"], cls=r["class"], id=r["id"], lon=g.x, lat=g.y, also=places.other_names(r["names"])) for r, g in div]
    shape = {r["division_id"]: shapely.simplify(g, .00005).wkt for r, g in rows("division_area", box) if r["subtype"] in ("neighborhood", "macrohood", "microhood", "locality")}
    (out.parent.parent / "divisions.json").write_text(json.dumps([dict(d, **({"wkt": shape[d["id"]]} if d["id"] in shape else {})) for d in div], ensure_ascii=False), encoding="utf8")
    print("places", n, "divisions", len(div), "with outline", len(shape))


if __name__ == "__main__":
    dict(fetch=fetch, convert=convert)[sys.argv[1] if len(sys.argv) > 1 else "fetch"]()
