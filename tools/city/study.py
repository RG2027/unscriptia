"""Where people can study and pray: gives every station area the college, the school and the house of worship that really stand near its lanes.

  python tools/city/study.py [folder of tiles] [suburbs.json] [--as=<suburbs.json that is live>]      run it after build.py; it may run twice

Names and positions are the boards of the finished tiles, so the name hangs where people go. Places get new ids only (<area>_college), or fill a gap; a wrong name (a tower called "... Mansion" as the temple) is
corrected, and the place moves with it. All others stay as they are: saved worlds know them. With --as, every college, school and temple that is live stays where it is, as long as no house stands on the spots where its people stand.
"""
import gzip
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

import keep

COLLEGE = re.compile(r"college|university|institute of|polytechnic|\biit\b|\bvjti\b|mahavidyala", re.I)
SCHOOL = re.compile(r"school|vidyala|vidya ?mandir|convent|high ?sch|academy|balmandir|shala\b", re.I)
NO = re.compile(r"class(es)?\b|coaching|tuition|driving|dance|play ?group|nursery|pre-?school|kindergarten|kids|music|yoga|swimming|hostel|canteen|ground|staff|quarters|road|bus|station|chs|society|junior college of driving|gate\b|computer|beauty|hospital|cafe|store|book|parking|alumni|account|catering|acting|makeup|language|make-up|skating|chess|cricket|football|karate|tution|art gallery|digital|trading|stock|\bpace\b|\bias\b|laptop|training|banking|london|pre ?primary|home alike|fashion|play|foundation|islamic", re.I)
GOD = re.compile(r"mandir|temple|church\b|masjid|mosque|derasar|gurud?wara|dargah|cathedral|chapel|jinalay|agiary|fire temple|buddh?a vihar|basilica|kovil|sthanak|agyari|shrine", re.I)
NOT_GOD = re.compile(r"school|vidya|garden|park|mansion|natya|kala ?mandir|chs|avenue|lake|ground|cemetery|chawl|college|connon|road$|vyayam|hotel|harsh|academy|hall|sahitya|co-?op|society|station|market|building|apartment|tower", re.I)
# The house of worship that people name first at that station.
KNOWN = dict(andheri=r"gaondevi|gavdevi|jama masjid", vileparle=r"parleshwar", prabhadevi=r"siddhivinayak", mahalaxmi=r"mahala[kx]s?h?mi", titwala=r"ganesh|ganpati|siddhivinayak", vadala=r"ram mandir|vitthal", bandra2=r"mount mary|st\.? peter", mahim=r"st\.? michael|dargah", rammandir=r"ram mandir", virar=r"jivdani",
             matunga=r"asthika|kochu guruvay|shankar math", nerul=r"balaji", mulund=r"balaji|balrajeshwar", thane=r"kopineshwar", dombivli=r"ganesh|ganpati", chembur=r"ahobila|ayyappa|murugan", sion=r"shiv|hanuman", marinelines=r"mumbadevi|jama", masjid=r"jama masjid|minara|zakaria", juinagar=r"mandir|temple", churchgate=r"st\.? thomas|cathedral")
r2 = lambda v: round(float(v), 2)
PLACE = 45  # metres from the lane to the board


def main():
    root = keep.ROOT
    live = {a["id"]: a for v in sys.argv if v.startswith("--as=") for a in json.loads(Path(v[5:]).read_text(encoding="utf8"))["areas"]}
    sys.argv = [v for v in sys.argv if not v.startswith("--as=")]
    server = json.loads((Path(sys.argv[2]) if len(sys.argv) > 2 else keep.SERVER).read_text(encoding="utf8"))
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else keep.CITY / server["city"]["v"]
    tiles = keep.read(folder)
    signs = [s for T in tiles.values() for s in T["s"] if s[5] in (5, 6, 19) or s[5] < 10 and (COLLEGE.search(s[6]) or GOD.search(s[6]))]
    st = STRtree([Point(s[0], s[2]) for s in signs])
    houses = [Polygon(b[2][0]).buffer(0) for T in tiles.values() for b in T["b"]]
    ht = STRtree(houses)
    find_ = json.loads(gzip.decompress((folder / "find.json").read_bytes()))["items"]
    ft = STRtree([Point(i[2], i[3]) for i in find_])

    def full_name(s):
        """The board has room for 34 letters; the search knows the whole name."""
        near = [find_[int(j)][0] for j in ft.query(Point(s[0], s[2]), "dwithin", distance=120)]
        return min((n for n in near if n.lower().startswith(s[6].lower()) and len(n) <= 60), key=len, default=s[6])
    log, extra = [], json.loads((root / "server/unscriptia/world/extra.json").read_text(encoding="utf8"))
    for a in server["areas"]:
        sid, g = a["id"], a["graph"]
        n, e = g["n"], g["e"]
        P = [(n[i], n[i + 1]) for i in range(0, len(n), 2)]
        adj = [[] for _ in P]
        for p, q in zip(e[::3], e[1::3]):
            adj[p].append(q), adj[q].append(p)
        import heapq
        far, heap = {0: 0.0}, [(0.0, 0)]
        while heap:
            d, p = heapq.heappop(heap)
            for q in adj[p] if d <= far[p] else ():
                if (c := d + math.dist(P[p], P[q])) < far.get(q, 1e9):
                    far[q] = c
                    heapq.heappush(heap, (c, q))
        lanes = [(p, q, w % 1000 / 10, w // 1000) for p, q, w in zip(e[::3], e[1::3], e[2::3]) if min(p, q) >= g["road"] and math.dist(P[p], P[q]) > .3 and p in far and q in far]
        lt = STRtree([LineString([P[p], P[q]]) for p, q, _, _ in lanes])
        full = [(s["x"], s["z"]) for k in ("visit", "work") for v in a[k].values() for s in v] + [(s["x"], s["z"]) for s in a["tickets"]] + [h["door"] for k in ("homes", "plots", "nooks") for h in a[k]] + [tuple(b[:2]) for b in a["benches"]]
        full += [(p["x"], p["z"]) for p in a["places"].values() if p["style"] == "stall"] + [tuple(b[:2]) for b in a["booths"]] + [(s["x"], s["z"]) for q in extra["places"].values() if q["place"]["area"] == sid for s in (*q["visit"], *q["work"])]

        def find(match, no, known=None):
            c = []
            for j in st.query(Point(a["x"], a["z"]), "dwithin", distance=2000):
                s = signs[int(j)]
                if not match.search(s[6]) or no.search(s[6]) or len(s[6]) < 6:
                    continue
                k = lt.query_nearest(Point(s[0], s[2]), max_distance=PLACE, return_distance=True)
                if len(k[0]):
                    d = min(far[p] for p in lanes[int(k[0][0])][:2])
                    if d < 1700:
                        c.append((d + (0 if match is not COLLEGE or re.search(r"college|univ|mahavid", s[6], re.I) else 500) + 3 * float(k[1][0]) - (1500 if known and re.search(known, s[6], re.I) and d < 1500 else 0), s[6], s))
            return [s for _, _, s in sorted(c)[:6]]

        def spots(s, want):
            """Standing places along the lanes near the board, on the edge of the lane and clear of houses, looking at the house."""
            out, all_ = [], sorted((lt.geometries[int(j)].distance(Point(s[0], s[2])), int(j)) for j in lt.query(Point(s[0], s[2]), "dwithin", distance=PLACE + 15))
            c = []
            for d, j in all_:
                p, q, half, cls = lanes[j]
                L = math.dist(P[p], P[q])
                ux, uz = (P[q][0] - P[p][0]) / L, (P[q][1] - P[p][1]) / L
                for k in range(int(L / 1.6) + 1):
                    t = min(L, .5 + k * 1.6)
                    for side in (1, -1):
                        o = max(.25, half - .35) * side
                        x, z = P[p][0] + ux * t - uz * o, P[p][1] + uz * t + ux * o
                        c.append((math.hypot(x - s[0], z - s[2]), x, z))
            for d, x, z in sorted(c):
                if all(math.hypot(x - u, z - v) > 1.25 for u, v in full) and all(math.hypot(x - u["x"], z - u["z"]) > 1.35 for u in out) and not len(ht.query(Point(x, z), "dwithin", distance=.35)):
                    out.append(dict(x=r2(x), z=r2(z), face=round(math.atan2(s[0] - x, s[2] - z), 3), pose="stand"))
                    if len(out) == want:
                        break
            return out

        def put(kind, s):
            v = spots(s, 9)
            if len(v) < 6:
                return False
            key = f"{sid}_{kind}"
            # the middle of the house behind the board
            j = ht.query_nearest(Point(s[0], s[2]), max_distance=2)
            c = houses[int(j[0])].representative_point() if len(j) else Point(s[0], s[2])
            b = houses[int(j[0])].bounds if len(j) else None
            w, d = (max(6, min(120, round(b[2] - b[0]))), max(6, min(120, round(b[3] - b[1])))) if b else (30, 24)
            a["places"][key] = dict(name=full_name(s), x=r2(c.x), z=r2(c.y), w=w, d=d, face=0, style="shop")
            a["visit"][key], a["work"][key] = [q for i, q in enumerate(v) if i not in (1, 4)][:7], [dict(q, face=round(math.remainder(q["face"] + math.pi, math.tau), 3)) for i, q in enumerate(v) if i in (1, 4)]
            full.extend((q["x"], q["z"]) for q in v)
            return True
        have = a["places"]
        name = lambda k: have.get(f"{sid}_{k}", {}).get("name", "")
        for kind, match, no, known in (("college", COLLEGE, NO, None), ("school", SCHOOL, re.compile(NO.pattern + "|college|vidyapeeth", re.I), None), ("temple", GOD, NOT_GOD, KNOWN.get(sid))):
            key = f"{sid}_{kind}"
            if key in live.get(sid, {}).get("places", ()):
                q = live[sid]
                if not len(ht.query([Point(s["x"], s["z"]) for s in q["visit"][key] + q["work"][key]], "dwithin", distance=.3)[0]):
                    a["places"][key], a["visit"][key], a["work"][key] = q["places"][key], q["visit"][key], q["work"][key]
                    full.extend((s["x"], s["z"]) for s in q["visit"][key] + q["work"][key])
                    continue
                print("a house stands where people stood", key)
            old = name(kind)
            good = old and (match.search(old) and not (NOT_GOD if kind == "temple" else NO).search(old)) if kind != "college" else bool(old)
            if kind == "school" and old and (SCHOOL.search(old) or COLLEGE.search(old)) and not re.search(r"ground|cricket", old, re.I):
                good = True
            if good:
                continue
            for s in find(match, no, known):
                if s[6] != name("school") and s[6] != name("college") and put(kind, s):
                    log.append((sid, kind, old, s[6]))
                    break
    (Path(sys.argv[2]) if len(sys.argv) > 2 else keep.SERVER).write_text(json.dumps(server, separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    for q in log:
        print(*q, sep=" | ")
    for k in ("school", "college", "temple"):
        print(k, sum(f"{a['id']}_{k}" in a["places"] for a in server["areas"]), "of", len(server["areas"]))


if __name__ == "__main__":
    main()
