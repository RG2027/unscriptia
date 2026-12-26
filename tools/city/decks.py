"""How high the roads lie. The map only says where a bridge begins and ends, and on which level it is; the heights are worked out here.

A deck passes 7 m over the rails (trains and their wire need 5.9) and 5.6 m over another road (1.1 of it is the deck itself). From there it falls as gently as the kind of road allows, over the end of the
bridge into the road before it, and into every road that joins on the way: so all roads that meet at a point meet at one height, and none ends in the air.
"""
import collections
import heapq
import re

import numpy as np
import shapely
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

RAIL, ROAD, TOP = 7.0, 5.6, 6.4
# Metres of one carriageway of the big roads, from their number of lanes (3.3 m each). The map has no lanes.
WIDE = [(r"^western express h|^weh\b", 16), (r"^eastern express h|^eeh\b", 14.5), (r"eastern freeway", 8.5), (r"sea ?link", 14), (r"coastal road", 13.5), (r"sion.{0,3}panvel", 14.5), (r"thane.{0,3}belapur", 13), (r"ghod ?bunder", 13), (r"palm beach", 10.5),
        (r"jogeshwari.{0,3}vikh?roli|^jvlr", 10.5), (r"santa ?cruz.{0,3}chembur|^sclr", 9), (r"^(new )?link r(oa)?d", 10.5), (r"annie besant", 10.5)]


def slope(r):
    return .5 if r["c"] >= 6 else .07 if r["h"].endswith("_link") else (.05, .055, .06, .075, .075, .075)[r["c"]]


def widths(roads, stalls):
    """The big roads as wide as they are, as far as their neighbour and the stalls beside them leave room."""
    big = [i for i, r in enumerate(roads) if r["c"] <= 2 and not r["h"].endswith("_link")]
    lines = [LineString(roads[i]["p"]) for i in big]
    for i in big:
        for rule, w in WIDE:
            if re.search(rule, roads[i]["name"], re.I):
                roads[i]["want"] = w if roads[i]["one"] else w * 1.9
                break
    tree, st, n = STRtree(lines), STRtree(stalls) if stalls else None, 0
    for i, g in zip(big, lines):
        r = roads[i]
        if r.get("want", 0) <= r["w"]:
            continue
        w = r["want"]
        for f in (.25, .5, .75):
            q = g.interpolate(f, normalized=True)
            for j in tree.query(q, "dwithin", distance=w):
                o = roads[big[j]]
                if big[j] != i and o["lift"] == r["lift"] and not {o["a"], o["b"]} & {r["a"], r["b"]}:
                    d = lines[j].distance(q)
                    if d > 3:
                        w = min(w, 2 * d - max(o["w"], min(d, o.get("want", 0))))
        if w <= r["w"]:
            continue
        if st:
            j = st.query_nearest(g, max_distance=w, return_distance=True)
            if len(j[1]):
                w = min(w, 2 * (j[1][0] - 1.6))
        if w > r["w"]:
            r["w"], n = min(25, w), n + 1
    return n


def climb(roads, rails, foot_zone, edge, log):
    """Sets r["y"], the height at every point of r["p"], for all bridges and for the roads that climb to them (r["ramp"])."""
    length = [LineString(r["p"]).length for r in roads]
    arms = collections.defaultdict(list)
    for i, r in enumerate(roads):
        arms[r["a"]].append(i), arms[r["b"]].append(i)
    up = [i for i, r in enumerate(roads) if r["lift"]]
    where = {n: q for i in up for n, q in ((roads[i]["a"], roads[i]["p"][0]), (roads[i]["b"], roads[i]["p"][-1]))}
    # --- as far as nothing passes below: a bridge climbs from its ends, up to its level. A footbridge also has stairs to the platforms, but over the railway it stays above the trains. ---
    dist = {}
    for n, q in where.items():
        ups = [i for i in arms[n] if roads[i]["lift"]]
        flat = len(ups) < len(arms[n]) or len(arms[n]) == 1 and roads[ups[0]]["c"] <= 5 and edge.distance(Point(q)) > 30
        if flat and not (all(roads[i]["c"] >= 6 for i in ups) and foot_zone.contains(Point(q))):
            dist[n] = 0.0
    heap = sorted((0.0, n) for n in dist)
    while heap:
        d, n = heapq.heappop(heap)
        if d > dist[n]:
            continue
        for i in arms[n]:
            if roads[i]["lift"]:
                m = roads[i]["b"] if roads[i]["a"] == n else roads[i]["a"]
                if d + length[i] < dist.get(m, 1e9):
                    dist[m] = d + length[i]
                    heapq.heappush(heap, (d + length[i], m))
    base = lambda i: .5 if roads[i]["c"] >= 6 else .062
    top = lambda i: TOP * roads[i]["lift"]
    low = {n: min(min(top(i), dist.get(n, 200) * base(i)) for i in arms[n] if roads[i]["lift"]) for n in where}
    # --- what passes below ---
    cars = [i for i in up if roads[i]["c"] <= 5]
    g = np.array([LineString(roads[i]["p"]) for i in cars], dtype=object)
    need = []  # road, metres along it, the road below or None for rails, metres along that
    rt = STRtree(rails)
    for a, b in rt.query(g, "crosses").T:
        for p in shapely.get_parts(shapely.intersection(g[a], rails[b])):
            need.append((cars[a], g[a].project(p.centroid), None, 0))
    under = [i for i, r in enumerate(roads) if r["c"] <= 5]
    ug = np.array([LineString(roads[i]["p"]) for i in under], dtype=object)
    for a, b in STRtree(ug).query(g, "crosses").T:
        i, j = cars[a], under[b]
        if roads[i]["lift"] > roads[j]["lift"]:
            for p in shapely.get_parts(shapely.intersection(g[a], ug[b])):
                need.append((i, g[a].project(p.centroid), j, ug[b].project(p.centroid)))
    per = collections.defaultdict(list)
    high = {}

    def height(i, s):
        r, L = roads[i], length[i]
        k = slope(r)
        y = max(0, high.get(r["a"], 0) - s * k, high.get(r["b"], 0) - (L - s) * k, *(h - abs(s - t) * k for t, h in per[i]))
        if r["lift"]:
            y = max(y, min(top(i), low[r["a"]] + s * base(i), low[r["b"]] + (L - s) * base(i)))
        return y
    for go in range(5):
        want = [(i, s, RAIL if j is None else height(j, t) + (ROAD if roads[j]["c"] <= 4 else 4.6)) for i, s, j, t in need]
        per.clear()
        for i, s, h in want:
            per[i].append((s, min(h, 24)))
        high = {n: y for n, y in low.items() if any(roads[i]["c"] <= 5 and roads[i]["lift"] for i in arms[n])}
        for i, hs in per.items():
            for s, h in hs:
                for n, d in ((roads[i]["a"], s), (roads[i]["b"], length[i] - s)):
                    high[n] = max(high.get(n, 0), h - d * slope(roads[i]))
        heap = sorted((-y, n) for n, y in high.items() if y > 0)
        while heap:
            y, n = heapq.heappop(heap)
            y = -y
            if y < high[n]:
                continue
            for i in arms[n]:
                if roads[i]["c"] <= 5:
                    m, h = roads[i]["b"] if roads[i]["a"] == n else roads[i]["a"], y - length[i] * slope(roads[i])
                    if h > max(.05, high.get(m, 0)):
                        high[m] = h
                        heapq.heappush(heap, (-h, m))
        if go and max((abs(b[2] - a[2]) for a, b in zip(last, want)), default=0) < .1:
            break
        last = want
    n = 0
    for i, r in enumerate(roads):
        if not r["lift"] and (r["c"] > 5 or max(high.get(r["a"], 0), high.get(r["b"], 0)) < .12):
            continue
        p = LineString(r["p"]).segmentize(9 if r["lift"] else 7)
        extra = sorted({t for t, _ in per[i]})
        if extra:  # a point right over what passes below
            s = sorted({round(p.project(Point(q)), 3) for q in p.coords} | {round(t, 3) for t in extra})
            p = LineString([p.interpolate(t) for k, t in enumerate(s) if not k or t - s[k - 1] > .5 or k == len(s) - 1])
        L = p.length
        r["p"] = list(p.coords)
        q = [0.0]
        for a, b in zip(r["p"], r["p"][1:]):
            q.append(q[-1] + float(np.hypot(a[0] - b[0], a[1] - b[1])))
        r["y"] = [round(height(i, s * length[i] / (L or 1)), 2) for s in q]
        if not r["lift"]:
            r["ramp"] = True
            r.pop("zebra", None)
            n += 1
    lost = sum(RAIL - height(i, s) > .1 for i, s, j, _ in need if j is None)
    log("bridges", len(up), "| roads that climb to them", n, "| passing over rails", sum(q[2] is None for q in need), "over roads", sum(q[2] is not None for q in need), "| too low", lost)
