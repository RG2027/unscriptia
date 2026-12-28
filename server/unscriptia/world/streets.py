"""Walking on the real map: along the footpath, over the zebra crossing, and only when the signal says so."""
import collections
import heapq
import math

MAIN = 1000  # a road with traffic: its width is stored with this added
CYCLE, WALK = 60, 24  # each crossing stops the traffic for 24 of every 60 seconds


def signal(x, z, t):
    """Seconds since the traffic at this corner had to stop, 0 to 60. People may cross while it is below WALK."""
    return (t + x * .37 + z * .61) % CYCLE


def cross_wait(x, z, t, need):
    """How long to stand at the kerb, when the crossing takes `need` seconds."""
    s = signal(x, z, t)
    return 0.0 if s <= max(2.0, WALK - need) else CYCLE - s


BUS, CAR = 1.85, .95  # half the width of a road that a bus needs, and a rickshaw or a taxi


def least(road):
    """Half the width that a road must have: `road` is that number, or True for any road with vehicles."""
    return 0 if road is True else road or 0


def lane(hw, wide):
    """How far to the left of the middle of a road something drives that is `wide` metres from its middle to its side."""
    return max(0.0, min(hw * .42, hw - wide))


def edge(hw):
    """How far from the middle of a lane people walk. In a narrow one they use the middle."""
    return max(0.0, hw - .7) if hw >= 1.4 else 0.0


class Streets:
    def __init__(self, area):
        g = area["graph"]
        self.p = list(zip(g["n"][::2], g["n"][1::2]))
        self.rooms = g.get("in", 0)  # the very first nodes lie inside buildings
        self.rail = g["road"]  # the next ones are the footbridge and the platforms
        self.corner = dict(zip(g["j"][::2], (d / 10 for d in g["j"][1::2])))
        self.adj, self.edges = collections.defaultdict(dict), []
        for a, b, w in zip(*[iter(g["e"])] * 3):
            self.adj[a][b] = self.adj[b][a] = (math.dist(self.p[a], self.p[b]), w % MAIN / 10, w >= MAIN)
            self.edges.append((a, b))
        self.grid = collections.defaultdict(set)
        for i, (a, b) in enumerate(self.edges):
            n = int(self.adj[a][b][0] // 20) + 1
            for k in range(n + 1):
                x, z = (self.p[a][j] + (self.p[b][j] - self.p[a][j]) * k / n for j in (0, 1))
                self.grid[int(x // 40), int(z // 40)].add(i)

    def nearest(self, q, road=False, rings=14):
        """The closest point on any lane: (distance, edge, point). With road, only where vehicles can be, or only on roads at least that wide (half, in metres)."""
        wide = least(road)
        cx, cz, best = int(q[0] // 40), int(q[1] // 40), None
        for r in range(rings):
            for i in {i for x in range(cx - r, cx + r + 1) for z in range(cz - r, cz + r + 1) if max(abs(x - cx), abs(z - cz)) == r for i in self.grid.get((x, z), ())}:
                if road and (min(self.edges[i]) < self.rail or wide and self.adj[self.edges[i][0]][self.edges[i][1]][1] < wide):
                    continue
                a, b = (self.p[k] for k in self.edges[i])
                dx, dz = b[0] - a[0], b[1] - a[1]
                k = max(0.0, min(1.0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / ((dx * dx + dz * dz) or 1)))
                c = (a[0] + dx * k, a[1] + dz * k)
                d = math.dist(q, c)
                if best is None or d < best[0]:
                    best = (d, i, c)
            if best and best[0] < r * 40:
                break
        return best

    def kerb(self, p):
        """Metres from the lane of a rickshaw to the footpath on its left."""
        _, i, _ = self.nearest(p)
        hw = self.adj[self.edges[i][0]][self.edges[i][1]][1]
        return edge(hw) - lane(hw, .6)

    def drive_length(self, start, goal, road=True):
        """Metres that a vehicle drives between the streets next to two points, or 0 when no street joins them."""
        a, b = self.nearest(start, road), self.nearest(goal, road)
        legs = a and b and self.legs(a, b, road)
        return sum(math.dist(x[0], x[1]) for x in legs) if legs else 0

    def on_street(self, p, road=True):
        """Is this point of a way on foot beside a street with vehicles?"""
        d, e, _ = self.nearest(p)
        m, n = self.edges[e]
        return min(m, n) >= self.rail and self.adj[m][n][1] >= least(road) and d < self.adj[m][n][1] + 2

    def alight(self, path, road=True):
        """Where to leave a vehicle: the last point of a way on foot that is on a street. The street closest to a platform may be on the wrong side of the tracks."""
        return next((p for p in reversed(path) if self.on_street(p, road)), None)

    def room_for(self, path, seat=False):
        """How wide the streets have to be for the vehicle on this way. A scooter goes anywhere. So does a rickshaw on a long way, when the wide streets do not join its two ends."""
        if seat or sum(map(math.dist, path, path[1:])) > 1200 and (out := self.alight(path, CAR)) and not self.drive_length(path[0], out, CAR):
            return True
        return CAR

    def boarding(self, path, goal, road=True):
        """Which point of a way on foot is the first one on a street from where it is still worth to drive, or None."""
        for i, p in enumerate(path[:-1]):
            if i and self.on_street(p, road) and self.drive_length(p, goal, road) > 300:
                return i
        return None

    def route(self, start, goal, road=False):
        """Nodes from one lane point to another by the shortest way. With road, never over a platform or a footbridge."""
        (_, ea, s), (_, eb, g) = start, goal
        ends = {n: math.dist(self.p[n], g) for n in self.edges[eb]}
        best, prev, heap, wide = {}, {}, [], least(road)
        for n in self.edges[ea]:
            best[n] = math.dist(self.p[n], s)
            heapq.heappush(heap, (best[n] + math.dist(self.p[n], g), best[n], n, False))
        while heap:
            _, d, n, done = heapq.heappop(heap)
            if done:
                out = [n]
                while n in prev:
                    n = prev[n]
                    out.append(n)
                return out[::-1]
            if d > best[n]:
                continue
            if n in ends:
                heapq.heappush(heap, (d + ends[n], d + ends[n], n, True))
            for m, (w, hw, _) in self.adj[n].items():
                if road and (m < self.rail or hw < wide):
                    continue
                if wide == BUS and hw < 2.6:
                    w *= 1.6  # a bus keeps to the big roads where it can
                if d + w < best.get(m, 1e18):
                    best[m], prev[m] = d + w, n
                    heapq.heappush(heap, (d + w + math.dist(self.p[m], g), d + w, m, False))
        return None

    def bus(self, start, goal, t, speed):
        """The way of a bus from one stop to another, only on roads wide enough for it: (points, waits, the road it comes along, is each stop on its left), or None."""
        a, b = self.nearest(start, BUS, 3), self.nearest(goal, BUS, 3)
        if not a or not b or max(a[0], b[0]) > 16 or not (legs := self.legs(a, b, BUS)):
            return None
        path, waits = self._drive(start, goal, legs, t, speed, 1.3)
        return path, waits, self._before(a[1], legs[0]), self._side(start, legs[0]) == 1, self._side(goal, legs[-1]) == 1

    def _before(self, i, leg, metres=44):
        """The road behind the first point of a drive, the farthest point first, or None where it ends."""
        at, (ux, uz), out, last = leg[0], self._along(leg[0], leg[1]), [], None
        n = min(self.edges[i], key=lambda n: (self.p[n][0] - at[0]) * ux + (self.p[n][1] - at[1]) * uz)
        while metres > 0:
            d = min(metres, math.dist(at, self.p[n]))
            if d > .3:
                bx, bz = self._along(self.p[n], at)
                back = (at[0] - bx * d, at[1] - bz * d)
                hw = self.adj[n][last][1] if last is not None else leg[2]
                out += [self._shift((back, at), k, lane(hw, 1.3)) for k in ((d - min(3.0, d * .3),) if last is not None else ()) + (min(3.0, d * .3) if d < metres else 0,)]
                metres, ux, uz = metres - d, bx, bz
            at = self.p[n]
            on = lambda m: (lambda v: -(v[0] * ux + v[1] * uz))(self._along(at, self.p[m]))  # 1 is straight on
            arms = [m for m in self.adj[n] if m >= self.rail and m != last and self.p[m] != at and on(m) > .5]
            far = max(arms, default=None, key=lambda m: on(m) + (self.adj[n][m][1] >= BUS))
            if far is None:
                if metres > 8:
                    return None  # nobody knows how the road goes on
                out.append(self._shift(((at[0] - ux * max(metres, .1), at[1] - uz * max(metres, .1)), at), 0, lane(leg[2], 1.3)))
                break
            last, n = n, far
        return [[round(x, 2), round(z, 2)] for x, z in out[::-1]]

    @staticmethod
    def _along(p, q):
        d = math.dist(p, q) or 1
        return (q[0] - p[0]) / d, (q[1] - p[1]) / d

    def legs(self, start, goal, road=False):
        """The way as pieces of lane: (from, to, half width, traffic?, corner node at the end or None)."""
        if start[1] == goal[1]:
            _, hw, main = self.adj[self.edges[start[1]][0]][self.edges[start[1]][1]]
            return [(start[2], goal[2], hw, main, None)]
        nodes = self.route(start, goal, road)
        if not nodes:
            return None
        out, at = [], start[2]
        first, last = self.adj[self.edges[start[1]][0]][self.edges[start[1]][1]], self.adj[self.edges[goal[1]][0]][self.edges[goal[1]][1]]
        steps = [(self.p[nodes[0]], first, nodes[0])] + [(self.p[b], self.adj[a][b], b) for a, b in zip(nodes, nodes[1:])] + [(goal[2], last, None)]
        for q, (_, hw, main), n in steps:
            if math.dist(at, q) > .3:
                out.append((at, q, hw, main, n))
            elif out and n is not None:
                out[-1] = (*out[-1][:4], n)
            at = q
        return out

    def path(self, start, goal, t=0.0, speed=1.3, ride=False):
        """The way on foot: points, and waits at the kerb as [metres from the start, seconds]. With ride, the way of a rickshaw on the left of the road."""
        start, goal = (float(start[0]), float(start[1])), (float(goal[0]), float(goal[1]))
        plain = [[round(v, 2) for v in start], [round(v, 2) for v in goal]]
        a, b = self.nearest(start, ride), self.nearest(goal, ride)
        if not a or not b or math.dist(start, goal) < (3 if min(*self.edges[a[1]], *self.edges[b[1]]) >= self.rooms else .7):
            return plain, []
        legs = self.legs(a, b, ride)
        if not legs:
            return plain, []
        if ride:
            return self._drive(start, goal, legs, t, speed)
        sides, cost = self._sides(start, goal, legs)
        if cost >= 1000:  # the other side of a busy road: go to the next zebra crossing and come back
            near = sorted((math.dist(self.p[n], a[2]) + math.dist(self.p[n], b[2]), n) for n in self.corner)
            for d, n in near[:3]:
                e = next((i for i in self.grid.get((int(self.p[n][0] // 40), int(self.p[n][1] // 40)), ()) if n in self.edges[i]), None)
                if e is not None and d < 500:
                    via = (0.0, e, self.p[n])
                    one, two = self.legs(a, via), self.legs(via, b)
                    if one and two:
                        more = [*one[:-1], (*one[-1][:4], n), *two]
                        s, c = self._sides(start, goal, more)
                        if c < 1000:
                            legs, sides = more, s
                            break
        return self._walk(start, goal, legs, sides, t, speed)

    @staticmethod
    def _side(p, leg):
        (ax, az), (bx, bz) = leg[0], leg[1]
        return 1 if (p[0] - ax) * (bz - az) - (p[1] - az) * (bx - ax) >= 0 else -1  # 1 is the left

    def _around(self, one, two):
        """The arms of the corner between two legs that lie on the left hand, and those on the right, both in walking order: [(neighbour node, half width, traffic?)]."""
        n = one[4]
        if n is None:
            return [], []
        (nx, nz), d = self.p[n], math.dist(one[0], one[1]) or 1
        ux, uz = (one[1][0] - one[0][0]) / d, (one[1][1] - one[0][1]) / d
        turn = lambda vx, vz: math.atan2(vx * uz - vz * ux, -(vx * ux + vz * uz)) % math.tau  # from where we came, over the left hand
        out = turn(two[1][0] - two[0][0], two[1][1] - two[0][1])
        arms = sorted((turn(self.p[m][0] - nx, self.p[m][1] - nz), m, hw, main) for m, (_, hw, main) in self.adj[n].items())
        arms = [x for x in arms if .02 < x[0] < math.tau - .02 and abs(x[0] - out) > .02]
        return [x[1:] for x in arms if x[0] < out], [x[1:] for x in arms[::-1] if x[0] > out]

    def _sides(self, start, goal, legs):
        """Which edge of each lane to walk on, with as few busy roads to cross as possible. At a corner every arm on the way round must be crossed too.
        For each leg the answer is (side, whether the road is crossed before the corner)."""
        price = lambda main, n: .5 if not main else 6.0 if n in self.corner else 300.0
        best = {s: (0.0 if s == self._side(start, legs[0]) or not legs[0][3] else 1000.0, [(s, False)]) for s in (1, -1)}
        for one, two in zip(legs, legs[1:]):
            n = one[4]
            way = dict(zip((1, -1), (sum(price(m, n) for _, _, m in arms) for arms in self._around(one, two))))
            new = {}
            for s in (1, -1):
                keep = (best[s][0] + way[s], [*best[s][1], (s, False)])
                before = (best[-s][0] + price(one[3], n) + way[s], [*best[-s][1], (s, True)])
                after = (best[-s][0] + way[-s] + price(two[3], n), [*best[-s][1], (s, False)])
                new[s] = min(keep, before, after, key=lambda v: v[0])
            best = new
        for s in best:
            if s != self._side(goal, legs[-1]) and legs[-1][3]:
                best[s] = (best[s][0] + 1000.0, best[s][1])
        c, s = min(best.values(), key=lambda v: v[0])
        return s, c

    @staticmethod
    def _shift(leg, k, out):
        (ax, az), (bx, bz) = leg[0], leg[1]
        d = math.dist(leg[0], leg[1]) or 1
        ux, uz = (bx - ax) / d, (bz - az) / d
        return ax + ux * k + uz * out, az + uz * k - ux * out

    @staticmethod
    def _bend(p, u, q, v):
        """Where two footpaths meet at the corner of a block, or None if they run almost in one line."""
        k = u[0] * v[1] - u[1] * v[0]
        if abs(k) < .3:
            return None
        m = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / k
        return p[0] + u[0] * m, p[1] + u[1] * m

    def _walk(self, start, goal, legs, sides, t, speed):
        unit = lambda a, b: ((b[0] - a[0]) / (math.dist(a, b) or 1), (b[1] - a[1]) / (math.dist(a, b) or 1))
        pts, zebras = [start, self._shift(legs[0], 0, edge(legs[0][2]) * sides[0][0])], {}

        def cross(p, q, main, n):
            """Over one arm of a corner. On a busy road there is a zebra crossing with a signal."""
            pts.append(p)
            if main and n in self.corner:
                zebras[len(pts) - 1] = self.p[n]
            pts.append(q)

        def turn(to, u, v):
            """Around the corner of the block, on the footpath."""
            c = self._bend(pts[-1], u, to, v)
            if c and math.dist(c, to) < 25 and math.dist(c, pts[-1]) < max(25, math.dist(pts[-1], to)):
                pts.append(c)
        for i, one in enumerate(legs[:-1]):
            two, n, s = legs[i + 1], one[4], sides[i][0]
            d, u, v = math.dist(one[0], one[1]), unit(one[0], one[1]), unit(two[0], two[1])
            back = self.corner.get(n, max(one[2], two[2])) + 1.8
            go, before = sides[i + 1][0], sides[i + 1][1]
            if before:
                k = d - min(d * .45, back)
                cross(self._shift(one, k, edge(one[2]) * s), self._shift(one, k, -edge(one[2]) * s), one[3], n)
                s = -s
            face = u
            for m, hw, main in self._around(one, two)[0 if s == 1 else 1]:
                if hw < 1.4 and not main:
                    continue  # a narrow lane is no road to cross
                w, far = unit(self.p[n], self.p[m]), math.dist(self.p[n], self.p[m])
                arm, k = (self.p[n], self.p[m]), min(far * .45, back if main else edge(max(one[2], two[2])))
                near, off = self._shift(arm, k, edge(hw) * s), self._shift(arm, k, -edge(hw) * s)
                if main:
                    turn(near, face, w)
                cross(near, off, main, n)
                face = w if main else face
            o = edge(two[2]) * s
            if go != s:  # and over the new road, behind the corner
                k = min(math.dist(two[0], two[1]) * .45, back)
                turn(self._shift(two, k, o), face, v)
                cross(self._shift(two, k, o), self._shift(two, k, -o), two[3], n)
            else:
                to = self._shift(two, min(math.dist(two[0], two[1]) * .5, back), o)
                turn(to, face, v)
                pts.append(to)
        last = legs[-1]
        pts += [self._shift(last, math.dist(last[0], last[1]), edge(last[2]) * sides[-1][0]), goal]
        # Lengths, and the time at which each kerb is reached.
        waits, dist, late, clean = [], 0.0, 0.0, [pts[0]]
        for i, p in enumerate(pts[1:], 1):
            dist += math.dist(pts[i - 1], p)
            if math.dist(clean[-1], p) > .05 or i == len(pts) - 1:
                clean.append(p)
            if i in zebras:
                w = cross_wait(*zebras[i], t + dist / speed + late, math.dist(p, pts[i + 1]) / speed)
                if w > .5:
                    waits.append([round(dist, 2), round(w, 2)])
                    late += w
        return [[round(x, 2), round(z, 2)] for x, z in clean], waits

    def _drive(self, start, goal, legs, t, speed, wide=.6):
        pts, waits, dist, late = [], [], 0.0, 0.0
        for i, leg in enumerate(legs):
            d, o = math.dist(leg[0], leg[1]), lane(leg[2], wide)
            cut = min(3.0, d * .3)
            for k in (cut if i else 0, d - cut if i + 1 < len(legs) else d):
                q = self._shift(leg, k, o)
                dist += math.dist(pts[-1], q) if pts else 0
                pts.append(q)
            if leg[3] and leg[4] in self.corner:
                s = signal(*leg[1], t + dist / speed + late)
                if s < WALK:  # the light is red for traffic while people cross
                    waits.append([round(dist, 2), round(WALK - s, 2)])
                    late += WALK - s
        return [[round(x, 2), round(z, 2)] for x, z in pts], waits


def timeline(path, waits, speed):
    """Seconds that a walk takes, waits included."""
    return sum(math.dist(a, b) for a, b in zip(path, path[1:])) / speed + sum(w for _, w in waits or ())


def distance(waits, speed, seconds):
    """Metres done after some seconds, with stops at the kerb."""
    for at, wait in waits or ():
        if seconds * speed <= at:
            break
        seconds = max(at / speed, seconds - wait)
    return seconds * speed


__all__ = ["Streets", "signal", "cross_wait", "timeline", "distance"]
