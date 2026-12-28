"""Where people eat, shop and work in the streets: gives every station area two restaurants, a cafe or snack bar, a bakery or sweet shop, a shop for clothes, shoes or presents, a hospital
and an office building that really stand there and have rooms behind their door.

  node tools/city/rooms.mjs points.json rooms.json          the points: python tools/city/eating.py --points points.json
  python tools/city/eating.py rooms.json                    writes server/unscriptia/world/doors.json; run it after build.py, study.py and trades.py

People walk along the lanes to the board and are inside from there on: whoever looks into the room sees them. Places that exist keep their id and stay where they are as long as their room is there.
"""
import heapq
import json
import math
import re
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

import keep

OUT = keep.ROOT / "server/unscriptia/world/doors.json"
REACH, LANE, SPOTS = 1100, 22, 7  # metres from the station, from the lane to the board, and how many can come at a time
# Chains have hundreds of doors in the city; the house round the corner is the better story, and nobody puts words about a brand into a cook's mouth.
CHAIN = re.compile(r"mcdonald|\bkfc\b|starbucks|domino|pizza hut|subway|burger king|baskin|barista|coffee day|\bccd\b|jumbo ?king|wow!? ?(momo|china)|lapino|theobroma|monginis|merwans|natural|haldiram|bikano|bata\b|metro shoes|mochi|"
                   r"puma|nike|adidas|reebok|skechers|crocs|levi|pantaloons|westside|zudio|zara|h ?& ?m\b|max fashion|lifestyle|trends|biba|fabindia|manyavar|raymond|arrow|peter england|van heusen|allen solly|louis|us polo|tommy|calvin|dutti|"
                   r"forever|tanishq|kalyan|malabar gold|caratlane|bluestone|titan|lenskart|benetton|tissot|fastrack|jockey|timberland|go colors|go fashion|cantabil|vijay sales|croma|reliance|amul|mother dairy|blue tokai|third wave|chaayos|social\b|hard rock|taj\b|marriott|hyatt|ginger|\boyo\b|treebo|fabhotel|swiggy|zomato|faasos|behrouz|eatsure|cloud|kitchens?@", re.I)
ODD = re.compile(r"\b(institute|private|market|exports?|solutions?|yog|lens\w*|technolog\w*|corporate|xerox|limited|p\.v\.t|office|pvt|ltd|llp|caterers?|catering|tiffin|industr|enterprise|trad(ing|ers)|agency|agencies|distribut|wholesale|factory|godown|consult|academy|class(es)?|school|clinic|dr\.?|hospital|optic|eye|vision|repair|cyber|gaming|lodge|bar|wine|permit|beer|lounge|pub|hookah|massage|spa|gym|bank|atm)\b", re.I)
PRESENTS = re.compile(r"gift|book|stationer|toys?\b|novelt|general stores?|card|handicraft|frame|fancy|bangle", re.I)  # of the shops for everything only those where one finds a present
TELLS = dict(r=r"restaurant|dhaba|lunch|dining|bhojan|hotel|veg|khana|thali|udupi|chinese|biryani|darbar", c=r"cafe|café|coffee|irani|chai", q=r"snack|fast ?food|misal|vada|pav|chaat|bhel|frank|sandwich|momo|pizza|roll", k=r"bak|cake|sweet|mitha|farsan|ice|dairy|juice|patis",
             f=r"saree|sari|cloth|wear|garment|fashion|dress|boutique|textile|kurt|tailor|collection|creation", h=r"shoe|foot ?wear|chappal", j=r"jewel", u=r".")  # a name that says what the house is comes first
# What a house is known for, by its name; else one of the usual dishes. Dish, coins.
DISH = [(r"thali|bhojan", ("thali", 7)), (r"persia|irani? ", ("berry pulao", 8)), (r"dosa|idli|udupi|south|madras|sagar|shetty|sai krishna|tamil|chettinad|appam|kerala", ("masala dosa", 5)), (r"pizza", ("pizza", 7)), (r"biryani|biriyani|lazzat|mughlai|delhi darbar|noor|shalimar", ("biryani", 7)), (r"chin(a|ese)|wok|noodle|mao|dragon|hakka|japan|tokyo|thai\b", ("noodles", 6)),
        (r"momo|dim ?sum|tibet", ("momos", 5)), (r"malvan|gomantak|konkan|fish|sea ?food|coastal|goa", ("fish thali", 8)), (r"punjab|dhaba|tandoor|amritsar|sher", ("sarson ka saag", 7)), (r"kebab|kabab|grill|bbq|barbe", ("seekh kebab", 7)), (r"misal", ("misal pav", 5)), (r"frank|roll|shawarma", ("kathi roll", 5)),
        (r"vada", ("vada pav", 3)), (r"pav ?bhaji", ("pav bhaji", 6)), (r"bhel|chaat|pani ?puri|sev", ("sev puri", 4)), (r"sandwich", ("sandwich", 4)), (r"juice|shake", ("juice", 3)), (r"ice ?cream|kulfi|falooda", ("falooda", 4)), (r"irani|boulangerie", ("brun maska", 3)), (r"chai|tea\b", ("masala chai", 2)), (r"cake|pastr|patiss", ("cake", 5)),
        (r"baker|bread|bakes", ("khari", 3)), (r"sweet|mitha|farsan|halwa|dairy|dugdh|jalebi", ("jalebi", 3))]
USUAL = dict(r=[("thali", 7), ("pav bhaji", 6), ("biryani", 7), ("paratha", 6), ("masala dosa", 5), ("fried rice", 6), ("tawa pulao", 6)], c=[("coffee", 4), ("cappuccino", 5), ("cold coffee", 4), ("sandwich", 4)], q=[("vada pav", 3), ("sev puri", 4), ("misal pav", 5), ("samosa", 3)], k=[("cake", 5), ("mithai", 4), ("khari", 3), ("jalebi", 3)],
             f=[("kurta", 10), ("saree", 14), ("shirt", 9), ("salwar suit", 12), ("dupatta", 6)], h=[("sandals", 7), ("leather shoes", 12), ("chappals", 6)], u=[("gift box", 6), ("photo frame", 5), ("notebook", 3)], j=[("earrings", 12), ("silver ring", 12), ("anklet", 9)])
WEAR = [(r"saree|sari\b|silk", ("saree", 14)), (r"men'?s|shirt|tailor", ("shirt", 9)), (r"kid|child|baby", ("children's clothes", 7)), (r"kurt|ethnic|boutique", ("kurta", 10)), (r"book", ("book", 6)), (r"toy", ("toy", 5)), (r"stationer", ("notebook", 3))]
JOB = dict(r=("cook", "serving at {}"), c=("cook", "making coffee at {}"), q=("street cook", "cooking at {}"), k=("cook", "behind the counter of {}"), f=("tailor", "sewing at {}"), h=("clerk", "at the counter of {}"), u=("clerk", "at the counter of {}"), j=("clerk", "at the counter of {}"))
HOURS = dict(r=(8, 23.6), q=(8, 23.2), c=(8, 23), k=(8, 22.5), f=(10.5, 21.5), h=(10.5, 21.5), u=(10, 21.5), j=(11, 20.5))  # as in web/src/scene/units.ts
BEDS = ("H", "O")  # hospitals and offices: nothing is sold there, and the city pays who works in them, as it does in schools
WORKS = dict(H=[("nurse", "looking after the sick at {}"), ("doctor", "seeing patients at {}")], O=[("programmer", "fixing a program at {}"), ("clerk", "working through the files at {}")])
HOUSE = re.compile(r"\b(plaza|chambers?|arcade|cent(er|re)|square|house|park|building|towers?|bhavan|bhawan|complex|corporate|business|hub|\w*tech|premises|estate|heights)\b", re.I)  # names of an office building
BARE = {"Matoshree Maternity Hospital", "Rohit Nursing Home - Dahisar", "Sai Krupa Hospital", "Doctor Shirish Sheth Nursing Home", "Pikale Hospital", "K P Morwani Nursing Home", "Punamiya Hospital", "Aryan Group Hospital Diagnostics", "Shushrusha Hospital and ICU", "Lakshmi Hospital", "Mamta Nursing Home", "Aayushman Hospital", "Shreeyash Hospital"}  # no bed with a nurse on the ground floor of our drawing (server/tests/care.mjs says so)
NONE = re.compile(r"\b(research|yoga|rice|tattoo|dental|clinic|health\w*|special\w*|polytechnic|lodg\w*|boarding|tv|cosmetic|hotel|spa|ward|institute|cultural|community|sports?|training|coaching|marriage|party|electronics?|furniture|refilling|living|car|auto|service|temple|school|audio|toy|book)\b", re.I)
WANT = [("dine", "r"), ("dine2", "r"), ("cafe", "cq"), ("sweets", "k"), ("wear", "fhju"), ("ward", "H"), ("desk", "O")]
r2 = lambda v: round(float(v), 2)


def goods(name, k, luck):
    for word, dish in reversed(DISH) if k == "k" else DISH if k in "rcq" else WEAR if k in "fu" else ():  # a sweet shop is asked for sweets first
        if re.search(word, name, re.I):
            return dish
    return USUAL[k][luck % len(USUAL[k])]


def main():
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    if sys.argv[1] == "--points":
        return open(sys.argv[2], "w").write(json.dumps([[a["x"], a["z"], REACH] for a in server["areas"]]))
    every = json.loads(open(sys.argv[1], encoding="utf8").read())
    rooms = [q for q in every if q[1] in HOURS and 4 <= len(q[0]) <= 34 and not CHAIN.search(q[0]) and not ODD.search(q[0]) and re.search(r"[A-Za-z]{3}", q[0]) and q[5] >= 3 and q[6] >= 4.5]
    rooms = [q for q in rooms if (q[1] != "u" or PRESENTS.search(q[0])) and (q[1] not in "fhju" or not re.search(r"cafe|restaurant|hotel", q[0], re.I))]
    rooms += [q for q in every if q[1] in BEDS and q[0] not in BARE and 5 <= len(q[0]) <= 40 and re.search(r"[A-Za-z]{4}", q[0]) and q[5] * q[6] > 260 and not re.search(r"\b(pvt|ltd|flat|wing|hall \d|tower \d|camp|sra|chs|society|residenc|palace|psychiatr\w*|mental|piles|ivf|fertility|scan|cancer|aids|blood)\b", q[0], re.I) and (q[1] == "H" or HOUSE.search(q[0]) and not NONE.search(q[0]))]
    rt = STRtree([Point(q[2], q[3]) for q in rooms])
    old = json.loads(OUT.read_text(encoding="utf8"))["places"] if OUT.exists() else {}
    tiles = keep.read(keep.CITY / server["city"]["v"])
    houses = [Polygon(b[2][0]).buffer(0) for T in tiles.values() for b in T["b"]]
    ht = STRtree(houses)
    extra = json.loads((keep.ROOT / "server/unscriptia/world/extra.json").read_text(encoding="utf8"))
    out, used, short = {}, set(), []
    for a in server["areas"]:
        sid, g = a["id"], a["graph"]
        n, e = g["n"], g["e"]
        P = [(n[i], n[i + 1]) for i in range(0, len(n), 2)]
        adj = [[] for _ in P]
        for p, q in zip(e[::3], e[1::3]):
            adj[p].append(q), adj[q].append(p)
        far, heap = {0: 0.0}, [(0.0, 0)]
        while heap:
            d, p = heapq.heappop(heap)
            for q in adj[p] if d <= far[p] else ():
                if (c := d + math.dist(P[p], P[q])) < far.get(q, 1e9):
                    far[q] = c
                    heapq.heappush(heap, (c, q))
        lanes = [(p, q, w % 1000 / 10) for p, q, w in zip(e[::3], e[1::3], e[2::3]) if min(p, q) >= g["road"] and math.dist(P[p], P[q]) > .3 and p in far and q in far]
        lt = STRtree([LineString([P[p], P[q]]) for p, q, _ in lanes])
        full = [(s["x"], s["z"]) for k in ("visit", "work") for v in a[k].values() for s in v] + [(s["x"], s["z"]) for s in a["tickets"]] + [h["door"] for k in ("homes", "plots", "nooks") for h in a[k]] + [tuple(b[:2]) for b in a["benches"]]
        full += [(p["x"], p["z"]) for p in a["places"].values() if p["style"] == "stall"] + [tuple(b[:2]) for b in a["booths"]] + [(s["x"], s["z"]) for q in extra["places"].values() if q["place"]["area"] == sid for s in (*q["visit"], *q["work"])]

        def spots(q):
            """Where people stand who come to this door: on the edge of the lane, clear of houses and of everybody else, looking at the shop."""
            c = []
            for j in lt.query(Point(q[2], q[3]), "dwithin", distance=LANE + 14):
                p, w, half = lanes[int(j)]
                L = math.dist(P[p], P[w])
                ux, uz = (P[w][0] - P[p][0]) / L, (P[w][1] - P[p][1]) / L
                for k in range(int(L / 1.6) + 1):
                    t = min(L, .5 + k * 1.6)
                    for side in (1, -1):
                        o = max(.25, half - .35) * side
                        x, z = P[p][0] + ux * t - uz * o, P[p][1] + uz * t + ux * o
                        c.append((math.hypot(x - q[2], z - q[3]), x, z))
            got = []
            for d, x, z in sorted(c):
                if d < LANE + 14 and all(math.hypot(x - u, z - v) > 1.25 for u, v in full) and all(math.hypot(x - u["x"], z - u["z"]) > 1.3 for u in got) and not len(ht.query(Point(x, z), "dwithin", distance=.35)):
                    got.append(dict(x=r2(x), z=r2(z), face=round(math.atan2(q[2] - x, q[3] - z), 3), pose="stand"))
                    if len(got) == SPOTS:
                        break
            return got
        near = []
        for j in rt.query(Point(a["x"], a["z"]), "dwithin", distance=REACH):
            q = rooms[int(j)]
            k = lt.query_nearest(Point(q[2], q[3]), max_distance=LANE, return_distance=True)
            if not len(k[0]) or (d := min(far[p] for p in lanes[int(k[0][0])][:2])) > 1300:
                continue
            near.append((d + 4 * float(k[1][0]) - 12 * min(8, q[5]) - 8 * min(12, q[6]) + (0 if q[1] in BEDS or re.search(TELLS[q[1]], q[0], re.I) else 500), int(j)))  # near the station, close to the lane, and rather a room with some space
        near.sort()
        for kind, letters in WANT:
            key = f"{sid}_{kind}"
            was = old.get(key)
            c = [j for _, j in near if rooms[j][1] in letters and j not in used and all(math.hypot(rooms[j][2] - o["place"]["x"], rooms[j][3] - o["place"]["z"]) > 14 for o in out.values() if o["place"]["area"] == sid) and all(o["place"]["name"] != rooms[j][0] for o in out.values())]
            if was:
                c.sort(key=lambda j: rooms[j][0] != was["place"]["name"] or math.hypot(rooms[j][2] - was["place"]["x"], rooms[j][3] - was["place"]["z"]) > 6)
            for j in c[:25]:
                q, v = rooms[j], spots(rooms[j])
                if len(v) < 5:
                    continue
                if q[1] in BEDS:
                    out[key] = dict(place=dict(area=sid, name=q[0], x=q[2], z=q[3], w=6, d=8, face=q[4], style="shop", trade=q[1], **(dict(hours=(8, 21)) if q[1] == "O" else {})), visit=v[2:], work=[dict(s, face=round(math.remainder(s["face"] + math.pi, math.tau), 3)) for s in v[:2]], jobs=[[job, words.format(q[0])] for job, words in WORKS[q[1]]])
                    used.add(j)
                    full.extend((s["x"], s["z"]) for s in v)
                    break
                item, price = goods(q[0], q[1], sum(map(ord, q[0])))
                job, words = JOB[q[1]]
                out[key] = dict(place=dict(area=sid, name=q[0], x=q[2], z=q[3], w=q[5], d=q[6], face=q[4], style="shop", trade=q[1], hours=HOURS[q[1]]), visit=v[1:], work=[dict(v[0], face=round(math.remainder(v[0]["face"] + math.pi, math.tau), 3))], shop=[item, price], job=job, words=words.format(q[0]))
                used.add(j)
                full.extend((s["x"], s["z"]) for s in v)
                break
            else:
                short.append(key)
    OUT.write_text(json.dumps(dict(places=out), separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    print(len(out), "places;", len(short), "not found:", *short)


if __name__ == "__main__":
    main()
