"""Danger on the road. People want to live, so they look twice; whoever is late, angry or tired looks once, and a driver in a hurry drives too fast.

Most of it ends with a fright. Now and then somebody is hurt and lies in hospital, pays for it and drives slower for a long time. An accident alone never takes the last of somebody's health:
whoever is well comes out of it alive, and what happens to those who were very weak before follows the rules of health that hold for everybody (life.py).
An agent that belongs to somebody only gets the fright. No blood is shown anywhere.
"""
from . import habits, layout, life, social, state
from .feelings import level

FAST, SLOW = 9.6, 7.0  # metres a second of a vehicle whose driver hurries, and of one that keeps to the rule
# how often something happens on one way: by the book, and in a hurry
ODDS = dict(crossing=(0, .4), ride=(.0015, .05), wheel=(.002, .045))
ENDS = (("fright", 62), ("bruise", 27), ("hurt", 11)), (("fright", 46), ("bruise", 33), ("hurt", 21))  # by the book, and in a hurry
FLOOR = 40  # no accident brings anybody's health below this, so it never brings anybody near the end either
HOW = dict(crossing=("a car that braked too late", "crossing in front of the cars at {place}"), ride=("a rickshaw that took the corner too fast", "in a rickshaw at {place}"), wheel=("my own car, too fast round the corner", "at the wheel at {place}"))
REPAIR, TICKET = 6, 12


class Danger:
    """Mixed into the engine."""

    def care(self, a):
        """How much somebody looks out, 0 to 1. Fear helps here."""
        t, m = set(a["traits"]), self.mem(a["id"])
        c = .62 + .12 * len(t & {"wary", "patient", "gentle", "honest"}) - .16 * len(t & {"restless", "blunt", "stubborn"}) + min(.35, a["inner"]["fears"].get("road", 0) / 160)
        c -= .18 * (level(a["heart"], "anger", self.t) > 30) + .15 * ("why_late" in m) + .1 * (a["short"] >= 2)
        return state.clamp(c, .08, 1)

    def hurries(self, a):
        """Does somebody drive, or tell the driver to go, faster than allowed? Nobody who has an AI or an owner does by themselves."""
        return not a["ai"] and not a["owner"] and self.r.random() > self.care(a) + .35

    def risk(self, a, how, fast):
        """One way: does something happen on it?"""
        return a["act"].get("by") != "ambulance" and self.r.random() < ODDS[how][fast] * (1.4 - self.care(a))

    def on_the_way(self, a, how, fast, queue):
        """What waits at the end of the way: nothing special, or an accident at its last corner."""
        return [dict(do="crash", how=how, fast=fast, then=queue)] if self.risk(a, how, fast) else queue

    def do_crash(self, a, q, rest):
        how, fast, then = q["how"], bool(q["fast"]), q["then"]
        ends, n = zip(*ENDS[fast])
        end = "fright" if a["owner"] or a["ai"] else self.r.choices(ends, n)[0]
        place = self.area(a)["name"]
        what, where = HOW[how][0], HOW[how][1].format(place=place)
        fears = a["inner"]["fears"]
        self.inner(a, fears=dict(fears, road=round(min(100, fears.get("road", 0) + dict(fright=18, bruise=34, hurt=60)[end]), 1)))
        if how == "wheel" and fast and a["car"]:
            self.driver_pays(a)
        if end == "fright":
            self.touch(a, "fear", 40, "it was that close, on the road")
            self.shade(a, "relief", 26, "nothing happened to me", odds=.8)
            self.emit("memory", a["id"], dict(text=f"I was {where}, and {what} came that close. I could be dead now. I want to live, and I will look twice.", weight=6))
            return self.act(a, "look", "standing still, waiting for the heart to slow down", self.r.uniform(3, 6) * self.minute, then)
        near = [o for o in self.s["agents"].values() if o is not a and not o.get("hidden") and self.close(a, o, 40) and o["act"]["kind"] not in ("sleep", "ride")]
        for o in near[:4]:
            self.touch(o, "fear", 16, f"saw what happened to {social.first(a)} on the road")
            self.inner(o, fears=dict(o["inner"]["fears"], road=round(min(100, o["inner"]["fears"].get("road", 0) + 12), 1)))
        if near:
            self.shade(near[0], "empathy", 24, f"ran to {social.first(a)} on the road", a["id"])
            self.feel(a, near[0], 2, "was there first when I lay on the road")
            self.emit("memory", near[0]["id"], dict(text=f"I ran to {a['name']} on the road and held the bag until help came.", weight=5))
        if end == "bruise":
            self.lose_health(a, self.r.uniform(6, 14), f"A bruise from {what}.")
            self.touch(a, "fear", 34, "fell on the road")
            self.emit("memory", a["id"], dict(text=f"I was {where}, and {what} threw me down. A knee, an elbow, and a very loud heart. It could have been the end.", weight=6))
            return self.act(a, "look", "at the side of the road, holding a sore knee", self.r.uniform(12, 25) * self.minute, then)
        self.lose_health(a, self.r.uniform(18, 34), f"Hurt on the road by {what}.")
        self.emit("news", a["id"], dict(text=f"{a['name']} was hurt on the road in {place} and is in hospital."))
        self.tip("crash", f"Somebody was hurt on the road in {place}", self.area(a)["id"], who=[a["id"]], fact=f"{a['name']} was {where} when it happened{', and it went much too fast' if fast else ''}. {social.first(a)} is in hospital and will be well again.")
        self.touch(a, "fear", 60, "lay on the road and thought it was the end")
        self.act(a, "faint", "lying at the side of the road, people come running", 16, [dict(do="crash_help", what=what)])

    def do_crash_help(self, a, q, rest):
        """The ambulance, the bed, a friend at its side; and an arm in plaster to take home."""
        to = layout.CLINIC[self.area(a)["id"]]
        spot = self.free_spot(layout.VISIT[to], a) or layout.VISIT[to][0]
        self.walk(a, spot["x"], spot["z"], "in an ambulance", [dict(do="act", kind="hospital", label="in hospital, with an arm in plaster", seconds=240 * self.minute * .6, spot=spot, place=to), dict(do="patched", what=q["what"])], to, by="ambulance")
        self.call_a_friend(a, to)

    def do_patched(self, a, q, rest):
        self.emit("ate", a["id"], dict(item="hospital food", value=52))
        paid = min(8, a["money"])
        if paid:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "the hospital bill"})
        if by := self.doctor_at(a["act"].get("place") or layout.CLINIC[self.area(a)["id"]], a):
            self.thanked(by, a, "arm")
        if not a["ill"]:
            days = habits.ILLS["arm"][1] * life_day(self) * self.r.uniform(.8, 1.2)
            self.emit("ill", a["id"], dict(ill=dict(what="arm", since=round(self.t, 1), until=round(self.t + days, 1), seen=True)))
        self.emit("memory", a["id"], dict(text=f"I woke up in hospital after {q['what']}. I thought of everybody I had not called. From now on I go slowly.", weight=8))
        self.shade(a, "relief", 40, "I am alive")
        self.stand(a, 8, "leaving the hospital, slowly")

    def lose_health(self, a, n, why):
        """Never the last of it."""
        n = min(n, max(0, a["health"] - FLOOR))
        if n > 0:
            self.hurt(a, n, why)

    def driver_pays(self, a):
        """The police stop whoever drove too fast, and the garage wants its coins."""
        for n, why in ((TICKET, "a fine for driving too fast"), (REPAIR, "a dent in the car")):
            if paid := min(n, a["money"]):
                self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": why})
        self.emit("memory", a["id"], dict(text="Driving too fast cost me a fine and a dent. It could have cost a life, mine or somebody else's.", weight=6))

    def by_mortal_fear(self, a):
        """Who feels very weak is afraid to die, and does something about it: a doctor has a look. True if they go."""
        m = self.mem(a["id"])
        if a["health"] >= 45 or a["ill"] or a["homeless"] or m.get("looked") == self.day() or not 8.5 <= self.hour < 19 or a["money"] < 8:
            return False
        m["looked"] = self.day()
        self.touch(a, "fear", 30, "so weak, and I want to live")
        here = self.area(a)["id"]
        to = layout.CLINIC[here]
        p = layout.PLACES[to]
        if self.travel_time(a, p["x"], p["z"]) > 500:
            return False
        self.go(a, to, f"going to the doctor at {p['name']}, to be sure", lambda spot: [dict(do="act", kind="wait", label="telling the doctor what hurts", seconds=30 * self.minute, spot=spot, place=to), dict(do="looked_at")])
        return True

    def do_looked_at(self, a, q, rest):
        if paid := min(3, a["money"]):
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "a visit to the doctor"})
        self.heal(a, 8, "The doctor had a look and knew what to do.")
        self.shade(a, "relief", 30, "the doctor says I will be fine")
        self.emit("memory", a["id"], dict(text="I was afraid that this was the end, and went to the doctor. Eat, sleep, and come again, the doctor said.", weight=5))
        self.decide(a)


def life_day(e):
    return 1440 * e.minute
