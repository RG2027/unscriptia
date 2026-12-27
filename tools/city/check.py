"""How true is the built map? It compares the finished tiles with the raw source, both in degrees, and shares no step with build.py (only the reader of the tile format, keep.read).

  python tools/city/check.py [folder of the tiles] [--json file]      needs numpy, shapely, pyarrow; reads $OVERTURE (default ../overture)

Every sample is drawn with a fixed seed. Where the source itself is wrong or empty, this cannot see it.
"""
import collections
import difflib
import gzip
import json
import math
import os
import re
import sys
import unicodedata
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely.strtree import STRtree

import keep

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
LAT, LON = 19.1, 72.95
R = np.random.default_rng(26)
GOD = re.compile(r"mandir|mandhir|temple|church|masjid|mosque|musjid|derasar|gurud?wara|dargah|chapel|cathedral|shrine|devi\b|mata\b|ganesh|ganpati|vinayak|hanuman|maruti|shiv|vihar|jinalay|jamat ?khana|agiary|math\b|sai baba|sthan|devasthan|basilica|bethel|synagogue|deul|deula|swami|maharaj|mahadev|vitthal|lady|saint|\bst\b", re.I)
MAJOR = ("motorway", "trunk", "primary")


def flat(lon, lat):
    """Metres east and north of the middle of the city, on the ellipsoid. Good to 0.02 % over 60 km, and not the formula that the world uses."""
    a, e2, p = 6378137.0, .00669438, np.radians(np.asarray(lat, float))
    s = np.sin((p + math.radians(LAT)) / 2) ** 2
    return np.radians(np.asarray(lon, float) - LON) * a / np.sqrt(1 - e2 * np.sin(p) ** 2) * np.cos(p), (p - math.radians(LAT)) * a * (1 - e2) / (1 - e2 * s) ** 1.5


def world(x, z):
    """A point of the world in degrees, from the numbers in docs/MAP.md: the zero point and the size of a degree."""
    return 72.85 + (-2494.4 - np.asarray(z, float)) / (111320 * math.cos(math.radians(19.28))), 18.88 + (-1000 - np.asarray(x, float)) / 110690


def raw(kind, cols, where=None):
    t = pq.read_table(SAVE / f"{kind}.parquet", columns=[*cols, "geometry"], filters=where)
    g = shapely.from_wkb(np.array(t["geometry"].to_pylist(), dtype=object))
    return t.drop_columns(["geometry"]).to_pylist(), shapely.transform(g, lambda q: np.stack(flat(q[:, 0], q[:, 1]), 1))


def words(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"\b(shree|shri|sri|shr[ie]e|the|mumbai|andheri|east|west|road|temple|mandir)\b|[^a-z0-9]+", " ", s).split()


def alike(a, b):
    a, b = words(a), words(b)
    if not a or not b:
        return a == b
    return len(set(a) & set(b)) >= min(2, len(a), len(b)) or difflib.SequenceMatcher(None, " ".join(a), " ".join(b)).ratio() > .62


def main():
    args = [a for a, b in zip(sys.argv[1:], sys.argv) if not a.startswith("--") and b != "--json"]
    folder = Path(args[0]) if args else next(p for p in (ROOT / "web/public/city").iterdir() if p.is_dir())
    out = collections.OrderedDict()

    def say(k, good, n, note=""):
        out[k] = [int(good), int(n), note]
        print(f"{k:<74}{good:>9,} of {n:>9,} {100 * good / max(1, n):6.1f} %  {note}", flush=True)
    T = keep.read(folder)
    lines = json.loads(gzip.decompress((folder / "lines.json").read_bytes()))
    turn = lambda p: np.stack(flat(*world(*np.asarray(p, float).T)), 1)
    B = [(k, h, r) for t in T.values() for k, h, r in t["b"]]
    n = np.array([len(b[2][0]) for b in B])
    pts = turn(np.concatenate([b[2][0] for b in B]))
    first = np.concatenate([[0], np.cumsum(n)])
    built = np.array([shapely.Polygon(pts[a:b]) for a, b in zip(first, first[1:])], dtype=object)
    built = np.where(shapely.is_valid(built), built, shapely.buffer(built, 0))
    kind, high = np.array([b[0] for b in B]), np.array([b[1] for b in B])
    bt = STRtree(built)
    land = shapely.union_all([shapely.Polygon(turn([(ix * 500, iz * 500), (ix * 500 + 500, iz * 500), (ix * 500 + 500, iz * 500 + 500), (ix * 500, iz * 500 + 500)])).buffer(.6) for ix, iz in T])
    shapely.prepare(land)
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    st = {a["id"]: turn([(a["x"], a["z"])])[0] for a in server["areas"]}
    near = shapely.union_all([shapely.Point(p).buffer(700) for p in st.values()])
    shapely.prepare(near)
    print(len(T), "tiles,", sum(f.stat().st_size for f in folder.glob("*_*.bin")) // 1024, "kB,", len(B), "buildings,", int(n.sum()), "corners")

    # --- names ---
    signs = [s for t in T.values() for s in t["s"]]
    at_, names, codes = turn([(s[0], s[2]) for s in signs]), [s[6] for s in signs], [s[5] for s in signs]
    sign_tree = STRtree(shapely.points(at_))
    holy = np.where(kind == 6)[0]
    holy_tree = STRtree(built[holy])
    N = lambda r: (dict((r["names"] or {}).get("common") or ()).get("en") or (r["names"] or {}).get("primary") or "")
    rows, geo = raw("building", ["names", "subtype", "class", "is_underground"])
    named = [i for i, r in enumerate(rows) if N(r) and not r["is_underground"] and land.contains(geo[i].centroid)]
    lu, lug = raw("land_use", ["names", "subtype", "class"])
    pl, plg = raw("place", ["names", "basic_category", "confidence", "operating_status", "sources"], [("confidence", ">=", .5)])
    god = [("outline on the map", N(rows[i]), geo[i]) for i in named if rows[i]["subtype"] == "religious"] + [("outline on the map", N(r), g) for r, g in zip(lu, lug) if r["class"] == "religious" and N(r) and land.contains(g.centroid)]
    seen = STRtree([g.centroid for _, _, g in god])
    point = []
    for r, g in sorted(zip(pl, plg), key=lambda q: (-q[0]["confidence"], q[1].x)):
        if "place_of_worship" in (r["basic_category"] or "") and r["operating_status"] != "permanently_closed" and land.contains(g) and N(r) and (r["confidence"] >= .77 or GOD.search(N(r))):
            if not any(alike(N(r), god[j][1]) for j in seen.query(g, "dwithin", distance=80)) and not any(alike(N(r), b) and g.distance(q) < 80 for _, b, q in point[-400:]):
                point.append(("point, at least 77 % sure" if r["confidence"] >= .77 else "point, 50 to 77 % sure", N(r), g))
    lost = []
    for group in ("outline on the map", "point, at least 77 % sure", "point, 50 to 77 % sure"):
        g_ = [q for q in god + point if q[0] == group]
        same = some = 0
        for _, name, g in g_:
            j = sign_tree.query(g, "dwithin", distance=25)
            ok = any(alike(name, names[k]) or not words(name) and codes[k] == 6 for k in j)
            same += ok
            some += len(holy_tree.query(g, "dwithin", distance=25)) > 0
            if not ok:
                lost.append(name)
        say(f"worship, {group}: its name within 25 m", same, len(g_))
        say(f"worship, {group}: a house of worship within 25 m", some, len(g_))
    latin = [i for i in named if rows[i]["subtype"] != "religious" and re.search(r"[A-Za-z]{2}", N(rows[i]))]
    ok = sum(any(alike(N(rows[i]), names[k]) for k in sign_tree.query(geo[i], "dwithin", distance=4)) for i in latin)
    say("named buildings of the map: the name hangs on that building", ok, len(latin))
    for title, cats in (("hospital", ("hospital",)), ("school or college", ("high_school", "elementary_school", "college_university")), ("mall or cinema", ("shopping_mall", "movie_theater"))):
        g_ = [(N(r), g) for r, g in zip(pl, plg) if r["basic_category"] in cats and r["confidence"] >= .77 and re.search(r"[A-Za-z]{2}", N(r)) and r["operating_status"] != "permanently_closed" and land.contains(g)]
        say(f"{title}, point of a place, 77 % sure: its name within 40 m", sum(any(alike(a, names[k]) for k in sign_tree.query(g, "dwithin", distance=40)) for a, g in g_), len(g_))
        at_home = lambda a, g: any(alike(a, names[k]) for b in bt.query(g, "dwithin", distance=8) for k in sign_tree.query(built[b], "dwithin", distance=3))  # a big house has its name over the door, far from the point
        say(f"{title}, the same, or its name on the house at the point", sum(any(alike(a, names[k]) for k in sign_tree.query(g, "dwithin", distance=40)) or at_home(a, g) for a, g in g_), len(g_))

    # --- the address search: what the source knows, whatever its category says, is it in the index at its spot? ---
    find = json.loads(gzip.decompress((folder / "find.json").read_bytes()))
    fi = [i for i in find["items"]] + [[r[0], -1, *r[3][len(r[3]) // 2], *([0] * 6), r[4] if len(r) > 4 else ""] for r in find["roads"]]
    fn = [i[0] + (" / " + i[10] if len(i) > 10 and i[10] else "") for i in fi]
    ft = STRtree(shapely.points(turn([(i[2], i[3]) for i in fi])))
    fits = lambda name, g, r: any(any(alike(name, v) for v in fn[k].split(" / ")) for k in ft.query(g, "dwithin", distance=r))
    allp, allg = raw("place", ["names", "basic_category", "confidence", "operating_status"], [("confidence", ">=", .5)])
    R2 = np.random.default_rng(7)
    for title, rx, least in (("temples, mosques, churches", r"\b(mandir|temple|masjid|mosque|church|dargah|gurudwara|derasar)\b", .5), ("hospitals", r"\bhospital\b", .5), ("schools and colleges", r"\b(high school|school|vidyalaya|college)\b", .5), ("societies and apartments", r"\b(chs|society|apartments?|residency|heights)\b", .5), ("markets and malls", r"\b(market|mall|shopping cent(re|er)|plaza)\b", .5),
                             ("parks and grounds", r"\b(garden|udyan|maidan|ground|park)$", .5), ("police, post, fire", r"\b(police (station|chowk[iey]+)|post office|fire (brigade|station))\b", .5), ("halls", r"\b(hall|banquets?|auditorium)$", .5), ("shops, food, hotels, at least 77 % sure", None, .77)):
        c = [(N(r), g) for r, g in zip(allp, allg) if r["confidence"] >= least and re.search(r"[A-Za-z]{3}", N(r)) and len(N(r)) < 45 and (re.search(rx, N(r), re.I) if rx else re.search(r"restaurant|store|hotel|cafe|eatery", r["basic_category"] or "")) and r["operating_status"] != "permanently_closed" and land.contains(g)]
        c = [c[k] for k in R2.choice(len(c), min(1500, len(c)), replace=False)]
        say(f"search, {title}: in the index within 100 m", sum(fits(n, g, 100) for n, g in c), len(c))

    # --- buildings ---
    mids = shapely.centroid(geo)
    inside = np.where(shapely.contains(land, mids) & np.array([not r["is_underground"] for r in rows]))[0]

    def present(gs):
        i, j = bt.query(gs, "intersects")
        a = np.zeros(len(gs))
        np.add.at(a, i, shapely.area(shapely.intersection(gs[i], built[j])))
        return a > .4 * shapely.area(gs)
    fix = np.where(shapely.is_valid(geo), geo, shapely.buffer(geo, 0))
    k = R.choice(inside, 40000, replace=False)
    say("buildings of Overture, sample of the whole city", present(fix[k]).sum(), len(k))
    k = inside[shapely.contains(near, mids[inside])]
    say("buildings of Overture, all within 700 m of a station", present(fix[k]).sum(), len(k))
    import openb
    shot = openb.SAVE / "heights"
    lay, lg = raw("segment", ["subtype", "class", "road_flags"])
    metal = STRtree([g for r, g in zip(lay, lg) if r["subtype"] == "rail"])
    steps = STRtree([g for r, g in zip(lay, lg) if r["class"] in ("footway", "steps", "pedestrian") and any("is_bridge" in w["values"] for w in r["road_flags"] or ())])
    if shot.exists():  # what the satellites saw in 2023, whoever has drawn it: only this shows houses that are in no list
        for title, where, m in (("the whole city", None, 60000), ("within 700 m of a station", near, 60000), *[(f"within 700 m of {s}", shapely.Point(st[s]).buffer(700), 12000) for s in ("andheri", "rammandir", "goregaon", "dadar2", "kurla", "thane")]):
            x0, y0, x1, y1 = (where or land).bounds
            q = np.stack([R.uniform(x0, x1, m * (8 if where is None else 12 if where is near else 2)), R.uniform(y0, y1, m * (8 if where is None else 12 if where is near else 2))], 1)
            q = q[shapely.contains_xy(where or land, q)]
            h, p = raster(shot, q)
            roof = shapely.contains_xy(shapely.box(0, 0, 0, 0), q)
            for tr_, d_ in ((metal, 15), (steps, 7)):  # roofs of platforms, footbridges and the metro are drawn, but they are no houses
                roof[tr_.query(shapely.points(q), "dwithin", distance=d_)[0]] = True
            q, h, p = q[~roof], h[~roof], p[~roof]
            q, h = q[(p > .6) & (h > 4)][:m], h[(p > .6) & (h > 4)][:m]
            i, _ = bt.query(shapely.points(q), "dwithin", distance=2)
            say(f"spots with a building in the picture of 2023, {title}", len(set(i.tolist())), len(q))
        k = R.choice(np.where((kind != 7) & (shapely.area(built) > 120))[0], 40000, replace=False)
        c = shapely.get_coordinates(shapely.point_on_surface(built[k]))
        h, p = raster(shot, c)
        good = p > .6
        d = np.abs(np.minimum(high[k], 95) - h)[good]
        say("height within 5 m of the measured one, houses over 120 m2", (d < 5).sum(), good.sum(), f"middle error {np.median(d):.1f} m")
        t = good & (h > 45)
        say("towers (measured over 45 m) that stand over 30 m", (high[k][t] > 30).sum(), t.sum())

    # --- roads ---
    seg, sg = raw("segment", ["subtype", "class", "subclass", "road_flags", "level_rules", "connectors", "sources"])
    flag = lambda r, f, a=.5: any(f in w["values"] and (not w["between"] or w["between"][0] <= a <= w["between"][1]) for w in r["road_flags"] or ())
    roads = [i for i, r in enumerate(seg) if r["subtype"] == "road" and sg[i].geom_type == "LineString" and land.intersects(sg[i]) and r["class"] != "unknown" and not flag(r, "is_tunnel") and not flag(r, "is_under_construction")]
    L = np.array([shapely.length(sg[i]) for i in roads])
    D = [(c, f, w, p, y) for t in T.values() for c, f, w, p, y in t["r"]]
    dn = np.array([len(d[3]) for d in D])
    dp = turn(np.concatenate([d[3] for d in D]))
    df = np.concatenate([[0], np.cumsum(dn)])
    drawn = np.array([shapely.LineString(dp[a:b]) for a, b in zip(df, df[1:])], dtype=object)
    drawn_y = [d[4] or [0] * len(d[3]) for d in D]
    dt = STRtree(drawn)

    def on_road(k):
        a = R.uniform(0, 1, len(k))
        q = shapely.line_interpolate_point(sg[k], a, normalized=True)
        ok_ = shapely.contains(land, q) & np.array([not flag(seg[i], "is_tunnel", f) for i, f in zip(k, a)])
        i, _ = dt.query(q[ok_], "dwithin", distance=1.5)
        return len(set(i.tolist())), int(ok_.sum())
    roads = np.array(roads)
    say("road length drawn within 1.5 m of its line", *on_road(R.choice(roads, 30000, p=L / L.sum())))
    big = np.array([seg[i]["class"] in MAJOR for i in roads])
    say("the same, motorway, trunk and primary", *on_road(R.choice(roads[big], 20000, p=L[big] / L[big].sum())))

    # joints: wherever two pieces of a big road meet in the source, the drawn ends must meet too, at one height
    joint = collections.defaultdict(set)
    for i in roads[big]:
        for c in seg[i]["connectors"] or ():
            joint[c["connector_id"]].add((i, c["at"]))
    q = [(c, sg[next(iter(v))[0]].interpolate(next(iter(v))[1], normalized=True), len(v)) for c, v in joint.items() if len(v) > 1]
    q = [v for v in q if land.contains(v[1].buffer(3))]
    ends, eh = [], []
    for k_, g in enumerate(drawn):
        if D[k_][0] <= 2:
            c = shapely.get_coordinates(g)
            ends += [c[0], c[-1]]
            eh += [drawn_y[k_][0], drawn_y[k_][-1]]
    et, eh = STRtree(shapely.points(np.array(ends))), np.array(eh)
    meet = level = 0
    for c, p, v in q:
        j = et.query(p, "dwithin", distance=.6)
        meet += len(j) >= 2
        level += len(j) >= 2 and np.ptp(eh[j]) < .35
    say("joints of big roads that are drawn joined", meet, len(q))
    say("joints of big roads at one height", level, len(q))
    everywhere = [shapely.Point(c) for g in drawn for c in shapely.get_coordinates(g)[[0, -1]]]
    all_y = np.array([y for d in drawn_y for y in (d[0], d[-1])])
    at_ends = STRtree(everywhere)
    air = [k for k in range(len(everywhere)) if all_y[k] > .6]
    hang, hung = 0, set()
    for k in air:
        j = [m for m in at_ends.query(everywhere[k], "dwithin", distance=.6) if m != k]
        ok_ = any(abs(all_y[m] - all_y[k]) < .35 for m in j)
        if not ok_:  # a stair or a deck may also lie against the middle of another one
            ok_ = any(abs(np.interp(drawn[m].project(everywhere[k]), [drawn[m].project(shapely.Point(c)) for c in shapely.get_coordinates(drawn[m])], drawn_y[m]) - all_y[k]) < .5 for m in dt.query(everywhere[k], "dwithin", distance=1) if m != k // 2)
        if not ok_ and D[k // 2][0] <= 5 and land.contains(everywhere[k].buffer(3)):
            hang += 1
            hung.add(k)
    if "--list" in sys.argv:
        print("in the air", [(D[k // 2][0], round(all_y[k], 1), *(round(v) for v in (everywhere[k].x, everywhere[k].y))) for k in air if k in hung][:30])
    say("ends of bridges and ramps for cars that touch the ground or a road", len(air) - hang, len(air), f"{hang} in the air")

    # over the railway, and over other roads
    rail = [i for i, r in enumerate(seg) if r["subtype"] == "rail" and r["class"] in ("standard_gauge", "unknown") and sg[i].geom_type == "LineString" and land.intersects(sg[i]) and not (r["level_rules"] or ())]
    rt = STRtree(sg[rail])
    up = [k for k in range(len(D)) if D[k][0] <= 5 and D[k][4]]
    clear = collections.defaultdict(list)
    for a, b in rt.query(drawn[up], "crosses").T:
        g, y = drawn[up[a]], drawn_y[up[a]]
        c = shapely.get_coordinates(g)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])
        for p in shapely.get_parts(shapely.intersection(g, sg[rail[b]])):
            p = p.centroid
            clear[round(p.x / 40), round(p.y / 40)].append(float(np.interp(g.project(p), s, y)))
    if "--list" in sys.argv:
        print("low over the rails", [(k[0] * 40, k[1] * 40, round(min(v), 1)) for k, v in clear.items() if min(v) < 5.95])
    clear = [min(v) for v in clear.values()]
    say("road bridges over the railway with 6 m for the trains", sum(v >= 5.95 for v in clear), len(clear), f"lowest {min(clear, default=0):.1f} m")
    over = good = 0
    ut = STRtree(drawn[[k for k in range(len(D)) if D[k][0] <= 3]])
    low = [k for k in range(len(D)) if D[k][0] <= 3]
    for a, b in ut.query(drawn[up], "crosses").T:
        i, j = up[a], low[b]
        if i == j:
            continue
        for p in shapely.get_parts(shapely.intersection(drawn[i], drawn[j])):
            p = p.centroid
            if min(p.distance(shapely.Point(c)) for g in (drawn[i], drawn[j]) for c in shapely.get_coordinates(g)[[0, -1]]) < 1.5:
                continue
            h = []
            for m in (i, j):
                c = shapely.get_coordinates(drawn[m])
                h.append(float(np.interp(drawn[m].project(p), np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))]), drawn_y[m])))
            over += 1
            if "--list" in sys.argv and abs(h[0] - h[1]) < 4.4:
                print("  close decks", D[i][0], D[j][0], round(p.x), round(p.y), [round(v, 1) for v in h])
            good += abs(h[0] - h[1]) >= 4.4
    say("places where one road passes over another, 4.5 m apart", good, over)
    steep = [(max(abs(np.diff(D[k][4])) / np.maximum(np.hypot(*np.diff(dp[df[k]:df[k + 1]], axis=0).T), 5))) for k in up if len(D[k][4]) > 1]
    say("bridges and ramps for cars no steeper than 8 %", sum(v <= .085 for v in steep), len(steep), f"steepest {100 * max(steep, default=0):.0f} %")

    # --- platforms ---
    inf, ig = raw("infrastructure", ["class", "subtype"])
    plats = [g for r, g in zip(inf, ig) if r["class"] == "platform"]
    plats = np.array([g if "Polygon" in g.geom_type else g.buffer(4, cap_style="flat") for g in plats if g.geom_type != "Point"], dtype=object)
    pt, good, n = STRtree(plats), 0, 0
    for s in lines["stations"]:
        if "area" in s:
            continue
        a, X, Z = s.get("ang", 0), s["x"], s.get("z")
        for p in s["plats"]:
            p = np.array(p, float)
            if Z is not None:
                p = np.stack([X + p[:, 0] * math.cos(a) + p[:, 1] * math.sin(a), Z - p[:, 0] * math.sin(a) + p[:, 1] * math.cos(a)], 1)
            g = shapely.Polygon(turn(p)).buffer(0)
            j = pt.query(g, "intersects")
            n += 1
            good += len(j) and shapely.union_all(plats[j]).buffer(1).intersection(g).area > .7 * g.area
    say("platforms of the stations that lie on those of the source", good, n)
    if "--json" in sys.argv:
        Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(dict(table=out, lost=lost), indent=0, ensure_ascii=False))


def raster(folder, q):
    """Height and certainty of a building at points (metres east and north) in the height picture."""
    from openb import read
    lat = LAT + q[:, 1] / 110663
    for _ in range(3):
        lat -= (flat(np.zeros(len(q)), lat)[1] - q[:, 1]) / 110663
    lon = LON + q[:, 0] / (flat(np.full(len(q), LON + 1), lat)[0])
    return read(folder, lon, lat)


if __name__ == "__main__":
    main()
