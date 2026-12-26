"""The railway: one timetable for the server and for every browser. Three corridors: W Western, C Central, H Harbour.

Trains need no events: where each one is follows from the clock. A place on a line is v, in metres. On the Western line v = x,
from Churchgate in the south to Virar in the north, which is smaller.
On Central and Harbour v = -s, with s the metres from CSMT along the line, so that way -1 leads away from the city everywhere.
"""
import functools
import heapq
import itertools
import math

PERIOD = 300  # every line runs once in five minutes
SPEED, PULL = 17.0, .55  # metres a second, and how a loaded train gains speed
DWELL, LONG_DWELL = 24, 34
SLOW_N, SLOW_S, FAST_N, FAST_S = range(4)  # the tracks from west to east; trains keep left

FAST = {"churchgate", "mumbaicentral", "dadar2", "bandra2", "andheri"}  # where the fast trains stop south of Borivali
FAST_C = {"csmt", "byculla", "dadarc", "kurla", "ghatkopar", "mulund", "thane", "diva", "dombivli", "kalyan"}  # and every station behind Kalyan
LONG = {"andheri", "borivali2", "dadar2", "csmt", "dadarc", "kurla", "ghatkopar", "thane", "dombivli", "kalyan", "vadala", "vashi", "nerul", "belapur"}
HUBS = {"thane", "kalyan"}  # where one changes between the trains of one line; stations with two lines are added to them
SWAP = 60  # seconds from one platform to another of the same station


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


class Line:
    """One service: its stops, and seconds from the start to each arrival and departure."""

    def __init__(self, sid, name, way, fast, stops, clock, corr="W"):
        self.id, self.name, self.way, self.fast, self.corr = sid, name, way, fast, corr
        self.track = {(1, True): FAST_S, (1, False): SLOW_S, (-1, True): FAST_N, (-1, False): SLOW_N}[way, fast]
        self.stops, t = [], 0.0
        for i, (a, x) in enumerate(stops):
            v = x if corr == "W" else -x
            if i:
                last = self.stops[-1]
                last.update(run=round(run_time(abs(v - last["v"]))), pull=PULL)
                t = last["dep"] + last["run"]
            dwell = LONG_DWELL if a in LONG else DWELL
            self.stops.append(dict(area=a, v=v, arr=t, dep=t + dwell))
        self.at = {s["area"]: s for s in self.stops}
        self.off = 0
        area, when = clock
        self.off = round((when - self.at[area]["arr"]) % PERIOD)  # shifted so that it calls at `area` at this second of the period

    def for_browser(self):
        return dict(id=self.id, name=self.name, corr=self.corr, way=self.way, track=self.track, off=self.off, stops=[[s["area"], round(s["v"], 1), s["arr"], s["dep"], s.get("run", 0), s.get("pull", 0)] for s in self.stops])


class Railway:
    def __init__(self, stations, more=(), changes=(), four=None):
        """stations: (area id, x of the middle of the stop) of the Western line from south to north.
        more: (area id, {corridor: s}) of the others. changes: (area, area, seconds on foot) where two lines meet in two stations.
        four: the stations of the Central line that have a platform beside the fast tracks."""
        self.order = [a for a, _ in stations]
        change = self.order.index("borivali2")
        quick = [s for i, s in enumerate(stations) if s[0] in FAST or i >= change]
        near, south = stations[:change + 1], self.order[0]
        self.lines = [Line("VF", "Virar Fast", -1, True, quick, (south, 0)), Line("BS", "Borivali Slow", -1, False, near, (south, 150)),
                      Line("CF", "Churchgate Fast", 1, True, quick[::-1], (south, 0)), Line("CS", "Churchgate Slow", 1, False, near[::-1], (south, 150))]
        # The slow trains of the whole line, Churchgate to Virar, come halfway between the ones that turn at Borivali.
        between = lambda k, a: (self.lines[k].off + self.lines[k].at[a]["arr"] + 150) % PERIOD
        self.lines += [Line("VS", "Virar Slow", -1, False, stations, ("andheri", between(1, "andheri"))),
                       Line("AS", "Churchgate Slow", 1, False, stations[::-1], ("borivali2", between(3, "borivali2")))]
        self.corridors(more, four)
        self.by_id = {l.id: l for l in self.lines}
        self.order += [a for a, _ in more]
        self.calls = {a: [l for l in self.lines if a in l.at] for a in self.order}
        self.walks, self.changes = {}, list(changes)
        for a, b, s in changes:
            self.walks.setdefault(a, []).append((b, s))
            self.walks.setdefault(b, []).append((a, s))
        self.hubs = HUBS | set(self.walks) | {a for a, at in more if len(at) > 1}
        # Neighbours along the lines, for the fare.
        self.next = {a: {} for a in self.order}
        rows = [self.order[:len(stations)]] + [[a for a, at in sorted(more, key=lambda q: q[1].get(c, 0)) if c in at] for c in "CH"]
        for r in rows:
            for a, b in zip(r, r[1:]):
                self.next[a][b] = self.next[b][a] = 1
        for a, b, _ in changes:
            self.next[a][b] = self.next[b][a] = 0

    def corridors(self, more, four):
        """The trains of the Central and the Harbour line."""
        c, h = ([(a, at[k]) for a, at in sorted(more, key=lambda q: q[1].get(k, 0)) if k in at] for k in "CH")
        after = lambda l, a: l.off + l.at[a]["arr"] + PERIOD // 2
        if c:
            i = {a: n for n, (a, _) in enumerate(c)}
            slow, short, fast = c[:i["kalyan"] + 1], c[:i["thane"] + 1], [q for n, q in enumerate(c) if q[0] in FAST_C and (four is None or q[0] in four) or n > i["kalyan"]]
            for name, stops, soon, off in (("Kalyan Slow", slow, False, 0), ("Thane Slow", short, False, 150), ("Asangaon Fast", fast, True, 60)):
                end = stops[-1][0]
                if stops is short:  # back between the ones that come from further out
                    off = after(self.lines[-1], end)
                self.lines += [Line(name[0] + ("F" if soon else "S") + "C", name, -1, soon, stops, (stops[0][0], 150 if stops is short else off), "C"),
                               Line(name[0] + ("F" if soon else "S") + "I", "CSMT Fast" if soon else "CSMT Slow", 1, soon, stops[::-1], (end, off), "C")]
        if h:
            i = {a: n for n, (a, _) in enumerate(h)}
            for name, stops, off in (("Panvel Local", h, 30), ("Vashi Local", h[:i["vashi"] + 1], 180)):
                self.lines += [Line(name[0] + "HO", name, -1, False, stops, ("csmt", off), "H"), Line(name[0] + "HI", "CSMT Local", 1, False, stops[::-1], (stops[-1][0], off if stops is h else after(self.lines[-1], stops[-1][0])), "H")]

    def board(self, l, here, there, t):
        """The first run of this line that can still be boarded here, and leads there."""
        a, b = l.at[here], l.at[there]
        k = math.ceil((t + 4 - l.off - a["dep"]) / PERIOD)
        start = l.off + k * PERIOD
        return dict(line=l.id, k=k, to=there, opens=start + a["arr"], leaves=start + a["dep"], arrives=start + b["arr"])

    def catch(self, here, there, t):
        """The first step of the way by train: the train that is there first (line, run, where to get off, and when it opens, leaves and arrives), or
        dict(walk=another station, arrives=...). `t` is when somebody can be on the platform: a number, or a function of the line."""
        ready = t if callable(t) else lambda l: t
        direct = [self.board(l, here, there, ready(l)) for l in self.calls[here] if there in l.at and l.at[here]["arr"] < l.at[there]["arr"]]
        if direct:
            return min(direct, key=lambda x: x["arrives"])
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
                on += [(b, (now if now is not None else min(ready(l) for l in self.calls[at])) + s, dict(walk=b)) for b, s in self.walks.get(at, ())]
            for l in self.calls[at]:
                for b in l.at:
                    if (b == there or b in self.hubs) and l.at[at]["arr"] < l.at[b]["arr"]:
                        x = self.board(l, at, b, now + SWAP if now is not None else ready(l))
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
        direct = [l.at[there]["arr"] - l.at[here]["dep"] for l in self.calls[here] if there in l.at and l.at[here]["arr"] < l.at[there]["arr"]]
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

    def fare(self, here, there):
        return min(7, 2 + self.hops(here)[there] // 3)

    def for_browser(self):
        return dict(period=PERIOD, lines=[l.for_browser() for l in self.lines], changes=[list(c) for c in self.changes])
