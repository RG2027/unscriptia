"""The railway lines that are not the Western one: Central (CSMT to Asangaon), its branch from Kalyan to Badlapur, Harbour (CSMT to Panvel), Trans-Harbour (Thane to Nerul) with its branch
from Turbhe to Vashi, and the line from Nerul to Uran, followed along the real rails.

A corridor is a centre line with a point every 25 m of s (metres from CSMT, Thane or Nerul), and for each of its tracks how far it lies to the left of that line
when one travels away from CSMT. Track 0 slow out, 1 slow in, 2 fast out, 3 fast in; where only two tracks lie, 2 and 3 are the same as 0 and 1.
"""
import collections
import heapq
import itertools
import math
import re

import numpy as np
import shapely
from shapely.geometry import LineString, Point
from shapely.ops import unary_union

STEP = 25
# Each line: the points it runs through (metres of the world, close to its rails), from s = 0; and up to which station it has four tracks.
THROUGH = {
    "C": [(-7690, -950), (-8951, -1266), (-10059, -1380), (-11687, -680), (-12880, -686), (-13578, -693), (-15330, -1200), (-16200, -1757), (-17321, -2511), (-19541, -3950), (-21485, -5551), (-23080, -7461), (-23756, -8595),
          (-26655, -10715), (-28520, -10707), (-30102, -11738), (-31402, -12651), (-33370, -13738), (-34880, -15733), (-35990, -18000), (-35320, -20705), (-35185, -22715), (-37629, -26363), (-38395, -27350), (-39325, -28573), (-40320, -31950),
          (-41298, -34879), (-43978, -36341), (-47089, -39598), (-53789, -41306), (-59317, -46375), (-62974, -50625), (-63230, -50765)],
    "H": [(-7700, -932), (-8242, -995), (-8951, -1246), (-9950, -1398), (-10568, -1892), (-11785, -1890), (-12789, -1784), (-14143, -2972), (-16065, -3430), (-18490, -4002), (-20020, -4492), (-21457, -5574), (-21559, -6730), (-21205, -7889), (-20361, -9406), (-19611, -11101), (-21285, -18144), (-21585, -19260),
          (-20470, -20187), (-17996, -20163), (-16698, -20268), (-16390, -22363), (-17153, -24481), (-16105, -26726), (-15097, -28263), (-13155, -31045)],
    "K": [(-40340, -31995), (-39611, -33870), (-38406, -35424), (-37540, -37646), (-32750, -43368), (-32030, -43980)],
    "T": [(-34682, -15193), (-34840, -15723), (-34287, -17668), (-31835, -18193), (-29436, -18541), (-27166, -18990), (-25715, -19443), (-22711, -20136), (-20470, -20201), (-19200, -20250), (-17996, -20191), (-17640, -20140)],
    "V": [(-22711, -20120), (-21593, -19260), (-21269, -18152), (-21163, -17909)],
    "U": [(-18270, -20160), (-18033, -20144), (-16690, -20257), (-13170, -21862), (-11535, -20821), (-9849, -19745), (-4240, -19923), (-3017, -17013), (-1146, -14540), (-820, -13266), (-815, -12670)],
}
# A line that leaves another one at a station: there its trains stand on the tracks of that line, and go over to their own behind the platforms. The other line, the station, and over which metres behind it they change.
BRANCH = {"K": ("C", (-40340, -31995), 160, 640), "V": ("T", (-22711, -20136), 160, 520)}
# Other stations where a line stands beside one that was there before it: they have its platforms, and get its trains.
HUBS = {"T": ("thane", "juinagar", "nerul"), "V": ("sanpada", "vashi"), "U": ("nerul", "seawoods")}
LEAD = 450  # metres of the other line before that station: a train is longer than half a platform


def rails(ways, line):
    """Every piece of rail that carries passengers or could: (points, node ids, name)."""
    return [(line(e), e["nodes"], e["tags"].get("name", "")) for e in ways.values() if e["tags"].get("railway") == "rail" and len(e["geometry"]) > 1]


def guide(R, through, log):
    """The shortest way over the rails through all points, never round a sharp corner."""
    P, G = {}, collections.defaultdict(dict)
    for pts, ids, name in R:
        cost = 3 if re.search("siding|shed|depot|freight|port trust|JNPT|FCI|DFC", name, re.I) else 1
        whole = [(pts[0], ids[0])]
        for p, q, b in zip(pts, pts[1:], ids[1:]):  # a node at least every 15 metres
            m = int(math.dist(p, q) // 15)
            whole += [((p[0] + (q[0] - p[0]) * i / (m + 1), p[1] + (q[1] - p[1]) * i / (m + 1)), (whole[0][1], ids[-1], b, i)) for i in range(1, m + 1)] + [(q, b)]
        for (p, a), (q, b) in zip(whole, whole[1:]):
            P[a], P[b] = p, q
            if a != b:
                G[a][b] = G[b][a] = math.dist(p, q) * cost
    keys = list(P)
    xy = np.array([P[k] for k in keys])
    # A drawing with gaps: ends that nearly touch are joined.
    tree = shapely.STRtree(shapely.points(xy))
    for i, k in enumerate(keys):
        if len(G[k]) == 1:
            for j in tree.query(Point(P[k]), "dwithin", distance=4):
                if keys[j] not in G[k] and keys[j] != k:
                    G[k][keys[j]] = G[keys[j]][k] = math.dist(P[k], P[keys[j]]) + 1
    near = lambda p, r=45: [keys[i] for i in np.where(np.hypot(*(xy - p).T) < max(r, np.hypot(*(xy - p).T).min() + 1))[0]]
    out = []
    for a, b in zip(through, through[1:]):
        ends, best, prev, heap, n = set(near(b)), {}, {}, [], itertools.count()
        for k in near(a):  # each leg may start on the next track: the line is smoothed anyway
            best[k, None] = 0
            heapq.heappush(heap, (0, next(n), k, None))
        while heap:
            d, _, k, was = heapq.heappop(heap)
            if d > best[k, was]:
                continue
            if k in ends:
                break
            for m, w in G[k].items():
                if was is not None:
                    u, v = (P[k][0] - P[was][0], P[k][1] - P[was][1]), (P[m][0] - P[k][0], P[m][1] - P[k][1])
                    if u[0] * v[0] + u[1] * v[1] < .5 * math.hypot(*u) * math.hypot(*v):
                        continue
                e = d + w
                if e < best.get((m, k), 1e18):
                    best[m, k], prev[m, k] = e, (k, was)
                    heapq.heappush(heap, (e, next(n), m, k))
        else:
            raise SystemExit(f"no rails from {a} to {b}")
        way, s = [k], (k, was)
        while s in prev:
            s = prev[s]
            way.append(s[0])
        out += [P[q] for q in way[::-1]][1 if out else 0:]
    return out


def even(pts, step=STEP, smooth=0):
    L = LineString(pts)
    n = int(L.length // step)
    p = shapely.get_coordinates(shapely.line_interpolate_point(L, np.arange(n + 1) * step))
    if smooth:
        k = np.hanning(smooth + 2)[1:-1]
        k /= k.sum()
        w = smooth // 2
        pad = np.concatenate([2 * p[0] - p[w:0:-1], p, 2 * p[-1] - p[-2:-w - 2:-1]])
        p = np.stack([np.convolve(pad[:, i], k, "valid") for i in (0, 1)], 1)
    return p


def normals(p):
    """The left hand of someone who travels along p. North is -x, west is +z: left of north is west."""
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    return np.stack([t[:, 1], -t[:, 0]], 1)


def sections(p, R, wide=46):
    """For each point of the line the offsets of all rails that run along it: [(offset, name, piece)]."""
    n = normals(p)
    L = [LineString(q) for q, _, _ in R]
    cut = [LineString([a - b * wide, a + b * wide]) for a, b in zip(p, n)]
    tree, out = shapely.STRtree(L), [[] for _ in p]
    for i, j in tree.query(cut, "intersects").T:
        x = L[j].intersection(cut[i])
        for g in getattr(x, "geoms", [x]):
            q = g.centroid
            f = L[j].project(q)
            a, b = L[j].interpolate(max(0, f - 6)), L[j].interpolate(min(L[j].length, f + 6))
            d = math.dist((a.x, a.y), (b.x, b.y)) or 1
            if abs((b.x - a.x) * n[i][0] + (b.y - a.y) * n[i][1]) / d < .3:
                out[i].append((float((q.x - p[i][0]) * n[i][0] + (q.y - p[i][1]) * n[i][1]), R[j][2]))
    return [sorted(set((round(o, 2), m) for o, m in c), reverse=True) for c in out]


def follow(sec, k, price, start=None, end=None):
    """The k tracks through all sections: the cheapest path of ordered k-tuples, where a jump costs and a wrong track costs."""
    back, states, cost = [], [], None
    for i, c in enumerate(sec):
        o = []
        for v, m in c:
            if not o or o[-1][0] - v > 1.6:
                o.append((v, m))
        if len(o) < k:  # nothing drawn here: the tracks of the last section go on
            S = states[-1] if states else np.array([[2.2 - 4.4 * j for j in range(k)]])
            own = np.full(len(S), 6.0)
        else:
            o = sorted(o, key=lambda q: price(i, *q))[:13]
            o.sort(key=lambda q: -q[0])
            pr = [price(i, *q) for q in o]
            idx = list(itertools.combinations(range(len(o)), k))
            S = np.array([[o[j][0] for j in t] for t in idx])
            own = np.array([sum(pr[j] for j in t) for t in idx])
            gap = -np.diff(S, axis=1)
            own += (gap < 3.2).sum(1) * 6 + (np.clip(gap[:, ::2] - 14, 0, None)).sum(1) * .15
        if cost is None:
            cost, b = own, np.zeros(len(S), int)
        else:
            d = np.abs(S[:, None, :] - states[-1][None, :, :])
            t = (np.minimum(d, 1.2) * .25 + np.clip(d - 1.2, 0, 7) * 2.5).sum(2) + cost[None, :]
            b = t.argmin(1)
            cost = t[np.arange(len(S)), b] + own
        states.append(S)
        back.append(b)
    j, out = int(cost.argmin()), []
    for S, b in zip(states[::-1], back[::-1]):
        out.append(S[j])
        j = b[j]
    return np.array(out[::-1])


BAD = dict(C=r"Western|Delhi|Harbour|Metro|Vasai|Carshed|Shed|Siding|Freight|Tunnel|Port|Pune Railway \(5|JNPT", K=r"Western|Delhi|Harbour|Metro|Vasai|Carshed|Shed|Siding|Freight|Tunnel|Port|JNPT", H=r"Trans|Uran|Siding|Carshed|Shed|Konkan|Freight|Vasai|Western|Port|Delhi",
           T=r"(?<!Trans-)Harbour|Uran|Siding|Carshed|Shed|Konkan|Freight|Vasai|Western|Port|Delhi|Central|Elevated|Bypass", V=r"Uran|Siding|Carshed|Shed|Konkan|Freight|Western", U=r"Harbour|Carshed|Shed|Konkan|Freight|JNPT|Western")
GOOD = dict(H="Harbour", T="Trans-Harbour", V="Trans-Harbour", U="Uran")
FOUR = dict(C=(-40320, -31950))  # four tracks up to here


def corridor(k, R, log=print, other=None, taken=()):
    """dict(p=centre line, o=offsets of the four tracks) for line k. `other`: a corridor whose tracks are already taken; near CSMT this one lies to its right. `taken`: other lines that keep their tracks."""
    way = guide(R, THROUGH[k], log)
    if k in BRANCH:  # it begins on the other line, before the station
        base = Curve(other)
        s0 = base.where(*BRANCH[k][1])[0]
        first = [tuple(base.at(s)) for s in range(int(s0 - LEAD), int(s0 + 120), STEP)]
        L = LineString(way)
        way = first + [q for q in way if L.project(Point(q)) > L.project(Point(first[-1])) + 60]
    p = even(way, STEP, 21)
    sec = sections(p, R)

    if taken:
        his = unary_union([c.track(j) for c in taken for j in range(4)])
        n_ = normals(p)
        sec = [[q for q in c if his.distance(Point(p[i] + n_[i] * q[0])) > 2] for i, c in enumerate(sec)]
    if other and k not in BRANCH:  # from CSMT to Sandhurst Road the Harbour line has the tracks on the left
        c, n = Curve(other), normals(p)
        for i in range(90):
            w = min((float((q - p[i]) @ n[i]) for j in (0, 1) for q in shapely.get_coordinates(c.track(j, 0, 2400).intersection(LineString([p[i] - n[i] * 60, p[i] + n[i] * 60])))), default=99)
            sec[i] = [q for q in sec[i] if q[0] < w - 2.5]

    def pricer(sec):
        rank = [{o: sum(1 for q, m in c if q > o + 1.5 and not re.search(BAD[k], m)) for o, _ in c} for c in sec]
        good = lambda n: k in "CK" and n or k in GOOD and GOOD[k] in n
        return lambda i, o, n: 9 if re.search(BAD[k], n) else (0 if good(n) else 1.2 if k in "CK" else .3 if i < 40 and k == "H" else 3) + (.3 * rank[i][o] if k in "CK" or i < 40 and k == "H" else abs(o) * .02)
    two = follow(sec, 2, pricer(sec))
    if k in FOUR:
        a = int(np.hypot(*(p - FOUR[k]).T).argmin()) + 8
        four = follow(sec[:a + 30], 4, pricer(sec))
        a += next(i for i in range(30) if abs(four[a + i, :2] - two[a + i]).max() < 1.2)
        o = np.concatenate([two, two], 1)
        o[:a] = four[:a]
        w = 1 / (1 + np.exp(-(np.arange(44) - 21.5) / 4.4))[:, None]  # the fast tracks run into the slow ones
        o[a:a + 44, 2:] = o[a:a + 44, :2] * w + (four[a - 1, 2:] - four[a - 1, :2] + o[a:a + 44, :2]) * (1 - w)
    else:
        o = np.concatenate([two, two], 1)
    if k in BRANCH:
        a0, b0 = (LEAD + v for v in BRANCH[k][2:])
        near = [base.track(j, s0 - LEAD - 200, s0 + b0 + 300) for j in range(4)]
        n = normals(p)
        for i in range(int(b0 // STEP) + 1):
            w = min(max((i * STEP - a0) / (b0 - a0), 0), 1)
            w = w * w * (3 - 2 * w)
            for j in range(4):
                x = shapely.get_coordinates(near[j].intersection(LineString([p[i] - n[i] * 60, p[i] + n[i] * 60])))
                if len(x):
                    o[i, j] = min(((q - p[i]) @ n[i] for q in x), key=abs) * (1 - w) + o[i, j] * w
    # The centre line runs in the middle of the slow tracks; everything is measured again from there.
    n = normals(p)
    t = [p + n * o[:, j:j + 1] for j in range(4)]
    q = even((t[0] + t[1]) / 2, STEP, 9)
    m, out = normals(q), np.zeros((len(q), 4))
    for j in range(4):
        L = LineString(t[j])
        for i, (a, b) in enumerate(zip(q, m)):
            x = L.intersection(LineString([a - b * 60, a + b * 60]))
            out[i, j] = min(((g.centroid.x - a[0]) * b[0] + (g.centroid.y - a[1]) * b[1] for g in getattr(x, "geoms", [x]) if not g.is_empty), key=lambda v: abs(v - (out[i - 1, j] if i else 0)), default=out[i - 1, j] if i else 2.2 - 4.4 * (j % 2))
        out[:, j] = np.convolve(np.pad(out[:, j], 1, mode="edge"), np.ones(3) / 3, "valid")
    # Drawn tracks may lie too close for two trains to pass: 4.4 metres between their middles at least.
    last = next((i for i in range(len(q)) if abs(out[i, 2] - out[i, 0]) < 1), len(q)) - (24 if k in FOUR else 4) if k in FOUR or k in BRANCH else 0
    for _ in range(40):
        for a, b in ((0, 1), (1, 2), (2, 3)):
            rows = slice(0, None if (a, b) == (0, 1) else max(0, last))
            gap = np.clip(4.4 - (out[rows, a] - out[rows, b]), 0, None) / 2
            out[rows, a] += gap
            out[rows, b] -= gap
    if k in BRANCH:
        out[last + 6:, 2:] = out[last + 6:, :2]
    elif k not in FOUR:
        out[:, 2:] = out[:, :2]
    else:
        out[last + 24:, 2:] = out[last + 24:, :2]
    for j in range(4):
        out[:, j] = np.convolve(np.pad(out[:, j], 2, mode="edge"), np.array([1, 2, 3, 2, 1]) / 9, "valid")
    log("corridor", k, "is", len(q) * STEP, "m long; tracks 1 to 2 are", np.round(np.percentile(out[:, 0] - out[:, 1], [0, 5, 50, 95, 100]), 1).tolist(), "m apart, 2 to 3", np.round(np.percentile(out[:, 1] - out[:, 2], [0, 5, 50, 95, 100]), 1).tolist())
    more = np.arange(1, 5)[:, None]  # 100 m straight on at both ends: a train is longer than the way to the buffers
    q, out = np.concatenate([q[0] + (q[0] - q[3]) / 3 * more[::-1], q, q[-1] + (q[-1] - q[-4]) / 3 * more]), np.pad(out, ((4, 4), (0, 0)), mode="edge")
    return dict(p=q, o=out)


class Curve:
    """Positions along a corridor: s and metres to the left <-> the world."""

    def __init__(self, c):
        self.p, self.o = np.asarray(c["p"], float), np.asarray(c["o"], float)
        self.n, self.L = normals(self.p), LineString(self.p)
        self.end, self.y = (len(self.p) - 1) * STEP, np.asarray(c.get("y", np.zeros(len(self.p))), float)

    def _mix(self, a, s):
        f = min(max(s / STEP, 0), len(a) - 1.001)
        i = int(f)
        return a[i] + (a[i + 1] - a[i]) * (f - i)

    def at(self, s, left=0.0):
        n = self._mix(self.n, s)
        n = n / math.hypot(*n)
        return self._mix(self.p, s) + n * left

    def ang(self, s):
        """The turn of a station here: local -x along the line, local +z to its left. World = x + lx cos + lz sin, z - lx sin + lz cos."""
        n = self._mix(self.n, s)
        return math.atan2(n[0], n[1])

    def off(self, k, s):
        return float(self._mix(self.o, s)[k])

    def track(self, k, a=0, b=None):
        n = np.arange(max(0, int(a // STEP)), min(len(self.p), int((b if b is not None else self.end) // STEP) + 2))
        return LineString(self.p[n] + self.n[n] * self.o[n, k:k + 1])

    def where(self, x, z):
        """(s, left) of a point."""
        s = self.L.project(Point(x, z))
        c, n = self._mix(self.p, s), self._mix(self.n, s)
        return s, float((x - c[0]) * n[0] + (z - c[1]) * n[1])

    def heights(self, bridges, flat=(), top=6.2, slope=.02):
        """How high the track lies above the ground: up on long bridges and viaducts, with a gentle climb on both sides."""
        if self.y.any() or not bridges:
            return
        near = shapely.STRtree(bridges).query(shapely.points(self.p), "dwithin", distance=9)[0]
        on = np.isin(np.arange(len(self.p)), near)
        a = 0
        while a < len(on):  # what is shorter than 90 metres is a road under the line: that road goes down, not the train up
            b = a
            while b < len(on) and on[b] == on[a]:
                b += 1
            if on[a] and b - a < 4:
                on[a:b] = False
            a = b
        far = np.array([np.abs(np.where(on)[0] - i).min(initial=9999) * STEP for i in range(len(on))])
        self.y = np.clip(top - far * slope, 0, top)
        for s in flat:  # stations stand on the ground, except the upper one of Sandhurst Road
            self.y = np.minimum(self.y, np.clip((np.abs(np.arange(len(self.y)) * STEP - s) - 180) * slope * 1.4, 0, top))


def metro_stops(lines, label, at, named=()):
    """[name, x, z, angle, line] of every metro station on a viaduct that stands already."""
    import overture
    named = [(g, f"{'Navi Mumbai Metro' if 'Navi' in n else 'Metro'} Line {m[0].translate(str.maketrans('०१२३४५६७८९', '0123456789'))}") for g, n in named if (m := re.search(r"[1-9१-९]", n))]
    out, tree, seen = [], shapely.STRtree(lines), []
    for r, g in overture.rows("infrastructure", overture.BOX):
        t = dict(r["source_tags"] or ())
        if r["class"] != "subway_station" and t.get("station") != "subway" or t.get("construction") or t.get("railway") in ("construction", "proposed"):
            continue
        g = g.centroid
        p = Point(at(g.x, g.y))
        j = tree.query_nearest(p, max_distance=45, all_matches=False)
        name = label(dict(name=(r["names"] or {}).get("primary") or "", **({"name:en": en} if (en := dict((r["names"] or {}).get("common") or ()).get("en")) else {})))
        if not len(j) or not name or any(q.distance(p) < 150 for q in seen):
            continue
        seen.append(p)
        L = lines[int(j[0])]
        s = L.project(p)
        g = p
        q, a, b = L.interpolate(s), L.interpolate(max(0, s - 40)), L.interpolate(min(L.length, s + 40))
        out.append([name, round(q.x, 1), round(q.y, 1), round(math.atan2(b.y - a.y, -(b.x - a.x)), 3), min(((q.distance(g), n) for q, n in named), default=(99, ""))[1]])
    return sorted(out)
