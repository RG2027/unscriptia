"""The real bus routes on the real roads: numbers, ends, stops and how often they run, from the open timetable feed (GTFS) of BEST, TMT, KDMT, NMMT and VVMT.

  python tools/city/buses.py <folder with the unpacked gtfs.zip>    ->  web/public/bus/<version>/<cell>.json, web/src/scene/real/busmap.ts, tools/city/stops.json

Feed: github.com/croyla/mumbai-gtfs, gtfs.zip (licence MIT without the notice clause). It names the stops of each trip but not the way between them,
so the way is found on the roads of the built tiles: the shortest one from stop to stop that keeps to one-way roads and has the stops on its left.
A route is cut into cells of 2 km, so that a browser loads only what is near. Run it after build.py.
"""
import collections
import csv
import gzip
import hashlib
import heapq
import json
import math
import re
import shutil
import statistics
import sys
from pathlib import Path

import numpy as np
import shapely

from keep import CITY, ROOT, SERVER, read
from regions import at

CELL, REACH, TURN = 2000, 55, 1.0
SLOW = [1, 1, 1, 1.08, 1.35, 1.9]  # a bus keeps to the bigger roads
SMALL = {"Of", "The", "And", "To"}


def title(s):
    s = re.sub(r"\s+", " ", re.sub(r"\((UP|DOWN|U|D|To\b[^)]*|Towards\b[^)]*)\)?|\s*/\s*", " ", s, flags=re.I)).strip(" -")
    return " ".join(w.capitalize() if w.isupper() and len(w) > 4 else w for w in s.split())[:40]


def feed(folder):
    """The patterns: one for each number and pair of ends, the one with the most trips on a working day."""
    rows = lambda f: csv.DictReader(open(folder / f, encoding="utf8"))
    routes = {r["route_id"]: r for r in rows("routes.txt")}
    trips = {t["trip_id"]: t["route_id"] for t in rows("trips.txt") if "1" in t["service_id"].split(",")}
    stops = {s["stop_id"]: (title(s["stop_name"]), *at(float(s["stop_lon"]), float(s["stop_lat"]))) for s in rows("stops.txt")}
    calls = collections.defaultdict(list)
    with open(folder / "stop_times.txt", encoding="utf8") as f:
        reader = csv.reader(f)
        col = {n: i for i, n in enumerate(next(reader))}
        a, b, c, d = (col[k] for k in ("trip_id", "stop_id", "stop_sequence", "departure_time"))
        for q in reader:
            if q[a] in trips:
                h, m, _ = q[d].split(":")
                calls[q[a]].append((int(q[c]), q[b], int(h) * 60 + int(m)))
    seen = collections.defaultdict(list)
    for t, q in calls.items():
        q.sort()
        seen[trips[t], tuple(x[1] for x in q)].append((q[0][2], q[-1][2]))
    best = {}
    for (rid, seq), times in seen.items():
        r = routes[rid]
        key = (r["agency_id"], r["route_short_name"], stops[seq[0]][0], stops[seq[-1]][0])
        if len(seq) > 2 and (key not in best or len(times) > len(best[key][1])):
            best[key] = (seq, times)
    return best, stops


class Roads:
    def __init__(self, tiles):
        self.e, self.out, self.at = [], collections.defaultdict(list), {}
        for T in tiles.values():
            for c, fl, w, p, _ in T["r"]:
                if c > 5 or fl & 4 or len(p) < 2:
                    continue
                L = [0]
                for a, b in zip(p, p[1:]):
                    L.append(L[-1] + math.dist(a, b))
                if L[-1] < .3:
                    continue
                a, b = (tuple(round(v, 1) for v in q) for q in (p[0], p[-1]))
                n = len(self.e)
                self.e.append((a, b, p, L, c, w / 2, fl & 1))
                self.out[a].append((n, 1, b))
                if not fl & 1:
                    self.out[b].append((n, -1, a))
        # A bus keeps out of lanes that are too narrow for it, where there is another way.
        self.cost = [SLOW[c] * (2.5 if c > 3 and w < 1.4 else 1) for _, _, _, _, c, w, _ in self.e]
        self.shape = [shapely.LineString(q[2]) for q in self.e]
        self.tree = shapely.STRtree(self.shape)

    def near(self, x, z):
        """Where a bus may stand at a stop: (edge, way, metres along that way, cost). The stop is on the left of the bus."""
        P, out = shapely.Point(x, z), []
        for i in self.tree.query(P, "dwithin", distance=REACH):
            a, b, p, L, c, w, one = self.e[i]
            s, d = self.shape[i].project(P), self.shape[i].distance(P)
            q, r = self.shape[i].interpolate(max(0, s - 1)), self.shape[i].interpolate(min(L[-1], s + 1))
            side = (r.x - q.x) * (z - q.y) - (r.y - q.y) * (x - q.x)  # below 0: to the left of the way along the line
            for way in (1,) if one else (1, -1):
                right = side * way > 0 and d > 1.5
                out.append((int(i), way, s if way > 0 else L[-1] - s, max(0, d - w) * 3 + (22 if right else 0) + (0, 0, 0, 6, 26, 60)[c]))
        return sorted(out, key=lambda q: q[3])[:6]

    def ways(self, a, goals, limit):
        """The cheapest ways from one place to several: {number of the goal: (cost, metres, edges)}."""
        e, way, s, _ = a
        A, B, _, L, c, _, _ = self.e[e]
        found, todo = {}, {}
        for n, (f, w, r, _) in enumerate(goals):
            if (f, w) == (e, way) and r >= s - 2:
                found[n] = (max(0, r - s), [(e, way)])
            else:
                g = self.e[f]
                todo.setdefault(g[0] if w > 0 else g[1], []).append((n, f, w, r))
        end = B if way > 0 else A
        best, back, heap, left = {end: 0}, {}, [((L[-1] - s) * self.cost[e], end)], sum(len(v) for v in todo.values())
        best[end] = heap[0][0]
        done = set()
        while heap and left:
            cost, at_ = heapq.heappop(heap)
            if at_ in done:
                continue
            if cost > limit:
                break
            done.add(at_)
            for n, f, w, r in todo.get(at_, ()):
                left -= 1
                if n not in found:
                    path, q = [(f, w)], at_
                    while q in back:
                        i, d, q = back[q]
                        path.append((i, d))
                    found[n] = (cost + r * self.cost[f], [(e, way)] + path[::-1])
            last = back[at_][0] if at_ in back else e
            for i, d, to in self.out[at_]:
                if i == last:
                    continue  # nobody turns on the spot
                q = cost + self.e[i][3][-1] * self.cost[i] + 4
                if q < best.get(to, 1e18):
                    best[to], back[to] = q, (i, d, at_)
                    heapq.heappush(heap, (q, to))
        return found


def follow(R, seq, stops, near, pairs, has):
    """The way of a route as parts that are driven without a gap: [(first stop, [(edge, way)], [place at each stop])]."""
    parts, layer, trace, first = [], None, [], 0

    def close(end):
        if layer and len(trace) > 1:
            j = min(layer, key=layer.get)
            marks, hops = [j], []
            for back in reversed(trace[1:]):
                i, path = back[marks[-1]]
                marks.append(i)
                hops.append(path)
            parts.append((first, hops[::-1], [near[s][j] for s, j in zip(seq[first:end], marks[::-1])]))
    for n, s in enumerate(seq):
        if s not in near:
            near[s] = R.near(*stops[s][1:]) if has(*stops[s][1:]) else []
        now, back = {}, {}
        if layer is not None and near[s]:
            p = seq[n - 1]
            if (p, s) not in pairs:
                far = math.dist(stops[p][1:], stops[s][1:])
                pairs[p, s] = [R.ways(a, near[s], far * 2.6 + 500) if far < 9000 else {} for a in near[p]]
            for i, c in layer.items():
                for j, (cost, path) in pairs[p, s][i].items():
                    q = c + cost + near[s][j][3]
                    if q < now.get(j, 1e18):
                        now[j], back[j] = q, (i, path)
        if now:
            layer = now
            trace.append(back)
        else:
            close(n)
            first, trace = n, [None]
            layer = {j: q[3] for j, q in enumerate(near[s])} or None
            if layer is None:
                trace = []
    close(len(seq))
    return parts


def main():
    folder = Path(sys.argv[1])
    city = json.loads(SERVER.read_text(encoding="utf8"))["city"]["v"]
    best, stops = feed(folder)
    tiles = read(CITY / city)
    has = lambda x, z: (math.floor(x / 500), math.floor(z / 500)) in tiles
    R = Roads(tiles)
    print(len(best), "routes,", len(R.e), "roads", flush=True)
    near, pairs, cells, boards, stat = {}, {}, collections.defaultdict(lambda: dict(r={}, p=[])), {}, collections.Counter()
    for rid, ((agency, ref, a, b), (seq, times)) in enumerate(sorted(best.items())):
        parts = follow(R, seq, stops, near, pairs, has)
        inside = [has(*stops[s][1:]) for s in seq]
        stat["stops"] += sum(inside)
        times.sort()
        gaps = [y[0] - x[0] for x, y in zip(times, times[1:]) if y[0] > x[0]]
        every = round(max(3, statistics.median(gaps)) if gaps else 240)
        if len(times) < 3:
            continue
        # The night is the longest time without a bus. The day begins after it, and ends when the last bus before it is there.
        day = sorted({(t[0] % 1440, t[1] - t[0]) for t in times})
        night = max(range(len(day)), key=lambda i: (day[i][0] - day[i - 1][0]) % 1440)
        meta = [ref, title(stops[seq[-1]][0]), every, day[night][0], (day[night - 1][0] + day[night - 1][1]) % 1440]
        base, drawn = 0, False
        for first, hops, marks in parts:
            # All points of this part, half the width of the road at each, and the stops on it.
            pts, half, halts, total = [], [], [], 0
            for n, path in enumerate(hops):
                before = total
                for m, (e, way) in enumerate(path):
                    _, _, p, L, _, w, _ = R.e[e]
                    q, Q = (p, L) if way > 0 else (p[::-1], [L[-1] - v for v in L[::-1]])
                    lo = marks[n][2] if m == 0 else 0
                    hi = marks[n + 1][2] if m == len(path) - 1 else L[-1]
                    if hi <= lo:
                        continue
                    line = shapely.LineString(q)
                    new = [line.interpolate(lo).coords[0]] + [c for c, v in zip(q, Q) if lo + .5 < v < hi - .5] + [line.interpolate(hi).coords[0]]
                    for c in new:
                        if not pts or math.dist(pts[-1], c) > .4:
                            total += math.dist(pts[-1], c) if pts else 0
                            pts.append(c)
                            half.append(w)
                halts.append((total, seq[first + n + 1]))
                direct = math.dist(stops[seq[first + n]][1:], stops[seq[first + n + 1]][1:])
                stat["detours"] += total - before > 2 * direct + 250  # a sign of a wrong side of the road or a missing one
            halts.insert(0, (0, seq[first]))
            if total < 300:
                continue
            stat["km"] += total / 1000
            stat["at"] += len(halts)
            drawn = True
            keep_ = thin(pts, half)
            along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(pts), axis=0).T))])
            was, pts, half = [float(along[i]) for i in keep_], [tuple(round(v * 4) / 4 for v in pts[i]) for i in keep_], [half[i] for i in keep_]
            along = [0.0]  # measured on the points that are written, so that the next piece begins where this one ends
            for a_, b_ in zip(pts, pts[1:]):
                along.append(along[-1] + math.dist(a_, b_))
            halts = [(float(np.interp(s, was, along)), stop) for s, stop in halts]
            total = along[-1]
            # Cut it at the borders of the cells. A piece begins with the last point of the one before.
            i = 0
            while i < len(pts) - 1:
                cell = tuple(math.floor((pts[i][k] + pts[i + 1][k]) / 2 / CELL) for k in (0, 1))
                j = i + 1
                while j < len(pts) - 1 and tuple(math.floor((pts[j][k] + pts[j + 1][k]) / 2 / CELL) for k in (0, 1)) == cell:
                    j += 1
                C = cells[cell]
                C["r"][rid] = meta
                X, Z = (cell[0] + .5) * CELL, (cell[1] + .5) * CELL
                q = [(round((x - X) * 4), round((z - Z) * 4)) for x, z in pts[i:j + 1]]
                flat = [*q[0], *[v for a_, b_ in zip(q, q[1:]) for v in (b_[0] - a_[0], b_[1] - a_[1])]]
                w = [round(h * 10) for h in half[i:j + 1]]
                wide = [v for k, h in enumerate(w) if not k or h != w[k - 1] for v in (k, h)]
                C["p"].append([rid, round(base + along[i], 2), flat, wide, [round(base + s, 1) for s, _ in halts if along[i] <= s < along[j] or s >= total - .01 and j == len(pts) - 1]])
                i = j
            L = shapely.LineString(pts)
            for s, stop in halts:
                boards.setdefault(stop, {}).setdefault(rid, (L, s, half))
            base += total + 700
        stat["routes"] += drawn
    # The boards: where a stop stands beside the road, its name and the numbers that call there.
    listed, taken = [], {}
    for stop, by in boards.items():
        name, x, z = stops[stop]
        L, s, half = max(by.values(), key=lambda q: q[0].length)
        p, q = L.interpolate(max(0, s - 2)), L.interpolate(min(L.length, s + 2))
        t = math.atan2(q.x - p.x, q.y - p.y)
        m = L.interpolate(s)
        refs = sorted({cells_ref(best, r) for r in by}, key=lambda v: (len(re.sub(r"\D", "", v)), v))
        n = shapely.get_coordinates(L)
        w = half[int(np.argmin(np.hypot(n[:, 0] - m.x, n[:, 1] - m.y)))]
        X, Z = m.x + math.cos(t) * (w - .35), m.y - math.sin(t) * (w - .35)
        k = (name, round(X / 25), round(Z / 25))
        if k in taken:
            old = taken[k]
            old[4] = sorted(set(old[4]) | set(refs), key=lambda v: (len(re.sub(r"\D", "", v)), v))
            continue
        taken[k] = [name, round(X, 1), round(Z, 1), round(t, 2), refs]
    for b in taken.values():
        cells[math.floor(b[1] / CELL), math.floor(b[2] / CELL)].setdefault("s", []).append(b)
        listed.append([b[0], b[1], b[2], b[4]])
    out = {f"{a}_{b}": json.dumps(dict(r=C["r"], p=C["p"], s=C.get("s", [])), separators=(",", ":"), ensure_ascii=False).encode() for (a, b), C in sorted(cells.items())}
    v = hashlib.sha1(b"".join(out.values())).hexdigest()[:8]
    base = ROOT / "web" / "public" / "bus"
    shutil.rmtree(base, ignore_errors=True)
    (base / v).mkdir(parents=True)
    size = []
    for k, d in out.items():
        z = gzip.compress(d, 9, mtime=0)
        size.append(len(z))
        (base / v / f"{k}.json").write_bytes(z)
    (ROOT / "web" / "src" / "scene" / "real" / "busmap.ts").write_text(f"// Which bus files there are. Made by tools/city/buses.py.\nexport const BUS = {{ v: '{v}', cell: {CELL}, has: '{' '.join(out)}' }}\n", encoding="utf8")
    Path(__file__).with_name("stops.json").write_text(json.dumps(sorted(listed), separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    print(dict(stat), "| cells", len(out), "kB", sum(size) // 1024, "biggest", max(size) // 1024, "| stops", len(listed), "| version", v)


def cells_ref(best, rid):
    global REFS
    if REFS is None:
        REFS = [k[1] for k in sorted(best)]
    return REFS[rid]


REFS = None


def thin(pts, half):
    """The points that matter: within 60 cm of the line, and everywhere the width changes."""
    keep_, stack = {0, len(pts) - 1} | {i for i in range(1, len(pts)) if half[i] != half[i - 1]}, []
    marks = sorted(keep_)
    P = np.array(pts)
    stack = list(zip(marks, marks[1:]))
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        d, q = P[b] - P[a], P[a + 1:b] - P[a]
        n = math.hypot(*d)
        far = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n if n > .01 else np.hypot(*q.T)
        i = int(np.argmax(far))
        if far[i] > .6:
            keep_.add(a + 1 + i)
            stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(keep_)


if __name__ == "__main__":
    main()
