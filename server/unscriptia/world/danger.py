"""Danger on the road. People want to live, so they look twice; whoever is late, angry or tired looks once, and a driver in a hurry drives too fast.

Most of it ends with a fright. Now and then somebody is hurt and lies in hospital, pays for it and drives slower for a long time.
Driving much too fast can cost a life, but only that of somebody who belongs to the city itself, and rarely: see `ends_a_life`. Every other accident leaves people at least FLOOR of their health.
An agent that belongs to somebody, or that has an AI, only gets the fright. No wound and no blood is shown anywhere.
"""
from . import habits, layout, life, social, state
from .feelings import level

FAST, SLOW = 9.6, 7.0  # metres a second of a vehicle whose driver hurries, and of one that keeps to the rule
# how often something happens on one way: by the book, and in a hurry
ODDS = dict(crossing=(0, .4), ride=(.0015, .05), wheel=(.002, .045))
ENDS = (("fright", 62), ("bruise", 27), ("hurt", 11)), (("fright", 46), ("bruise", 33), ("hurt", 21))  # by the book, and in a hurry
FLOOR = 40  # an accident that somebody lives through never brings the health below this
LAST = .12  # so many of the bad accidents at far too high a speed end a life ...
REST_DAYS, FEW = 30, 36  # ... but at most one in so many town days, and none while fewer people than this belong to the city
ROAD = "It was an accident at"  # the first words of what is written down then
CANDLES = 6  # so many people come with a candle
HOW = dict(crossing=("a car that braked too late", "crossing in front of the cars at {place}"), ride=("a rickshaw that took the corner too fast", "in a rickshaw at {place}"), wheel=("my own car, too fast round the corner", "at the wheel at {place}"))
REPAIR, TICKET = 800, 1000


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
        last = self.ends_a_life(a, how, fast)
        self.lose_health(a, self.r.uniform(18, 34), f"Hurt on the road by {what}.")
        self.emit("news", a["id"], dict(text=f"{a['name']} was hurt on the road in {place} and is in hospital."))
        self.tip("crash", f"Somebody was hurt on the road in {place}", self.area(a)["id"], who=[a["id"]], fact=f"{a['name']} was {where} when it happened{', and it went much too fast' if fast else ''}. {social.first(a)} is in hospital, {'and the doctors do what they can' if last else 'and will be well again'}.")
        self.touch(a, "fear", 60, "lay on the road and thought it was the end")
        self.act(a, "faint", "lying at the side of the road, people come running", 16, [dict(do="crash_help", what=what, last=last, how=how, where=self.area(a)["id"])])

    def ends_a_life(self, a, how, fast):
        """Is this accident the end? Only at far too high a speed, only for people of the city itself, and seldom."""
        if not fast or how not in ("ride", "wheel") or a["owner"] or a["ai"] or self.t < a["safe"]:
            return False
        if (a["family"] or {}).get("kids") and not self.partner(a):
            return False  # no child is left alone
        own = sum(not o["owner"] for o in self.s["agents"].values())
        lately = any(x["why"].startswith(ROAD) and self.day() - x["day"] < REST_DAYS for x in self.s["gone"].values())
        return own >= FEW and not lately and self.r.random() < LAST

    def do_crash_help(self, a, q, rest):
        """The ambulance, the bed, a friend at its side; and an arm in plaster to take home."""
        to = layout.CLINIC[self.area(a)["id"]]
        spot = self.free_spot(layout.VISIT[to], a) or layout.VISIT[to][0]
        if q.get("last"):
            self.walk(a, spot["x"], spot["z"], "in an ambulance", [dict(do="act", kind="hospital", label="in hospital, the doctors do what they can", seconds=90 * self.minute, spot=spot, place=to), dict(do="farewell", how=q["how"], where=q["where"])], to, by="ambulance")
            return self.call_a_friend(a, to)
        self.walk(a, spot["x"], spot["z"], "in an ambulance", [dict(do="act", kind="hospital", label="in hospital, with an arm in plaster", seconds=240 * self.minute * .6, spot=spot, place=to), dict(do="patched", what=q["what"])], to, by="ambulance")
        self.call_a_friend(a, to)

    def do_farewell(self, a, q, rest):
        """The end of a life on the road. Everybody who hears of it goes more slowly for a while; friends and neighbours come with a candle."""
        name, first, where = a["name"], social.first(a), layout.AREA[q["where"]]
        road = "in a rickshaw that went much too fast" if q["how"] == "ride" else "at the wheel, much too fast"
        friends = [o for o in self.s["agents"].values() if o is not a and (social.bond(self.s, a["id"], o["id"]) in ("friends", "close") or o is self.partner(a))]
        around = sorted((o for o in self.s["agents"].values() if o is not a and o not in friends and not o["owner"] and not o["ai"]), key=lambda o: -o["opinions"].get(a["id"], {}).get("score", 0))
        if not self.hurt(a, 100, f"{ROAD} {where['name']}, {road}. The doctors could not save {first}."):
            return self.do_patched(a, dict(what="a very bad accident"), rest)
        self.tip("crash", f"{name} did not live through the accident in {where['name']}", q["where"], fact=f"{first} was {road}. The doctors could not help any more. Friends and neighbours bring candles to the station, and the police ask everybody to go slowly: two minutes are not worth a life.")
        for o in friends:
            if not o["owner"]:
                self.inner(o, fears=dict(o["inner"]["fears"], road=round(min(100, o["inner"]["fears"].get("road", 0) + 45), 1)))
                self.emit("memory", o["id"], dict(text=f"{first} is dead because somebody drove too fast. I will never again ask a driver to hurry.", weight=9))
        for o in ([o for o in friends if not o["owner"] and not o["ai"]] + around)[:CANDLES]:
            self.mem(o["id"])["candle"] = (first, q["where"], self.day() + 2)

    def by_candle(self, a):
        """In the evening people stand together where it happened. True if they go."""
        m = self.mem(a["id"])
        if not (c := m.get("candle")):
            return False
        first, area, until = c
        to = f"{area}_station"
        if self.day() > until or to not in layout.VISIT:
            m.pop("candle")
            return False
        if not 17 <= self.hour < 22:
            return False
        p = layout.PLACES[to]
        if self.travel_time(a, p["x"], p["z"]) > 900:
            m.pop("candle")
            return False
        m.pop("candle")
        self.go(a, to, f"bringing a candle for {first} to {p['name']}", lambda spot: [dict(do="act", kind="look", label=f"standing with a candle for {first}", seconds=self.r.uniform(18, 35) * self.minute, spot=spot, place=to), dict(do="candle", who=first)])
        return True

    def do_candle(self, a, q, rest):
        self.shade(a, "empathy", 26, f"so many came for {q['who']}")
        self.emit("memory", a["id"], dict(text=f"I stood with a candle for {q['who']}. Nobody said much. A rickshaw went by, quite slowly.", weight=6))
        self.decide(a)

    def do_patched(self, a, q, rest):
        self.emit("ate", a["id"], dict(item="hospital food", value=52))
        paid = min(800, a["money"])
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
        """The police stop whoever drove too fast, and the garage wants its money."""
        for n, why in ((TICKET, "a fine for driving too fast"), (REPAIR, "a dent in the car")):
            if paid := min(n, a["money"]):
                self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": why})
        self.emit("memory", a["id"], dict(text="Driving too fast cost me a fine and a dent. It could have cost a life, mine or somebody else's.", weight=6))

    def by_mortal_fear(self, a):
        """Who feels very weak is afraid to die, and does something about it: a doctor has a look. True if they go."""
        m = self.mem(a["id"])
        if a["health"] >= 45 or a["ill"] or a["homeless"] or m.get("looked") == self.day() or not 8.5 <= self.hour < 19 or a["money"] < 600:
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
        if paid := min(300, a["money"]):
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "a visit to the doctor"})
        self.heal(a, 8, "The doctor had a look and knew what to do.")
        self.shade(a, "relief", 30, "the doctor says I will be fine")
        self.emit("memory", a["id"], dict(text="I was afraid that this was the end, and went to the doctor. Eat, sleep, and come again, the doctor said.", weight=5))
        self.decide(a)


def life_day(e):
    return 1440 * e.minute
