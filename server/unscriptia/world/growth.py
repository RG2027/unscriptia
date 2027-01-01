"""What people make of their days: they look back in the evening, learn something, and slowly become somebody a little different.

Nobody asks a model here, and nothing of it is a mind: it is a memory of what moved somebody, some counting, and rules. However hard a day was, looking back ends with something to do
tomorrow, and no rule here leads to harm against oneself.
"""
from . import layout, life, social, state
from .feelings import HOUR, level
from .prices import rs

TURN, PAUSE = 4.6, 20  # how much has to come together before somebody changes, and the town days until the next change
AGAINST = dict(wary="curious", warm="wary", gentle="blunt", patient="restless", curious="wary", witty="proud", dreamy="restless", honest="proud", proud="gentle", stubborn="patient", blunt="gentle", restless="patient")
# How much each feeling pulls at a trait. Common feelings pull less, so that people do not all become the same.
LEAN = dict(love=dict(warm=1.1), empathy=dict(gentle=1, warm=.6), amusement=dict(witty=1.1), curiosity=dict(curious=.7), awe=dict(dreamy=.6, curious=.2), nostalgia=dict(dreamy=.8), pride=dict(proud=.6), envy=dict(proud=.7, restless=.2),
            anger=dict(blunt=2.4, stubborn=1.8), fear=dict(wary=1.4), boredom=dict(restless=.3), worry=dict(wary=.5), calm=dict(patient=.2), satisfaction=dict(patient=.1), shame=dict(honest=1.6), loneliness=dict(gentle=.08), admiration=dict(curious=.4))
# What a day like this makes them want to do tomorrow
AIMS = dict(early="to leave home earlier", save="to keep my money together", sorry="to make it good with {who}", voices="to call somebody I like", sleep="to be in bed in time", brave="to go there all the same", again="to do more of what was good today")
BY = dict(anger="sorry", shame="sorry", sadness="voices", loneliness="voices", worry="save", fear="brave", envy="again", boredom="again", confusion="voices", awkwardness="sorry", disgust="again")
THINK = dict(anger=["I was angry today: {why}. Half of it was my own tiredness.", "{why}. I shouted inside all day. It did not help anybody."], sadness=["{why}. It still sits in my throat.", "A heavy day: {why}. Tomorrow I will not carry it alone."],
             loneliness=["So many people in this city, and I spoke to so few of them.", "It was quiet around me today. I do not have to wait until somebody else begins."], shame=["{why}. I was not proud of myself today.", "I keep thinking of it: {why}. I can do better."],
             worry=["{why}. I counted my money twice in my head.", "{why}. Worrying did not change it. Doing something might."], fear=["I was afraid: {why}. Most of the time nothing happens at all.", "{why}. My heart was loud. I got home all the same."],
             envy=["{why}. And I? I should look at my own way, not at others'."], boredom=["The same thing all day. I have to make something of my days myself."], confusion=["I did not know what to do today. That is allowed."],
             awkwardness=["{why}. In my head I have now found the right words."], disgust=["{why}. Next time I look first."])
GOOD = ["{why}. I want more days like this.", "I went over the day, and I kept stopping at one thing: {why}.", "{why}. It is the small things, really."]
KEPT = dict(early="I was at work in time, as I had planned.", save="I kept my money together, as I had planned.", sorry="I made it good with {who}, as I had planned.", voices="I did not wait for others today. I called somebody myself.", sleep="I went to bed in time and it helped.",
            brave="I went there although I was afraid.", again="I did more of what is good for me.")
LEARNT = dict(early="I am late when I sit over my tea. Now I leave earlier.", save="Money that I do not count is gone by the evening.", sorry="It is easier to say sorry on the same day.", voices="When I am down, it helps to call somebody.", sleep="After a short night I am angry with people who did nothing.",
              brave="Most of what I am afraid of does not happen.", again="A good day begins with one thing that I look forward to.")
# What somebody can be afraid of for a long time: how it shows in the reason of a fear, and in words
FEARS = dict(road=(("on the road", "too fast"), "the traffic on the road"), night=(("late at night", "in the dark"), "empty streets at night"), thief=(("stole", "thief", "theft", "robbed"), "thieves"), police=(("lock-up", "police", "fine"), "the police"), sickness=(("fever", "ill", "hospital", "fainted", "weak"), "falling ill"))
# Small dreams: something nice, what it costs and where one gets it
WISHES = [("an umbrella with a wooden handle", 600), ("a small radio for the window sill", 1200), ("proper walking shoes", 1800), ("a warm shawl for the winter mornings", 900), ("a pot with a money plant", 300), ("a wall clock that is not always late", 450), ("a guitar from the second-hand shop", 2800),
          ("a photo of the family in a real frame", 500), ("a pair of sunglasses like in the films", 450), ("a cricket bat of good willow", 2200), ("a table fan that makes no noise", 1600), ("a notebook with thick paper", 200), ("a set of steel tiffin boxes", 900), ("a silver chain, very thin", 2600)]
KIND = ["The colour suits you, {other}. Really.", "Your cooking, {other}! I took a second plate.", "You look well rested, {other}.", "Of course I remembered it, {other}."]
MIXED = {"old": "bold", "slow": "low", "cheap": "sheep", "lazy": "hazy"}  # what was heard, and what was said
CLEAR = dict(old="{other}, not 'old'! I said 'bold'!", slow="{other}, not 'slow'! I said 'low', the price!", cheap="{other}, not 'cheap'! I said 'sheep', there was one on the road!", lazy="{other}, not 'lazy'! I said 'hazy', the sky!")
DOUBT = ["I will believe it when I see it, {other}.", "You said that last time too, {other}."]
JEALOUS = ["You laughed a lot today, {other}. Not with me.", "{other}, do I still make you laugh like that?"]
HOME = ["on the phone with the family back home", "listening to news from home on the phone", "telling the family on the phone that everything is fine"]
SURE = 6  # how much people trust each other when nothing has happened


def fear_of(why):
    return next((k for k, (words, _) in FEARS.items() if any(w in why.lower() for w in words)), None)


def view(a, s):
    """For the page: what they have understood, what they are afraid of, what they save for."""
    n = a["inner"]
    return dict(learnt=[x["text"] for x in reversed(n["learnt"])], aim=n["aim"] and n["aim"]["text"], fears=[FEARS[k][1] for k, v in sorted(n["fears"].items(), key=lambda x: -x[1]) if v >= 25], was=n["was"],
                wish=n["wish"] and dict(name=n["wish"]["name"], cost=n["wish"]["cost"], saved=n["wish"]["saved"]), doubts=[s["agents"][i]["name"] for i, v in n["trust"].items() if v < 3 and i in s["agents"]][:3])


class Growth:
    """Mixed into the engine."""

    def inner(self, a, **new):
        self.emit("inner", a["id"], dict(set=new))

    def felt(self, a, feeling, by, why, who):
        """Every feeling of the day is counted for the evening."""
        if by <= 0 or not why:
            return
        day = self.mem(a["id"]).setdefault("day_felt", {})
        n, _, _ = day.get(feeling, (0, 0, 0))
        day[feeling] = (n + by, why, who)
        if feeling == "fear" and (k := fear_of(why)):
            f = a["inner"]["fears"]
            self.inner(a, fears=dict(f, **{k: round(min(100, f.get(k, 0) + 14), 1)}))

    # --- the evening ---
    def by_evening(self, a):
        """In the evening there is a quiet hour. True if they sit down and go over the day."""
        if not 20 <= self.hour < 23.5 or a["inner"]["day"] == self.day() or self.r.random() > .5 or a["money"] < 150 or state.needs_at(a, self.t)["food"] < 25:
            return False
        label, seconds, rest = "going over the day once more", self.r.uniform(5, 9) * self.minute, [dict(do="look_back")]
        seat = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
        self.act(a, "sit" if seat else "look", label, seconds, rest, spot=seat, place=a["act"].get("place"))
        return True

    def do_look_back(self, a, q, rest):
        self.look_back(a)
        self.decide(a)

    def look_back(self, a):
        """What moved them most today, what it was like, and what they want to do about it. Once a day."""
        n, day = a["inner"], self.day()
        if n["day"] == day:
            return
        felt = self.mem(a["id"]).pop("day_felt", {})
        lean = {k: round(v * .88, 2) for k, v in n["lean"].items() if v >= .15}
        for f, (much, _, _) in felt.items():
            for k, v in LEAN.get(f, {}).items():
                lean[k] = round(lean.get(k, 0) + v * min(1.6, much / 40), 2)
        learnt = self.how_it_went(a, n["aim"], lean)
        fears = {k: round(v * .94, 1) for k, v in n["fears"].items() if v > 4}
        aim = None
        if felt:
            f = max(felt, key=lambda f: felt[f][0] * (1.15 if f in THINK else 1))
            much, why, who = felt[f]
            o = self.s["agents"].get(who)
            words = self.r.choice(THINK.get(f, GOOD)).format(why=why[:1].upper() + why[1:])
            kind = "early" if f in ("shame", "worry") and "late" in why else "sleep" if a["short"] >= 2 else BY.get(f, "again" if self.r.random() < .3 else None)
            if kind == "sorry" and (not o or o["ai"]):
                kind = "voices"
            if kind:
                aim = dict(kind=kind, day=day, who=who if kind == "sorry" else None, score=a["opinions"].get(who, {}).get("score", 0) if kind == "sorry" else 0, text=AIMS[kind].format(who=o and social.first(o)))
                words += f" Tomorrow I want {aim['text']}."
            self.emit("memory", a["id"], dict(text=words, weight=3))
        self.inner(a, day=day, lean=lean, aim=aim, fears=fears, **(dict(learnt=learnt) if learnt else {}))
        self.small_dream(a)
        self.becomes(a)

    def how_it_went(self, a, aim, lean):
        """What came of yesterday's plan. Who keeps it often enough has learnt something for good."""
        if not aim:
            return None
        m, kind = self.mem(a["id"]), aim["kind"]
        o = self.s["agents"].get(aim["who"])
        done = {"early": m.get("in_time") == self.day(), "save": m.get("treat") != self.day() and a["money"] >= 300, "sorry": bool(o) and a["opinions"].get(o["id"], {}).get("score", 0) > aim["score"], "voices": m.get("called") == self.day(),
                "sleep": a["short"] == 0, "brave": m.get("feared") != self.day(), "again": level(a["heart"], "joy", self.t) + level(a["heart"], "satisfaction", self.t) + level(a["heart"], "calm", self.t) > 10}[kind]
        if not done:
            lean["restless"] = round(lean.get("restless", 0) + .12, 2)
            return None
        lean["patient"] = round(lean.get("patient", 0) + .1, 2)
        self.touch(a, "satisfaction", 12, "kept to a plan")
        self.emit("memory", a["id"], dict(text=KEPT[kind].format(who=o and social.first(o)), weight=3))
        known = a["inner"]["learnt"]
        if any(x["kind"] == kind for x in known) or self.r.random() > .4:
            return None
        self.emit("memory", a["id"], dict(text=f"Something I understand about myself now: {LEARNT[kind]}", weight=6))
        return [*known, dict(kind=kind, text=LEARNT[kind], t=round(self.t))][-4:]

    def wise(self, a, kind):
        """Whether they have this in mind today: as last evening's plan, or because they have learnt it."""
        n = a["inner"]
        return bool(n["aim"] and n["aim"]["kind"] == kind and self.day() - n["aim"]["day"] <= 1 or any(x["kind"] == kind for x in n["learnt"]))

    def becomes(self, a):
        """Weeks of the same slowly make somebody else of a person: one trait goes and another one comes."""
        n, day = a["inner"], self.day()
        if n["changed"] is not None and day - n["changed"] < PAUSE or self.t - a["born"] < 4 * 24 * HOUR:
            return
        k = max((x for x in n["lean"] if x not in a["traits"]), key=n["lean"].get, default=None)
        if not k or n["lean"][k] < TURN:
            return
        out = AGAINST[k] if AGAINST[k] in a["traits"] else min(a["traits"], key=lambda x: n["lean"].get(x, 0))
        self.emit("became", a["id"], dict(traits=[k if x == out else x for x in a["traits"]], day=day, was=out, now=k))
        self.emit("memory", a["id"], dict(text=f"People say I have changed. Less {out}, more {k}. I think they are right.", weight=7))
        self.emit("news", a["id"], dict(text=f"Friends say that {social.first(a)} has changed: less {out}, more {k}."))

    # --- small dreams ---
    def small_dream(self, a):
        """Every evening a little is put aside in the mind for something nice. Some of it is bought in the end, and some of it is given up."""
        w = a["inner"]["wish"]
        if not w:
            if self.r.random() < .12 and a["money"] >= 500:
                name, cost = self.r.choice(WISHES)
                self.inner(a, wish=dict(name=name, cost=cost, saved=0, day=self.day()))
                self.emit("memory", a["id"], dict(text=f"I saw {name} in a shop today. {rs(cost)}. One day.", weight=3))
            return
        saved = min(w["cost"], w["saved"] + (0 if a["debt"] or a["money"] < 1000 else 60 if a["money"] < 2000 else 150))
        if saved < w["cost"] and self.day() - w["day"] > 14 + w["cost"] // 120:
            self.inner(a, wish=None)
            self.touch(a, "sadness", 20, f"gave up on {w['name']}")
            return self.emit("memory", a["id"], dict(text=f"I will not get {w['name']}. Other things came first, again and again.", weight=4))
        self.inner(a, wish=dict(w, saved=saved))

    def by_wish(self, a):
        """There is enough money for it: today is the day. True if they are on their way to the shop."""
        w = a["inner"]["wish"]
        if not w or w["saved"] < w["cost"] or a["money"] < w["cost"] + 800 or not 11 <= self.hour < 19 or self.r.random() > .3:
            return False
        near = [k for k in layout.AT.get(self.area(a)["id"], ()) if k in layout.VISIT and self.open_now(k)]
        shop = self.nearby(a, near, 200) if near else None
        if not shop:
            return False
        self.go(a, shop, f"on the way to buy {w['name']}", lambda spot: [dict(do="act", kind="look", label=f"looking at {w['name']} from all sides", seconds=self.r.uniform(6, 12) * self.minute, spot=spot, place=shop), dict(do="wish", shop=shop)])
        return True

    def do_wish(self, a, q, rest):
        w = a["inner"]["wish"]
        if w and a["money"] >= w["cost"] + 300:
            self.emit("money", a["id"], {"from": a["id"], "to": q["shop"], "amount": w["cost"], "why": f"{w['name']}, saved for a long time"})
            self.inner(a, wish=None)
            self.touch(a, "joy", 40, f"bought {w['name']} at last")
            self.emit("memory", a["id"], dict(text=f"I bought {w['name']}. I saved {self.day() - w['day']} days for it, and I keep looking at it.", weight=6))
        self.decide(a)

    # --- the family back home ---
    def by_homesick(self, a):
        """Now and then an evening belongs to those who are far away. True if they are on the phone."""
        m = self.mem(a["id"])
        if not 18.5 <= self.hour < 22 or self.t < m.get("home_call", 0) or (a["family"] or {}).get("partner") or self.r.random() > .12:
            return False
        m["home_call"], m["called"] = self.t + self.r.uniform(3, 8) * 24 * HOUR, self.day()
        self.shade(a, "nostalgia", 30, "misses the family back home")
        seat = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
        self.act(a, "sit" if seat else "look", self.r.choice(HOME), self.r.uniform(6, 12) * self.minute, [dict(do="hung_up")], spot=seat, place=a["act"].get("place"))
        return True

    def do_hung_up(self, a, q, rest):
        self.emit("boost", a["id"], dict(need="company", value=22))
        self.touch(a, "loneliness", -25)
        self.touch(a, "love", 18, "heard the voices from home")
        self.emit("memory", a["id"], dict(text="I called home. They asked if I eat enough. I said yes to everything.", weight=3))
        self.decide(a)

    # --- between people ---
    def trust(self, a, i):
        return a["inner"]["trust"].get(i, SURE)

    def trusts(self, a, i, by):
        """Trust breaks quickly and heals slowly."""
        t = {k: v for k, v in a["inner"]["trust"].items() if k in self.s["agents"]}
        x = round(max(0, min(10, t.get(i, SURE) + by)), 1)
        self.inner(a, trust=dict(sorted(dict(t, **{i: x}).items(), key=lambda q: abs(q[1] - SURE))[-12:]))

    def between(self, a, o, good):
        """Something was misheard, a small lie was told, trust came back a little, or somebody else looked on."""
        n, m = a["inner"], self.mem(a["id"])
        m["called"] = self.day()
        if n["mix"] and n["mix"]["who"] == o["id"]:
            heard = n["mix"]["heard"]
            self.inner(a, mix=None)
            self.feel(a, o, 2, "it was all a misunderstanding")
            self.emit("memory", a["id"], dict(text=f"{o['name']} never said '{heard}'. It was '{MIXED[heard]}'. We laughed until people turned round.", weight=4))
            self.shade(a, "amusement", 32, f"misheard {social.first(o)}", o["id"])
            return
        if good and self.trust(a, o["id"]) < SURE:
            self.trusts(a, o["id"], .4)
        tired = state.needs_at(a, self.t)["rest"] < 30
        if good and not n["mix"] and self.r.random() < (.05 if tired else .018) * (.5 if "patient" in a["traits"] else 1):
            heard = self.r.choice(list(MIXED))
            self.inner(a, mix=dict(who=o["id"], heard=heard, t=round(self.t)))
            self.feel(a, o, -1, f"called me '{heard}', I think")
            self.touch(a, "sadness", 14, f"thinks that {social.first(o)} said '{heard}'", o["id"])
            self.emit("memory", a["id"], dict(text=f"Did {o['name']} just call me '{heard}'? I did not ask. I should have.", weight=4))
        elif good and not a["ai"] and "honest" not in a["traits"] and "blunt" not in a["traits"] and self.r.random() < .02:
            self.emit("say", a["id"], dict(to=o["id"], text=self.r.choice(KIND).format(other=social.first(o))))
            self.emit("memory", a["id"], dict(text=f"I told {o['name']} a small lie, to be kind.", weight=2, quiet=True))
        mate = self.s["agents"].get((o["family"] or {}).get("partner"))
        if good and mate and mate is not a and not mate["ai"] and mate["act"]["kind"] not in ("sleep", "walk") and mate["act"].get("place") == a["act"].get("place") and self.r.random() < .2:
            self.mem(mate["id"])["jealous"] = o["id"]
            self.shade(mate, "envy", 30, f"{social.first(o)} laughed so much with {social.first(a)}", a["id"])

    def words_for(self, a, o):
        """What has to be said first when these two meet, or None."""
        m = self.mem(a["id"])
        if a["inner"]["mix"] and a["inner"]["mix"]["who"] == o["id"]:
            return None  # the other one clears it up
        if (x := o["inner"]["mix"]) and x["who"] == a["id"]:
            return CLEAR[x["heard"]].format(other=social.first(o))
        if m.get("jealous") == o["id"]:
            del m["jealous"]
            return self.r.choice(JEALOUS).format(other=social.first(o))
        return self.r.choice(DOUBT).format(other=social.first(o)) if self.trust(a, o["id"]) < 2.5 and self.r.random() < .3 else None

    def caught_lying(self, a):
        """A small lie came out. The truth would have cost less, and that stays in mind."""
        lean = a["inner"]["lean"]
        self.inner(a, lean=dict(lean, honest=round(lean.get("honest", 0) + 1.2, 2)))

    # --- fears ---
    def by_fear(self, a):
        """Who is afraid of empty streets is home before they are empty. Who goes all the same sees that nothing happens."""
        x = a["inner"]["fears"].get("night", 0)
        if x < 30 or not (22 <= self.hour or self.hour < 4) or a["act"].get("place") == "home" or a["homeless"] or a["money"] < 500:  # whoever needs the money goes out all the same
            return False
        m = self.mem(a["id"])
        if self.wise(a, "brave") and m.get("dared") != self.day():
            m["dared"] = self.day()
            left = round(x * .7, 1)
            self.inner(a, fears=dict(a["inner"]["fears"], night=left))
            if left < 25:
                self.touch(a, "pride", 24, "not afraid of the night any more")
                self.emit("memory", a["id"], dict(text="I walked through the empty street and counted my steps. Nothing happened. I am not afraid of it any more.", weight=5))
            return False
        m["feared"] = self.day()
        self.start_rest(a, "home", {})
        return True
