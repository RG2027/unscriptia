"""Eight wards, their elections, and what a councillor does with the seat. And the lists of the richest, the best known, the best liked and the fittest.

Every tenth day of the city is election day. People stand up with a promise, hold a speech, and the others go to vote. The city pays for what was promised as long as it has the money; a broken promise is remembered. No model is asked: whoever has an AI is
neither made a candidate nor sent to vote.
"""
from . import kit, layout, life, social, state

ROUND, STAND, SPEAK = 10, 7, 8  # a term in days; the days of the round on which people stand up and speak; the last day of the round is election day
OPEN, SHUT = 8, 18
LEAST = 4  # so many people have to live in a ward
WARDS = {
    "south": ("South Mumbai", "churchgate marinelines charniroad grantroad mumbaicentral mahalaxmi csmt masjid sandhurst sandhursth byculla dockyard reayroad"),
    "middle": ("Dadar and Parel", "chinchpokli curreyroad parel lowerparel prabhadevi dadar2 dadarc matungaroad matunga mahim sion cottongreen sewri vadala gtbnagar"),
    "west": ("Bandra to Andheri", "bandra2 khar santacruz vileparle andheri jogeshwari rammandir"),
    "northwest": ("Goregaon to Dahisar", "goregaon malad kandivali borivali2 dahisar"),
    "north": ("Mira Road to Virar", "miraroad bhayandar naigaon vasai nallasopara virar"),
    "east": ("Kurla to Mulund", "kurla vidyavihar ghatkopar vikhroli kanjurmarg bhandup nahur mulund chunabhatti tilaknagar chembur govandi mankhurd"),
    "thane": ("Thane to Asangaon and Badlapur", "thane kalwa mumbra diva kopar dombivli thakurli kalyan shahad ambivli titwala khadavli vasind asangaon vithalwadi ulhasnagar ambernath badlapur"),
    "newtown": ("Navi Mumbai and Uran", "vashi sanpada juinagar nerul seawoods belapur kharghar mansarovar khandeshwar panvel digha airoli rabale ghansoli koparkhairane turbhe targhar bamandongri kharkopar gavan shematikhar nhavasheva dronagiri uran"),
}
WARD = {area: w for w, (_, areas) in WARDS.items() for area in areas.split()}
# what is promised, in words, and what it does while it is kept
PROMISES = {
    "health": "a doctor and medicine for free", "rent": "a rent that is ₹80 a night lower", "food": "a free plate for the hungry, twice as often",
    "green": "new trees, benches and flowers", "music": "an evening of music every third day", "work": "orders for the shops of the ward, so that wages are paid",
}


def ward_of(a):
    return WARD.get(layout.HOMES[a["home"]]["area"], "south")


def kept(s, a, what):
    """Does this promise hold where they live, today?"""
    w = s["wards"].get(ward_of(a))
    return bool(w and w["promise"] == what and w["who"] in s["agents"] and not w["dry"])


def fame(s, a):
    """How well known somebody is: who has an opinion of them, their friends, what they have made, and the seat of a councillor."""
    known = sum(a["id"] in o["opinions"] for o in s["agents"].values())
    made = sum(x["owner"] == a["id"] for x in s["things"].values())
    return known + 2 * sum(b["kind"] != "rivals" for b in social.bonds_of(s, a["id"])) + 3 * made + 12 * any(w["who"] == a["id"] for w in s["wards"].values())


def worth(s, a):
    """Everything somebody has, in rupees, and what they owe taken off."""
    own = sum(2000 + 2500 * x.get("level", 1) for x in s["things"].values() if x["owner"] == a["id"] and x["item"]) + sum(x["price"] for x in s["land"].values() if x["owner"] == a["id"])
    return round(a["money"] + (a["flat"] or {}).get("price", 0) + (4500 if a["car"] else 0) + own - a["debt"] - (a["loan"] or {}).get("left", 0))


def leaders(s, n=10):
    """Four lists, the first ones first."""
    A = [a for a in s["agents"].values() if not a.get("hidden")]
    liked = {a["id"]: sum(max(0, o["opinions"].get(a["id"], {}).get("score", 0)) for o in A) for a in A}
    top = lambda f, unit: [dict(id=a["id"], name=a["name"], n=x, unit=unit) for a in sorted(A, key=lambda a: (-f(a), a["name"]))[:n] if (x := f(a)) > 0]
    return dict(richest=top(lambda a: worth(s, a), "rupees"), famous=top(lambda a: fame(s, a), "points"), liked=top(lambda a: round(liked[a["id"]]), "hearts"), fittest=top(lambda a: round(a["fit"]), "of 100"))


class Wards:
    """Mixed into the engine."""

    def voters(self, ward):
        return [a for a in self.s["agents"].values() if ward_of(a) == ward and not a.get("hidden") and not a["stopped"] and life.adult(a)]

    def wants_seat(self, a):
        """How much somebody wants to be a councillor."""
        t = set(a["traits"])
        return fame(self.s, a) + 6 * len(t & {"proud", "stubborn", "warm", "honest", "blunt"}) - 8 * len(t & {"wary", "dreamy"}) + self.r.random() * 14 + (8 if any(w["who"] == a["id"] for w in self.s["wards"].values()) else 0)

    def needs_of(self, folk):
        """What would help the people of a ward most, the most wanted first."""
        t = self.t
        n = dict(health=2.5 * sum(bool(a["ill"]) or a["health"] < 80 for a in folk), rent=1.3 * sum(a["debt"] > 0 or not a["flat"] and a["money"] < 600 for a in folk), food=1.4 * sum(a["money"] < 300 for a in folk),
                 green=.45 * sum(bool({"gentle", "patient", "dreamy"} & set(a["traits"])) for a in folk), music=.5 * sum(state.needs_at(a, t)["company"] < 35 for a in folk), work=1.5 * sum(a["unpaid"] > 0 for a in folk))
        return sorted(n, key=lambda k: (-n[k] - self.r.random(), k))

    def city_hall(self):
        """Every morning: the round of the elections, and the work of the councillors."""
        at = self.day() % ROUND
        for ward, (name, _) in WARDS.items():
            if at == STAND:
                self.stand_up(ward, name)
            elif at == SPEAK and ward in self.s["race"]:
                self.speeches(ward)
            if ward in self.s["wards"]:
                self.serve(ward)

    def stand_up(self, ward, name):
        folk = self.voters(ward)
        free = [a for a in folk if not a["ai"] and not a["homeless"] and a["health"] > 40 and len(a["record"]) < 3]
        if len(folk) < LEAST or len(free) < 2:
            return
        runs, wants = sorted(free, key=lambda a: -self.wants_seat(a))[:3 if len(free) > 5 else 2], self.needs_of(folk)
        self.emit("race", None, dict(ward=ward, at=round(self.t + (((SHUT - self.hour) % 24) * 60 + (ROUND - 1 - STAND) * 1440) * self.minute, 1), runs=[dict(who=a["id"], name=a["name"], promise=wants[i % len(wants)]) for i, a in enumerate(runs)]))
        for q in self.s["race"][ward]["runs"]:
            a = self.s["agents"][q["who"]]
            self.emit("memory", a["id"], dict(text=f"I stand for councillor of {name}. I promise {PROMISES[q['promise']]}.", weight=6))
            self.touch(a, "hope", 26, "stands for councillor")
        self.emit("news", None, dict(text=f"Election in {name}: {', '.join(social.first(self.s['agents'][q['who']]) for q in self.s['race'][ward]['runs'])} want to be councillor."))

    def speeches(self, ward):
        for i, q in enumerate(self.s["race"][ward]["runs"]):
            a = self.s["agents"].get(q["who"])
            if a and (ground := self.free_ground([layout.HOMES[a["home"]]["area"]], near=layout.HOMES[a["home"]]["door"])):
                self.announce(ground, "talk", f"{social.first(a)}'s election speech", f"I promise {PROMISES[q['promise']]}", self.ahead((17, 19, 11)[i]), 70, by=a["id"], news=False)

    # --- voting ---
    def choice(self, a, runs):
        """Whom somebody votes for: themselves, a friend, or whoever promises what they need."""
        need = dict(health=2.5 * bool(a["ill"]) + (a["health"] < 80), rent=2.5 * (a["debt"] > 0) + 1.5 * (a["money"] < 600 and not a["flat"]), food=3 * (a["money"] < 300), green=1.5 * bool({"gentle", "patient", "dreamy"} & set(a["traits"])),
                    music=1.5 * bool({"warm", "witty", "restless"} & set(a["traits"])), work=3 * (a["unpaid"] > 0))
        told = {k["who"] for k in a["heart"]["keep"] if k["kind"] == "hurt"}
        best = lambda q: (100 if q["who"] == a["id"] else 0) + a["opinions"].get(q["who"], {}).get("score", 0) + need[q["promise"]] - 5 * (q["who"] in told) + self.r.random() * 1.6
        return max(runs, key=best)

    def by_vote(self, a):
        """On election day people go and vote, if it is not too far from where they are. True if they go now."""
        if self.day() % ROUND != ROUND - 1 or not OPEN <= self.hour < SHUT - .6:
            return False
        ward, m = ward_of(a), self.mem(a["id"])
        race = self.s["race"].get(ward)
        if not race or a["id"] in race["votes"] or m.get("vote_day") == self.day() or not life.adult(a) or state.needs_at(a, self.t)["food"] < 28:
            return False
        area = self.area(a)["id"]
        if WARD.get(area) != ward:
            return False
        place = next((k for k in (f"{area}_school", f"{area}_college", f"{area}_office") if k in layout.VISIT), None)
        if not place or self.travel_time(a, layout.PLACES[place]["x"], layout.PLACES[place]["z"]) > 500:
            return False
        m["vote_day"] = self.day()
        if self.r.random() < .12:
            return False  # some never do
        self.ask_vote(a, [r for r in race["runs"] if r["who"] in self.s["agents"]])
        self.go(a, place, "going to vote", lambda spot: [dict(do="act", kind="wait", label=f"in the queue to vote at {layout.PLACES[place]['name']}", seconds=self.r.uniform(10, 40) * self.minute, spot=spot, place=place), dict(do="vote", ward=ward)])
        return True

    def do_vote(self, a, q, rest):
        race = self.s["race"].get(q["ward"])
        runs = [r for r in race["runs"] if r["who"] in self.s["agents"]] if race and self.t < race["at"] else []
        if not runs or a["id"] in race["votes"]:
            return self.decide(a)
        said = self.thought(("vote", a["id"], self.day()))[0]
        pick = next((r for r in runs if r["who"] == said), None) or self.choice(a, runs)
        self.emit("vote", a["id"], {"ward": q["ward"], "for": pick["who"]})
        self.emit("memory", a["id"], dict(text="I voted for myself. Who else?" if pick["who"] == a["id"] else f"I voted for {pick['name']}.", weight=2))
        self.act(a, "look", "with ink on the finger, after voting", 10)

    def count_votes(self):
        """When the schools close, the votes are counted."""
        for ward, race in list(self.s["race"].items()):
            if self.t < race["at"]:
                continue
            runs = [q for q in race["runs"] if q["who"] in self.s["agents"]]
            tally = {q["who"]: sum(v == q["who"] for v in race["votes"].values()) for q in runs}
            if not runs or not sum(tally.values()):
                self.emit("race", None, dict(ward=ward, runs=None))
                continue
            win = max(runs, key=lambda q: (tally[q["who"]], fame(self.s, self.s["agents"][q["who"]]), q["who"]))
            name, a = WARDS[ward][0], self.s["agents"][win["who"]]
            self.emit("elected", None, dict(ward=ward, who=win["who"], name=win["name"], promise=win["promise"], day=self.day(), tally=[dict(name=q["name"], who=q["who"], promise=q["promise"], n=tally[q["who"]]) for q in runs], of=len(self.voters(ward))))
            self.emit("news", a["id"], dict(text=f"{win['name']} is the new councillor of {name}, with {tally[win['who']]} of {sum(tally.values())} votes, and promises {PROMISES[win['promise']]}."))
            self.tip("vote", f"{win['name']} is the new councillor of {name}", layout.HOMES[a["home"]]["area"], who=[a["id"]], fact=f"{win['name']} won in {name} with {tally[win['who']]} of {sum(tally.values())} votes and promises {PROMISES[win['promise']]}.", ref=ward)
            self.emit("memory", a["id"], dict(text=f"I was elected councillor of {name}. I promised {PROMISES[win['promise']]}.", weight=9))
            self.mood(a, "proud", f"was elected in {name}", 70)
            for q in runs:
                if q is not win:
                    o = self.s["agents"][q["who"]]
                    self.emit("memory", o["id"], dict(text=f"I lost the election in {name} against {win['name']}.", weight=6))
                    self.touch(o, "sadness", 34, "lost the election")
                    if {"proud", "stubborn"} & set(o["traits"]):
                        self.feel(o, a, -1, "won the seat that I wanted")

    # --- the seat ---
    def serve(self, ward):
        """A day in office: the promise costs the city something, and is only kept while there is money."""
        w = self.s["wards"][ward]
        a = self.s["agents"].get(w["who"])
        if not a:
            return
        dry = self.s["shops"]["hall"]["till"] < 6000
        since, what = self.day() - w["day"], w["promise"]
        if dry != bool(w["dry"]):
            self.emit("ward", None, dict(ward=ward, dry=dry))
            if dry and not w["broken"]:
                self.broke(ward, a)
        if dry or not since:
            return
        areas = [k for k in WARDS[ward][1].split() if k in layout.AREA]
        if what == "work":
            tills = sorted((k for k in areas if f"{k}_station" in self.s["shops"]), key=lambda k: self.s["shops"][f"{k}_station"]["till"])[:3]
            for k in tills:
                self.emit("money", None, {"from": "hall", "to": f"{k}_station", "amount": 400, "why": f"orders of the councillor of {WARDS[ward][0]}"})
        elif what == "music" and since % 3 == 1 and (ground := self.free_ground([layout.HOMES[a["home"]]["area"], *areas])):
            self.emit("money", None, {"from": "hall", "to": a["id"], "amount": 1500, "why": "musicians for the ward"})
            self.announce(ground, "music", f"Ward evening with {social.first(a)}", "Songs for everybody, as promised", self.ahead(19), 150, by=a["id"], news=False)
        elif what == "green" and since % 3 == 1 and not a["project"] and not a["ai"]:
            kind, name = self.r.choice((("tree", "ward tree"), ("bench", "ward bench"), ("flowers", "ward flowers")))
            costs = kit.KIT[kind][1]
            self.emit("money", None, {"from": "hall", "to": a["id"], "amount": costs, "why": f"a {name} for {WARDS[ward][0]}"})
            self.emit("project", a["id"], dict(project=dict(kind=kind, name=f"{social.first(a)}'s {name}", item="", text="", coins=costs, since=self.t)))

    def broke(self, ward, a):
        """The city has no money for it. People hold it against the one who promised."""
        w = self.s["wards"][ward]
        self.emit("ward", None, dict(ward=ward, broken=True))
        self.emit("news", a["id"], dict(text=f"No money left for {PROMISES[w['promise']]} in {WARDS[ward][0]}. People ask {social.first(a)} about the promise."))
        self.touch(a, "shame", 26, "cannot keep the promise")
        for o in self.voters(ward):
            if o is not a and w["votes"].get(o["id"]) == a["id"]:
                self.feel(o, a, -1, "did not keep the promise")
                self.touch(o, "anger", 14, "a broken promise of the councillor", a["id"])

    def board(self):
        """For the page: the lists, the councillors and the next election."""
        s, day = self.s, self.day()
        till = (ROUND - 1 - day % ROUND) % ROUND
        out = []
        for ward, (name, _) in WARDS.items():
            w, race, folk = s["wards"].get(ward), s["race"].get(ward), len(self.voters(ward))
            a = w and s["agents"].get(w["who"])
            out.append(dict(ward=ward, name=name, people=folk, member=dict(id=a["id"], name=a["name"], promise=PROMISES[w["promise"]], kept=not w["dry"], tally=w["tally"], of=w["of"]) if a else None,
                            race=dict(runs=[dict(id=q["who"], name=q["name"], promise=PROMISES[q["promise"]]) for q in race["runs"] if q["who"] in s["agents"]], voted=len(race["votes"])) if race else None))
        return dict(leaders=leaders(s), wards=out, days=till, today=till == 0 and self.hour < SHUT)
