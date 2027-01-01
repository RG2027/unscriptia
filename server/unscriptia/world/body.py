"""The body: illness, tiredness, stress, exercise and habits, each with its price.

Everything here is worked out by rules, no model is asked. An illness always passes by itself; a doctor and rest make it pass sooner. Nobody dies of one.
"""
import math

from . import layout, social, state, wards
from .weigh import CURE
from .feelings import HOUR, level
from .habits import BAD, HABITS, HEAVY, ILLS, SPORT
from .prices import rs

DAY = 24 * HOUR
FEE = 300  # a doctor and the medicine


def speed(a, t):
    """How fast somebody walks, against their usual pace."""
    ill = a["ill"]
    return (ILLS[ill["what"]][2] if ill and t < ill["until"] else 1) * (.96 + a["fit"] / 1250)


def stress(a, t):
    """From 0 to 100: worry, shame, anger, debts, an angry boss and short nights. Exercise helps."""
    h = a["heart"]
    n = .5 * level(h, "worry", t) + .3 * level(h, "shame", t) + .3 * level(h, "anger", t) + .3 * level(h, "fear", t) + min(25, a["debt"] * .012) + max(0, 50 - a["boss"]) * .5 + 12 * min(3, a["short"]) + (15 if a["homeless"] else 0) - .15 * (a["fit"] - 40) - .5 * level(h, "calm", t)
    return state.clamp(n)


def told(a, t, clinic):
    """For a model, and only when somebody is ill."""
    return f"{ill_words(a, t)}: slow and weak for a while. " + ("You have medicine; rest." if a["ill"]["seen"] else f"A doctor at {clinic} costs {rs(FEE)}.")


def ill_words(a, t):
    ill = a["ill"]
    return ILLS[ill["what"]][0] if ill and t < ill["until"] else ""


class Body:
    """Mixed into the engine."""

    # --- the night, and what one wakes up with ---
    def do_wake(self, a, q, rest):
        """Getting up: how was the night, and is the body well?"""
        m, day = self.mem(a["id"]), self.day()
        since = m["bed"] if self.t - m.get("woke", -DAY) > 0 and q["t0"] - m.get("woke", -DAY) < 1.5 * HOUR else q["t0"]  # a night with a short break is one night
        m["bed"], m["woke"] = since, self.t
        slept, morning = (self.t - since) / HOUR, q.get("night") and 3.5 <= (self.hour - a["owl"]) % 24 < 14 and m.get("woke_day") != day
        short = min(6, a["short"] + 1) if slept < 5.2 else max(0, a["short"] - 2)
        fit = round(state.clamp(a["fit"] - (2.2 if a["fit"] > 30 else .8), 8, 100), 1)
        if morning:
            m["woke_day"] = day
            self.emit("body", a["id"], dict(short=short, fit=fit))
            if short >= 2:
                self.touch(a, "worry", 10, "has slept badly for days")
            self.changes(a)
        if a["ill"] and self.t >= a["ill"]["until"]:
            self.recover(a)
        elif not a["ill"] and morning and (what := self.catches(a)):
            self.fall_ill(a, what)
        if rest:
            return getattr(self, "do_" + rest[0]["do"])(a, rest[0], rest[1:])
        self.decide(a)

    def up_late(self, a, q):
        """In bed and still awake: the phone, too much tea, or a head full of worry. True if sleep has to wait; the morning comes at the same hour."""
        m, night = self.mem(a["id"]), (self.hour - a["owl"]) % 24
        if not (night >= 21 or night < 1.5) or m.get("late_day") == self.day(self.t - 6 * HOUR):
            return False
        phone, head = "phone" in a["habits"], stress(a, self.t)
        if self.r.random() > .55 * phone + .25 * (m.get("did_tea") == self.day()) + head / 220:
            return False
        m["late_day"] = self.day(self.t - 6 * HOUR)
        label = "in bed, scrolling on the phone" if phone and self.r.random() > head / 200 else "lying awake, thinking" if head > 25 else "lying awake, listening to the street"
        self.act(a, "sleep", label, self.r.uniform(1.2, 3) * HOUR, [dict(do="sleep", **({"bed": q["bed"]} if q.get("bed") else {}))], spot=q.get("bed"), place="home")
        return True

    def slips(self, a):
        """Whoever is tired for days makes mistakes at work."""
        from .heart import OWN, chief
        if a["short"] < 2 or a["job"] in OWN or self.r.random() > .16:
            return
        self.emit("shift", a["id"], dict(day=self.day(), boss=max(0, a["boss"] - 5)))
        self.touch(a, "shame", 16, "made a mistake at work, too tired")
        self.emit("memory", a["id"], dict(text=f"I was so tired that I made a mistake at work. The {chief(a)} saw it.", weight=3))

    def catches(self, a):
        """What somebody wakes up with, if anything. Rain, hunger, short nights and a friend with a cold make it likelier, exercise makes it rarer."""
        m, wet = self.mem(a["id"]), self.s["weather"] == "rain"
        weak = (1.5 - a["fit"] / 100) * (1 + .35 * a["short"]) * (1.5 if a["health"] < 60 else 1) * (1.6 if a["homeless"] else 1)
        if (got := m.pop("caught_from", None)) and self.r.random() < .5 * weak:
            return got
        odds = dict(cold=.010 * (2.2 if wet else 1), fever=.004 * (2.5 if wet else 1), stomach=.007, back=.012 if a["job"] in HEAVY else .003, headache=.004 + stress(a, self.t) / 2500)
        x = self.r.random() / weak
        for k, p in odds.items():
            if (x := x - p) < 0:
                return k
        return None

    def fall_ill(self, a, what):
        name, days, *_ = ILLS[what]
        self.emit("ill", a["id"], dict(ill=dict(what=what, since=round(self.t, 1), until=round(self.t + days * DAY * self.r.uniform(.8, 1.2), 1), seen=False)))
        self.emit("memory", a["id"], dict(text=f"I woke up with {name}.", weight=3))
        self.touch(a, "sadness", 14, f"has {name}")
        self.show(a, "ill", f"has {name}")
        if what != "headache":
            self.shared(a, False, f"has {name}")
        if a["owner"] and what in ("fever", "back"):
            self.emit("owner_msg", a["id"], dict(who="agent", ai=False, text=f"I have {name} today. A doctor and a day in bed would help. It will pass either way."))

    def recover(self, a):
        name = ILLS[a["ill"]["what"]][0]
        self.emit("ill", a["id"], dict(ill=None))
        self.emit("memory", a["id"], dict(text=f"I am well again after {name}.", weight=2))
        self.shade(a, "relief", 34, "is well again")

    def passes_on(self, a, b):
        """Two people talked. Whoever has a cold may give it away."""
        for x, y in ((a, b), (b, a)):
            if x["ill"] and self.t < x["ill"]["until"] and not y["ill"] and self.r.random() < ILLS[x["ill"]["what"]][3]:
                self.mem(y["id"])["caught_from"] = x["ill"]["what"]

    # --- a day of illness ---
    def ill_day(self, a):
        """Somebody without an AI is ill: bed, the doctor, or work all the same. Each has its price. True if they did something about it."""
        ill, m, needs = a["ill"], self.mem(a["id"]), state.needs_at(a, self.t)
        if not ill:
            return False
        if self.t >= ill["until"]:
            self.recover(a)
            return False
        if needs["food"] < 28 or self.t < m.get("ill_next", 0):
            return False
        m["ill_next"] = self.t + 4 * HOUR
        name, day = ILLS[ill["what"]][0], self.day()
        place = layout.CLINIC[self.area(a)["id"]]
        if not ill["seen"] and a["money"] >= FEE + 150 and 7 <= self.hour < 20 and ill["what"] != "headache" and self.r.random() < (.75 if ill["what"] in ("fever", "back") else .4):
            return self.to_doctor(a, place) or True
        if a["shift"] != day and day % 7 and 5 <= self.hour < 13:  # work waits
            tough = a["money"] < 500 or a["debt"] > 0 or self.r.random() < .15 + .3 * bool({"stubborn", "proud", "restless"} & set(a["traits"]))
            if tough and ill["what"] != "fever":
                self.emit("ill", a["id"], dict(ill=dict(ill, until=round(ill["until"] + .5 * DAY, 1))))
                self.emit("memory", a["id"], dict(text=f"I went to work with {name}. " + ("I need the money." if a["money"] < 500 or a["debt"] else "I do not like to stay away."), weight=3))
                m["ill_next"] = self.t + 10 * HOUR
                return False  # the usual day, with a sore body
            self.call_in_sick(a, name)
        if self.hour >= 21 or self.hour < 5:
            return False  # the night comes anyway
        self.lie_down(a)
        return True

    def call_in_sick(self, a, name):
        from .heart import OWN, chief
        doubt = a["job"] not in OWN and a["boss"] < 40 and self.r.random() < .6
        self.emit("shift", a["id"], dict(day=self.day(), boss=max(0, a["boss"] - (6 if doubt else 1))))
        if a["job"] in OWN:
            text = f"I stayed at home with {name}. Nobody pays me for such a day."
        else:
            text = f"I called and said that I have {name}. " + (f"The {chief(a)} did not believe me." if doubt else f"The {chief(a)} said: get well soon.")
        self.emit("memory", a["id"], dict(text=text, weight=3))
        if doubt:
            self.touch(a, "worry", 14, f"the {chief(a)} did not believe it")

    def lie_down(self, a):
        h, what = layout.HOMES[a["home"]], a["ill"]["what"]
        label = ILLS[what][5]
        step = dict(do="lie", label=label)
        if a["homeless"]:
            return self.start_rest(a, "", {})
        bed = (self.free_spot(h["beds"], a) or h["beds"][0]) if h.get("beds") else None
        x, z = (bed["x"], bed["z"]) if bed else h["door"]
        self.walk(a, x, z, "going home to lie down", [dict(step, bed=bed)], "home")

    def do_lie(self, a, q, rest):
        if not a["ill"]:
            return self.decide(a)
        self.act(a, "sleep", q["label"], self.until_hungry(a, self.r.uniform(2.5, 4.5) * HOUR), [dict(do="rested")], spot=q.get("bed"), place="home")
        self.soup(a)

    def do_rested(self, a, q, rest):
        if ill := a["ill"]:
            left = max(0, ill["until"] - self.t)
            self.emit("ill", a["id"], dict(ill=dict(ill, until=round(self.t + left * .75, 1))))
        self.decide(a)

    # --- the doctor ---
    def to_doctor(self, a, place):
        self.ask_doctor(a)
        self.go(a, place, "going to see a doctor", lambda spot: [dict(do="act", kind="sit" if spot["pose"] == "sit" else "wait", label=f"waiting for the doctor at {layout.PLACES[place]['name']}", seconds=self.r.uniform(15, 45) * self.minute, spot=spot, place=place),
                                                                dict(do="examined", spot=spot, place=place)])

    def doctor_at(self, place, a):
        """A doctor or a nurse of the city who is at work there now."""
        p = layout.PLACES[place]
        return next((o for o in self.s["agents"].values() if o["id"] != a["id"] and o["job"] in ("doctor", "nurse") and o["act"]["kind"] == "work" and layout.apart(layout.act_at(o["act"]), (p["x"], p["z"])) < 60), None)

    def do_examined(self, a, q, rest):
        ill = a["ill"]
        if not ill:
            return self.decide(a)
        fee = 0 if wards.kept(self.s, a, "health") else FEE
        if a["money"] < fee:
            return self.fail(a, f"The doctor and the medicine cost {rs(FEE)}, and you have {rs(a['money'])}.")
        name, by = ILLS[ill["what"]][0], self.doctor_at(q["place"], a)
        if fee:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": fee, "why": f"a doctor and medicine for {name}"})
        said, why = self.thought(("doctor", a["id"]))
        left = .5 if said is None else .4 if said == CURE.get(ill["what"]) else .65  # a doctor who thinks about it can be better than one who does not, and can be wrong
        self.emit("ill", a["id"], dict(ill=dict(ill, seen=True, until=round(self.t + max(0, ill["until"] - self.t) * left, 1))))
        who = by["name"] if by else "The doctor"
        self.emit("memory", a["id"], dict(text=f"{who} looked at me: {name}. \u201c{why}\u201d" if why else f"{who} looked at me and gave me medicine for {name}. I should rest.", weight=3))
        self.touch(a, "hope", 18, "has seen a doctor")
        if by:
            self.thanked(by, a, name)
        self.act(a, "look", f"getting medicine for {name}", 10 * self.minute, spot=q["spot"], place=q["place"])

    def thanked(self, by, a, name):
        """What it is to the one who healed."""
        self.feel(a, by, 1, "looked after me when I was ill")
        self.emit("memory", by["id"], dict(text=f"I treated {a['name']} for {name}.", weight=3))
        self.emit("boost", by["id"], dict(need="purpose", value=15))
        self.touch(by, "pride", 14, f"could help {social.first(a)}", a["id"])

    def soup(self, a):
        """A friend who is near brings something warm."""
        if self.r.random() > .45:
            return
        x, z = layout.HOMES[a["home"]]["door"]
        near = [(self.travel_time(o, x, z), o["id"]) for b in social.bonds_of(self.s, a["id"]) if b["kind"] != "rivals" and (o := self.s["agents"][b["id"]]) and not o["ai"] and not o["ill"] and self.approachable(o)
                and not state.step_of(o)[0] and self.area(o)["id"] == layout.HOMES[a["home"]]["area"] and self.needs(o)["food"] > 35]
        if near and min(near)[0] < 200:
            o = self.s["agents"][min(near)[1]]
            self.walk(o, x, z, f"bringing soup to {social.first(a)}", [dict(do="act", kind="look", label=f"at {social.first(a)}'s door with hot soup", seconds=20 * self.minute), dict(do="soup", to=a["id"])])

    def do_soup(self, a, q, rest):
        o = self.s["agents"].get(q["to"])
        if o and o["ill"]:
            self.emit("ate", o["id"], dict(item="hot soup from a friend", value=35))
            self.feel(o, a, 2, "brought me soup when I was ill")
            self.touch(o, "love", 20, f"{social.first(a)} brought soup", a["id"])
            self.touch(a, "joy", 14, f"looked after {social.first(o)}", o["id"])
            for p, need in ((o, "company"), (a, "purpose")):
                self.emit("boost", p["id"], dict(need=need, value=18))
            self.emit("memory", o["id"], dict(text=f"{a['name']} came to my door with hot soup.", weight=5))
            self.emit("memory", a["id"], dict(text=f"I brought {o['name']} some soup.", weight=3))
            self.emit("news", a["id"], dict(text=f"{social.first(a)} brought hot soup to {social.first(o)}, who has {ILLS[o['ill']['what']][0]}."))
        self.decide(a)

    # --- habits ---
    def by_habit(self, a):
        """What somebody does every day at this hour. True if they do it now."""
        from .heart import begins
        m, needs = self.mem(a["id"]), state.needs_at(a, self.t)
        if a["ill"] or a["homeless"] or needs["food"] < 32 or needs["rest"] < 18:
            return False
        if a["shift"] != self.day() and self.day() % 7 and -.9 < (self.hour - begins(a) + 12) % 24 - 12 < 2:
            return False  # work comes first now
        for h in a["habits"]:
            start, end, minutes, _, _, _, _, label, _ = HABITS[h]
            if not start <= self.hour < end or m.get("did_" + h) == self.day():
                continue
            m["did_" + h] = self.day()
            if h in SPORT and (self.s["weather"] == "rain" and h != "yoga" or self.r.random() < .18) or self.r.random() < .12:  # not today
                continue
            seconds, then = minutes * self.minute * self.r.uniform(.8, 1.2), [dict(do="habit", habit=h)]
            if h in ("phone", "home", "paper", "tea"):
                pose = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
                self.act(a, "sit" if pose else "look", label, seconds, then, spot=pose, anim="eat" if h == "tea" else None)
                return True
            place = self.near_ground(a, h)
            if not place:
                continue
            if h in ("walk", "run"):
                spot = self.free_spot(layout.VISIT[place], a) or layout.VISIT[place][0]
                self.walk(a, spot["x"], spot["z"], f"going to {layout.PLACES[place]['name']}", [dict(do="lap", place=place, habit=h, left=round(seconds, 1))], place)
                return True
            name = layout.PLACES[place]["name"]
            self.go(a, place, f"going to {name}", lambda spot: [dict(do="act", kind="sit" if spot["pose"] == "sit" else "look", label=f"{label} at {name}", seconds=seconds, spot=spot, place=place, anim="cheer" if h in ("gym", "cricket") else None), *then],
                    [s for s in layout.VISIT[place] if s["pose"] == "sit"] if h == "sea" else None)
            return True
        return False

    def do_lap(self, a, q, rest):
        """Round after round on the paths of a park: a minute or two at a time, so that few events are needed."""
        if q["left"] <= 5:
            return self.do_habit(a, q, rest)
        fast, (x, z, _) = a["gait"]["speed"] * (1.9 if q["habit"] == "run" else 1.15), self.pos(a)
        spots, path, far = layout.VISIT[q["place"]], [[round(x, 2), round(z, 2)]], 0.0
        want = fast * min(q["left"], 130)
        for _ in range(12):
            if far >= want:
                break
            at = path[-1]
            goal = max(self.r.sample(spots, min(4, len(spots))), key=lambda s: math.dist(at, (s["x"], s["z"])))
            leg, waits = layout.path_between(tuple(at), (goal["x"], goal["z"]), self.t, fast)
            if waits or len(leg) < 2:  # over a street with a signal: not on a round
                break
            path, far = path + [list(p) for p in leg[1:]], far + layout.length(leg)
        if far < 8:
            return self.act(a, "look", f"{HABITS[q['habit']][7]} at {layout.PLACES[q['place']]['name']}", q["left"], [dict(q, left=0)], place=q["place"])
        self.set_off(a, path, [], round(fast, 2), f"{HABITS[q['habit']][7]} at {layout.PLACES[q['place']]['name']}", [dict(q, left=round(q["left"] - far / fast, 1)), *rest], q["place"])

    def near_ground(self, a, h):
        """A park, a beach or a sea wall that is near enough for every day."""
        here = self.area(a)["id"]
        green = [k for k in set(layout.STROLL) if layout.PLACES[k]["area"] == here and (k in layout.REST or k in ("beach", "maidan", "juhu", "promenade") or k.endswith("_park")) and k in layout.VISIT]
        at = self.pos(a)[:2]
        best = min(sorted(green), key=lambda k: layout.apart((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), at), default=None)
        return best if best and self.travel_time(a, layout.PLACES[best]["x"], layout.PLACES[best]["z"]) < 260 else None

    def do_habit(self, a, q, rest):
        _, _, _, fit, sleep, food, eases, _, _ = HABITS[q["habit"]]
        if q["habit"] == "paper":
            self.buy_paper(a)
        if fit:
            self.emit("body", a["id"], dict(fit=round(state.clamp(a["fit"] + fit, 8, 100), 1)))
        for need, n in (("rest", sleep), ("food", food)):
            if n:
                self.emit("boost", a["id"], dict(need=need, value=n))
        if eases and (x := level(a["heart"], eases, self.t)) > 8:
            self.touch(a, eases, -.4 * x)
        if q["habit"] in ("yoga", "sea", "walk"):
            self.shade(a, "calm", 26, "a quiet hour of their own", odds=.5)
        if q["habit"] in SPORT:
            self.touch(a, "joy", 12, "moved a little")
        elif q["habit"] == "home":
            self.emit("boost", a["id"], dict(need="company", value=22))
            self.touch(a, "love", 14, "heard the family")
        self.decide(a)

    def changes(self, a):
        """People change slowly: they give up a bad habit that has cost them, or begin to move when the body complains."""
        bad = [h for h in a["habits"] if h in BAD]
        if a["short"] >= 3 and bad and self.r.random() < .3:
            self.new_habits(a, [h for h in a["habits"] if h != bad[0]], f"I sleep badly. From today on I leave it: {HABITS[bad[0]][8]}.")
        elif a["fit"] < 26 and not any(h in SPORT for h in a["habits"]) and self.r.random() < .08:
            h = self.r.choice(SPORT)
            self.new_habits(a, [*a["habits"], h][-4:], f"I get out of breath on the stairs. I begin something new: {HABITS[h][8]}.")
        elif a["fit"] > 30 and stress(a, self.t) > 55 and not bad and self.r.random() < .06:
            self.new_habits(a, [*a["habits"], "phone"][-4:], "My head does not stop at night. I look at the phone for hours.")

    def new_habits(self, a, habits, text):
        self.emit("habits", a["id"], dict(habits=habits))
        self.emit("memory", a["id"], dict(text=text, weight=5))
