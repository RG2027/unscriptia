"""What people feel, and what they do because of it.

A feeling has a strength, a reason and often a person behind it. It fades with the hours, some faster than others; a hurt that somebody caused stays for days, until it is forgiven or forgotten. The same thing
hurts one person more than another. Nobody asks a model here: whoever has an AI is told in a few words how they feel, and everybody else acts on it by these rules. This is a model of feelings, made of
numbers and rules. It is not a mind that suffers. However sad somebody is, no rule and no action here leads to harm against themselves.
"""
import math

from . import body, layout, life, social, state
from .feelings import HOUR, level, levels

MOOD = dict(joy="happy", pride="proud", love="happy", hope="hopeful", sadness="sad", loneliness="lonely", anger="angry", fear="wary", shame="sad", worry="worried",
            admiration="impressed", amusement="amused", awe="amazed", awkwardness="uneasy", boredom="bored", calm="calm", confusion="confused", craving="hungry for a treat", curiosity="curious", disgust="disgusted", empathy="moved",
            envy="envious", excitement="excited", nostalgia="wistful", relief="relieved", satisfaction="satisfied", surprise="surprised")
OF = dict(happy="joy", amused="amusement", curious="curiosity", proud="pride", hopeful="hope", sad="sadness", lonely="loneliness", angry="anger", worried="worry", wary="fear")
NATURE = {"warm": dict(joy=1.2, love=1.3, loneliness=1.2), "witty": dict(joy=1.3, sadness=.8), "patient": dict(anger=.4, worry=.7), "honest": dict(shame=1.4), "curious": dict(fear=.7, hope=1.2), "gentle": dict(anger=.5, shame=1.2, sadness=1.2),
          "proud": dict(pride=1.4, shame=1.4, anger=1.3), "stubborn": dict(anger=1.3, shame=.6), "wary": dict(fear=1.6, worry=1.4), "restless": dict(anger=1.2, hope=1.2, loneliness=.8), "blunt": dict(anger=1.4, shame=.6), "dreamy": dict(hope=1.4, sadness=1.2)}
LATE_FROM, GONE = 25, 150  # minutes after which the boss says something, and after which it is another shift
LEAST, MOST = 10, 100  # the patience of a boss
OWN = {"bhel seller", "boatman", "bookseller", "carpenter", "chaiwala", "fisher", "fruit seller", "singer", "street cook", "street painter", "tailor", "taxi driver", "writer", "lawyer", "judge", "actor", "director"}  # nobody is their boss; only customers wait
LACK = dict(food="has not eaten for a long time", rest="needs sleep", company="has talked to nobody for a long time", purpose="has nothing to do")
SAYS = ["I am sorry, {other}. I should have come. I thought about it all day.", "{other}, I let you down. That was not right of me.", "I owe you an apology, {other}. I forgot, and you waited."]
SWEET = "{other}! I had such a good day. Buy yourself something sweet."


def nature(a, feeling):
    return math.prod(NATURE.get(k, {}).get(feeling, 1) for k in a["traits"])


def begins(a):
    """The hour at which their work begins: early birds and night people have different shifts."""
    return round((9 + a["owl"] * .4) * 2) / 2 % 24


def chief(a):
    return "teacher" if a["job"] == "student" else "head doctor" if a["job"] in ("doctor", "nurse") else "boss"


class Heart:
    """Mixed into the engine."""

    def touch(self, a, feeling, by, why="", who=None, keep=None):
        """Something moved somebody. `keep`: a hurt or a regret that stays, in words."""
        by = round(by * (nature(a, feeling) if by > 0 else 1), 1)
        self.felt(a, feeling, by, why, who)
        self.emit("heart", a["id"], dict(feel=feeling, by=by, why=why[:80], who=who, **(dict(keep=keep[0], text=keep[1][:110]) if keep else {})))

    def mood(self, a, mood, why="", by=22, who=None):
        """A mood that something gave them. It leaves a feeling behind."""
        if f := OF.get(mood):
            self.touch(a, f, by, why, who)
        if by >= 34 and mood in ("proud", "sad"):
            self.shared(a, mood == "proud", why)
        self.show(a, mood, why)

    def show(self, a, mood, why=""):
        if mood != a["mood"] or why and why != a["why"]:
            self.emit("mood", a["id"], dict(mood=mood, why=why[:80]))

    def mood_now(self, a):
        """How they look now: the strongest feeling, or what they lack."""
        needs, top = state.needs_at(a, self.t), levels(a, self.t)[:1]
        low = min(needs, key=needs.get)
        if a["ill"] and self.t < a["ill"]["until"] and not (top and top[0][1] >= 45):
            return self.show(a, "ill", f"has {body.ill_words(a, self.t)}")
        if top and top[0][1] >= (25 if needs[low] >= 25 else 45):
            return self.show(a, MOOD[top[0][0]], top[0][2])
        if needs[low] < 25:
            return self.show(a, {"food": "restless", "rest": "tired", "company": "lonely", "purpose": "restless"}[low], LACK[low])
        self.show(a, "happy" if needs["company"] > 80 else "content")

    # --- work, the bus and the boss ---
    def duty(self, a):
        """In the morning people go to work, and most want to be there in time. True if they left."""
        day, hour = self.day(), self.hour
        if a["shift"] == day or a["homeless"] or day % 7 == 0 or self.mem(a["id"]).get("duty") == day:
            return False
        ahead = (hour - begins(a) + 12) % 24 - 12
        needs = state.needs_at(a, self.t)
        if not (-2.3 if self.wise(a, "early") else -1.8) <= ahead < 2 or needs["food"] < 24 or needs["rest"] < 22:
            return False
        self.mem(a["id"])["duty"] = day
        if self.r.random() < (.03 if self.wise(a, "early") else .12):  # some days one does not get up from the tea
            self.mem(a["id"])["why_late"] = "I took too long over my tea"
            seat = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
            self.act(a, "sit" if seat else "look", "lingering over the tea, although it is late", self.r.uniform(40, 80) * self.minute, [dict(do="set_off_late")], spot=seat, anim="eat", place=a["act"].get("place"))
        else:
            self.start_work(a, "", {})
        return True

    def do_set_off_late(self, a, q, rest):
        self.start_work(a, "", {})

    def missed_bus(self, a):
        """Now and then the bus leaves just as one comes to the stop. True if it did."""
        m = self.mem(a["id"])
        if m.pop("missed", False) or self.r.random() > .1:
            return False
        m["missed"], m["why_late"] = True, "I missed the bus"
        self.touch(a, "worry", 16, "missed the bus")
        return True

    def do_clock(self, a, q, rest):
        """The first shift of a day begins. The boss has looked at the clock."""
        go = lambda: getattr(self, "do_" + rest[0]["do"])(a, rest[0], rest[1:])
        day = self.day()
        if a["shift"] == day:
            return go()
        late = round(((self.hour - begins(a) + 12) % 24 - 12) * 60)
        why, place = self.mem(a["id"]).pop("why_late", "I left home too late"), layout.PLACES[q["place"]]["name"]
        if not -240 < late < GONE or day % 7 == 0:  # another shift, or a Sunday
            self.emit("shift", a["id"], dict(day=day))
            return go()
        if a["job"] in OWN:
            self.emit("shift", a["id"], dict(day=day, late=max(0, late)))
            if late > LATE_FROM:
                self.touch(a, "worry", 16, "the first customers had already gone")
                self.emit("memory", a["id"], dict(text=f"{why} and opened {late} minutes late. The first customers had already gone.", weight=3))
            return go()
        if late <= LATE_FROM:
            self.mem(a["id"])["in_time"] = day
            boss = min(MOST, a["boss"] + 3)
            self.emit("shift", a["id"], dict(day=day, boss=boss, late=0))
            if boss % 15 < 3 and boss > 70:
                self.touch(a, "pride", 24, f"the {chief(a)} said well done")
                self.shared(a, True, f"the {chief(a)} said well done")
                self.emit("memory", a["id"], dict(text=f"The {chief(a)} at {place} said I can be relied on.", weight=3))
            return go()
        way = self.r.choices(("sorry", "explain", "lie", "argue"), self.answers(a))[0]
        self.touch(a, "shame", 18, "came late to work")
        asked = self.ask_boss(a, late, why, chief(a))
        self.act(a, "look", f"being told off for coming {late} minutes late", 24 if asked else 14, [dict(do="told_off", late=late, way=way, why=why, place=place), *rest], spot=q["spot"], place=q["place"])

    def answers(self, a):
        """How somebody answers an angry boss: says sorry, explains it, tells a small lie, or argues."""
        t, angry = set(a["traits"]), level(a["heart"], "anger", self.t) / 30
        return (3 + 2 * len(t & {"gentle", "warm", "patient", "wary"}), 1.6 + 2 * ("honest" in t), 0 if "honest" in t else 1 + 1.2 * len(t & {"witty", "dreamy"}), .3 + 1.6 * len(t & {"blunt", "proud", "stubborn"}) + angry)

    def do_told_off(self, a, q, rest):
        late, way, place, who = q["late"], self.thought(("boss", a["id"]))[0] or q["way"], q["place"], chief(a)
        found = way == "lie" and self.r.random() < .35
        if found:
            self.caught_lying(a)
        cost = min(22, 6 + late // 12)
        boss = a["boss"] - {"sorry": cost // 2, "explain": cost * 2 // 3, "lie": cost // 3, "argue": cost + 6}[way] - (14 if found else 0)
        text = {"sorry": f"{q['why']} and came {late} minutes late to {place}. The {who} was angry. I said sorry and stayed longer.",
                "explain": f"{q['why']} and came {late} minutes late to {place}. I told the {who} how it was.",
                "lie": f"I came {late} minutes late to {place} and said the train had stopped. " + (f"The {who} knew it was a lie." if found else "It was not true."),
                "argue": f"The {who} at {place} shouted because I came {late} minutes late. I shouted back."}[way]
        self.emit("memory", a["id"], dict(text=text, weight=4))
        self.mem(a["id"])["last"] = text
        self.emit("shift", a["id"], dict(day=self.day(), boss=max(0, boss), late=late))
        self.touch(a, *{"sorry": ("shame", 10, f"the {who} was angry"), "explain": ("worry", 14, f"the {who} was not pleased"), "lie": ("shame", 26 if found else 12, f"lied to the {who}" if found else f"told the {who} a small lie"), "argue": ("anger", 34, f"had a fight with the {who}")}[way])
        self.mood_now(a)
        if boss <= LEAST and self.lose_work(a, place, way):
            return
        if way == "sorry" and rest and rest[0].get("kind") == "work":  # makes up for it
            rest = [dict(rest[0], seconds=rest[0]["seconds"] * 1.4), *rest[1:]]
        getattr(self, "do_" + rest[0]["do"])(a, rest[0], rest[1:])

    def lose_work(self, a, place, way):
        """The patience of the boss is at an end. Whoever has an AI, or a trade that is part of who they are, is sent home for the day; the others lose the work. True: no shift today."""
        name = social.first(a)
        self.emit("shift", a["id"], dict(day=self.day(), boss=45))
        self.touch(a, "sadness", 34, "was sent away from work")
        self.shared(a, False, "was sent away from work")
        ours = a["owner"] or a["ai"] or a["resident"] and self.t - a["job_t"] < 30 * 1440 * self.minute
        if ours or self.t - a["job_t"] < 10 * 1440 * self.minute:
            self.emit("memory", a["id"], dict(text=f"The {chief(a)} at {place} sent me home without a day's wage. Once more, and I can look for other work.", weight=6))
            self.emit("news", a["id"], dict(text=f"{name} came late once too often and was sent home from {place}."))
        else:
            self.emit("news", a["id"], dict(text=f"{name} {'had a fight with the boss and walked out of' if way == 'argue' else 'came late once too often and lost the work at'} {place}."))
            self.emit("memory", a["id"], dict(text=f"I lost my work at {place}. I will find something else.", weight=7))
            shops, crowd = self.s["shops"], [o["job"] for o in self.s["agents"].values()]
            self.change_job(a, max((j for j in layout.JOBS if j != a["job"] and j not in layout.ASKED and life.NEEDED.get(j) in (None, *a["certs"])), key=lambda j: shops[layout.JOBS[j][3]]["till"] / (1 + crowd.count(j)) + self.r.random() * 1200))
        self.start_rest(a, "home" if self.r.random() < .5 else "", {})
        return True

    # --- what a feeling makes people do ---
    def by_heart(self, a):
        """A strong feeling comes before habit, now and then. True if it moved them to do something."""
        m, needs = self.mem(a["id"]), state.needs_at(a, self.t)
        if self.t < m.get("felt", 0) or needs["food"] < 25 or needs["rest"] < 15 or not 7 <= self.hour < 22.5:
            return False
        regret = next((k for k in a["heart"]["keep"] if k["kind"] == "regret" and (o := self.s["agents"].get(k["who"])) and not o["ai"] and self.approachable(o) and self.travel_time(a, *self.pos(o)[:2]) < 150), None)
        feels = {f: (x, why) for f, x, why in levels(a, self.t)}
        strong = lambda f, n: feels.get(f, (0,))[0] >= n
        done = None
        if regret and self.r.random() < .6:
            o = self.s["agents"][regret["who"]]
            self.ask_forgive(a, o)
            done = self.approach(a, o, dict(do="sorry", to=o["id"], words=self.r.choice(SAYS).format(other=social.first(o)))) or True
        elif (needs["company"] < 24 or strong("loneliness", 40)) and self.r.random() < .6:
            done = self.ring(a)
        elif strong("anger", 42) and self.r.random() < .7:
            done = self.walk_off(a, "anger", "walking off the anger")
        elif strong("sadness", 42) and self.r.random() < .7:
            done = self.ring(a) if self.r.random() < .5 else self.walk_off(a, "sadness", "sitting alone with a heavy heart")
        elif strong("fear", 45) and self.at_home(a, "staying at home, where it is safe", self.r.uniform(60, 120)):
            done = True
        elif strong("joy", 50) and a["money"] >= (2000 if self.wise(a, "save") else 1000) and self.r.random() < .4:
            done = self.treat(a)
        done = done or self.by_shade(a, feels)
        if done:
            m["felt"] = self.t + 3 * HOUR
        return bool(done)

    def ring(self, a):
        """A call to somebody dear, only to hear a voice. Whoever has nobody to call goes home."""
        dear = [o for i, q in a["opinions"].items() if q["score"] >= 2 and (o := self.s["agents"].get(i)) and not o.get("hidden") and o["act"]["kind"] not in ("sleep", "rough", "hospital", "jail", "talk", "stopped") and o["id"] not in self.talks and not o["stopped"]]
        if not dear:
            self.touch(a, "sadness", 8, "has nobody to call")
            return self.at_home(a, "sitting alone at home, listening to the neighbours", self.r.uniform(50, 110)) or self.walk_off(a, "loneliness", "sitting among people, for company")
        o = max(dear, key=lambda o: social.score(a, o) + self.r.random() * 3)
        self.act(a, "look", f"on the phone with {social.first(o)}", 26, [dict(do="rang", to=o["id"])], anim="wave" if self.r.random() < .3 else None)
        return True

    def do_rang(self, a, q, rest):
        o = self.s["agents"].get(q["to"])
        if o:
            for p, r in ((a, o), (o, a)):
                self.emit("boost", p["id"], dict(need="company", value=34 if p is a else 18))
                self.emit("memory", p["id"], dict(text=f"I called {r['name']}, only to hear a voice." if p is a else f"{r['name']} called me, just like that.", weight=2))
            self.mem(a["id"])["called"] = self.day()
            self.touch(a, "loneliness", -30, who=o["id"])
            self.touch(a, "joy", 16, f"talked with {social.first(o)}", o["id"])
            self.shade(o, "surprise", 26, f"a call from {social.first(a)}, out of nowhere", a["id"], .5)
            if self.r.random() < .4:
                self.feel(o, a, 1, "called me, just like that")
            if not o["ai"] and not o["ill"] and self.area(a) is self.area(o) and (plan := self.invite(a, o)):  # and out of a call comes a plan
                self.promise(a, o, dict(plan, called=True))
        self.mood_now(a)
        self.decide(a)

    def walk_off(self, a, feeling, label):
        """Some air helps."""
        place = self.nearby(a, layout.REST, 70)
        spot = self.free_spot(layout.VISIT[place], a)
        if not spot:
            return False
        self.walk(a, spot["x"], spot["z"], "out for some air", [dict(do="act", kind="sit" if spot["pose"] == "sit" else "look", label=label, seconds=self.r.uniform(40, 90) * self.minute, spot=spot, place=place), dict(do="calmer", feel=feeling)], place)
        return True

    def do_calmer(self, a, q, rest):
        self.touch(a, q["feel"], -.6 * level(a["heart"], q["feel"], self.t))
        self.shade(a, "calm", 24, "a while in the fresh air", odds=.5)
        self.mood_now(a)
        self.decide(a)

    def treat(self, a):
        """Joy wants company: something sweet for a friend who is near."""
        near = [o for b in social.bonds_of(self.s, a["id"]) if b["kind"] != "rivals" and not (o := self.s["agents"][b["id"]])["ai"] and self.approachable(o) and self.travel_time(a, *self.pos(o)[:2]) < 90]
        if not near:
            return False
        o = self.r.choice(near)
        self.mem(a["id"])["treat"] = self.day()
        self.approach(a, o, dict(do="give", to=o["id"], amount=2, words=SWEET.format(other=social.first(o))))
        return True

    # --- a hurt, and saying sorry ---
    def let_down(self, a, o, what, his):
        """`o` let `a` down: one carries a hurt, the other a regret."""
        self.touch(a, "sadness", 26, what, o["id"], ("hurt", f"{o['name']} {his}"))
        self.touch(a, "anger", 14, what, o["id"])
        self.trusts(a, o["id"], -2.5)
        self.touch(o, "shame", 24, f"let {social.first(a)} down", a["id"], ("regret", f"I let {a['name']} down"))

    def do_sorry(self, a, q, rest):
        """An apology, face to face. Not everybody can forgive at once."""
        o = self.s["agents"].get(q["to"])
        if not o or not self.approachable(o) or not self.close(a, o):
            return self.fail(a, "They had already moved on.")
        t, said = set(o["traits"]), self.thought(("forgive", a["id"], o["id"]))[0]
        if forgiven := said == "yes" if said else self.r.random() < .7 + .12 * len(t & {"gentle", "warm", "patient"}) - .2 * len(t & {"proud", "stubborn"}):
            self.feel(o, a, 2, "said sorry, and meant it")
            self.trusts(o, a["id"], 1.5)
            self.emit("heart", o["id"], dict(feel="hope", by=14, why=f"{social.first(a)} said sorry", who=a["id"], drop="hurt"))
            self.emit("news", a["id"], dict(text=f"{social.first(a)} said sorry to {social.first(o)}, and {social.first(o)} forgave."))
        self.emit("heart", a["id"], dict(feel="hope" if forgiven else "sadness", by=16, why="was forgiven" if forgiven else f"{social.first(o)} could not forgive yet", who=o["id"], drop="regret"))
        self.emit("memory", a["id"], dict(text=f"I said sorry to {o['name']}. " + ("It was good to hear that all is well again." if forgiven else "It will take more time."), weight=4))
        self.emit("memory", o["id"], dict(text=f"{a['name']} said sorry to me. " + ("I let it go." if forgiven else "I am not ready to forget it."), weight=4))
        self.do_talk(a, q, [])
