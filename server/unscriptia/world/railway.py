"""The Western line: one timetable for the server and for every browser.

Trains need no events: where each one is follows from the clock. A place on the line is a "chainage" v, in metres:
v = x in the older part of the city, and v = x + SKIP on the real map. The part of Mumbai in between is not built
yet, so a train leaves one side of the gap and is at once on the other. When that part is built, SKIP goes away.
"""
import math

PERIOD = 300  # every line runs once in five minutes
GAP = (-1050.0, -25910.0)  # x on both sides of the part that is not built
SKIP = GAP[0] - GAP[1]
SPEED, PULL = 17.0, .55  # metres a second, and how a loaded train gains speed
OLD = dict(run=30, dwell=20, pull=1.0)  # the short hops between the older stations
DWELL, LONG_DWELL = 24, 34
SLOW_N, SLOW_S, FAST_N, FAST_S = range(4)  # the tracks from west to east; trains keep left


def chain(x):
    return x if x > GAP[0] else x + SKIP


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

    def __init__(self, sid, name, way, fast, stops, clock):
        self.id, self.name, self.way, self.fast = sid, name, way, fast
        self.track = {(1, True): FAST_S, (1, False): SLOW_S, (-1, True): FAST_N, (-1, False): SLOW_N}[way, fast]
        self.stops, t = [], 0.0
        for i, (a, x) in enumerate(stops):
            v = chain(x)
            if i:
                last = self.stops[-1]
                if last["v"] > GAP[0] and v > GAP[0]:
                    run, pull = OLD["run"], OLD["pull"]
                else:
                    run, pull = round(run_time(abs(v - last["v"]))), PULL
                last.update(run=run, pull=pull)
                t = last["dep"] + run
            dwell = OLD["dwell"] if v > GAP[0] else LONG_DWELL if a in ("andheri", "borivali2") else DWELL
            self.stops.append(dict(area=a, v=v, arr=t, dep=t + dwell))
        self.at = {s["area"]: s for s in self.stops}
        self.off = 0
        area, when = clock
        self.off = round((when - self.at[area]["arr"]) % PERIOD)  # shifted so that it calls at `area` at this second of the period

    def for_browser(self):
        return dict(id=self.id, name=self.name, way=self.way, track=self.track, off=self.off, stops=[[s["area"], round(s["v"], 1), s["arr"], s["dep"], s.get("run", 0), s.get("pull", 0)] for s in self.stops])


class Railway:
    def __init__(self, stations):
        """stations: (area id, x of the middle of the stop) from south to north. The real map begins at Andheri."""
        self.order = [a for a, _ in stations]
        n = {a: i for i, a in enumerate(self.order)}
        first, change = n["andheri"], n["borivali2"]
        quick = [s for i, s in enumerate(stations) if i <= first or i >= change]
        south, north = stations[0][0], stations[-1][0]
        title = dict(south="Colaba")
        self.lines = [
            Line("VF", "Virar Fast", -1, True, quick, (south, 0)),
            Line("BS", "Borivali Slow", -1, False, stations[:change + 1], (south, 150)),
            Line("CF", f"{title['south']} Fast", 1, True, quick[::-1], (stations[first - 1][0], 0)),
            Line("CS", f"{title['south']} Slow", 1, False, stations[:change + 1][::-1], (stations[first - 1][0], 150)),
        ]
        # The trains that only run in the suburbs come halfway between the slow trains of the long line.
        between = lambda k, a: (self.lines[k].off + self.lines[k].at[a]["arr"] + 150) % PERIOD
        self.lines += [Line("VS", "Virar Slow", -1, False, stations[first:], ("andheri", between(1, "andheri"))),
                       Line("AS", "Andheri Slow", 1, False, stations[first:][::-1], ("borivali2", between(3, "borivali2")))]
        self.by_id = {l.id: l for l in self.lines}

    def catch(self, here, there, t):
        """The train that is there first, of all that can still be boarded: line, run, and when it opens, leaves and arrives."""
        best = None
        for l in self.lines:
            a, b = l.at.get(here), l.at.get(there)
            if a and b and a["arr"] < b["arr"]:
                k = math.ceil((t + 4 - l.off - a["dep"]) / PERIOD)
                start = l.off + k * PERIOD
                x = dict(line=l.id, k=k, track=l.track, opens=start + a["arr"], leaves=start + a["dep"], arrives=start + b["arr"])
                if best is None or x["arrives"] < best["arrives"]:
                    best = x
        return best

    def ride_time(self, here, there):
        return min(l.at[there]["arr"] - l.at[here]["dep"] for l in self.lines if here in l.at and there in l.at and l.at[here]["arr"] < l.at[there]["arr"])

    def fare(self, here, there):
        return min(7, 2 + abs(self.order.index(here) - self.order.index(there)) // 3)

    def for_browser(self):
        return dict(period=PERIOD, gap=list(GAP), lines=[l.for_browser() for l in self.lines])
