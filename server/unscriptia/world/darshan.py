"""The line before Siddhivinayak: longest on Tuesdays, from a quarter past three at night. Whoever joins it waits as long as everybody else.

darshan.json comes from web/src/scene/bloom.ts (node tools/city/darshan.mjs): the hours of the temple, how long the line is, its way between the rails, and the way out. The door lets in so many an hour;
a ticket is a number counted from the opening of that day, and with it the page knows where somebody stands at any moment.
"""
import json
import math
from pathlib import Path

from . import state

TEMPLE = json.loads(Path(__file__).with_name("darshan.json").read_text(encoding="utf-8"))
RATE, WAY, NAME = TEMPLE["rate"], TEMPLE["way"], "Siddhivinayak"
HALL = "hall"
OFFERING = 200  # rupees: flowers, a coconut and a box of sweets


def hours(day):
    return TEMPLE["open"]["tuesday" if day == 2 else "other"]


def served(day, h):
    """How many have gone in since the temple opened that day."""
    return sum(max(0, min(h, b) - a) * RATE for a, b in hours(day))


def when(day, n):
    """The hour at which so many have gone in, or None if the door closes before."""
    for a, b in hours(day):
        if n <= (b - a) * RATE + 1e-6:
            return a + n / RATE
        n -= (b - a) * RATE
    return None


def length(day, h):
    """How many stand there now."""
    kind = TEMPLE["line"]["tuesday" if day == 2 else "weekend" if day in (0, 6) else "other"]
    i = min(len(kind) - 1.001, max(0, h * 4))
    k = int(i)
    return round(kind[k] + (kind[k + 1] - kind[k]) * (i - k))


def named(words):
    return "siddhivinayak" in words.lower().replace(" ", "")


class Darshan:
    """Mixed into the engine."""

    def temple_time(self, t=None):
        """The day by the calendar, 0 is Sunday, and its hour. The night after a Tuesday still belongs to it, with hours past 24."""
        t = self.t if t is None else t
        h = (self.config.start_hour + t / self.minute / 60) % 24
        day = (self.day(t) + (h < 4)) % 7
        return (2, h + 24) if day == 3 and h < .5 else (day, h)

    def before_door(self, a, spare=.3):
        """Can they get there and to the door before it closes?"""
        day, h = self.temple_time()
        x, z = WAY[-1]
        there = h + self.travel_time(a, x, z) / (60 * self.minute)
        door = when(day, served(day, there) + length(day, there) + 6)
        return there >= hours(day)[0][0] - 1 and door is not None and door + spare < hours(day)[-1][1]

    def by_darshan(self, a):
        """On a Tuesday many go there; whoever has a heavy heart goes more easily, on other days too. True if they go."""
        m, day, needs = self.mem(a["id"]), self.day(), state.needs_at(a, self.t)
        if m.get("darshan") == day or not 4.5 <= self.hour < 18.5 or a["ill"] or a["homeless"] or a["study"] or a["money"] < 800 or needs["food"] < 60 or needs["rest"] < 45:
            return False
        m["darshan"] = day
        heavy = a.get("mood") in ("worried", "sad", "wary", "hopeful")
        if self.own_luck(a, "temple").random() > (.09 if day % 7 == 2 else .006) * (2.2 if heavy else 1) or not self.before_door(a):
            return False
        return self.to_line(a)

    def to_line(self, a):
        x, z = WAY[-1]
        self.walk(a, x, z, f"on the way to {NAME}", [dict(do="line")])
        return True

    def do_line(self, a, q, rest):
        """At the end of the way: along the rails to the last one who waits."""
        day, h = self.temple_time()
        if not self.before_door(a, 0):
            return self.fail(a, f"The line at {NAME} is too long to get in before the temple closes.")
        self.emit("money", a["id"], {"from": a["id"], "to": HALL, "amount": min(OFFERING, a["money"]), "why": f"flowers, a coconut and sweets at {NAME}"})
        last = min(len(WAY) - 1, max(0, length(day, h)))
        x, z, _ = self.pos(a)
        lane = [p for i, p in enumerate(WAY[last:][::-1]) if i % 4 == 0] + [WAY[last]]
        self.on_foot(a, [[x, z, .06], *([*p, .06] for p in lane if math.dist(p, (x, z)) > .5 or p is lane[-1])], f"walking to the end of the line at {NAME}", [dict(do="stand_line")])

    def do_stand_line(self, a, q, rest):
        day, h = self.temple_time()
        taken = {(o["act"].get("ride") or {}).get("queue") for o in self.s["agents"].values()}
        x, z, _ = self.pos(a)
        i = min(range(len(WAY)), key=lambda i: math.dist(WAY[i], (x, z)))  # behind the one before whom they stand now
        ticket = math.floor(served(day, h) + 1e-6) + i
        while ticket in taken:
            ticket += 1
        door = when(day, ticket + 1)
        if door is None:
            return self.fail(a, f"The door of {NAME} closed before it was their turn.")
        until = self.t + max(1, (door - h) * 60 * self.minute)
        tuesday = "the Tuesday line" if day == 2 else "the line"
        self.emit("act", a["id"], dict(kind="wait", x=WAY[0][0], z=WAY[0][1], face=TEMPLE["face"], pose="stand", anim=None, until=round(until, 2), up=.06, label=f"standing in {tuesday} at {NAME}", place="temple", ride=dict(queue=ticket), queue=[dict(do="darshan", since=round(self.t, 1))]))

    def do_darshan(self, a, q, rest):
        """A few seconds before Ganpati, for which one stood so long."""
        x, z = WAY[0]
        self.emit("act", a["id"], dict(kind="look", x=x, z=z, face=TEMPLE["face"], pose="stand", anim=None, until=round(self.t + self.r.uniform(14, 26), 2), up=.06, label=f"with folded hands before Ganpati at {NAME}", place="temple", queue=[dict(do="blessed", since=q["since"])]))

    def do_blessed(self, a, q, rest):
        wait = max(1, round((self.t - q["since"]) / self.minute / 5) * 5)
        self.shade(a, "calm", 34, f"the moment before Ganpati at {NAME}")
        self.touch(a, "hope", 20, f"a wish at {NAME}")
        self.emit("boost", a["id"], dict(need="purpose", value=14))
        self.emit("ate", a["id"], dict(item="a modak from the temple", value=10))
        long = f"{wait} minutes" if wait < 100 else f"{wait / 60:.1f} hours".replace(".0", "")
        self.emit("memory", a["id"], dict(text=f"I stood in line at {NAME} for {long}. In front of Ganpati it was only a few seconds, and they were enough.", weight=5))
        x, z, _ = self.pos(a)
        self.on_foot(a, [[x, z, .06], *([*p, .06] for p in TEMPLE["out"])], f"coming out of {NAME} with a box of modak", [])
