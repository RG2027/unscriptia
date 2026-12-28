"""The petrol and CNG pumps of the city: where they really are, how large the roof over the pumps is, and which way it looks.

  OVERTURE=<folder of overture.py, with Bombay.osm.pbf> python tools/city/pumps.py [report]     -> web/src/scene/real/pumpdata.ts      (needs duckdb, osmium, shapely)

A pump stands when OpenStreetMap has it, when the list of the oil company itself has it (AllThePlaces, in Overture), or when two sources of Overture that do not copy each other have it at the same place.
The roof is the real outline where the map has one: a "roof" of OpenStreetMap, or the house that is drawn at the pump. Otherwise a roof of common size is laid beside the road where there is free ground; where there is none, no pump is built.
The colours are plain ones of our own; no sign of a company is copied.
"""
import collections
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent)]
import keep  # noqa: E402
from regions import at  # noqa: E402

OUT = ROOT / "web" / "src" / "scene" / "real" / "pumpdata.ts"
KINDS = "'gas_station','fueling_station','truck_gas_station'"
WORDS = r"petrol|cng (pump|station)|filling station|service station|fuel (station|pump|cent)"
BRANDS = [("H", r"hindustan|\bhp\b|hpcl"), ("I", r"indian ?oil|iocl|\bioc\b"), ("B", r"bharat|bpcl|\bbp pet"), ("M", r"mahanagar|mahangar|\bmgl\b|\bcng\b"), ("S", r"\bshell\b"), ("R", r"reliance|jio|\bbp\b"), ("N", r"nayara|essar")]
NEW = (17.0, 11.0)  # a roof where the map has none


def brand(*words):
    text = " ".join(w or "" for w in words).lower()
    return next((b for b, rx in BRANDS if re.search(rx, text)), "")


def title(s):
    """What stands on the roof: the name on the map, or the company in plain letters."""
    for e in s["all"]:
        n = re.sub(r"\s*[-,(|].*$", "", e["name"]).strip()
        if 4 <= len(n) <= 26 and re.fullmatch(r"[A-Za-z0-9 .&']+", n) and re.search(WORDS + r"|petroleum|\boil\b|\bgas\b|service|auto", n.lower()):
            return n
    return {"H": "Hindustan Petroleum", "I": "Indian Oil", "B": "Bharat Petroleum", "M": "CNG Station", "S": "Shell", "R": "Jio-bp", "N": "Nayara Energy"}.get(s["b"], "Petrol Pump")


def sources(folder):
    """Every entry of a pump: dict(p, src, name, b, plot)."""
    import duckdb
    import osmium
    from shapely.geometry import Polygon
    out, roofs = [], []
    keep_ = osmium.filter.KeyFilter("amenity", "building")
    for o in osmium.FileProcessor(str(folder / "Bombay.osm.pbf")).with_locations().with_filter(keep_):
        fuel, roof = o.tags.get("amenity") == "fuel", o.tags.get("building") == "roof"
        if not (fuel or roof) or o.is_relation() or roof and o.is_node():
            continue
        try:
            pts = [at(o.location.lon, o.location.lat)] if o.is_node() else [at(n.location.lon, n.location.lat) for n in o.nodes]
        except Exception:
            continue
        plot = Polygon(pts).buffer(0) if len(pts) > 3 else None
        if plot is not None and (plot.is_empty or plot.geom_type != "Polygon"):
            continue
        if roof or plot is not None and o.tags.get("building"):
            roofs.append(plot)
        if fuel:
            c = plot.centroid if plot is not None else None
            out.append(dict(p=(c.x, c.y) if c else pts[0], src="osm", name=o.tags.get("name") or "", b=brand(o.tags.get("brand"), o.tags.get("operator"), o.tags.get("name")), plot=plot))
    rows = duckdb.connect().execute(f"""select names.primary, taxonomy.primary, confidence, brand.names.primary, (bbox.ymin + bbox.ymax) / 2, (bbox.xmin + bbox.xmax) / 2, sources[1].dataset, operating_status
        from '{folder / 'place.parquet'}' where taxonomy.primary in ({KINDS}) or regexp_matches(lower(names.primary), '{WORDS}')""").fetchall()
    for name, kind, sure, br, lat, lon, src, status in rows:
        kind, name = kind or "", name or ""
        if (status or "open") != "open" or kind not in KINDS and not re.search(WORDS, name.lower()) or re.search(r"\b(near|opp|behind|atm|air|puncture|tyre|bank|charging|equip|engineer|consult|dispens\w* (manuf|serv))\b", name.lower()):
            continue
        out.append(dict(p=at(lon, lat), src="list" if src == "AllThePlaces" else src, name=name, b=brand(br, name), plot=None, sure=sure))
    return out, roofs


def sites(all_):
    """One entry for each real pump, with everything that speaks for it."""
    rank = {"osm": 0, "list": 1}
    done = []
    for e in sorted(all_, key=lambda e: (rank.get(e["src"], 2), e["plot"] is None, -e.get("sure", 1))):
        near = [s for s in done if math.dist(s["p"], e["p"]) < (45 if s["b"] and e["b"] and s["b"] != e["b"] else 110 if e["src"] != "osm" else 40)]
        if near:
            s = min(near, key=lambda s: math.dist(s["p"], e["p"]))
            s["all"].append(e)
            s["b"] = s["b"] or e["b"]
            s["plot"] = s["plot"] or e["plot"]
        else:
            done.append(dict(e, all=[e]))
    return [s for s in done if s["src"] in rank or len({e["src"] for e in s["all"]}) > 1]


def main():
    from shapely.geometry import LineString, Point, Polygon, box
    from shapely import affinity
    from shapely.strtree import STRtree
    folder, report = Path(os.environ["OVERTURE"]), len(sys.argv) > 1
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    live = keep.CITY / server["city"]["v"]
    everything, roofs = sources(folder)
    all_ = sites(everything)
    # where people of the city live, work, eat and sleep: such a house is never taken for a pump
    homes = [q.get("place", q) for f in ("doors", "civic") for q in json.loads((ROOT / "server" / "unscriptia" / "world" / f"{f}.json").read_text(encoding="utf8"))["places"].values()]
    homes += [q for a in server["areas"] for row in (a.get("doors") or {}).values() for q in row]
    homes = STRtree([Point(q["x"], q["z"]) for q in homes if "x" in q])
    lived = lambda g: len(homes.query(g.buffer(3.5), "intersects")) > 0
    print(len(everything), "entries,", len(all_), "pumps with good evidence", collections.Counter(s["src"] for s in all_))
    rt, tiles, out, why = STRtree(roofs), {}, [], collections.Counter()
    size = keep.TILE

    def tile(i, j):
        if (i, j) not in tiles:
            f = live / f"{i}_{j}.bin"
            tiles[i, j] = keep.read_tile(f) if f.exists() else None
        return tiles[i, j]
    for s in all_:
        x, z = s["p"]
        around = [T for i in range(math.floor((x - 90) / size), math.floor((x + 90) / size) + 1) for j in range(math.floor((z - 90) / size), math.floor((z + 90) / size) + 1) if (T := tile(i, j))]
        if not around:
            why["outside"] += 1
            continue
        P = Point(x, z)
        houses = [(Polygon(r[0]).buffer(0), h, k) for T in around for k, h, r in T["b"] if math.dist(r[0][0], s["p"]) < 130]
        roads = [(LineString(p), w, c, fl) for T in around for c, fl, w, p, _ in T["r"] if len(p) > 1 and LineString(p).distance(P) < 100]
        wide = [(l, w) for l, w, c, fl in roads if w >= 5 and not fl & 2] or [(l, w) for l, w, c, fl in roads if not fl & 2]
        if not wide:
            why["no road"] += 1
            continue
        plot = s["plot"]
        reach = plot.buffer(6) if plot is not None else P.buffer(16 if s["src"] == "osm" else 26)
        # the real roof: a roof of OpenStreetMap, or the house that is drawn there
        mine = [roofs[int(i)] for i in rt.query(reach, "intersects")]
        mine = [r for r in mine if 45 < r.area < 1500 and (plot is None or r.intersection(reach).area > .5 * r.area)]
        drawn = [h for h, high, k in houses if 60 < h.area < 1100 and high < 13 and (h.intersection(reach).area > .6 * h.area if plot is not None else h.distance(P) < (3 if s["src"] == "osm" else 8))]
        # a roof over pumps stands free, close to the road, and nothing but the office leans on it
        free = lambda r: sum(h.distance(r) < 2.5 and h is not r and h.area > 45 for h, _, _ in houses) < 2 and min(l.distance(r) - w / 2 for l, w in wide) < 18
        drawn = [r for r in drawn if free(r) and not lived(r) and r.area > (60 if plot is not None else 90)]
        how, shape = "", None
        if mine:
            how, shape = "roof", max(mine, key=lambda r: r.area)
        elif plot is not None and 60 < plot.area < 420:
            how, shape = "plot", plot
        elif drawn:
            how, shape = "house", max(drawn, key=lambda r: r.area)
        solid = [h for h, _, _ in houses]
        st = STRtree(solid)
        lanes = [l.buffer(w / 2 + .6, cap_style="flat") for l, w, c, fl in roads]
        way = lambda px, pz: min(((l, w) for l, w in wide), key=lambda q: q[0].distance(Point(px, pz)) - q[1] / 2)
        if shape is not None:
            r = shape.minimum_rotated_rectangle
            c = list(r.exterior.coords)[:4]
            a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
            m = r.centroid
            full = shape.area / r.area
            u = math.atan2(c[1][0] - c[0][0], c[1][1] - c[0][1]) if a >= b else math.atan2(c[2][0] - c[1][0], c[2][1] - c[1][1])  # along the long side
            w, d = max(a, b), min(a, b)
            if full < .62 or d < 5 or w > 60:
                how = ""
                shape = None
        if shape is None:
            # free ground beside the road: the nearest place where a roof of common size stands clear of everything
            best = None
            for l, w_ in sorted(wide, key=lambda q: q[0].distance(P))[:6]:
                for back in (5.5, 8, 11):
                    for t in range(0, int(l.length) + 1, 3):
                        q, q2 = l.interpolate(t), l.interpolate(min(l.length, t + 1.5))
                        q1 = l.interpolate(max(0, t - 1.5))
                        dx, dz = q2.x - q1.x, q2.y - q1.y
                        L = math.hypot(dx, dz) or 1
                        for side in (-1, 1):
                            off = w_ / 2 + 1.5 + back + NEW[1] / 2
                            cx, cz = q.x - dz / L * off * side, q.y + dx / L * off * side
                            far = math.dist((cx, cz), (x, z)) + back * .3
                            if far > (30 if s["src"] == "osm" else 55) or best and far >= best[0]:
                                continue
                            a = math.atan2(dx, dz)
                            rect = affinity.translate(affinity.rotate(box(-NEW[1] / 2, -NEW[0] / 2, NEW[1] / 2, NEW[0] / 2), -math.degrees(a), origin=(0, 0)), cx, cz)
                            room = rect.buffer(3)
                            if len(st.query(room, "intersects")) or any(room.intersects(v) for v in lanes):
                                continue
                            if any(k in (0, 1, 2) and Polygon(g[0]).buffer(0).intersects(rect) for T in around for k, g in T["g"] if len(g[0]) > 3):
                                continue
                            if lived(room):
                                continue
                            best = (far, cx, cz, a)
            if not best:
                why["no room"] += 1
                continue
            how, m, u, (w, d) = "ours", Point(best[1], best[2]), best[3], NEW
        # the front looks to the road: a long side, or an end where only that one faces it
        l, w_ = way(m.x, m.y)
        n = l.interpolate(l.project(m))
        to = math.atan2(n.x - m.x, n.y - m.y)
        off = lambda a: abs((a - to + math.pi) % (2 * math.pi) - math.pi)
        turn = min((u + math.pi / 2, u - math.pi / 2), key=off)
        if off(turn) > math.radians(62):
            turn, w, d = min((u, u + math.pi), key=off), d, w
        w, d = round(w, 1), round(d, 1)
        fx, fz, sx, sz = math.sin(turn), math.cos(turn), math.cos(turn), -math.sin(turn)
        world = lambda a, b: (m.x + sx * a + fx * b, m.y + sz * a + fz * b)
        slab = lambda x0, x1, z0, z1: Polygon([world(x0, z0), world(x1, z0), world(x1, z1), world(x0, z1)])
        roof = slab(-w / 2, w / 2, -d / 2, d / 2)
        gone = [h for h in solid if h.intersection(roof).area > .45 * h.area and not (h.area < 60 and how == "ours")]
        left = [h for h in solid if all(h is not g for g in gone)]
        if lived(roof) or any(lived(h) for h in gone):
            why["a place of the city"] += 1
            continue
        if sum(h.intersection(roof).area for h in left) > 2:
            why["in a house"] += 1
            continue
        hit = lambda q: any(h.intersects(q) for h in left) or any(v.intersects(q) for v in lanes)
        front = next((a for a in range(0, 15) if any(v.intersects(slab(-w * .3, w * .3, d / 2, d / 2 + a + .5)) for v in lanes) or any(h.intersects(slab(-w * .3, w * .3, d / 2, d / 2 + a + .5)) for h in left)), 6)
        side = next((a for a in range(0, 5) if hit(slab(-w / 2 - a - .5, w / 2 + a + .5, -d * .4, d * .4))), 4)
        # an office of our own where no house of the map stands behind or beside the roof
        own = None
        if not any(12 < h.area < 420 and h.distance(roof) < 9 for h in left):
            for ox, oz in [(0, -d / 2 - 3.4), (-w * .25, -d / 2 - 3.4), (w * .25, -d / 2 - 3.4), (-w / 2 - 5, -d / 2 + 2.2), (w / 2 + 5, -d / 2 + 2.2), (-w / 2 - 5, 0), (w / 2 + 5, 0)]:
                if not hit(slab(ox - 3.9, ox + 3.9, oz - 2.7, oz + 3)):
                    own = [round(ox, 1), round(oz, 1), 6.6, 4.2]
                    break
        r, a = min(w, d) / 2 + .8, max(w, d) / 2 - min(w, d) / 2
        spots = max(1, math.ceil(a * 2 / r) + 1) if a > .5 else 1
        mean = lambda h: [round(sum(c) / (len(h.exterior.coords) - 1), 1) for c in zip(*list(h.exterior.coords)[:-1])]  # as tile.worker.ts finds the middle of a house
        cut = [mean(h) + [1.5] for h in gone] + [[round(v, 1) for v in world(*((t, 0) if w >= d else (0, t)))] + [round(r, 1)] for t in ([-a + 2 * a * i / (spots - 1) for i in range(spots)] if spots > 1 else [0])]
        if front > 3:  # no tree on the ground before the roof
            f, reach_ = min(front, 9), min(w / 2, 16)
            k = max(1, round(reach_ * 2 / f))
            cut += [[round(v, 1) for v in world(-reach_ + (i + .5) * 2 * reach_ / k, d / 2 + f / 2 - .5)] + [round(f / 2, 1)] for i in range(k)]
        if own:
            cut.append([round(v, 1) for v in world(own[0], own[1])] + [3.4])
        out.append(dict(x=round(m.x, 1), z=round(m.y, 1), turn=round((turn + math.pi) % (2 * math.pi) - math.pi, 3), w=w, d=d, front=front, side=side, b=s["b"], name=title(s), own=own, cut=cut, how=how, src=s["src"], road=round(l.distance(m) - w_ / 2, 1)))
        why[how] += 1
    print(dict(why), len(out))
    print(collections.Counter(o["b"] for o in out))
    out.sort(key=lambda o: (o["x"], o["z"]))
    if report:
        print(json.dumps([dict(o, cut=len(o["cut"])) for o in out]))
        return
    js = lambda v: "null" if v is None else json.dumps(v, ensure_ascii=False).replace(" ", "") if not isinstance(v, str) else json.dumps(v, ensure_ascii=False)
    OUT.write_text("// Written by tools/city/pumps.py: the petrol pumps of the map. The fields are named in pumps.ts.\nexport const DATA: [number, number, number, number, number, number, number, string, string, [number, number, number, number] | null, [number, number, number][]][] = [\n"
                   + "".join("  [" + ", ".join(js(o[k]) for k in ("x", "z", "turn", "w", "d", "front", "side", "b", "name", "own", "cut")) + "],\n" for o in out) + "]\n", encoding="utf8")


if __name__ == "__main__":
    main()
