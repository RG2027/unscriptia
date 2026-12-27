"""Area by area: how much of what stood there in 2023 stands in the built map, and how many of the named places of the source can be found. Independent of build.py, like check.py.

  python tools/city/table.py [folder of the tiles] [--json file]      needs numpy, shapely, pyarrow; $OVERTURE and $OPENB as in overture.py and openb.py

Columns: spots with a building in the height picture of 2023 that lie on a drawn house (3,000 spots within 700 m, further on for big areas); houses; how many of them are smaller than 40 m2; small outlines (9 to 40 m2) of Overture and Google, whatever the picture says, of which at least 40 % is covered; length of the lanes and roads of Overture that is drawn within 1.5 m; houses per hectare; the middle height; named places of the source (at least 77 % sure) that are in the search index within 150 m.
"""
import gzip
import json
import re
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.strtree import STRtree

import check
import keep
import openb

ROOT = Path(__file__).resolve().parents[2]
# Localities away from the railway, by hand: latitude and longitude of the middle, reach in metres.
MORE = dict(sakinaka=(19.1030, 72.8870, 700), jarimari=(19.0918, 72.8825, 500), asalpha=(19.0960, 72.8960, 500), chandivali=(19.1100, 72.8970, 700), powai=(19.1190, 72.9070, 800), marol=(19.1170, 72.8820, 800), juhu=(19.1050, 72.8270, 900), versova=(19.1320, 72.8160, 700), lokhandwala=(19.1420, 72.8290, 900), bkc=(19.0650, 72.8680, 900),
            behrampada=(19.0600, 72.8440, 300), dharavi=(19.0420, 72.8540, 800), worli=(19.0080, 72.8180, 900), worlikoliwada=(19.0220, 72.8175, 300), colaba=(18.9130, 72.8210, 900), fort=(18.9340, 72.8350, 600), kalbadevi=(18.9510, 72.8280, 600), malabarhill=(18.9560, 72.8040, 800), antophill=(19.0230, 72.8660, 700), shivajinagar=(19.0630, 72.9260, 700),
            deonar=(19.0480, 72.9130, 700), trombay=(19.0050, 72.9050, 700), malwani=(19.1960, 72.8220, 800), charkop=(19.2130, 72.8260, 800), thakurvillage=(19.2100, 72.8730, 700), gorai=(19.2330, 72.7880, 700), dindoshi=(19.1760, 72.8640, 700), ghodbunder=(19.2620, 72.9650, 1000), wagle=(19.1980, 72.9480, 800), kausa=(19.1720, 73.0260, 800),
            airoli=(19.1560, 72.9970, 900), ghansoli=(19.1230, 73.0010, 900), koparkhairane=(19.1030, 73.0080, 900), turbhe=(19.0760, 73.0170, 900), kamothe=(19.0180, 73.0950, 800), kalamboli=(19.0290, 73.1010, 800), palava=(19.1660, 73.0770, 800), ulhasnagar=(19.2210, 73.1640, 1000), uttan=(19.2800, 72.7850, 800),
            vasaifort=(19.3310, 72.8150, 700), nallasoparaeast=(19.4220, 72.8290, 800), globalcity=(19.4700, 72.8040, 800), evershinecity=(19.4000, 72.8450, 700), arnala=(19.4650, 72.7500, 700), belapurcbd=(19.0170, 73.0390, 700), aarey=(19.1560, 72.8750, 900))


def small():
    """Outlines of 9 to 40 m2 from every source, without doubles."""
    import pyarrow.parquet as pq
    a = check.raw("building", ["is_underground"])[1]
    t = pq.read_table(openb.SAVE / "footprints.parquet", filters=[("c", ">=", .65)])
    b = shapely.from_wkt(np.array(t["g"].to_pylist(), dtype=object))
    b = shapely.transform(b, lambda q: np.stack(check.flat(q[:, 0], q[:, 1]), 1))
    ok = lambda g: g[(shapely.area(g) >= 9) & (shapely.area(g) < 40) & (shapely.get_type_id(g) == 3) & shapely.is_valid(g)]
    a, b = ok(a), ok(b)
    i, j = STRtree(a).query(b, "intersects")
    over = np.zeros(len(b))
    np.add.at(over, i, shapely.area(shapely.intersection(b[i], a[j])))
    return np.concatenate([a, b[over < .3 * shapely.area(b)]])


def main():
    args = [a for a, b in zip(sys.argv[1:], sys.argv) if not a.startswith("--") and b != "--json"]
    folder = Path(args[0]) if args else next(p for p in (ROOT / "web/public/city").iterdir() if p.is_dir())
    turn = lambda p: np.stack(check.flat(*check.world(*np.asarray(p, float).T)), 1)
    T = keep.read(folder)
    B = [(k, h, r) for t in T.values() for k, h, r in t["b"]]
    n = np.array([len(b[2][0]) for b in B])
    pts = turn(np.concatenate([b[2][0] for b in B]))
    first = np.concatenate([[0], np.cumsum(n)])
    built = np.array([shapely.Polygon(pts[a:b]) for a, b in zip(first, first[1:])], dtype=object)
    built = np.where(shapely.is_valid(built), built, shapely.buffer(built, 0))
    high, mid, size = np.array([b[1] for b in B]), shapely.centroid(built), shapely.area(built)
    bt, mt = STRtree(built), STRtree(mid)
    find = json.loads(gzip.decompress((folder / "find.json").read_bytes()))
    q = turn([(i[2], i[3]) for i in find["items"]])
    names, ft = [re.sub(r"[^a-z0-9]", "", i[0].lower()) for i in find["items"]], STRtree(shapely.points(q))
    pl, pg = check.raw("place", ["names", "confidence", "operating_status"], [("confidence", ">=", .77)])
    pt = STRtree(pg)
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    spots = [(a["id"], turn([(a["x"], a["z"])])[0], 700) for a in server["areas"]] + [(k, np.array(check.flat(v[1], v[0])), v[2]) for k, v in MORE.items()]
    lay, lg = check.raw("segment", ["subtype", "class", "road_flags"])
    metal = STRtree([g for r, g in zip(lay, lg) if r["subtype"] == "rail"])
    steps = STRtree([g for r, g in zip(lay, lg) if r["class"] in ("footway", "steps", "pedestrian") and any("is_bridge" in w["values"] for w in r["road_flags"] or ())])
    roads = np.array([g for r, g in zip(lay, lg) if r["subtype"] == "road" and g.geom_type == "LineString" and r["class"] != "unknown" and not any("is_tunnel" in w["values"] or "is_under_construction" in w["values"] for w in r["road_flags"] or ())], dtype=object)
    rt = STRtree(roads)
    drawn = [r[3] for t in T.values() for r in t["r"]]
    dp, df = turn(np.concatenate(drawn)), np.concatenate([[0], np.cumsum([len(d) for d in drawn])])
    dt = STRtree(np.array([shapely.LineString(dp[a:b]) for a, b in zip(df, df[1:])], dtype=object))
    hut = small()
    ht = STRtree(shapely.centroid(hut))
    R, out = np.random.default_rng(26), {}
    Q = [np.asarray(m) + np.stack([np.sqrt(u) * r * np.cos(v), np.sqrt(u) * r * np.sin(v)], 1) for _, m, r in spots for u, v in [(R.uniform(0, 1, 9000), R.uniform(0, 6.2832, 9000))]]
    H, P = check.raster(openb.SAVE / "heights", np.concatenate(Q))
    H, P = H.reshape(len(spots), -1), P.reshape(len(spots), -1)
    for (name, m, r), q, h, p in zip(spots, Q, H, P):
        ok = (p > .6) & (h > 2.5)
        ok[metal.query(shapely.points(q), "dwithin", distance=15)[0]] = False
        ok[steps.query(shapely.points(q), "dwithin", distance=7)[0]] = False
        q = q[ok][:3000]
        hit = len(set(bt.query(shapely.points(q), "dwithin", distance=2)[0].tolist()))
        near = mt.query(shapely.Point(m), "dwithin", distance=r)
        want = [i for i in pt.query(shapely.Point(m), "dwithin", distance=r) if pl[i]["operating_status"] != "permanently_closed" and re.search(r"[A-Za-z]{3}", pl[i]["names"]["primary"] or "")]
        got = 0
        for i in want:
            k = re.sub(r"[^a-z0-9]", "", pl[i]["names"]["primary"].lower())
            got += any(names[j][:9] == k[:9] for j in ft.query(pg[i], "dwithin", distance=150))
        k = hut[ht.query(shapely.Point(m), "dwithin", distance=r)]
        i, j = bt.query(k, "intersects")
        cover = np.zeros(len(k))
        np.add.at(cover, i, shapely.area(shapely.intersection(k[i], built[j])))
        stand = int((cover > .4 * shapely.area(k)).sum())
        k = roads[rt.query(shapely.Point(m), "dwithin", distance=r)]
        L = shapely.length(k)
        p = shapely.line_interpolate_point(np.repeat(k, np.maximum(1, (L / 12).astype(int))), np.concatenate([(np.arange(max(1, int(l / 12))) + .5) / max(1, int(l / 12)) for l in L]) if len(k) else [], normalized=True)
        p = p[shapely.dwithin(p, shapely.Point(m), r)]
        lane = len(set(dt.query(p, "dwithin", distance=1.5)[0].tolist()))
        out[name] = [round(100 * hit / max(1, len(q)), 1), len(q), len(near), int((size[near] < 40).sum()), stand, int(len(cover)), round(100 * lane / max(1, len(p)), 1), round(len(near) / (3.1416 * r * r / 1e4), 1), round(float(np.median(high[near])), 1) if len(near) else 0, round(100 * got / max(1, len(want))), len(want)]
    print(f"{'area':<18}{'on a house':>11}{'spots':>7}{'houses':>8}{'small':>7}{'small outlines':>16}{'lanes':>8}{'per ha':>8}{'height':>8}{'names found':>13}{'of':>6}")
    for k, v in sorted(out.items(), key=lambda q: q[1][0]):
        print(f"{k:<18}{v[0]:>9} %{v[1]:>7}{v[2]:>8}{v[3]:>7}{v[4]:>7} of {v[5]:>5}{v[6]:>6} %{v[7]:>8}{v[8]:>7} m{v[9]:>11} %{v[10]:>6}")
    a = np.array([v for v in out.values()], float)
    print(f"middle of {len(a)} areas: {np.median(a[:, 0]):.1f} % on a house, {100 * a[:, 4].sum() / a[:, 5].sum():.1f} % of the small outlines, {np.median(a[:, 6]):.1f} % of the lanes, {np.median(a[:, 9]):.0f} % of the names")
    if "--json" in sys.argv:
        Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(out))


if __name__ == "__main__":
    main()
