"""What one hires: the meter of the auto-rickshaws and of the black and yellow taxis, their stands, and the drivers who say no.

The rates are those of the Mumbai region since 1 September 2026: 27 rupees for the first kilometre and a half of a rickshaw and 18.22 for each further one, 33 and 21.90 for a taxi, and a quarter more from midnight to five.
"""
import json
import math
from functools import lru_cache
from pathlib import Path

from . import layout, streets

RATES = {"rickshaw": (27, 18.22), "taxi": (33, 21.90)}  # the same as in web/src/scene/road.ts
COIN = 10  # so many rupees on the meter are a coin
RANKS = [dict(name=n, x=x, z=z, taxi=bool(t), share=bool(s)) for n, x, z, t, s in json.loads(Path(__file__).with_name("ranks.json").read_text(encoding="utf-8"))]
NEAR, AT, KERB = 150, 7, 45  # metres: so far one walks to a stand, so close one is there, and so far a stand may lie from a street that people here can walk


@lru_cache(None)
def served():
    """The stands that lie at the streets of the stations, each with its place at the kerb. The page shows the others too, but nobody of the city comes there on foot."""
    out = []
    for r in RANKS:
        if (area := layout.area_at(r["x"], r["z"])) and (n := layout.STREETS[area["id"]].nearest((r["x"], r["z"]), streets.CAR)) and n[0] < KERB:
            out.append(r | dict(x=round(n[2][0], 1), z=round(n[2][1], 1), area=area["id"]))
    return out


def rupees(kind, metres, hour):
    """What the meter says at the end of a way."""
    first, more = RATES[kind]
    return round((first + max(0, metres / 1000 - 1.5) * more) * (1.25 if hour < 5 else 1))


def coins(kind, metres, hour):
    return max(1, round(rupees(kind, metres, hour) / COIN))


def receipt(kind, metres, hour):
    """What stands in the log beside the coins."""
    return f"{'a taxi' if kind == 'taxi' else 'an auto-rickshaw'}, {metres / 1000:.1f} km, {rupees(kind, metres, hour)} rupees on the {'night ' if hour < 5 else ''}meter"


def called(rank):
    return rank["name"] or f"{'taxi' if rank['taxi'] else 'rickshaw'} stand"


def stand(kind, x, z):
    """The nearest stand of this kind that is worth the walk, if a map knows one."""
    return min((r for r in served() if r["taxi"] == (kind == "taxi") and not r["share"] and abs(r["x"] - x) < NEAR and abs(r["z"] - z) < NEAR and math.dist((r["x"], r["z"]), (x, z)) < NEAR), key=lambda r: math.dist((r["x"], r["z"]), (x, z)), default=None)


class Hire:
    """Mixed into the engine."""

    def cab_for(self, a, x, z):
        """Rickshaw or taxi: in the old city there are only taxis. In the suburbs a few who can afford it like their taxi better."""
        return "taxi" if layout.cab(x, z) == "taxi" or a["money"] >= 90 and sum(map(ord, a["id"])) % 4 == 0 else "rickshaw"

    def rickshaw(self, a, area, path_length):
        """The fare in coins, if this way is long enough and the coins are there."""
        if path_length < 420 or self.trouble(area["id"], "flood"):  # no rickshaw drives into the water
            return 0
        fare = coins(self.cab_for(a, *self.pos(a)[:2]), path_length, self.hour)
        return fare if a["money"] >= fare + 16 else 0

    def in_line(self, a, kind, x, z):
        """The stand where somebody waits for this ride before he gets in: (stand, minutes in the line). None if he hails one in the street, or has stood in the line already."""
        m = self.mem(a["id"])
        if self.t - m.get("lined", -1e9) < 20 * self.minute or "why_late" in m or not (r := stand(kind, x, z)):
            return None
        if self.t - m.get("to_rank", -1e9) < 20 * self.minute and math.dist((r["x"], r["z"]), (x, z)) > AT:  # the way ends somewhere else: then hail one here
            return None
        rush = 8 <= self.hour < 11 or 17.5 <= self.hour < 21.5
        return r, self.r.uniform(2, 7) if rush else self.r.uniform(.3, 2)

    def waved_off(self, a, kind, metres):
        """In the rush many a driver will not go a short way. He waves, and one waits for the next. True if this one said no."""
        m = self.mem(a["id"])
        if kind != "rickshaw" or metres > 1800 or m.pop("waved", False) or not (8 <= self.hour < 11 or 17.5 <= self.hour < 21.5) or self.r.random() > .16:
            return False
        m["waved"] = True
        self.touch(a, "anger", 7, "a rickshaw driver would not take me")
        return True
