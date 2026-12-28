"""Which factories and workshops of the map are real, at their real place, and what they make.

  node tools/city/crafts.mjs > cand.json
  OVERTURE=<folder of overture.py, with Bombay.osm.pbf> python tools/city/crafts.py cand.json [report]     -> web/src/scene/craftdata.ts      (needs pyarrow, osmium, shapely)

The board of a house comes from one entry of the map, and such an entry can be old or pinned on the house next door. So each factory needs a second source:
OpenStreetMap has the same name there, or two sources of Overture that do not copy each other have it, or the entry names a maker of something and OpenStreetMap shows an industrial building or industrial ground there.
What it makes follows from its name (web/src/scene/works.ts); where the name says nothing more than "industries", from the kind that the entry gives.
"""
import collections
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent), str(ROOT / "server")]
import keep  # noqa: E402
import places as P  # noqa: E402
from regions import at, back  # noqa: E402
from unscriptia.api.guards import bad  # noqa: E402

OUT = ROOT / "web" / "src" / "scene" / "craftdata.ts"
GENERIC = re.compile(r"\b(pvt|private|ltd|limited|llp|co|company|corp|corporation|inc|india|mumbai|navi|thane|the|and|m s|ms|unit|no|\d+|factory|works?|office|new|shree|shri|sri|industries|industry)\b")
MAKER = re.compile(r"manufactur|plant$|industrial_company|commercial_industrial|fabricat|foundry|machine_shop|_mill$|printing|metal|plastics|food_process|tool")
KIND = [("d", r"pharma|medical"), ("h", r"chemical"), ("p", r"plastic|rubber"), ("g", r"apparel|clothing"), ("t", r"textile"), ("o", r"printing"), ("k", r"packag|paper"), ("w", r"furniture|wood"), ("e", r"electric|appliance|lighting"), ("b", r"food|beverage"), ("f", r"steel|fabricat|metal"), ("m", r"machine|equipment|auto|tool|engineer")]
SELLER = re.compile(r"store|shop|doctor|clinic|hospital|event|school|college|restaurant|real_estate|bank|travel|repair|shipping|testing|consult|advertis|software|office$|association")
GROUND = re.compile(r"\bindustrial\b|\bindl?\b|\bmidc\b|\bgala\b|\budyog\b|\bttc\b|\bcompound\b|\bestate\b")
MOST = 650


def key(name):
    k = " ".join(GENERIC.sub(" ", P.plain(name)).split())
    return k if len(k) > 3 else P.plain(name)


def osm(folder):
    """Every name of OpenStreetMap that is not a road, and the grounds that it calls industrial."""
    import osmium
    from shapely.geometry import Polygon
    names, grounds = [], []
    for o in osmium.FileProcessor(str(folder / "Bombay.osm.pbf")).with_areas().with_filter(osmium.filter.KeyFilter("name", "landuse")):
        if o.is_area():
            if o.tags.get("landuse") == "industrial" or o.tags.get("man_made") == "works":
                for ring in o.outer_rings():
                    pts = [at(n.lon, n.lat) for n in ring]
                    if len(pts) > 3:
                        grounds.append(Polygon(pts).buffer(0))
            continue
        if not o.tags.get("name") or o.tags.get("highway") or o.is_relation():
            continue
        try:
            p = (o.location.lon, o.location.lat) if o.is_node() else (o.nodes[0].location.lon, o.nodes[0].location.lat)
            names.append((*at(*p), key(o.tags["name"]), o.tags["name"]))
        except Exception:
            continue
    return names, grounds


def said(names, what="works"):
    """What the browser reads in each of these names."""
    with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf8") as f:
        json.dump(sorted({n for n in names if n.isascii()}), f)
        f.flush()
        return json.loads(subprocess.run(["node", str(Path(__file__).with_name("crafts.mjs")), "names", f.name], capture_output=True, text=True, check=True, env={**os.environ, "LIST": what}).stdout)


def label(n):
    """The name as it would stand on a board."""
    n = re.sub(r"\s*[(|,:@].*$|\s+-\s.*$", "", P.core(n)).strip()
    n = P.nice(n) if n.isupper() or n.islower() else n
    n = re.sub(r"[\s.,&-]*\b(pvt|private|ltd|limited|llp|p)\b\.?\s*(ltd|limited)?\.?\s*$", "", n, flags=re.I).strip(" .-&,")
    return n if 4 <= len(n) <= 34 and re.search(r"[A-Za-z]{3}", n) and re.fullmatch(r"[A-Za-z0-9 .,'&’+/-]+", n) else ""


tiles = {}


def tile(i, j):
    if (i, j) not in tiles:
        server = json.loads(keep.SERVER.read_text(encoding="utf8")) if "v" not in tiles else None
        tiles.setdefault("v", server and server["city"]["v"])
        f = keep.CITY / tiles["v"] / f"{i}_{j}.bin"
        tiles[i, j] = keep.read_tile(f) if f.exists() else None
    return tiles[i, j]


def stand(q, grounds, homes=False):
    """The house of a place that the map shows without a board: the one it lies in, or a shed close by; and the wall that looks to the road. homes: a house with homes will do as well, where the place lies in it."""
    from shapely.geometry import LineString, Point, Polygon
    x, z, S = q["x"], q["z"], keep.TILE
    keyed = [(f"{i}_{j}", T) for i in range(math.floor((x - 60) / S), math.floor((x + 60) / S) + 1) for j in range(math.floor((z - 60) / S), math.floor((z + 60) / S) + 1) if (T := tile(i, j))]
    around, p, houses = [T for _, T in keyed], Point(x, z), []
    for name, T in keyed:
        for k, h, r in T["b"]:
            xs, zs = [c[0] for c in r[0]], [c[1] for c in r[0]]
            if min(xs) - 45 < x < max(xs) + 45 and min(zs) - 45 < z < max(zs) + 45:
                houses.append((Polygon(r[0]).buffer(0), k, h, r[0], name))
    best = None
    for g, k, h, r, name in houses:
        d, land = g.distance(p), len(grounds.query(g.centroid.buffer(6), "intersects")) > 0
        if g.is_empty or g.area < 75 or (d > (0 if k in (0, 1, 2) else 5) if homes else d > (0 if k in (1, 2) else 18 if k == 4 or land else 4) or k in (0, 1, 2) and not land):
            continue
        s = d + (0 if k == 4 else 3)
        if best is None or s < best[0]:
            best = (s, g, k, h, r, name)
    if not best:
        return None
    _, g, k, h, r, name = best
    boards = [b for T in around for b in T["s"] if g.distance(Point(b[0], b[2])) < 1]
    if not homes and any(re.search(r"hospital|clinic|school|college|temple|mandir|masjid|church|hotel|bank|police|society|\bchs\b|apartment", b[-1] if isinstance(b[-1], str) else str(b), re.I) for b in boards):
        return None
    roads = [LineString(q_[3]) for T in around for q_ in T["r"] if len(q_[3]) > 1 and not q_[1] & 2]
    front, m = None, len(r)
    turn = 1 if sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(m)) > 0 else -1
    for i in range(m):
        (ax, az), (bx, bz) = r[i], r[(i + 1) % m]
        L = math.hypot(bx - ax, bz - az)
        if L < 3.4:
            continue
        nx, nz = (bz - az) / L * turn, -(bx - ax) / L * turn
        cx, cz = (ax + bx) / 2, (az + bz) / 2
        out = Point(cx + nx * 1.6, cz + nz * 1.6)
        if any(o.distance(out) < .9 for o, *_ in houses):
            continue
        s = min((l.distance(out) for l in roads), default=60) - min(L, 14) * .5
        if front is None or s < front[0]:
            front = (s, cx + nx * .06, cz + nz * .06, math.atan2(nx, nz), L)
    if not front:
        return None
    _, fx, fz, face, L = front
    return dict(q, key=name, x=round(fx, 2), z=round(fz, 2), kind=4, area=round(g.area), h=h, sort=k, ring=[c for v in r for c in v], beside=[str(b[-1]) for b in boards], board=[round(min(max(2.8, h - .7), 4.2), 2), round(face, 3), round(min(7, L * .7), 1)])


def main():
    import pyarrow.parquet as pq
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    cand, folder, report = json.loads(Path(sys.argv[1]).read_text()), Path(os.environ["OVERTURE"]), len(sys.argv) > 2
    names, grounds = osm(folder)
    tree = STRtree(grounds)
    rows = []
    for r in pq.read_table(folder / "place.parquet", columns=["names", "addresses", "taxonomy", "confidence", "operating_status", "bbox", "sources"]).to_pylist():
        n = P.english(r) or ""
        if n and r["operating_status"] != P.GONE and (r["confidence"] or 0) > .35:
            rows.append((n, *at(r["bbox"]["xmin"], r["bbox"]["ymin"]), (r["taxonomy"] or {}).get("primary") or "", P.plain(((r["addresses"] or [{}])[0] or {}).get("freeform") or ""), {s["dataset"] for s in r["sources"] or [] if s["dataset"] != "Overture"}, r["confidence"] or 0))
    letters = said([n for n, *_ in rows] + [n for _, _, _, n in names])
    # the places that no board of the map shows: one for each name and neighbourhood, where OpenStreetMap has it or else its surest entry
    more = {}
    for n, x, z, sure, good in [(n, x, z, 2, True) for x, z, _, n in names if n in letters] + sorted(((n, x, z, s, False) for n, x, z, _, _, _, s in rows if n in letters), key=lambda q: -q[3]):
        spot = more.setdefault(key(n), [])
        if not any(math.hypot(q["x"] - x, q["z"] - z) < 400 for q in spot):
            spot.append(dict(name=label(n), craft=letters[n], x=x, z=z, exact=good))
    shown = collections.defaultdict(list)
    for c in cand:
        shown[key(c["name"])].append(c)
    extra = [q for k, spot in more.items() for q in spot if q["name"] and not any(math.hypot(q["x"] - c["x"], q["z"] - c["z"]) < 250 for c in shown.get(k, ()))]
    cand += [c for c in (stand(q, tree) for q in extra) if c]
    print(len(rows), "places,", len(extra), "makers without a board,", len(cand), "with a house")
    of = collections.defaultdict(list)
    for c in cand:
        c.update(k=key(c["name"]), osm=0, src=set(), made=set(), address=False, sure=0)
        of[c["k"]].append(c)
    for x, z, k, _ in names:
        for c in of.get(k, ()):
            if math.hypot(c["x"] - x, c["z"] - z) < 90 + math.sqrt(c["area"]) * .8:
                c["osm"] += 1
    for n, x, z, t, a, src, sure in rows:
        for c in of.get(key(n), ()):
            if math.hypot(c["x"] - x, c["z"] - z) < 200:
                c["src"] |= src
                c["made"].add(t)
                c["address"] |= bool(GROUND.search(a))
                c["sure"] = max(c["sure"], sure)
    # people of the city live, work or eat in these houses already
    world = ROOT / "server" / "unscriptia" / "world"
    homes = [q.get("place", q) for f in ("doors", "civic") for q in json.loads((world / f"{f}.json").read_text(encoding="utf8"))["places"].values()]
    homes = STRtree([Point(q["x"], q["z"]) for q in homes if "x" in q])
    # and so do shopping centres and big stores (centres.py)
    malls = json.loads(re.search(r"= (\{.*\})\s*$", (ROOT / "web/src/scene/centredata.ts").read_text(encoding="utf8"), re.S)[1])
    malls = STRtree([Point(q[1], q[2]) for v in malls.values() for q in v])
    why = collections.Counter()
    for c in cand:
        p = Point(c["x"], c["z"])
        c["ground"] = len(tree.query(p.buffer(12), "intersects")) > 0
        made = any(MAKER.search(t) for t in c["made"])
        shed = (c["ground"] or c["sort"] == 4) and c["sort"] > 2 and (made or not any(SELLER.search(t) for t in c["made"]))  # the name says that something is made, and OpenStreetMap that it is made here
        if c["craft"] == "r":
            c["craft"] = next((k for t in sorted(c["made"]) for k, rx in KIND if re.search(rx, t)), "r")
        xs, zs = c["ring"][::2], c["ring"][1::2]
        c["proof"] = 3 * bool(c["osm"]) + 2 * (len(c["src"]) > 1) + 1.5 * (made and c["ground"]) + shed + .5 * c["address"] + .4 * (c["sort"] == 4) + .3 * c["ground"]
        c["no"] = ("no second source" if not (c["osm"] or len(c["src"]) > 1 or shed) else
                   "homes stand there" if c["sort"] in (1, 2) and not c["ground"] else
                   "a public house" if c["sort"] == 5 and not c["ground"] else
                   "something else of the city is there" if any(re.search(r"hospital|nursing|theatre|cinema|banquet|police|court\b|post office|temple|mandir|masjid|church|school|college", b, re.I) for b in c["beside"]) else
                   "a shopping centre is there" if len(malls.query(Polygon(list(zip(xs, zs))).buffer(1), "intersects")) else
                   "neither shed nor industrial ground" if not (c["ground"] or c["sort"] in (3, 4) or c["address"] or c["osm"]) else
                   "too small" if c["area"] < 75 or c["h"] < 3 else
                   "too high" if c["h"] > 34 else
                   "too large" if max(max(xs) - min(xs), max(zs) - min(zs)) > 168 else
                   "people of the city are there" if len(homes.query(p.buffer(4), "intersects")) else
                   "a word that does not belong there" if bad(c["name"]) or P.PERSON.search(c["name"]) and len(c["name"].split()) < 3 else "")
    house, same = set(), []
    for c in sorted(cand, key=lambda c: (-c["proof"], -c["area"])):  # one house, one factory; one name, one house
        if c["no"]:
            continue
        h = (c["ring"][0], c["ring"][1], len(c["ring"]))
        if h in house:
            c["no"] = "another one in the same house"
        elif any(o["k"] == c["k"] and math.hypot(o["x"] - c["x"], o["z"] - c["z"]) < 600 for o in same):
            c["no"] = "the same factory stands on a better house"
        elif len(same) >= MOST:
            c["no"] = "enough"
        else:
            house.add(h)
            same.append(c)
    out = collections.defaultdict(list)
    for c in cand:
        why[c["no"] or "stays"] += 1
        if not c["no"]:  # with other names on the house it has a part of it
            shared = len(c["beside"]) > 1
            out[c["key"]].append([c["name"], round(c["x"], 1), round(c["z"], 1), 1 if shared or c["sort"] == 4 else min(3, max(1, round((c["h"] - .5) / 3.6))), c["craft"] + ("+" if shared else ""), *c.get("board", ())])
    OUT.write_text("import type { Centre } from './civics'\n// Made by tools/city/crafts.py: the factories and workshops that a second source confirms, with their floors and the letter of what they make (works.ts; + where others have a part of the house), and for those without a board on the map the board: its height, the way it looks, its width. Names and places: Overture Maps Foundation (CDLA-Permissive-2.0, Apache-2.0) and OpenStreetMap.\nexport const CRAFTS: Record<string, Centre[]> = " + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
    stay = [c for c in cand if not c["no"]]
    print(OUT.stat().st_size, dict(why))
    print(collections.Counter(c["craft"] for c in stay), "OpenStreetMap", sum(bool(c["osm"]) for c in stay), "two sources", sum(len(c["src"]) > 1 for c in stay), "maker on industrial ground", sum(not c["osm"] and len(c["src"]) < 2 for c in stay), "sheds", sum(c["sort"] == 4 for c in stay))
    if report:
        for c in sorted(cand, key=lambda c: (c["no"], c["craft"])):
            print(c["no"] or "STAYS", "|", c["craft"], c["name"], "|", c["area"], "m2", c["h"], "m sort", c["sort"], [round(v, 4) for v in back(c["x"], c["z"])[::-1]], "osm", c["osm"], sorted(c["src"]), sorted(c["made"]), "ground" if c["ground"] else "", "address" if c["address"] else "", len(c["beside"]))


if __name__ == "__main__":
    main()
