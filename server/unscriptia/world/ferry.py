"""Day trips over the harbour: from the Gateway to Elephanta and to Mandwa, the landing for Alibaug, on the boats that the browser draws.

ferries.json comes from web/src/scene/ferry.ts (node tools/city/ferries.mjs): the hours of the boats, how long they take, their landing stages, and the ways on foot at the far end. On a Monday
no boat goes to the island, and in the monsoon none to Mandwa. Whoever is on the other side comes back over the water, whatever they want to do next.
"""
import json
import math
import random
from pathlib import Path

from . import hire, layout, state

ROUTES = {r["id"]: r for r in json.loads(Path(__file__).with_name("ferries.json").read_text(encoding="utf-8"))}
STAGE, PACE = 1.12, 1.35  # metres: how high a landing stage lies; metres a second on foot
GATE = "gateway"


def over(x, z):
    """The way that leads to this point, if it lies on the other side of the water."""
    return next((k for k, r in ROUTES.items() if any(math.dist((x, z), (p[0], p[1])) < 60 for p in (*r["walk"], (r["stages"][1]["x"], r["stages"][1]["z"])))), None)


def named(words):
    """The way that somebody means who says where they want to go."""
    w = words.lower()
    return "elephanta" if "elephanta" in w else "mandwa" if "mandwa" in w or "alibaug" in w or "alibag" in w else None


def boat(r, t, minute, start_hour, day, back=False):
    """The next boat at this landing that one can still get into: which one of the day, and when it lies there, leaves and arrives. day(t) is the day of the town, counted as the browser counts it."""
    hour, whole = minute * 60, minute * 1440
    if "at" in r:
        begins = [h * hour for h in r["at"]]
    else:
        first, last = (h * hour for h in r["hours"])
        begins = [first + i * r["every"] for i in range(int((last - first) / r["every"] + 1e-9) + 1)]
    lead = 2 * r["rest"] + r["over"] if back else r["rest"]
    best = None
    for k, s in enumerate(begins):
        s = (s - start_hour * hour) % whole
        n = math.ceil((t + 6 - s - lead) / whole)
        for start in (s + n * whole, s + (n + 1) * whole):
            if "shut" not in r or day(start) % 7 != r["shut"]:
                if best is None or start < best[0]:
                    best = (start, k)
                break
    if best is None:
        return None
    start, k = best
    return dict(k=k, opens=start + lead - r["rest"], leaves=start + lead, arrives=start + lead + (r["back"] if back else r["over"]))


def ways(path):
    """Seconds on foot for a way with heights."""
    return round(sum(math.dist(p, q) for p, q in zip(path, path[1:])) / PACE, 1)


class Ferry:
    """Mixed into the engine."""

    def boat(self, r, t=None, back=False):
        return boat(r, self.t if t is None else t, self.minute, self.config.start_hour, self.day, back)

    def sails(self, r):
        """Not on a day of rest, and not in the high sea of the monsoon."""
        month, day = self.real_day()
        return not ("rests" in r and r["rests"][0] <= month * 100 + day <= r["rests"][1]) and self.day() % 7 != r.get("shut")

    def own_luck(self, a, what):
        """Dice for one person, one day and one question, so that the luck of everybody else stays as it was."""
        return random.Random(f"{a['id']} {self.day()} {what}")

    def by_ferry(self, a):
        """A free day, a full purse, and the sea: a trip. True if they go."""
        m, day, needs = self.mem(a["id"]), self.day(), state.needs_at(a, self.t)
        free = day % 7 == 0 or day % 7 == 6 or self.feast_of(day)[0] and self.feast_of(day)[1] is None
        if m.get("ferry") == day or not 6 <= self.hour < 12 or a["ill"] or a["homeless"] or a["study"] or a["money"] < 60 or needs["food"] < 45 or needs["rest"] < 45:
            return False
        m["ferry"] = day
        dice = self.own_luck(a, "sea")
        if dice.random() > (.12 if free else .015):
            return False
        p = layout.PLACES[GATE]
        there = self.hour + self.travel_time(a, p["x"], p["z"]) / (60 * self.minute) + .4
        # the island only if there is time to go up to the caves before the last boat leaves
        open_ = [r for r in ROUTES.values() if self.sails(r) and there < (10.4 if r["both"] else 13)]
        return bool(open_) and self.boat_trip(a, dice.choice(open_)["id"])

    def boat_trip(self, a, to):
        r = ROUTES[to]
        self.go(a, GATE, f"on the way to the boat to {r['ends'][1]}", lambda spot: [dict(do="boat_ticket", way=to, spot=spot)])
        return True

    def boat_fare(self, r):
        """Coins to pay before one gets in."""
        return max(1, round(r["fare"] / hire.COIN))

    def do_boat_ticket(self, a, q, rest):
        r = ROUTES[q["way"]]
        fare, where, b = self.boat_fare(r), r["ends"][1], self.boat(r)
        if not self.sails(r) or not b or b["leaves"] - self.t > 180 * self.minute:
            return self.fail(a, f"No more boats go to {where} today.")
        if a["money"] < fare * (1 if r["both"] else 2) + 6:
            return self.fail(a, f"The boat to {where} and back costs {fare * (1 if r['both'] else 2)} coins, and you only have {a['money']}.")
        self.pay_boat(a, r)
        self.act(a, "look", f"buying a ticket for the boat to {where}", 9, [dict(do="to_stage", way=r["id"])], q.get("spot"), anim="serve", place=GATE)

    def pay_boat(self, a, r):
        self.emit("money", a["id"], {"from": a["id"], "to": GATE, "amount": min(self.boat_fare(r), a["money"]), "why": f"the boat to {r['ends'][1]}{' and back' if r['both'] else ''}, {r['fare']} rupees"})

    def on_foot(self, a, path, label, queue, up=None, place=None):
        """A way that no street of the city knows, with a height at every point. The browser moves the person along it."""
        path = [[round(v, 2) for v in p] for p in path]
        (px, pz, _), (x, z, _) = path[-2], path[-1]
        self.emit("act", a["id"], dict(kind="look", x=x, z=z, face=round(math.atan2(x - px, z - pz), 3), pose="stand", anim=None, until=round(self.t + ways(path), 2), label=label, place=place, ride=dict(steps=path), up=up, queue=queue))

    def do_to_stage(self, a, q, rest):
        """From the quay, or from the far shore, over the bridge to the landing stage."""
        r, back = ROUTES[q["way"]], bool(q.get("back"))
        s, (x, z, _) = r["stages"][int(back)], self.pos(a)
        spot = self.free_spot([dict(x=p[0], z=p[1]) for p in s["spots"]], a) or dict(zip("xz", s["spots"][0]))
        lane = r["walk"][::-1] if back else []
        if lane:  # from where one stands on the way
            i = min(range(len(lane)), key=lambda i: math.dist(lane[i][:2], (x, z)))
            lane = lane[i + 1:]
        first = [x, z, a["act"].get("up") or .06]
        where = f"back to {r['ends'][0]}" if back else f"to {r['ends'][1]}"
        self.on_foot(a, [first, *lane, [*s["shore"], r["walk"][0][2] if back else .1], [*s["foot"], STAGE], [spot["x"], spot["z"], STAGE]], f"walking to the boat {where}", [dict(do="boat_wait", way=q["way"], back=back, spot=spot, **({"then": q["then"]} if q.get("then") else {}))], up=STAGE, place="ferry")

    def do_boat_wait(self, a, q, rest):
        r, back = ROUTES[q["way"]], bool(q.get("back"))
        b, s = self.boat(r, back=back), r["stages"][int(back)]
        when = f", which leaves at {self.clock_at(b['leaves'])}" if b["opens"] - self.t > 20 else ""
        until = max(self.t + 1, b["opens"] + 1 + self.r.random() * 8)
        self.emit("act", a["id"], dict(kind="wait", x=q["spot"]["x"], z=q["spot"]["z"], face=s["face"], pose="stand", anim=None, until=round(until, 2), up=STAGE, label=f"waiting for the boat to {r['ends'][0 if back else 1]}{when}", place="ferry", queue=[dict(q, do="sail", boat=b)]))

    def do_sail(self, a, q, rest):
        r, back, b = ROUTES[q["way"]], bool(q.get("back")), q["boat"]
        if not b["opens"] <= self.t <= b["leaves"] - 5:  # a talk took too long, and it left
            return self.do_boat_wait(a, q, rest)
        if back and not r["both"]:
            self.pay_boat(a, r)
        taken = {tuple(o["act"]["ride"]["ferry"]) for o in self.s["agents"].values() if (o["act"].get("ride") or {}).get("ferry")}
        seat = next((i for i in range(8) if (r["id"], b["k"], i) not in taken), 0)
        s = r["stages"][int(not back)]
        end = self.free_spot([dict(x=p[0], z=p[1]) for p in s["spots"]], a) or dict(zip("xz", s["spots"][0]))
        self.emit("act", a["id"], dict(kind="ride", x=end["x"], z=end["z"], face=round(math.remainder(s["face"] + math.pi, math.tau), 3), pose="sit", anim=None, until=round(b["arrives"] + 7 + self.r.random() * 14, 2), up=STAGE, label=f"on the boat to {r['ends'][0 if back else 1]}",
                                       place="ferry", ride=dict(ferry=[r["id"], b["k"], seat], a=[q["spot"]["x"], q["spot"]["z"]]), queue=[dict(do="quay" if back else "ashore", way=r["id"], **({"then": q["then"]} if q.get("then") else {}))]))

    def sea_snack(self, a):
        """A boat takes hours, and somebody always comes round with something to eat."""
        if state.needs_at(a, self.t)["food"] < 55 and a["money"] >= 3:
            self.emit("money", a["id"], {"from": a["id"], "to": GATE, "amount": 3, "why": "tea and wafers on the boat"})
            self.emit("ate", a["id"], dict(item="wafers", value=40))

    def do_ashore(self, a, q, rest):
        """On the other side: along the way to what one came for, a meal, a look at the sea, and back in time."""
        r = ROUTES[q["way"]]
        self.sea_snack(a)
        s, lane, (x, z, _) = r["stages"][1], r["walk"], self.pos(a)
        top = lane[-1]
        self.touch(a, "joy", 14, f"the boat trip to {r['ends'][1]}")
        self.emit("boost", a["id"], dict(need="purpose", value=16))
        self.on_foot(a, [[x, z, STAGE], [*s["foot"], STAGE], [*s["shore"], lane[0][2]], *lane], f"walking up to {r['sees']}" if r["both"] else f"walking to {r['sees']}", [dict(do="far_side", way=r["id"], step=0)], up=top[2])

    def do_far_side(self, a, q, rest):
        r, step = ROUTES[q["way"]], q["step"]
        x, z, _ = self.pos(a)
        foot = ways([[r["stages"][1]["x"], r["stages"][1]["z"], STAGE], *r["walk"]])
        if step and self.boat(r, self.t + 25 * self.minute + foot, back=True)["leaves"] - self.t - foot > 240 * self.minute:  # the last boats of the day do not wait
            return self.do_to_stage(a, dict(way=r["id"], back=True), [])
        spot = dict(x=x, z=z, face=round(self.r.uniform(-math.pi, math.pi), 3), pose="stand")
        if step == 1 and a["money"] >= self.boat_fare(r) * (not r["both"]) + 5:
            self.emit("money", a["id"], {"from": a["id"], "to": GATE, "amount": 4, "why": r["eats"]})
            self.emit("ate", a["id"], dict(item=r["eats"], value=60))
        words, minutes, anim = ((f"looking at {r['sees']}", 30, None), (f"eating {r['eats']}", 20, "eat"), ("taking pictures of the sea", 12, "camera"))[step]
        done = [dict(do="far_side", way=r["id"], step=step + 1)] if step < 2 else [dict(do="to_stage", way=r["id"], back=True)]
        if step == 0:
            self.emit("memory", a["id"], dict(text=f"I took the boat to {r['ends'][1]} and saw {r['sees']}.", weight=4))
        self.emit("act", a["id"], dict(kind="look", x=round(x, 2), z=round(z, 2), face=spot["face"], pose="stand", anim=anim, until=round(self.t + minutes * self.minute * self.r.uniform(.8, 1.3), 2), up=r["walk"][-1][2], label=words, place="ferry", queue=done))

    def do_quay(self, a, q, rest):
        """Back at the Gateway."""
        r = ROUTES[q["way"]]
        self.sea_snack(a)
        s, (x, z, _) = r["stages"][0], self.pos(a)
        p = min(layout.VISIT[GATE], key=lambda v: math.dist((v["x"], v["z"]), s["shore"]))
        self.on_foot(a, [[x, z, STAGE], [*s["foot"], STAGE], [*s["shore"], .1], [p["x"], p["z"], .06]], "back from the sea", [dict(q["then"], do="walk")] if q.get("then") else [])

    def by_water(self, a, x, z, label, queue, place):
        """True if somebody on the other side has to take the boat before they can go there."""
        px, pz, _ = self.pos(a)
        if not (way := over(px, pz)):
            return False
        self.do_to_stage(a, dict(way=way, back=True, then=dict(x=x, z=z, label=label, queue=list(queue), place=place)), [])
        return True
