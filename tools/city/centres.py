"""Which shopping centres, small malls and big stores of the map are real, at their real place, and which shops are known to be in them.

  node tools/city/centres.mjs > cand.json
  OVERTURE=<folder of overture.py, with Bombay.osm.pbf> python tools/city/centres.py cand.json [report]     -> web/src/scene/centredata.ts      (needs pyarrow, osmium, shapely)

The board of a house comes from one entry of the map, and such an entry can be old, twice there, or pinned on the house next door. So each one needs a second source:
the addresses of shops that name it ("Shop 12, Hilton Arcade, Vasai East"), other addresses that name it as a landmark ("opp. Moksh Plaza"), or OpenStreetMap, which is drawn by other people.
Where the same name stands on several houses close together, the one with the best evidence stays. The shops whose address names the centre are the real ones, with their floor if they write it.
"""
import collections
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent), str(ROOT / "server")]
import places as P  # noqa: E402
from regions import at, back  # noqa: E402
from trades import trade  # noqa: E402
from unscriptia.api.guards import bad  # noqa: E402

OUT = ROOT / "web" / "src" / "scene" / "centredata.ts"
GENERIC = re.compile(r"\b(shopping|shoppers?|cent(re|er)|complex|mall|the|annexe?|building|bldg|premises|mumbai|navi|thane|andheri|malad|vashi|kurla|east|west|new|shree|shri|sri|e|w|a|b)\b")
BY = re.compile(r"\b(opp(osite)?|oppo|near(by)?|nr|behind|bhnd|beside|besides?|above|next( to)?|adj(acent)?( to)?|in front of|front of|close to|off|before|after|landmark|between|back ?side( of)?|beh|b h)\W*(the )?$")
FLOORS = [(0, r"\b(ground|gr\.?|grd|gf|g f|lower ground|lg|ug|upper ground)( ?floor| fl(r|oor)?|\b)|\bshop ?(no|number|n)?\W{0,3}g\W?\d"), (1, r"\b(1st|first|i st) ?(floor|flr|fl)|\bff\b"), (2, r"\b(2nd|second) ?(floor|flr|fl)"), (3, r"\b(3rd|third) ?(floor|flr|fl)"), (4, r"\b([4-9]|1\d)th ?(floor|flr|fl)")]
FLOORS = [(k, re.compile(rx)) for k, rx in FLOORS]
OPEN = [("Phoenix Marketcity", -22960, -5060), ("Seawoods Grand Central Mall", -16674, -20178), ("Seawood Grand Central Mall", -16674, -20178), ("Sky City Mall", -39027, -3915), ("Infinity Mall", -34760, -747)]


def key(name):
    """What makes the name its own: "Hilton Arcade Shopping Centre" is hilton arcade."""
    k = " ".join(GENERIC.sub(" ", P.plain(name)).split())
    return re.sub(r"\bbazar\b", "bazaar", re.sub(r"\bd mart\b", "dmart", k))


def floor(a):
    for k, rx in FLOORS:
        if rx.search(a):
            return k
    m = re.search(r"\b(?:shop|office|unit|gala|no)\W{0,3}(?:no|number|n)?\W{0,3}[a-z]?\W?([1-9])\d\d\b", a)
    return int(m[1]) if m and int(m[1]) < 5 else None


def osm(folder):
    import osmium
    out = []
    for o in osmium.FileProcessor(str(folder / "Bombay.osm.pbf")).with_locations().with_filter(osmium.filter.KeyFilter("name")):
        try:
            p = (o.location.lon, o.location.lat) if o.is_node() else (o.nodes[0].location.lon, o.nodes[0].location.lat) if o.is_way() else None
        except Exception:
            p = None
        if p and not o.tags.get("highway"):
            x, z = at(*p)
            out.append((x, z, o.tags["name"], o.tags.get("building:levels"), o.is_way()))
    return out


def label(n):
    """The name of a shop as it would stand on a board."""
    n = P.core(n)
    n = P.nice(n) if n.isupper() or n.islower() else n
    n = re.sub(r"\s+(pvt\.?|private|ltd\.?|limited|llp|co\.?|mumbai|india)\b.*$", "", n, flags=re.I).strip(" .-&")
    return n if 3 <= len(n) <= 26 and re.search(r"[A-Za-z]{3}", n) and re.fullmatch(r"[A-Za-z0-9 .,'&’+-]+", n) else ""


def main():
    import pyarrow.parquet as pq
    from shapely.geometry import Point, Polygon
    cand, folder, report = json.loads(Path(sys.argv[1]).read_text()), Path(os.environ["OVERTURE"]), len(sys.argv) > 2
    words = collections.defaultdict(set)
    for i, c in enumerate(cand):
        c["tile"], c["key"] = c["key"], key(c["name"])
        c["tenants"], c["marks"], c["osm"], c["spots"] = [], 0, [], []
        w = [t for t in c["key"].split() if len(t) > 2]
        words[max(w, key=len) if w else c["key"]].add(i)
    rows = pq.read_table(folder / "place.parquet", columns=["names", "addresses", "basic_category", "confidence", "operating_status", "bbox"]).to_pylist()
    # A name of one word says too little: "Thakur Mall" is meant only where the mall is named too, not in every address of Thakur Village.
    spaced = {i: re.compile(r"\b" + r"\W*".join(re.escape(t) for t in c["key"].split()) + (r"s?\b" if len(c["key"].split()) > 1 else r"s? ?(shopping|shoppers|mall|cent(re|er)|complex|market|arcade|galleria)")) for i, c in enumerate(cand) if c["key"]}
    for r in rows:
        ad = r["addresses"] or []
        name = P.english(r)
        a = P.plain(((ad[0] or {}).get("freeform") or "") if ad else "")
        a, nm = re.sub(r"\bd mart\b", "dmart", a), re.sub(r"\bd mart\b", "dmart", P.plain(name))
        hits = {i for t in set((a + " " + nm).split()) for i in words.get(t, ())}
        if not hits or r["operating_status"] == P.GONE:
            continue
        x, z = at(r["bbox"]["xmin"], r["bbox"]["ymin"])
        best = None
        for i in hits:
            c = cand[i]
            if i not in spaced:
                continue
            m = spaced[i].search(a)
            d = math.hypot(c["x"] - x, c["z"] - z)
            if m and (d < 1200 and (best is None or d < best[0])):
                best = (d, i, m, "a")
            elif not m and spaced[i].search(nm) and d < 60 and len(nm) > len(c["key"]) + 24 and (best is None or d < best[0]):
                best = (d, i, None, "n")
        if not best:
            continue
        d, i, m, how = best
        c = cand[i]
        if how == "a" and BY.search(a[:m.start()].strip()):
            c["marks"] += d < 450
            continue
        if key(name) == c["key"]:
            c["spots"].append((x, z))  # the place itself
            continue
        c["tenants"].append((name, floor(a), r["basic_category"] or "", r["confidence"] or 0, d))
        c["spots"].append((x, z))
    for x, z, n, levels, way in osm(folder):
        k = key(n)
        for t in set(k.split()):
            for i in words.get(t, ()):
                c = cand[i]
                if k and k == c["key"] and math.hypot(c["x"] - x, c["z"] - z) < 130 + math.sqrt(c["area"]) * .7:
                    c["osm"].append((round(math.hypot(c["x"] - x, c["z"] - z)), levels, way))
    from malls import CITY
    stand = [(key(n), x, z) for _, n, x, z in CITY] + [(key(n), x, z) for n, x, z in OPEN]
    # Where people of the city work or are nursed stands an office or a hospital already.
    busy = [(q["place"]["x"], q["place"]["z"]) for q in json.loads((ROOT / "server" / "unscriptia" / "world" / "doors.json").read_text())["places"].values() if q["place"]["trade"] in "HO"]
    why = collections.Counter()
    for c in cand:
        near = sum(d < 220 for *_, d in c["tenants"])
        c["proof"] = 3 * bool(c["osm"]) + min(4, near) + min(2, (len(c["tenants"]) - near) * .5) + min(3, c["marks"] * .5)
        no = ""
        if any((k == c["key"] or k and k in c["key"].split() + [c["key"]] or k.split()[0] in c["key"].split()) and math.hypot(x - c["x"], z - c["z"]) < 650 for k, x, z in stand if k) or any(math.hypot(x - c["x"], z - c["z"]) < 90 for _, x, z in stand):
            no = "is one of the malls that are open already"
        elif any(math.hypot(x - c["x"], z - c["z"]) < 200 and Polygon(list(zip(c["ring"][::2], c["ring"][1::2]))).distance(Point(x, z)) < 2 for x, z in busy):
            no = "people of the city work there"
        elif c["kind"] == "mall" and not c["osm"] and c["key"] not in ("", "city", "metro", "galleria") and any(k == c["key"] for k, *_ in stand):
            no = "is a mall that stands elsewhere"
        elif c["kind"] in "gefsw":
            if c["area"] < (220 if c["kind"] != "w" else 1500):
                no = "too small for such a store"
            elif not c["osm"] and not c["marks"] and not c["tenants"] and len(c["spots"]) < 1:
                no = "no second source"
        elif c["proof"] < 1.5:
            no = "no second source"
        elif c["kind"] == "mall" and c["area"] < 420 and not c["osm"]:
            no = "too small a house for a mall"
        c["no"] = no
    for c in sorted(cand, key=lambda c: (-c["proof"], -c["area"])):  # the same name twice: the better one stays
        if c["no"]:
            continue
        for o in cand:
            if o is not c and not o["no"] and o["key"] == c["key"] and math.hypot(o["x"] - c["x"], o["z"] - c["z"]) < 700 and (o["proof"], o["area"]) <= (c["proof"], c["area"]):
                o["no"] = "the same place stands on a better house"
    # one house has one centre
    house = {}
    for c in sorted(cand, key=lambda c: (-c["proof"], -c["area"])):
        if not c["no"]:
            k = (round(c["ring"][0]), round(c["ring"][1]), len(c["ring"]))
            if k in house:
                c["no"] = "another one in the same house"
            house[k] = 1
    out, known, floors = collections.defaultdict(list), 0, 0
    for c in cand:
        why[c["no"] or "stays"] += 1
        if c["no"]:
            continue
        beside, said, L = {P.fold(n) for n in c["beside"]}, set(), []
        for name, f, cat, sure, d in sorted(c["tenants"], key=lambda t: (t[1] is None, t[1] or 0, -t[3])):
            n = label(name)
            k = trade(n, cat) if n else ""
            if not n or not k or k in ".zvyi" or sure < .4 or P.PERSON.search(n) or P.JUNK.search(n) or P.LOUD.search(n) or bad(n) or P.fold(n) in said or P.fold(n) in beside or (f or 0) > 3 or key(n) == c["key"]:
                continue
            said.add(P.fold(n))
            L.append(("x" if f is None else str(f)) + k + n)
        most = max([f for _, f, *_ in c["tenants"] if f is not None and f < 5] + [-1])
        lv = max([int(v) for _, v, _ in c["osm"] if v and v.isdigit()] + [0])
        shops = max((int(t[0]) for t in L if t[0] != "x" and t[1] in "fjheukqrcgsowmbt"), default=-1) + 1
        c["floors"] = min(4, shops) if shops > 1 else 0
        floors += c["floors"] > 0
        known += len(L[:26])
        row = [c["name"], round(c["x"], 1), round(c["z"], 1), c["floors"], "|".join(L[:26])]
        while len(row) > 3 and not row[-1]:
            row.pop()
        out[c["tile"]].append(row)
        c["shops"], c["lv"], c["most"] = L, lv, most
    OUT.write_text("import type { Centre } from './civics'\n// Made by tools/city/centres.py: the shopping centres, small malls and big stores that a second source confirms, and the shops whose address names them. Names and addresses: Overture Maps Foundation (CDLA-Permissive-2.0, Apache-2.0) and OpenStreetMap.\nexport const CENTRES: Record<string, Centre[]> = " + json.dumps({k: v for k, v in out.items() if v}, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(OUT.stat().st_size, dict(why), "known shops", known, "centres with floors", floors)
    print(collections.Counter(c["kind"] for c in cand if not c["no"]), "with OpenStreetMap", sum(bool(c["osm"]) for c in cand if not c["no"]), "with three shops or more", sum(len(c.get("shops", ())) > 2 for c in cand))
    if report:
        for c in sorted(cand, key=lambda c: c["no"]):
            print(c["no"] or "STAYS", "|", c["name"], c["kind"], c["area"], "m2 at", [round(v, 4) for v in back(c["x"], c["z"])[::-1]], "near", sum(d < 220 for *_, d in c["tenants"]), "| proof", round(c["proof"], 1), "osm", c["osm"][:2], "shops", len(c["tenants"]), "marks", c["marks"], "|", "; ".join(c.get("shops", [])[:6]))


if __name__ == "__main__":
    main()
