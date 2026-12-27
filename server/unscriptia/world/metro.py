"""Metro line 1 for the people of the city: from Andheri to Ghatkopar without the long way round by Dadar. The trains follow from the clock, as on the railway.
Its stops, stairs and platforms come from the map of the page (tools/city/metroride.mjs), and its times are those of the page (web/src/scene/metros.ts)."""
import json
import math
from pathlib import Path

DAY = 14400  # seconds of a town day
STEP = 1.2  # metres a second on the stairs


class Metro:
    def __init__(self, start, links):
        """start: the hour at which the clock of the server began. links: the stations of the railway where one can change, and how the metro calls them."""
        d = json.loads(Path(__file__).with_name("metro.json").read_text(encoding="utf-8"))
        self.name, self.stops, self.links = d["name"], d["stops"], {}
        for area, name in links.items():
            self.links[area] = next(i for i, s in enumerate(self.stops) if s["name"] == name)
        n = len(self.stops)
        self.times = {}  # per way and stop: seconds from the start of a train to its arrival and its departure
        for way in (1, -1):
            t, times = 0.0, []
            for i in range(n)[::way]:
                if times:
                    t += abs(self.stops[i]["at"] - self.stops[i - way]["at"]) / d["speed"] + 9
                times.append((t, t + d["rest"]))
                t += d["rest"]
            self.times[way] = times[::way]
        self.starts = {way: self.plan(*d["ends"][way < 0], d, start) for way in (1, -1)}

    @staticmethod
    def plan(first, last, d, start):
        """The seconds of a town day at which trains leave an end of the line."""
        out, m, k = [], first, DAY / 1440
        while m <= last:
            out.append((m - start * 60) * k % DAY)
            h = m / 60
            m += (d["busy"] if 8 <= h < 11 or 17 <= h < d["till"] else d["calm"]) / k
        return sorted(out)

    def board(self, here, there, t):
        """The first train that somebody can take who stands on the platform at t."""
        a, b = self.links[here], self.links[there]
        way = 1 if b > a else -1
        (opens, leaves), arrives = self.times[way][a], self.times[way][b][0]
        since = t + 4 - leaves
        day = math.floor(since / DAY)
        go = next((day * DAY + s for s in self.starts[way] if day * DAY + s >= since), (day + 1) * DAY + self.starts[way][0])
        return dict(metro=[way, round(go % DAY, 3)], to=there, opens=go + opens, leaves=go + leaves, arrives=go + arrives)

    def way_up(self, area, way, mark, near):
        """From the footpath up the closer stairs, and in the lift, to a mark on the platform: points of the way with their height."""
        s = self.stops[self.links[area]]
        foot, landing, hall = min(s[str(way)]["stairs"], key=lambda q: math.dist(q[0], near))
        return [[*foot, .1], [*landing, s["hall"] + .15], [*hall, s["hall"] + .15], [*hall, s["top"]], [mark[0], mark[1], s["top"]]]  # the lift goes from the hall to the platform

    @staticmethod
    def climb(path):
        """Seconds for such a way."""
        return round(sum(math.dist(p, q) for p, q in zip(path, path[1:])) / STEP, 1)
