"""Which gyms, sports halls, dojos, yoga and dance studios and billiard halls of the map are real, at their real place.

  LIST=clubs node tools/city/crafts.mjs > cand.json
  OVERTURE=<folder of overture.py, with Bombay.osm.pbf> python tools/city/clubs.py cand.json [report [left.json]]     -> web/src/scene/clubdata.ts      (needs pyarrow, osmium, shapely)

The name has to say what it is (web/src/scene/clubs.ts), and the map has to call the same place a gym, a studio or a club. On top of that a second proof is needed: OpenStreetMap has it, two sources of Overture that do not copy each other have it, or the entry is a sure one (.77 and more) with an address and a telephone, a page or a site of its own.
A few houses have another hall already: LEFT=left.json SORT=club node server/tests/care.mjs club writes those, and with left.json as the last word they are left out.
"""
import collections
import json
import math
import os
import re
import sys
from pathlib import Path

import crafts as K
import keep
import places as P
from regions import at, back
from unscriptia.api.guards import bad

OUT = K.ROOT / "web" / "src" / "scene" / "clubdata.ts"
KIND = {"gym": "gbmyd", "yoga_studio": "yg", "martial_arts_club": "mgb", "dance_studio": "dyg", "boxing_class": "mg", "pilates_studio": "yg", "pool_billiards": "p", "pool_hall": "p", "badminton_court": "b", "squash_court": "b", "gymnastics_center": "bg", "bowling_alley": "w", "sport_or_fitness_facility": "gbmydpw", "sports_and_recreation": "gbmydpw", "health_and_wellness_club": "gy", "amateur_sport_team": "b", "sport_league": "b", "fitness_trainer": "", "sport_or_recreation_club": "bgp"}
MOST, SURE = 700, .77


def main():
    import pyarrow.parquet as pq
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    cand, folder, report = json.loads(Path(sys.argv[1]).read_text()), Path(os.environ["OVERTURE"]), len(sys.argv) > 2
    full = json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv) > 3 else []
    names, _ = K.osm(folder)
    none, rows = STRtree([]), []
    for r in pq.read_table(folder / "place.parquet", columns=["names", "addresses", "taxonomy", "confidence", "operating_status", "bbox", "sources", "phones", "websites", "socials"]).to_pylist():
        n, t = P.english(r) or "", (r["taxonomy"] or {}).get("primary") or ""
        if n and KIND.get(t) and r["operating_status"] != P.GONE and (r["confidence"] or 0) > .35:
            rows.append((n, *at(r["bbox"]["xmin"], r["bbox"]["ymin"]), t, bool(((r["addresses"] or [{}])[0] or {}).get("freeform")), {s["dataset"] for s in r["sources"] or [] if s["dataset"] != "Overture"}, r["confidence"] or 0, bool(r["phones"] or r["websites"] or r["socials"])))
    letters = K.said([n for n, *_ in rows] + [n for _, _, _, n in names], "clubs")
    shown, spots = collections.defaultdict(list), collections.defaultdict(list)
    for c in cand:
        shown[K.key(c["name"])].append(c)
    for n, x, z, t, address, src, sure, call in sorted(rows, key=lambda q: -q[6]):
        k = K.key(n)
        if n in letters and letters[n] in KIND[t] and K.label(n) and not any(math.hypot(q["x"] - x, q["z"] - z) < 400 for q in spots[k]) and not any(math.hypot(c["x"] - x, c["z"] - z) < 250 for c in shown.get(k, ())):
            spots[k].append(dict(name=K.label(n), craft=letters[n], x=x, z=z, exact=False))
    extra = [q for v in spots.values() for q in v]
    cand += [c for c in (K.stand(q, none, True) for q in extra) if c]
    print(len(rows), "entries,", len(letters), "names,", len(extra), "without a board,", len(cand), "with a house")
    of = collections.defaultdict(list)
    for c in cand:
        c.update(k=K.key(c["name"]), osm=0, src=set(), made=set(), sure=0)
        of[c["k"]].append(c)
    for x, z, k, _ in names:
        for c in of.get(k, ()):
            c["osm"] += math.hypot(c["x"] - x, c["z"] - z) < 90 + math.sqrt(c["area"]) * .8
    for n, x, z, t, address, src, sure, call in rows:
        for c in of.get(K.key(n), ()):
            if math.hypot(c["x"] - x, c["z"] - z) < 150 and c["craft"] in KIND[t]:
                c["src"] |= src
                c["made"].add(t)
                c["sure"] = max(c["sure"], sure * (address and call))
    world = K.ROOT / "server" / "unscriptia" / "world"
    homes = STRtree([Point(q["x"], q["z"]) for q in [q.get("place", q) for f in ("doors", "civic") for q in json.loads((world / f"{f}.json").read_text(encoding="utf8"))["places"].values()] if "x" in q])
    # what has rooms of its own already: shopping centres, big stores and factories
    others = [Point(q[1], q[2]) for f in ("centredata", "craftdata") for v in json.loads(re.search(r"= (\{.*\})\s*$", (K.ROOT / f"web/src/scene/{f}.ts").read_text(encoding="utf8"), re.S)[1]).values() for q in v]
    others, why = STRtree(others), collections.Counter()
    for c in cand:
        p, xs, zs = Point(c["x"], c["z"]), c["ring"][::2], c["ring"][1::2]
        c["proof"] = 3 * bool(c["osm"]) + 2 * (len(c["src"]) > 1) + 2 * c["sure"] + (c["sort"] in (3, 5))
        c["no"] = ("the map calls it something else" if not c["made"] and not c["osm"] else
                   "no second proof" if not (c["osm"] or len(c["src"]) > 1 or c["sure"] >= SURE) else
                   "something else of the city is there" if any(re.search(r"hospital|nursing home|theatre|cinema|police|court\b|post office|temple|mandir|masjid|church|\bschool|college", b, re.I) for b in c["beside"]) else
                   "a shopping centre or a factory is there" if len(others.query(Polygon(list(zip(xs, zs))).buffer(1), "intersects")) else
                   "the house has another hall" if any(f[0] == c["name"] and math.dist(f[1:], (c["x"], c["z"])) < 2 for f in full) else
                   "too small" if c["area"] < 60 or c["h"] < 2.9 else
                   "too large" if max(max(xs) - min(xs), max(zs) - min(zs)) > 168 else
                   "people of the city are there" if len(homes.query(Polygon(list(zip(xs, zs))).union(p.buffer(4)), "intersects")) else
                   "a word that does not belong there" if bad(c["name"]) else "")
    house, same = set(), []
    for c in sorted(cand, key=lambda c: (-c["proof"], -c["area"])):  # one house, one club
        if c["no"]:
            continue
        h = (c["ring"][0], c["ring"][1], len(c["ring"]))
        if h in house:
            c["no"] = "another one in the same house"
        elif any(o["k"] == c["k"] and math.hypot(o["x"] - c["x"], o["z"] - c["z"]) < 300 for o in same):
            c["no"] = "the same club stands in a better house"
        elif len(same) >= MOST:
            c["no"] = "enough"
        else:
            house.add(h)
            same.append(c)
    out = collections.defaultdict(list)
    for c in cand:
        why[c["no"] or "stays"] += 1
        if not c["no"]:  # in a house with other names or with homes it has a part of the ground floor
            shared = len(c["beside"]) > 1 or c["sort"] in (0, 1, 2)
            out[c["key"]].append([c["name"], round(c["x"], 1), round(c["z"], 1), 1, c["craft"] + ("+" if shared else ""), *c.get("board", ())])
    OUT.write_text("import type { Centre } from './civics'\n// Made by tools/city/clubs.py: the gyms, dojos, studios and sports halls that have a second proof, with the letter of what they are (clubs.ts; + where others have a part of the house), and for those without a board on the map the board: its height, the way it looks and its width. Data: Overture Maps, OpenStreetMap (docs/ASSETS.md).\nexport const CLUBS: Record<string, Centre[]> = "
                   + json.dumps(dict(sorted(out.items())), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    stay = [c for c in cand if not c["no"]]
    print(OUT.stat().st_size, dict(why))
    print(collections.Counter(c["craft"] for c in stay), "OpenStreetMap", sum(bool(c["osm"]) for c in stay), "two sources", sum(len(c["src"]) > 1 for c in stay), "sorts", collections.Counter(c["sort"] for c in stay))
    if report:
        for c in sorted(cand, key=lambda c: (c["no"], c["craft"])):
            print(c["no"] or "STAYS", "|", c["craft"], c["name"], "|", c["area"], "m2", c["h"], "m sort", c["sort"], [round(v, 4) for v in back(c["x"], c["z"])[::-1]], "osm", c["osm"], sorted(c["src"]), sorted(c["made"]), round(c["sure"], 2), len(c["beside"]))


if __name__ == "__main__":
    main()
