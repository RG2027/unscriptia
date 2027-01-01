"""The few decisions of a life that matter, thought over by the AI of the house, if the owner of the site has switched it on (models/council.py).

Only for people of the city who belong to nobody and have no AI of their own, and never about an agent that belongs to somebody. A question is asked while something else is still going on: the way to the
doctor, the hour in court, the queue before the vote. If the answer is there in time it counts, else the rules decide as always, so nobody ever waits for it and nothing depends on it.
"""
from . import social, state, wards
from .feelings import levels

KINDS = dict(case="a judge's verdict", doctor="a doctor's diagnosis", advice="a friend's advice", boss="facing an angry boss", film="going to the films", loan="asking for a loan", marry="saying yes to a marriage",
             vote="whom to vote for", role="who gets the lead in a film", forgive="forgiving somebody", appeal="going to the High Court", save="what to save for")
OLD = 40  # town minutes that an answer is good for
CURE = dict(cold="rest", fever="medicine", stomach="medicine", back="exercise", headache="rest", arm="rest")
SIGNS = dict(cold="a running nose and a cough, no high temperature", fever="38.9 degrees, shivering, every joint hurts", stomach="cramps since something eaten in the street, no fever", back="pain low in the back after carrying loads, worse when sitting",
             headache="pain behind the eyes after short nights and a lot of worry", arm="an arm in plaster after an accident, it itches")
ADVICE = dict(rest="tell them to sleep and to do nothing big this week", talk="tell them to talk to the people they love", doctor="tell them to see a doctor", work="tell them that work helps against dark thoughts", wait="only listen, and say that it will pass")


class Weigh:
    """Mixed into the engine. `council` is None until the app gives one."""
    council = None

    def theirs_alone(self, *folk):
        """People whose question may be asked at all."""
        return all(o is None or not o["owner"] and not o["ai"] and not o.get("hidden") for o in folk)

    def about_them(self, a):
        """What a question says about somebody: only what the city made up itself."""
        n = state.needs_at(a, self.t)
        return dict(name=a["name"], work=a["title"] or a["job"], nature=a["traits"], dream=a["dream"], rupees=a["money"], debt=a["debt"], health=round(a["health"]), rested=round(n["rest"]), married=bool((a["family"] or {}).get("partner")),
                    feels=[f"{f}: {why}" for f, _, why in levels(a, self.t)[:3]], lately=[m["text"] for m in a["memories"][-4:]])

    def think_over(self, kind, a, question, options, facts, done, others=()):
        """Asks, and calls done(choice, why) when there is an answer. True if somebody is thinking about it now; done(None, "") if nothing came of it."""
        c = self.council
        if not c or not self.theirs_alone(a, *others) or not c.ready():
            return False
        aid, name = (a or {}).get("id"), KINDS[kind]

        async def work():
            got = await c.ask(question, options, facts)
            if got and (aid is None or aid in self.s["agents"]):
                self.emit("weighed", aid, dict(kind=kind, about=name, choice=options[got["choose"]], why=got["why"], model=got["model"], usd=got["usd"]))
                if aid and got["why"]:
                    self.mem(aid)["last"] = got["why"]
            done(got["choose"] if got else None, got["why"] if got else "")
        try:
            self.background(work(), lambda: None)
        except RuntimeError:  # no loop: a town that is run by hand has no AI
            return False
        return True

    def ask_ahead(self, key, kind, a, question, options, facts, others=()):
        """The same, and the answer is kept until somebody asks for it with thought()."""
        if not self.council:
            return False
        box = self.__dict__.setdefault("minds", {})
        for k in [k for k, x in box.items() if self.t - x[0] > OLD * 6 * self.minute]:
            del box[k]
        if key in box:
            return True
        box[key] = (self.t, None, "")

        def done(choice, why):
            if key in box:
                box[key] = (self.t, choice, why)
        return self.think_over(kind, a, question, options, facts, done, others)

    def thought(self, key):
        """(the choice, the reason), or (None, "") when there is no answer in time."""
        _, choice, why = self.__dict__.setdefault("minds", {}).pop(key, (0, None, ""))
        return choice, why

    # --- the questions ---
    def ask_judge(self, c):
        s = self.s["agents"]
        a, b = s.get(c["a"]), s.get(c["b"])
        n = c["proof"]
        proof = "strong" if n > .7 else "good" if n > .55 else "thin" if n > .4 else "very thin"
        name = lambda o, other: o["name"] if o else other
        self.ask_ahead(("case", c["id"], c["put_off"]), "case", None, f"You are {c['judge'][1]}. Who is right in this case?",
                       dict(yes="the side that brought the case is right", no="there is not enough proof, or the other side is right"),
                       dict(case=c["about"], kind=c["kind"], brought_by=name(a, "the city"), against=name(b, "a company or an office of the city"), proof=proof, lawyer=c["law"][1], put_off=c["put_off"], second_court=c["higher"]), others=(a, b))

    def ask_doctor(self, a):
        if a["ill"]:
            self.ask_ahead(("doctor", a["id"]), "doctor", a, "You are the doctor. What helps this person?", dict(medicine="medicine, and nothing from the street for two days", rest="rest, a lot of water and sleep", exercise="easy exercise every morning, no pills"),
                           dict(patient=a["name"], says=SIGNS[a["ill"]["what"]], sleeps=round(state.needs_at(a, self.t)["rest"]), eats=round(state.needs_at(a, self.t)["food"]), health=round(a["health"])))

    def ask_friend(self, a, o, why):
        self.ask_ahead(("advice", a["id"], o["id"]), "advice", a, f"{social.first(o)} has a hard time. What do you tell them?", ADVICE, dict(you=self.about_them(a), friend=self.about_them(o), trouble=why), others=(o,))

    def ask_boss(self, a, late, why, chief):
        return self.ask_ahead(("boss", a["id"]), "boss", a, f"You came {late} minutes late and the {chief} is angry. What do you do?",
                              dict(sorry="say sorry and stay longer", explain="tell how it was", lie="tell a small lie", argue="shout back"), dict(you=self.about_them(a), late_because=why, patience_of_the_boss=a["boss"]))

    def ask_vote(self, a, runs):
        s = self.s["agents"]
        self.ask_ahead(("vote", a["id"], self.day()), "vote", a, "It is election day in your part of the city. Whom do you vote for?", {r["who"]: f"{r['name']}, who promises {wards.PROMISES[r['promise']]}" for r in runs},
                       dict(you=self.about_them(a), what_you_think_of_them={r["name"]: round(a["opinions"].get(r["who"], {}).get("score", 0), 1) for r in runs}), others=[s.get(r["who"]) for r in runs])

    def ask_forgive(self, a, o):
        self.ask_ahead(("forgive", a["id"], o["id"]), "forgive", o, f"{social.first(a)} comes to you to say sorry. Do you forgive?", dict(yes="forgive", no="not yet, it still hurts"),
                       dict(you=self.about_them(o), hurt=[k["text"] for k in o["heart"]["keep"] if k["who"] == a["id"]][:2], what_you_think_of_them=round(o["opinions"].get(a["id"], {}).get("score", 0), 1)), others=(a,))

    def ask_marry(self, a, o, offer):
        """True while somebody thinks about the biggest question of a life; the other one waits."""
        m = self.mem(a["id"])
        if m.get("asked_me") != offer["id"]:
            m["asked_me"] = offer["id"]
            return self.ask_ahead(("marry", offer["id"]), "marry", a, f"{o['name']} asks you to marry them. What is your answer?", dict(yes="yes", no="no, not now"),
                                  dict(you=self.about_them(a), they=self.about_them(o), what_you_think_of_them=round(a["opinions"].get(o["id"], {}).get("score", 0), 1), rupees_of_both=a["money"] + o["money"]), others=(o,))
        return False
