"""The finer feelings: what wakes them, and what each one makes somebody do.

heart.py holds the ten big ones. Here are seventeen more, from the names that people use for their feelings in studies: a joke that has to be told on, envy that makes one work longer, a dish one cannot stop
thinking of. Each has a cause in the city and a deed that follows from it. It is a model made of numbers and rules, like the rest of the heart, and asks no AI.
"""
import math

from . import layout, social, state
from .feelings import HOUR, level

GAP = 9 * HOUR  # the same fine feeling does not come again sooner
SEA = ("beach", "juhu", "dadar_beach", "promenade", "bandstand", "carter", "gateway", "walls")
GRAND = dict({k: "the sea that goes on for ever" for k in SEA}, gateway="the Gateway against the sky", forest="the old trees, taller than houses", cst="the great hall of the station")
JOKES = ["{other}, my umbrella and the rain have an agreement: they never come on the same day.", "I ran for the 8:12, {other}, and caught the 7:50. It was late.", "{other}, I asked for half a cutting chai. He gave me the glass and kept the tea.",
         "A pigeon has the best flat in Mumbai, {other}. Sea view, no rent, and it still complains."]
ASKS = ["{other}, I am quite lost today. What would you do in my place?", "Nothing goes as I thought, {other}. Can I ask you something?"]
PRAISE = ["{other}, I heard about it. How did you do that? I would like to learn from you.", "I keep thinking of what you did, {other}. Well done, truly."]
COMFORT = ["{other}, I heard. I am here, if you want to talk or if you do not.", "You do not have to carry it alone, {other}. Sit, I will get tea."]
NEWS = ["{other}, you will not believe what a day this is!", "Listen, {other}. I have news, and I have to tell somebody."]
NEW = ["I have not seen you here before, {other}. What brings you to this corner?", "{other}, is it? I like to know who lives around me."]


class Shades:
    """Mixed into the engine."""

    def shade(self, a, feeling, by, why="", who=None, odds=1.0):
        """A fine feeling comes up, if it did not a short while ago. True if it did."""
        m = self.mem(a["id"]).setdefault("shades", {})
        if self.t < m.get(feeling, (0,))[0] or odds < 1 and self.r.random() > odds:
            return False
        m[feeling] = (self.t + GAP, who)
        self.touch(a, feeling, by, why, who)
        if feeling in ("calm", "relief"):  # what weighed on them gets lighter
            for heavy in ("worry", "fear", "anger"):
                if (x := level(a["heart"], heavy, self.t)) >= 8:
                    self.touch(a, heavy, -(.35 if feeling == "calm" else .5) * x)
        return True

    # --- what wakes them ---
    def shared(self, a, glad, why):
        """Something big happened to somebody. Who is close to them feels it too: they admire it, envy it, or suffer with them."""
        know = sorted(((abs(q["score"]) + q["met"] / 4 + self.r.random(), q["score"], o) for o in self.s["agents"].values() if (q := o["opinions"].get(a["id"])) and not o.get("hidden") and o["act"]["kind"] != "sleep"), key=lambda x: -x[0])
        for _, score, o in know[:4]:
            if not glad:
                if score >= 0:
                    self.shade(o, "empathy", 34, f"{social.first(a)}: {why}", a["id"], .5 + .1 * score)
            elif score <= -2 or self.r.random() < .12 + .14 * len({"proud", "restless", "stubborn"} & set(o["traits"])):
                self.shade(o, "envy", 34, f"{social.first(a)}: {why}", a["id"], .7)
            else:
                self.shade(o, "admiration", 34, f"{social.first(a)}: {why}", a["id"], .7)

    def talked(self, a, o, how):
        """After a talk: a laugh, an awkward silence, something new, or old times."""
        met = a["opinions"].get(o["id"], {}).get("met", 0)
        if how < 0:
            self.shade(a, "awkwardness", 30, f"the talk with {social.first(o)} went wrong", o["id"], .5)
        elif met <= 1:
            self.shade(a, "curiosity", 24, f"met {social.first(o)}, a new face", o["id"], .3)
        elif met >= 8 and self.r.random() < .06:
            self.shade(a, "nostalgia", 28, f"old times with {social.first(o)}", o["id"])
        else:
            self.shade(a, "amusement", 28, f"laughed with {social.first(o)}", o["id"], .3 if "witty" in o["traits"] else .08)

    def ate_at(self, a, shop, name, table):
        """A meal: what one longed for, a good evening at a table, or something that was not fresh."""
        if (x := level(a["heart"], "craving", self.t)) >= 8:
            self.touch(a, "craving", -x)
            self.shade(a, "satisfaction", 24, f"exactly what they had wanted, at {name}")
        elif self.r.random() < .025:
            if self.shade(a, "disgust", 40, f"the food at {name} was not fresh"):
                self.mem(a["id"])["off"] = shop
                self.emit("memory", a["id"], dict(text=f"The food at {name} was not fresh. I will not eat there for a while.", weight=3))
        elif table:
            self.shade(a, "satisfaction", 22, f"a good meal at {name}", odds=.2)

    def off_food(self, a, shops):
        """A place that disgusted somebody is left out until it is forgotten, unless there is nothing else."""
        off = self.mem(a["id"]).get("off")
        if off and level(a["heart"], "disgust", self.t) < 6:
            self.mem(a["id"]).pop("off", None)
            off = None
        return [k for k in shops if k != off] or shops if off else shops

    def paid_work(self, a, before):
        if before < 150:
            self.shade(a, "relief", 30, "the wages came just in time")
        else:
            self.shade(a, "satisfaction", 26, "an honest day's work is done", odds=.25)

    def went_wrong(self, a):
        """Two plans that fail within two hours leave one confused."""
        m = self.mem(a["id"])
        if self.t - m.get("failed", -1e9) < 2 * HOUR:
            self.shade(a, "confusion", 32, "nothing goes as planned today")
        m["failed"] = self.t

    def takes_in(self, a, place):
        """Some places are bigger than whoever stands there."""
        if place in GRAND:
            if place in SEA and self.r.random() < .3:
                self.shade(a, "calm", 30, "the sound of the sea")
            else:
                self.shade(a, "awe", 36, GRAND[place], odds=.4)
        elif place and place.endswith("_temple"):
            self.shade(a, "calm", 30, f"a quiet hour at {layout.PLACES[place]['name']}", odds=.5)

    def new_here(self, a, what, thing=None):
        """Something or somebody new in this part of the city."""
        here = self.area(a)["id"]
        for o in [o for o in self.s["agents"].values() if o is not a and not o.get("hidden") and o["act"]["kind"] != "sleep" and self.area(o)["id"] == here][:3]:
            if self.shade(o, "curiosity", 34 * (1.3 if "curious" in o["traits"] else 1), what, a["id"]) and thing:
                self.mem(o["id"])["look_at"] = thing

    def daily(self, a, d):
        """The small ones that come from the hour, the rain and the third walk in a row."""
        m = self.mem(a["id"])
        what, n = m.get("round", ("", 0))
        m["round"] = (d["action"], n + 1 if d["action"] == what else 1)
        if d["action"] in ("walk", "rest", "wait") and m["round"][1] >= 3:
            self.shade(a, "boredom", 34, "the same thing again and again")
        needs = state.needs_at(a, self.t)
        wet, food = self.s["weather"] == "rain", needs["food"]
        if needs["company"] < 22:
            self.shade(a, "loneliness", 32, "has talked to nobody for a long time")
        elif (self.hour >= 23 or self.hour < 4.5) and a["act"].get("place") != "home":
            self.shade(a, "fear", 30, "an empty street late at night", odds=.3)
        if wet and self.hour > 14 and "dreamy" in a["traits"]:
            self.shade(a, "nostalgia", 32, "the smell of rain on warm ground", odds=.3)
        elif 16 <= self.hour < 21 and food < 85:
            self.shade(a, "craving", 36, "something hot and fried in this rain" if wet else "something with a lot of chutney", odds=.3 if wet else .06)

    # --- what they make people do ---
    def by_shade(self, a, feels):
        """The strongest of the fine feelings moves somebody to a deed. True if it did. A deed takes most of the feeling with it."""
        for f, (x, why) in feels.items():
            if x >= 20 and (deed := getattr(self, "out_of_" + f, None)) and self.r.random() < .7:
                o = self.s["agents"].get(self.mem(a["id"]).get("shades", {}).get(f, (0, None))[1])
                if deed(a, o, why):
                    self.touch(a, f, -.65 * x)
                    return True
        return False

    def someone_near(self, a, reach=100, new=False):
        """Somebody to speak to. People with an AI are left out: another person's mood shall not cost their owner a thought."""
        near = [o for o in self.s["agents"].values() if o is not a and not o["ai"] and not (new and o["id"] in a["opinions"]) and self.area(o) is self.area(a) and self.approachable(o) and self.travel_time(a, *self.pos(o)[:2]) < reach]
        return max(near, key=lambda o: social.score(a, o) + self.r.random() * 3) if near else None

    def speak(self, a, o, words):
        self.approach(a, o, dict(do="talk", to=o["id"], words=self.r.choice(words).format(other=social.first(o))))
        return True

    def stay(self, a, kind, label, minutes):
        """Right here, for a while."""
        seat = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
        self.act(a, "sit" if seat else kind, label, minutes * self.minute, spot=seat, place=a["act"].get("place"))
        return True

    def out_of_admiration(self, a, o, why):
        if not o or o.get("hidden") or o["act"]["kind"] in ("sleep", "hospital", "jail", "talk"):
            return False
        self.feel(a, o, 1, "is somebody to learn from")
        self.emit("boost", a["id"], dict(need="purpose", value=16))
        if not o["ai"] and self.approachable(o) and self.travel_time(a, *self.pos(o)[:2]) < 180:
            return self.speak(a, o, PRAISE)
        self.act(a, "look", f"on the phone with {social.first(o)}, to say well done", 24, [dict(do="rang", to=o["id"])])
        return True

    def out_of_amusement(self, a, o, why):
        o = self.someone_near(a)
        if not o:
            return False
        self.shade(o, "amusement", 18, f"a joke from {social.first(a)}", a["id"])
        return self.speak(a, o, JOKES)

    def out_of_awe(self, a, o, why):
        self.emit("boost", a["id"], dict(need="purpose", value=12))
        self.emit("memory", a["id"], dict(text=f"I stood there and saw {why}. For a while nothing else mattered." if why.startswith("the ") else "I stood still for a while and only looked.", weight=3))
        return self.stay(a, "look", "standing quite still, only looking", self.r.uniform(25, 50))

    def out_of_awkwardness(self, a, o, why):
        return self.at_home(a, "at home, going over that talk again", self.r.uniform(40, 80)) or self.walk_off(a, "awkwardness", "sitting a little apart from everybody")

    def out_of_boredom(self, a, o, why):
        """Somewhere they have not been for long: farther off than usual."""
        here, seen = self.area(a)["id"], self.mem(a["id"]).setdefault("seen", [])
        new = [k for k in set(layout.STROLL) if layout.PLACES[k]["area"] == here and k not in seen and k != a["act"].get("place") and layout.VISIT.get(k) and self.open_now(k)]
        if not new:
            seen.clear()
            return False
        place = self.r.choice(sorted(new))
        seen.append(place)
        self.go(a, place, "looking for something new to see", lambda spot: [dict(do="act", kind="look", label=f"seeing {layout.PLACES[place]['name']} with new eyes", seconds=self.r.uniform(15, 30) * self.minute, spot=spot, place=place)])
        return True

    def out_of_confusion(self, a, o, why):
        o = self.someone_near(a)
        return self.speak(a, o, ASKS) if o else self.stay(a, "look", "going through it all once more, step by step", 15)

    def out_of_craving(self, a, o, why):
        shops = [k for k in self.food_places(a) if (self.s["shops"].get(k) or self.s["things"][k])["price"] <= a["money"] - 200]
        if not shops or self.wise(a, "save") and a["money"] < 2000:
            return False
        self.mem(a["id"])["treat"] = self.day()
        self.start_eat(a, self.nearby(a, shops, 60), {})
        return True

    def out_of_empathy(self, a, o, why):
        """They go there, or call if it is far."""
        if not o or o.get("hidden") or o["act"]["kind"] in ("sleep", "hospital", "jail", "talk"):
            return False
        self.ask_friend(a, o, why)
        if self.approachable(o) and self.travel_time(a, *self.pos(o)[:2]) < 150 and not o["ai"]:
            self.approach(a, o, dict(do="comfort", to=o["id"], words=self.r.choice(COMFORT).format(other=social.first(o))))
        else:
            self.act(a, "look", f"on the phone with {social.first(o)}, who has a hard time", 24, [dict(do="comfort", to=o["id"])])
        return True

    def do_comfort(self, a, q, rest):
        o = self.s["agents"].get(q["to"])
        if not o:
            return self.decide(a)
        if (x := level(o["heart"], "sadness", self.t)) >= 8:
            self.touch(o, "sadness", -.4 * x)
        self.touch(o, "love", 18, f"{social.first(a)} was there for them", a["id"])
        self.feel(o, a, 2, "was there when things were hard")
        said, why = self.thought(("advice", a["id"], o["id"]))
        self.emit("memory", o["id"], dict(text=f"{a['name']} was there for me when things were hard." + (f" They said: \u201c{why}\u201d" if why else ""), weight=4))
        if said in ("rest", "talk", "work"):  # good advice helps a little
            self.emit("boost", o["id"], dict(need=dict(rest="rest", talk="company", work="purpose")[said], value=14))
        if o["money"] < 300 and a["money"] > 2500:
            self.emit("money", a["id"], {"from": a["id"], "to": o["id"], "amount": 500, "why": "help in a hard time"})
        if q.get("words"):
            return self.do_talk(a, q, [])
        self.decide(a)

    def out_of_envy(self, a, o, why):
        """It bites, and it drives: a cooler look at the other one, and a longer day."""
        if o and self.r.random() < .4:
            self.feel(a, o, -1, "has all the luck")
        if not 8 <= self.hour < 19 or self.needs(a)["rest"] < 30:
            return False
        self.emit("memory", a["id"], dict(text="Others get ahead. I went back to work a little longer.", weight=2))
        self.start_work(a, "", {})
        return True

    def out_of_excitement(self, a, o, why):
        o = self.someone_near(a)
        return bool(o) and self.speak(a, o, NEWS)

    out_of_surprise = out_of_excitement

    def out_of_curiosity(self, a, o, why):
        x = self.s["things"].get(self.mem(a["id"]).pop("look_at", None))
        if x and math.dist(self.pos(a)[:2], (x["x"], x["z"])) < 600:
            side = 2.4 if self.pos(a)[0] > x["x"] else -2.4
            self.walk(a, x["x"] + side, x["z"], f"off to see {x['name']}", [dict(do="act", kind="look", label=f"looking at {x['name']} from all sides", seconds=14 * self.minute)])
            self.emit("boost", a["id"], dict(need="purpose", value=10))
            return True
        o = self.someone_near(a, new=True)
        return bool(o) and self.speak(a, o, NEW)

    def out_of_nostalgia(self, a, o, why):
        old = max((o for i in a["opinions"] if (o := self.s["agents"].get(i)) and not o.get("hidden") and o["act"]["kind"] not in ("sleep", "hospital", "jail", "talk", "stopped")), key=lambda o: a["opinions"][o["id"]].get("met", 0), default=None)
        if old and self.r.random() < .6:
            self.act(a, "look", f"on the phone with {social.first(old)}, about old times", 26, [dict(do="rang", to=old["id"])])
            return True
        return self.at_home(a, "at home with a box of old photographs", self.r.uniform(40, 70))

    def out_of_relief(self, a, o, why):
        self.emit("boost", a["id"], dict(need="rest", value=8))
        return self.stay(a, "look", "breathing out at last", self.r.uniform(15, 30))

    def out_of_satisfaction(self, a, o, why):
        if self.hour < 17:
            return False
        return self.at_home(a, "at home, content with the day", self.r.uniform(60, 110)) or self.stay(a, "look", "leaning back, content with the day", self.r.uniform(25, 45))
