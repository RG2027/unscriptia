"""The railway: one timetable for the server and for every browser. The corridors: W Western, C Central, K the branch of Central from Kalyan to Badlapur, H Harbour, T Trans-Harbour (Thane to Nerul), V its branch from Turbhe to Vashi, U the line from Nerul to Uran.

Trains need no events: where each one is follows from the clock. A place on a line is v, in metres. On the Western line v = x,
from Churchgate in the south to Virar in the north, which is smaller.
On the others v = -s, with s the metres along the line from CSMT, Thane or Nerul, so that way -1 leads away from there everywhere.

The timetable of a day is made from the figures in service.py. The town day is six times as fast as ours, but trains drive at real speed. So an hour of
the town has a sixth of the real trains of that hour: then somebody on a platform sees them as often, in his own minutes, as he would in Mumbai at that time.
Every track has slots at even distances, as many as its busiest hour needs. At each station a slot is used when the hour there has work for it: more slots
in the rush hours, none in the small hours. Where the use of a slot begins or ends, a train begins or ends, at a station where real ones do.
"""
import bisect
import collections
import functools
import heapq
import itertools
import math

from ..config import Config
from . import prices
from .service import SERVICE

DAY = 14400  # seconds of a town day, HOUR those of a town hour
HOUR = DAY / 24
SPEED, PULL = 17.0, .55  # metres a second, and how a loaded train gains speed
DWELL, LONG_DWELL = 24, 34
SLOW_N, SLOW_S, FAST_N, FAST_S = range(4)  # the tracks from west to east; trains keep left

FAST = {"churchgate", "marinelines", "charniroad", "grantroad", "mumbaicentral", "dadar2", "bandra2", "andheri"}  # where the fast trains stop south of Borivali
FAST_C = {"csmt", "byculla", "dadarc", "kurla", "ghatkopar", "mulund", "thane", "diva", "dombivli", "kalyan"}  # and every station behind Kalyan
LONG = {"andheri", "borivali2", "dadar2", "csmt", "dadarc", "kurla", "ghatkopar", "thane", "dombivli", "kalyan", "vadala", "vashi", "nerul", "belapur", "turbhe"}
HUBS = {"thane", "kalyan", "dadar2", "andheri", "borivali2"}  # where one changes between the trains of one line; stations with two lines are added to them
# The branches: the line and the station where each leaves it, what stands on the front of the trains that go on there, and how many of them a town day has each way (None: exactly those).
# To Badlapur or Ambernath go a sixth of the 111 of the timetable (service.py).
BRANCHES = {"K": ("C", "kalyan", ("Badlapur", "Ambernath", "Karjat", "Khopoli"), 18), "V": ("T", "turbhe", ("Vashi",), None)}
TURNS = {"T"}  # half of the trains go to Vashi, the others to Nerul, by turns
OFTENER = {"U": 4}  # 25 trains a day go to Uran. A sixth of them would leave one in six hours of the town, and nobody could live there: ours are four times as many
SWAP = 60  # seconds from one platform to another of the same station
GROWS, ENDS = .4, .25  # how fast trains run late in the rain, and how fast they are on time again (lateness)
LONG_WAIT = 480  # who would wait longer for a direct train looks for a way with a change


def run_time(d):
    """Seconds between two real stops: gain speed, run, brake."""
    return d / SPEED + SPEED / PULL if d > SPEED * SPEED / PULL else 2 * math.sqrt(d / PULL)


def moved(d, t, pull, at):
    """Metres done after `at` of the t seconds that a run of d metres takes."""
    top = (pull * t - math.sqrt(max(0.0, (pull * t) ** 2 - 4 * pull * d))) / 2
    up = top / pull
    if at <= up:
        return pull * at * at / 2
    if at >= t - up:
        return d - pull * (t - at) ** 2 / 2
    return pull * up * up / 2 + top * (at - up)


class Row:
    """All trains of one track: every stop, with the seconds from the first station to each arrival and departure, and the runs of a day."""

    def __init__(self, key, stops, every, start):
        self.key, self.corr, self.way, self.fast = key, key[0], -1 if key[1] == "D" else 1, key[2] == "F"
        self.track = {(1, True): FAST_S, (1, False): SLOW_S, (-1, True): FAST_N, (-1, False): SLOW_N}[self.way, self.fast]
        self.stops, t = [], 0.0
        for i, (a, x) in enumerate(stops):
            v = x if self.corr == "W" else -x
            if i:
                last = self.stops[-1]
                last.update(run=round(run_time(abs(v - last["v"]))), pull=PULL)
                t = last["dep"] + last["run"]
            self.stops.append(dict(area=a, v=v, arr=t, dep=t + (LONG_DWELL if a in LONG else DWELL)))
        self.at = {s["area"]: i for i, s in enumerate(self.stops)}
        self.lines, self.runs = [], []
        self.plan(SERVICE.get(key), [a for a, _ in stops], every, start)

    def plan(self, S, order, every, start):
        """The runs: (start on the clock of the server, first stop, last stop, line, number in its line). `every`: all stations of the way, also those
        that are passed. `start`: the hour at which the clock of the server began."""
        most, day, trains, now, six = max(S["trains"].values()), sum(S["hours"]), [], 0, 6 / OFTENER.get(self.corr, 1)
        for a in every:
            now = S["trains"].get(a, now)
            if a in order:
                trains.append(now)
        H = S["hours"]
        hours = [(H[h - 1] + 2 * H[h] + H[(h + 1) % 24]) / 4 / day if min(H[h - 1], H[h], H[(h + 1) % 24]) > 10 else H[h] / day for h in range(24)]  # by day without the jumps from one hour to the next
        n = math.ceil(most * max(hours) * 24 / six)  # slots of a town day
        self.gap = DAY / n
        ends, starts = [i for i, a in enumerate(order) if a in S["ends"]], [i for i, a in enumerate(order) if a in S["starts"]]

        def parts(share):
            """For every slot the parts of the way on which it has a train."""
            given, due = collections.Counter(), {i: sum(S["ends"][order[i]].values()) / six for i in ends}
            for k in range(n):
                rank, clock, out, i = van_der_corput(k, n) + .5 / n, k * self.gap, [], 0
                at = [int((clock + s["arr"]) // HOUR) % 24 for s in self.stops]
                use = [rank < share * trains[i] / most * hours[h] / max(hours) for i, h in enumerate(at)]
                while i < len(use):
                    j = i
                    while j < len(use) and use[j] == use[i]:
                        j += 1
                    if use[i]:
                        # In the small hours no train is under way: it begins after them, or ends before.
                        first = [q for q in starts if all(H[h] > 4 for h in at[q:i])]
                        last = [q for q in ends if all(H[h] > 4 for h in at[i:q + 1])]
                        a = min(first, key=lambda q: abs(q - i), default=len(use))
                        b = min(last, key=lambda q: abs(q - j + 1) + 2.5 * given[q] / due[q], default=-1)  # the nearest one that has not had its trains yet
                        if b > a and out and a <= out[-1][1]:
                            out[-1][1] = max(b, out[-1][1])
                        elif b > a:
                            out.append([a, b])
                    i = j
                for a, b in out:
                    if self.stops[b]["arr"] - self.stops[a]["arr"] >= 420:
                        given[b] += 1
                        yield clock, a, b
        # Trains can only begin and end at some stations, which adds to their way: use the slots so much less that the sum is right again.
        plans = [list(parts(q / 20)) for q in range(10, 23)]
        best = min(plans, key=lambda p: abs(sum(b - a + 1 for _, a, b in p) - sum(trains) / six))
        # Where only a few trains go on to the end of the line, they come evenly over the day: nobody is left there from the afternoon on.
        few = [i for i, q in enumerate(trains) if q < 7.5 * six]
        for side, far, near in ((2, len(order) - 1, max((i for i in ends if i not in few), default=0)), (1, 0, min((i for i in starts if i not in few), default=0))):
            if far in few:
                late = lambda clock, i, j: any(H[int((clock + s["arr"]) // HOUR) % 24] <= 4 for s in self.stops[i:j + 1])
                go = [r for r in best if r[side] in (near, far) and not late(r[0], min(near, far), max(near, far))]
                want = min(len(go), round(max(trains[i] for i in few) / six) + 1)
                on = {go[int((k + .5) * len(go) / want)] for k in range(want)}
                best = [tuple(far if i == side and r in on else near if i == side and r in go else q for i, q in enumerate(r)) for r in best]
        if self.corr in TURNS:  # every other train goes to the one end, the rest to the other one (a branch begins between them)
            side, ways = (2, ends) if len(ends) > 1 else (1, starts)
            quiet = lambda clock, i, j: any(H[int((clock + s["arr"]) // HOUR) % 24] <= 4 for s in self.stops[i:j + 1])
            for k, r in enumerate(sorted(best)):
                q = list(r)
                q[side] = ways[k % 2]
                if not quiet(*q):
                    best[best.index(r)] = tuple(q)
        by, had = {}, collections.Counter()
        for clock, a, b in best:
            names = S["ends"][order[b]]  # the names of the real trains that end there, in their real proportion
            name = max(names, key=lambda q: names[q] / (had[b, q] + 1))
            had[b, name] += 1
            by.setdefault((a, b, name), []).append((clock - start * HOUR) % DAY)
        for (a, b, name), runs in sorted(by.items()):
            self.lines.append(Line(self, f"{self.key}{len(self.lines)}", f"{name} {'Local' if self.corr in 'HTVU' else 'Fast' if self.fast else 'Slow'}", a, b, sorted(round(r, 1) for r in runs)))
        self.runs = sorted((r, l.a, l.b, l, i) for l in self.lines for i, r in enumerate(l.runs))
        self.when = [r[0] for r in self.runs]

    # Whose delays these trains have, and by how much earlier their train began there: those of a branch are late because the train that they were is late.
    whose, ahead, rail = None, 0.0, None

    def late_by(self, s):
        return lateness(self.rail.late, self.whose or self.corr, s - self.ahead) if self.rail and self.rail.late else 0.0

    def planned(self, t):
        """The time in the timetable of a train that starts at t."""
        s = t
        for _ in range(30 if self.rail and self.rail.late else 0):
            s, was = t - self.late_by(s), s
            if abs(s - was) < 1e-7:
                break
        return s

    @functools.lru_cache(maxsize=2000)
    def leads(self, a, b):
        """Is there a train that goes from stop a to stop b?"""
        return a < b and any(l.a <= a and l.b >= b for l in self.lines)

    def board(self, here, there, t):
        """The first run that can still be boarded here and leads there, or None."""
        a, b = self.at.get(here), self.at.get(there)
        if a is None or b is None or not self.leads(a, b):
            return None
        A, B = self.stops[a], self.stops[b]
        since = self.planned(t + 4 - A["dep"]) - 1e-6
        day, n = math.floor(since / DAY), len(self.runs)
        for i in itertools.count(bisect.bisect_left(self.when, since - day * DAY)):
            r, p, q, line, k = self.runs[i % n]
            if p <= a and q >= b:
                d = day + i // n
                start = d * DAY + r
                start += self.late_by(start)
                return dict(line=line.id, k=d * len(line.runs) + k, to=there, opens=start + A["arr"], leaves=start + A["dep"], arrives=start + B["arr"])


class Branch(Row):
    """The trains of a line that leaves another one at a station. They are the trains that end there on the front of which stands a place of the branch (BRANCH), and go on:
    one has come in and stands, and the same one leaves as a train of this row. Towards the city it is the other way round."""

    @staticmethod
    def choose(rows, away, where, names, many):
        """Which runs of the other line go on: all whose front says so (towards the city the fast ones), and then those that fill the longest pauses, until there are as many as in real life."""
        all_ = sorted((((r + l.stops[-1 if away else 0]["arr"]) % DAY, l, i) for q in rows for l in q.lines if l.stops[-1 if away else 0]["area"] == where for i, r in enumerate(l.runs)), key=lambda q: (q[0], q[1].id))
        took = [q for q in all_ if (q[1].name.split()[0] in names if away else q[1].fast or many is None)]
        far = lambda q: min((min((q[0] - p[0]) % DAY, (p[0] - q[0]) % DAY) for p in took), default=DAY)
        while len(took) < (many or 0) and (rest := [q for q in all_ if q not in took]) and far(best := max(rest, key=far)) > 240:
            took.append(best)
        return {(l.id, i) for _, l, i in took}

    def __init__(self, key, stops, row, names, took):
        self.row, self.names, self.took = row, names, took
        super().__init__(key, stops, [a for a, _ in stops], 0)

    def plan(self, _, order, every, start):
        away, row = self.way < 0, self.row
        first, last, stand = self.stops[0], self.stops[-1], LONG_DWELL
        kalyan = self.corr == "K"
        if away and kalyan:  # it stands until who changes here is on board; a slow one also lets the fast one go first
            more = (60 if self.fast else 190) - (first["dep"] - first["arr"])
            for s in self.stops:
                s["arr"], s["dep"] = s["arr"] + more * (s is not first), s["dep"] + more
        found = []
        for l in row.lines:
            here = l.stops[-1 if away else 0]
            if here["area"] == (first if away else last)["area"]:
                found += [((r + here["arr"]) % DAY, l, i) for i, r in enumerate(l.runs) if (l.id, i) in self.took]
        found.sort(key=lambda q: (q[0], q[1].id))
        self.whose = row.corr
        meets = row.stops[row.at[(first if away else last)["area"]]]["arr"]
        self.ahead = meets + stand if away else meets - stand - last["arr"]
        self.gap, by, near = DAY / max(1, len(found)), {}, {n: i for i, n in enumerate(order)}
        for k, (at, l, i) in enumerate(found):
            l.on.add(i)
            name = l.name.split()[0]
            if away and name not in self.names:  # it came as a train to Kalyan and gets a new front
                name = "Badlapur" if k % 3 else "Ambernath"
            a, b = (0, near.get(name.lower(), len(order) - 1)) if away else (0 if k % 3 or not kalyan else 1, len(order) - 1)  # every third one begins at the last station but one, Ambernath
            begin = at + stand if away else at - stand - last["arr"]
            by.setdefault((a, b, name), []).append(round(begin % DAY, 1))
        for (a, b, name), runs in sorted(by.items()):
            self.lines.append(Line(self, f"{self.key}{len(self.lines)}", f"{name} {'Local' if not kalyan else 'Fast' if self.fast else 'Slow'}", a, b, sorted(runs)))
            self.lines[-1].joined = True
        self.runs = sorted(((r, l.a, l.b, l, i) for l in self.lines for i, r in enumerate(l.runs)), key=lambda q: (q[0], q[3].id, q[4]))
        self.when = [r[0] for r in self.runs]


def lateness(late, corr, s):
    """How many seconds late the train of a corridor runs that should have started at second s. `late`: what goes on, or went on not long ago: id -> dict(corr, at, most, until).
    It grows by two seconds in five until `most`, stays so for all that start before `until`, and goes back by one in four: no train ever overtakes the one before it.
    The browser has the same rule (timetable.ts)."""
    return sum(max(0.0, min(x["most"], (s - x["at"]) * GROWS, x["most"] - (s - x["until"]) * ENDS)) for x in late.values() if x["corr"] == corr)


class Line:
    """The trains of one track that begin and end at the same stations, with the same name on the front. Its times count from the first station of the track."""

    def __init__(self, row, sid, name, a, b, runs):
        self.row, self.id, self.name, self.a, self.b, self.runs = row, sid, name, a, b, runs
        self.corr, self.way, self.fast, self.track, self.stops = row.corr, row.way, row.fast, row.track, row.stops[a:b + 1]
        self.at = {s["area"]: s for s in self.stops}
        # The runs that go on at the end of this line, or came from another one before its first stop, and whether all of them did (Branch).
        self.on, self.joined = set(), False

    def start(self, k):
        """The second at which run k is at the first station of the track: by the timetable, and as late as the trains run then."""
        s = k // len(self.runs) * DAY + self.runs[k % len(self.runs)]
        return s + self.row.late_by(s)


def van_der_corput(k, n):
    """Numbers from 0 to 1 that lie evenly wherever one looks: the slots with the lowest ones are spread over the whole day."""
    k, q, out = k * (int(n * .618) | 1) % n if math.gcd(int(n * .618) | 1, n) == 1 else k, .5, 0.0
    while k:
        out, k, q = out + (k & 1) * q, k >> 1, q / 2
    return out


class Railway:
    def __init__(self, stations, more=(), changes=(), four=None, start=None, metro=None, foot=None):
        """stations: (area id, x of the middle of the stop) of the Western line from south to north.
        more: (area id, {corridor: s}) of the others. changes: (area, area, seconds on foot) where two lines meet in two stations.
        four: the stations of the Central line that have a platform beside the fast tracks. start: the hour at which the clock of the server began.
        metro: a line that joins two of the stations (metro.py). foot: the seconds from the trains to its platform."""
        self.order = [a for a, _ in stations]
        change = self.order.index("borivali2")
        start = Config().start_hour if start is None else start
        quick = [s for i, s in enumerate(stations) if s[0] in FAST or i >= change]
        c, h = ([(a, at[k]) for a, at in sorted(more, key=lambda q: q[1].get(k, 0)) if k in at] for k in "CH")
        end = next((n for n, (a, _) in enumerate(c) if a == "kalyan"), 0)
        rows = [("WDF", quick, stations), ("WDS", stations, stations)]
        if c:
            rows += [("CDF", [q for n, q in enumerate(c) if q[0] in FAST_C and (four is None or q[0] in four) or n > end], c), ("CDS", c[:end + 1], c)]
        if h:
            rows += [("HDS", h, h)]
        on = {k: sorted([(a, at[k]) for a, at in more if k in at], key=lambda q: q[1]) for k in "TUKV"}
        rows += [(f"{k}DS", on[k], on[k]) for k in "TU" if len(on[k]) > 1]
        self.rows = [r for key, stops, line in rows for r in (Row(key, stops, [a for a, _ in line], start), Row(key[0] + "U" + key[2], stops[::-1], [a for a, _ in line[::-1]], start))]
        for k, (main, where, names, many) in BRANCHES.items():
            for way in "DU" if len(on[k]) > 1 else "":
                both = [r for r in self.rows if r.key in (main + way + "F", main + way + "S")]
                took = Branch.choose(both, way == "D", where, names, many)
                self.rows += [Branch(k + r.key[1:], on[k] if way == "D" else on[k][::-1], r, names, took) for r in both]
        self.lines = [l for r in self.rows for l in r.lines]
        self.by_id = {l.id: l for l in self.lines}
        self.order += [a for a, _ in more]
        self.calls = {a: [r for r in self.rows if a in r.at] for a in self.order}
        self.walks, self.changes = {}, list(changes)
        for a, b, s in changes:
            self.walks.setdefault(a, []).append((b, s))
            self.walks.setdefault(b, []).append((a, s))
        self.late = {}  # the trains that run late now (lateness): the engine keeps it, for its own town
        for r in self.rows:
            r.rail = self
        self.metro, self.foot = metro, foot or {}
        self.hubs = HUBS | set(self.walks) | set(self.foot) | {a for a, at in more if len(at) > 1}
        # Neighbours along the lines, and the metres between them, for the fare.
        self.next, self.metres = {a: {} for a in self.order}, {}
        for r in [[(a, v * 1.06) for a, v in stations], c, h, *on.values()]:  # the Western line is measured straight from south to north, and its track is a little longer
            for (a, u), (b, v) in zip(r, r[1:]):
                self.next[a][b] = self.next[b][a] = 1
                self.metres[a, b] = self.metres[b, a] = abs(u - v)
        for a, b, _ in changes:
            self.next[a][b] = self.next[b][a] = 0
        for a in self.foot:
            self.next[a].update({b: 4 for b in self.foot if b != a})

    def catch(self, here, there, t):
        """The first step of the way by train: the train that is there first (line, run, where to get off, and when it opens, leaves and arrives), or
        dict(walk=another station, arrives=...), or the metro (metro, to, opens, leaves, arrives). `t` is when somebody can be on the platform: a number, or a function of the track."""
        ready = t if callable(t) else lambda r: t
        direct = [x | dict(wait=x["leaves"] - t) for r in self.calls[here] for t in (ready(r),) if (x := r.board(here, there, t))]
        if direct:
            best = min(direct, key=lambda x: x["arrives"])
            if best.pop("wait") < LONG_WAIT:
                return best
        n, best = itertools.count(), {}
        heap = [(0.0, next(n), here, None, None)]  # cost, -, station, time there, first step
        while heap:
            cost, _, at, now, first = heapq.heappop(heap)
            if at == there:
                return first
            if cost > best.get(at, 1e18):
                continue
            on = []
            if now is not None or at in self.hubs:  # a walk to the other station, from the street as well
                on += [(b, (now if now is not None else min(ready(r) for r in self.calls[at])) + s, dict(walk=b)) for b, s in self.walks.get(at, ())]
            for b in self.foot if at in self.foot else ():
                if b != at:
                    x = self.metro.board(at, b, (now if now is not None else min(ready(r) for r in self.calls[at])) + self.foot[at])
                    x["arrives"] += self.foot[b]
                    on.append((b, x["arrives"], x))
            for r in self.calls[at]:
                for b in r.at:
                    if (b == there or b in self.hubs) and (x := r.board(at, b, now + SWAP if now is not None else ready(r))):
                        on.append((b, x["arrives"], x))
            for b, arrives, x in on:
                c = arrives + 60 + (cost - now if now is not None else 0)  # every change counts a minute
                if c < best.get(b, 1e18):
                    best[b] = c
                    heapq.heappush(heap, (c, next(n), b, arrives, first or x))
        return None

    def way(self, here, there, t=0.0):
        """All steps of the way: trains, and walks between two stations."""
        out = []
        while here != there and len(out) < 9:
            x = self.catch(here, there, t)
            if "walk" in x:
                x["arrives"] = t + next(s for b, s in self.walks[here] if b == x["walk"])
            here, t = x.get("walk") or x["to"], x["arrives"] + (0 if "walk" in x else SWAP)
            out.append(x)
        return out

    @functools.lru_cache(maxsize=20000)
    def ride_time(self, here, there):
        """Seconds in trains and between them, without the first wait."""
        direct = [r.stops[r.at[there]]["arr"] - r.stops[r.at[here]]["dep"] for r in self.calls[here] if there in r.at and r.leads(r.at[here], r.at[there])]
        if direct:
            return min(direct)
        x = self.way(here, there)
        return x[-1]["arrives"] - (x[0]["leaves"] if "leaves" in x[0] else 0)

    @functools.lru_cache(maxsize=200)
    def hops(self, here):
        """How many stations away every other one is."""
        best, todo = {here: 0}, [(0, here)]
        while todo:
            d, a = heapq.heappop(todo)
            if d == best[a]:
                for b, w in self.next[a].items():
                    if d + w < best.get(b, 1e9):
                        best[b] = d + w
                        heapq.heappush(todo, (d + w, b))
        return best

    @functools.lru_cache(None)
    def reach(self, here):
        """How many kilometres of rail lead to every other station by the shortest way, and whether the metro is a part of it."""
        out, todo = {}, [(0.0, here, 0.0, False)]
        while todo:
            way, a, km, metro = heapq.heappop(todo)
            if a in out:
                continue
            out[a] = km, metro
            for b in self.next[a]:
                if b not in out:
                    under = a in self.foot and b in self.foot
                    far = self.metres.get((a, b), 0) / 1000  # a change on foot is no part of it
                    heapq.heappush(todo, (way + (14 if under else far), b, km + far, metro or under))  # who pays twice takes the metro only where it saves a long way round
        return out

    @functools.lru_cache(None)
    def fare(self, here, there):
        """Second class, as the railway asks for it by the kilometre, and the ticket of the metro on top if it is on the way."""
        km, metro = self.reach(here)[there]
        return (next(n for far, n in prices.TRAIN if km <= far) if km or not metro else 0) + prices.METRO * metro

    def stranded(self, here, there, t):
        """Would somebody who sets out at t wait for hours on the way?"""
        for x in self.way(here, there, t):
            if x.get("leaves", t) - t > 900:
                return True
            t = x["arrives"]
        return False

    def hold(self, here, there, t):
        """Seconds until the first train of the morning, when none runs now. By day 0: then the wait is short."""
        x = self.catch(here, there, t)
        wait = x["leaves"] - t if x and "leaves" in x else 0
        return wait if wait > LONG_WAIT else 0

    def for_browser(self):
        """The stops of each track once, and for every line its part of them (from, to) and its starts."""
        rows = [dict(corr=r.corr, way=r.way, track=r.track, gap=round(r.gap, 1), stops=[[s["area"], round(s["v"], 1), s["arr"], s["dep"], s.get("run", 0), s.get("pull", 0)] for s in r.stops], **(dict(whose=r.whose, ahead=round(r.ahead, 1)) if r.whose else {})) for r in self.rows]
        return dict(period=DAY, rows=rows, lines=[dict(id=l.id, name=l.name, row=self.rows.index(l.row), a=l.a, b=l.b, runs=l.runs, **(dict(on=sorted(l.on)) if l.on else {}), **(dict(joined=1) if l.joined else {})) for l in self.lines], changes=[list(c) for c in self.changes])
