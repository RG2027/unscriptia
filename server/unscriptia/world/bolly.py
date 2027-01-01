"""Bollywood: the city makes films, from the first idea to the ticket window.

A director has an idea, everybody who dreams of it stands in line for the audition, the best get the roles, the set stands at a real place of Mumbai for some days, and then the film runs in the
cinemas, where people pay for it and say what they think. Whoever plays small roles well gets bigger ones, and one day the lead. The acting schools stand where they stand in the real city.
Films, posters and stars are all made up. Nothing here decides for an agent with an AI, and nobody who belongs to somebody changes the trade by this.
"""
import math
import re

from . import films, layout, life, social, state
from .feelings import HOUR, level

ONE = ["Monsoon", "Kholi", "Local", "Signal", "Platform", "Chawl", "Midnight", "Kite", "Tiffin", "Sea Link", "Last Row", "Harbour", "Cutting Chai", "Slow Local", "Terrace", "Double Seat"]
TWO = {"a love story": ["Hearts", "Letters", "for Two", "Promises"], "a comedy": ["Uncles", "Trouble", "Number Nine", "Gone Wrong"], "a thriller": ["Shadows", "Without a Witness", "After Twelve", "Secrets"],
       "a family drama": ["Sisters", "Inheritance", "Homecoming", "Dinner"], "an action film": ["Express", "Fire", "Rescue", "Ka Boss"], "a cricket film": ["Eleven", "Last Over", "Innings", "Captain"]}
ROLES = (("lead", "lead"), ("lead", "second lead"), ("big", "best friend"), ("big", "villain"), ("small", "tea seller in the second act"), ("small", "neighbour with the loud voice"))
PAY = dict(lead=3000, big=1800, small=900, director=2500)  # for one day on the set
CAST, SHOOT, CUT, RUN = 2, 4, 2, 8  # days of each stage
KEPT = 8
OUTSIDE = ("promenade", "gateway", "bandstand", "carter", "juhu", "dadar_beach", "phool", "causeway", "forest")  # where one may film in the open, besides the Film City
WINDOW = "studio"  # the casting office
LINES = dict(yes=["They clapped at the end. For me.", "The director wrote something down and smiled."], no=["My voice shook at the only word that mattered.", "They said thank you before I had finished."])
GOOD = ["I forgot that I sat in a cinema", "I want to see it again", "The whole row clapped"]
BAD = ["I looked at my watch four times", "The popcorn was the best part", "My neighbour snored, and I understood him"]
CALL = 10  # the hour at which everybody has to be on the set
ACTORS = 7  # so many follow this dream at a time; the city needs its cooks too


def lead_word(a):
    """What the papers write. Only what somebody wears or is called in their own sentence counts, never the name."""
    text = a["sentence"].lower()
    if re.search(r"\b(she|her|woman|lady|girl|mother|aunt|actress|heroine)\b", text) or a["look"].get("top") in ("saree", "dress"):
        return "heroine"
    return "hero" if re.search(r"\b(he|his|him|boy|father|uncle|hero|man|\w+wala)\b", text) else "lead actor"


def standing(a):
    """How far somebody has come."""
    q = a["screen"]
    if q["fame"] >= 60 and q["lead"] >= 2:
        return "film star"
    return lead_word(a) if q["lead"] else "actor in big roles" if q["big"] else "actor in small roles" if q["small"] else "newcomer at auditions"


class Bollywood:
    """Mixed into the engine."""

    def film_at(self, *stages):
        return [f for f in self.s["films"].values() if f["stage"] in stages]

    def movie(self, f, **new):
        self.emit("movie", None, dict(film=(f := {**f, **new})))
        return f

    def on_screen(self, a, **more):
        """What somebody has played so far, and what one calls them now."""
        q = dict(a["screen"])
        for k, n in more.items():
            q[k] = round(max(0, min(100, q[k] + n)), 1) if k == "fame" else q[k] + n
        was, a_job = a["title"], a["job"] == "actor"
        self.emit("screen", a["id"], dict(screen=q, title=standing(dict(a, screen=q)) if a_job else was, was=was))

    # --- every morning ---
    def film_day(self):
        self.film_folk()
        for f in list(self.film_at("casting", "shooting", "cutting", "running")):
            old = self.day() - f["day"]
            if f["stage"] == "casting" and old >= CAST:
                self.give_roles(f)
            elif f["stage"] == "shooting" and old >= SHOOT:
                self.wrap(f)
            elif f["stage"] == "cutting" and old >= CUT:
                self.release(f)
            elif f["stage"] == "running" and old >= RUN:
                self.last_day(f)
        done = sorted(self.film_at("done"), key=lambda f: f["day"])
        for f in done[:-KEPT]:
            self.emit("movie", None, dict(film=None, id=f["id"]))
        heads = [a for a in self.s["agents"].values() if a["job"] == "director" and not a.get("hidden") and not a["stopped"] and not a["ill"]]
        if heads and not self.film_at("casting", "shooting"):
            self.new_film(max(heads, key=lambda a: a["id"]))

    def film_folk(self):
        """The city asks somebody to direct; and now and then somebody gives in to the oldest dream of this city and goes to an acting school."""
        everyone = [a for a in self.s["agents"].values() if not a.get("hidden")]
        free = [a for a in everyone if not a["owner"] and not a["ai"] and life.adult(a) and not a["ill"] and not a["homeless"] and not a["stopped"]]
        if not any(a["job"] == "director" for a in everyone):
            crowd = [a["job"] for a in everyone]
            folk = [a for a in free if a["job"] not in (*layout.ASKED, "doctor", "nurse", "teacher", "lawyer") and crowd.count(a["job"]) > (a["job"] not in ("writer", "projectionist", "film extra"))]
            if folk:
                a = max(folk, key=lambda a: (3 * (a["job"] in ("writer", "projectionist", "film extra")) + len({"curious", "stubborn", "dreamy", "restless", "witty"} & set(a["traits"])), a["id"]))
                self.change_job(a, "director")
        for a in free:
            if "acting" in a["certs"] and a["job"] not in ("actor", "director", *layout.ASKED):
                self.change_job(a, "actor")
                self.on_screen(a)
        dreamers = [a for a in everyone if a["job"] == "actor" or (a["study"] or {}).get("course") == "acting" or (a["project"] or {}).get("target") == "acting"]
        if len(dreamers) >= ACTORS or self.r.random() > .55:
            return
        crowd = [a["job"] for a in everyone]
        folk = [a for a in free if a not in dreamers and not a["project"] and not a["study"] and a["money"] >= 1000 and a["debt"] == 0 and not a["rank"] and not (a["family"] or {}).get("kids")
                and a["job"] not in (*layout.ASKED, "doctor", "nurse", "teacher", "lawyer", "director") and (crowd.count(a["job"]) > 1 or a["job"] in ("film extra", "singer")) and self.t - a["job_t"] > 5 * 1440 * self.minute]
        if folk:
            pull = lambda a: 4 * (a["job"] in ("film extra", "singer")) + 2 * bool(re.search(r"film|stage|star|sing|act", a["dream"], re.I)) + len({"restless", "witty", "curious", "dreamy"} & set(a["traits"])) + level(a["heart"], "boredom", self.t) / 25
            a = max(folk, key=lambda a: (pull(a) + self.r.random() * 2, a["id"]))
            if not self.think_over("film", a, "You have a secret wish: to be in the films. Do you go to an acting school and give up your work later, or stay with what you have?",
                                   dict(yes="go to the acting school", no="stay with the work I have"), dict(you=self.about_them(a), school="four lessons, ₹500 each", chances="most stay in small roles"),
                                   lambda choice, _: choice != "no" and self.dares(a)):
                self.dares(a)

    def dares(self, a):
        if a["id"] not in self.s["agents"] or a["project"]:
            return
        self.emit("project", a["id"], dict(project=dict(kind="course", name="a course at an acting school", item="", text="", coins=life.COURSES["acting"][3], target="acting", since=self.t)))
        self.emit("memory", a["id"], dict(text="I have not told anybody yet: I want to be in the films. First the school, then the auditions, and then we will see.", weight=7))
        self.shade(a, "excitement", 30, "I will try it with the films", odds=1)

    def new_film(self, boss):
        kind = self.r.choice(sorted(TWO))
        used = {f["title"] for f in self.s["films"].values()}
        title = next((x for _ in range(30) if (x := f"{self.r.choice(ONE)} {self.r.choice(TWO[kind])}") not in used), "Untitled")
        f = self.movie(dict(id=self.new_id("f"), title=title, kind=kind, stage="casting", day=self.day(), director=[boss["id"], boss["name"]], **self.set_for(dict(director=[boss["id"]]), ()), heard={}, cast=[],
                            worked={}, quality=0.0, days=0, seen=0, liked=0, verdict="", hue=self.r.randrange(360)))
        self.emit("memory", boss["id"], dict(text=f"I will make a film: {title}, {kind}. We look for actors at {layout.PLACES[WINDOW]['name']}.", weight=6))
        self.emit("news", boss["id"], dict(text=f"{boss['name']} looks for actors for {title}, {kind}. Auditions are at {layout.PLACES[WINDOW]['name']}, nine to six."))
        self.tip("film", f"Actors wanted for {title}", layout.PLACES[WINDOW]["area"], place=WINDOW, who=[boss["id"]], fact=f"{boss['name']} will make {title}, {kind}. Everybody may come to the audition.")

    def give_roles(self, f, lead=None):
        """The names on the door. Nobody plays a lead who has never stood before a camera or in a school, if there is anybody else."""
        folk = {i: s for i, s in f["heard"].items() if i in self.s["agents"]}
        if len(folk) < 3 and self.day() - f["day"] < CAST + 3:  # too few came: the office stays open
            return
        if not folk:
            return self.movie(f, stage="done", day=self.day(), verdict="was never made")
        s = self.s["agents"]
        fit = sorted((i for i in folk if "acting" in s[i]["certs"] or s[i]["screen"]["small"] + s[i]["screen"]["big"] >= 2), key=lambda i: (-folk[i], i)) or sorted(folk, key=lambda i: (-folk[i], i))
        boss, best = s.get(f["director"][0]), fit[:3]
        if lead is None and len(best) > 1 and boss and self.think_over("role", boss, f"You direct {f['title']}, {f['kind']}. Who gets the lead?", {i: f"{s[i]['name']}, {s[i]['title'] or s[i]['job']}" for i in best},
                                                                       dict(auditions={s[i]["name"]: dict(points=folk[i], nature=s[i]["traits"], famous=s[i]["screen"]["fame"], learnt="acting" in s[i]["certs"]) for i in best}),
                                                                       lambda choice, _: (q := self.s["films"].get(f["id"])) and q["stage"] == "casting" and self.give_roles(q, choice or ""), others=[s[i] for i in best]):
            return
        cast, left = [], dict(folk)
        for size, role in ROLES:
            if not left:
                break
            able = lambda i: self.s["agents"][i]
            fit = [i for i in left if size != "lead" or "acting" in able(i)["certs"] or able(i)["screen"]["small"] + able(i)["screen"]["big"] >= 2] or list(left)
            weight = lambda i: left[i] + (.35 * able(i)["screen"]["fame"] if size == "lead" else 0)
            i = lead if lead in left and not cast else max(fit, key=lambda i: (weight(i), i))
            left.pop(i)
            cast.append([i, able(i)["name"], size, lead_word(able(i)) if role == "lead" else role])
        f = self.movie(f, stage="shooting", day=self.day(), cast=cast, **self.set_for(f, cast))
        for i, name, size, role in cast:
            a = self.s["agents"][i]
            self.emit("memory", i, dict(text=f"I have a role! The {role} in {f['title']}. We shoot at {f['where']}.", weight=8))
            self.touch(a, "joy", 50 if size == "lead" else 34, f"plays the {role} in {f['title']}")
            self.shared(a, True, f"has a role in {f['title']}")
        for i in left:
            a = self.s["agents"][i]
            self.touch(a, "sadness", 22, f"no role in {f['title']}")
            self.shade(a, "envy", 18, f"{cast[0][1]} got the part in {f['title']}", cast[0][0], odds=.5)
            self.emit("memory", i, dict(text=f"My name was not on the list for {f['title']}. Next time I will be so good that they cannot look away.", weight=5))
        first = cast[0]
        self.emit("news", first[0], dict(text=f"{first[1]} plays the {first[3]} in {f['title']}."))
        self.tip("film", f"{first[1]} is the {first[3]} of {f['title']}", self.area_of(f["place"]), place=f["place"], who=[c[0] for c in cast], fact=f"The shooting of {f['title']} begins at {f['where']}, with {', '.join(c[1] for c in cast[:4])}.")

    def area_of(self, k):
        return layout.PLACES[k]["area"]

    def wrap(self, f):
        """All scenes are there, or as many as one got. How good it is follows from who played, who directed, and how many days they really came."""
        cast = [(self.s["agents"].get(i), size) for i, _, size, _ in f["cast"]]
        skill = sum(f["heard"].get(i, 30) * dict(lead=2, big=1.2, small=.6)[size] for i, _, size, _ in f["cast"]) / max(.1, sum(dict(lead=2, big=1.2, small=.6)[size] for _, _, size, _ in f["cast"]))
        came = min(1, f["days"] / max(1, len(f["cast"]) * 2))
        self.movie(f, stage="cutting", day=self.day(), quality=round(state.clamp(skill * .74 + 24 * came + self.r.uniform(-12, 16)), 1))
        for a, size in cast:
            if a:
                self.on_screen(a, **{size: 1})

    def release(self, f):
        f = self.movie(f, stage="running", day=self.day())
        stars = " and ".join(c[1] for c in f["cast"][:2])
        self.emit("news", f["cast"][0][0] if f["cast"][0][0] in self.s["agents"] else None, dict(text=f"{f['title']} runs in the cinemas from today, with {stars}."))
        self.tip("film", f"{f['title']} opens in the cinemas", self.area_of(WINDOW), place=WINDOW, who=[c[0] for c in f["cast"][:2]], fact=f"{f['title']}, {f['kind']} by {f['director'][1]}, runs from today, with {stars}.")

    def last_day(self, f):
        share = f["liked"] / f["seen"] if f["seen"] else 0
        hit = f["seen"] >= 14 and share >= .55
        flop = f["seen"] < 5 or share < .35
        f = self.movie(f, stage="done", day=self.day(), verdict="a hit" if hit else "a flop" if flop else "did well enough")
        for i, _, size, role in f["cast"]:
            if a := self.s["agents"].get(i):
                n = dict(lead=22, big=12, small=6)[size]
                self.on_screen(a, fame=n if hit else -n / 2 if flop else n / 3)
                if hit:
                    self.touch(a, "pride", 46, f"{f['title']} is a hit")
                    self.emit("memory", i, dict(text=f"{f['title']} is a hit. A child on the train called me by the name of my role.", weight=8))
                elif flop:
                    self.touch(a, "sadness", 24, f"{f['title']} was a flop")
                    self.emit("memory", i, dict(text=f"{f['title']} ran before empty seats. I will still go to the next audition.", weight=6))
        if boss := self.s["agents"].get(f["director"][0]):
            self.touch(boss, "pride" if hit else "sadness" if flop else "joy", 40 if hit else 24, f"{f['title']} was {f['verdict']}" if hit or flop else f"{f['title']} did well enough")
        if hit or flop:
            self.tip("film", f"{f['title']} is {f['verdict']}", self.area_of(WINDOW), place=WINDOW, who=[c[0] for c in f["cast"][:2]], fact=f"{f['seen']} people of the city saw {f['title']}, and {f['liked']} liked it.")

    # --- in the day of somebody ---
    def by_film(self, a):
        """An audition, a day on the set, or a new film that one wants to see. True if they go."""
        if not self.s["films"] or a["ill"] or not 4 <= self.hour < 21.5:
            return False
        needs, day = state.needs_at(a, self.t), self.day()
        if needs["food"] < 12 or needs["rest"] < 20:
            return False
        for f in self.film_at("shooting"):
            part = next((c for c in f["cast"] if c[0] == a["id"]), None)
            if (part or f["director"][0] == a["id"]) and self.in_time(a, f["place"], CALL, 16) and f["worked"].get(a["id"]) != day:
                if a["money"] < 150 and self.area(a)["id"] != self.area_of(f["place"]) and self.s["shops"]["hall"]["till"] > 4000 and self.mem(a["id"]).get("fare") != day:
                    self.mem(a["id"])["fare"] = day
                    self.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": 150, "why": f"the way to the set of {f['title']}"})
                words = f"on the way to the shooting of {f['title']}"
                self.go(a, f["place"], words, lambda spot: [dict(do="scene", film=f["id"], spot=dict(spot, pose="stand"))])
                return True
        if needs["food"] < 32:  # on the set there is something to eat, elsewhere there is not
            return False
        for f in self.film_at("casting"):
            if self.in_time(a, WINDOW, 9, 18) and a["id"] not in f["heard"] and a["id"] != f["director"][0] and self.wants_a_role(a, f) and a["money"] >= 100:
                if self.mem(a["id"]).get("tried") != (f["id"], day):
                    self.mem(a["id"])["tried"] = (f["id"], day)
                    self.go(a, WINDOW, f"on the way to the audition for {f['title']}", lambda spot: [dict(do="act", kind="wait", label=f"in line for the audition, saying the lines of {f['title']} under the breath", seconds=self.r.uniform(15, 50) * self.minute, spot=spot, place=WINDOW),
                                                                                                    dict(do="audition", film=f["id"], spot=dict(spot, pose="stand"))])
                    return True
        m = self.mem(a["id"])
        if a["money"] >= 700 and (16 <= self.hour < 21 or day % 7 == 0 and self.hour >= 11) and m.get("cinema") != day and (new := [f for f in self.film_at("running") if a["id"] not in m.get("films", ())]):
            m["cinema"] = day
            f = max(new, key=lambda f: f["day"])
            fame = max((self.s["agents"][c[0]]["screen"]["fame"] for c in f["cast"] if c[0] in self.s["agents"]), default=0)
            if self.r.random() < .07 + fame / 500 + .1 * (f["seen"] > 6 and f["liked"] / f["seen"] > .6) and (k := self.venue(a, "cinema")) and self.s["shops"][k]["stock"] > 0:
                self.start_buy(a, k, {})
                return True
        return False

    def in_time(self, a, place, start, end):
        """Is it time to leave, so that one is there when it begins, and long before it ends? The way through the whole city takes half a day here."""
        p = layout.PLACES[place]
        way = self.travel_time(a, p["x"], p["z"]) / HOUR
        return way < 6 and start - .5 - way <= self.hour < end - way

    def set_for(self, f, cast):
        """Where one shoots: a place that all of them reach in the morning."""
        folk = [a for i in (f["director"][0], *(c[0] for c in cast)) if (a := self.s["agents"].get(i))]
        far = lambda k: sum(math.dist((h["x"], h["z"]), (layout.PLACES[k]["x"], layout.PLACES[k]["z"])) for a in folk for h in [layout.HOMES[a["home"]]])
        best = sorted((*layout.SETS, *(k for k in OUTSIDE if len(layout.VISIT.get(k, ())) >= 5)), key=lambda k: (far(k), k))[:3]
        last = {q["place"] for q in self.film_at("cutting", "running")}
        k = self.r.choice([k for k in best if k not in last] or best)
        return dict(place=k, where=layout.PLACES[k]["name"], x=layout.PLACES[k]["x"], z=layout.PLACES[k]["z"])

    def wants_a_role(self, a, f):
        """Actors go to every audition. Of the others, some go once, just to see."""
        if a["job"] in ("actor", "film extra", "singer") or (a["study"] or {}).get("course") == "acting":
            return True
        m = self.mem(a["id"])
        if m.get("thought") == f["id"] or a["owner"] or a["job"] in layout.ASKED or not life.adult(a):
            return False
        m["thought"] = f["id"]
        return self.r.random() < .06 + .07 * len({"restless", "witty", "curious", "dreamy", "warm"} & set(a["traits"]))

    def do_audition(self, a, q, rest):
        f = self.s["films"].get(q["film"])
        if not f or f["stage"] != "casting":
            return self.stand(a, 8, "reading the note on the closed door: casting is over")
        self.act(a, "look", f"at the audition for {f['title']}, giving everything", self.r.uniform(6, 10) * self.minute, [dict(do="heard", film=f["id"])], spot=q["spot"], anim="wave", place=WINDOW)

    def do_heard(self, a, q, rest):
        f = self.s["films"].get(q["film"])
        if f and f["stage"] == "casting":
            done, traits = a["screen"], set(a["traits"])
            nerve = level(a["heart"], "fear", self.t) * .15 + 8 * bool(traits & {"shy", "wary"})
            n = state.clamp(20 + 18 * ("acting" in a["certs"]) + 4 * min(5, done["small"] + 2 * done["big"] + 2 * done["lead"]) + 5 * len(traits & {"witty", "warm", "dreamy", "restless", "blunt"}) - nerve + self.r.uniform(0, 34))
            self.movie(f, heard={**f["heard"], a["id"]: round(n, 1)})
            self.emit("memory", a["id"], dict(text=f"I was at the audition for {f['title']}. {self.r.choice(LINES['yes' if n > 48 else 'no'])}", weight=5))
            self.touch(a, "joy" if n > 48 else "fear", 20, f"the audition for {f['title']}")
        self.stand(a, 8, "leaving the audition, with warm ears")

    def do_scene(self, a, q, rest):
        f = self.s["films"].get(q["film"])
        if not f or f["stage"] != "shooting":
            return self.stand(a, 8, "looking for the set, which is gone")
        part = next((c for c in f["cast"] if c[0] == a["id"]), None)
        if state.needs_at(a, self.t)["food"] < 60:
            self.emit("ate", a["id"], dict(item="poha on the set", value=34))
        if self.hour < CALL - .1:
            return self.act(a, "look" if part is None else "sit" if q["spot"].get("pose") == "sit" else "look", f"on the set of {f['title']}, waiting for the light", min(60, (CALL - self.hour) * 60) * self.minute, [q], spot=q["spot"], place=f["place"])
        label = f"playing the {part[3]} in {f['title']}" if part else f"directing {f['title']}: once more, please, with the rain"
        self.act(a, "look", label, self.r.uniform(150, 230) * self.minute, [dict(do="cut", film=f["id"])], spot=q["spot"], anim="wave" if part else "write", place=f["place"])

    def do_cut(self, a, q, rest):
        """The day on the set is over: the pay, and who has watched."""
        f = self.s["films"].get(q["film"])
        if not f or f["stage"] != "shooting":
            return self.decide(a)
        part = next((c for c in f["cast"] if c[0] == a["id"]), None)
        f = self.movie(f, worked={**f["worked"], a["id"]: self.day()}, days=f["days"] + bool(part))
        pay = PAY[part[2] if part else "director"]
        till = WINDOW if self.s["shops"][WINDOW]["till"] >= pay + 500 else "hall"
        if self.s["shops"][till]["till"] >= pay:
            self.emit("money", a["id"], {"from": till, "to": a["id"], "amount": pay, "why": f"a day on the set of {f['title']}"})
        self.emit("boost", a["id"], dict(need="purpose", value=30))
        self.emit("memory", a["id"], dict(text=f"We shot at {f['where']} today. " + self.r.choice(["Eleven times the same step, and the twelfth was good.", "A crow flew into the picture, and we kept it.", "The light was gone at five, and nobody wanted to go home."]), weight=4))
        for o in [o for o in self.s["agents"].values() if o is not a and not o.get("hidden") and o["id"] not in f["worked"] and self.close(a, o, 40) and o["act"]["kind"] in ("look", "sit", "wait")][:2]:
            self.shade(o, "awe", 16, f"saw {social.first(a)} on the set of {f['title']}", a["id"])
        self.decide(a)

    # --- in the cinema ---
    def programme(self, cinema, halls, hall):
        """What runs in this hall: the city's own new films first, then the old ones."""
        new = sorted(self.film_at("running"), key=lambda f: -f["day"])
        i = halls.index(hall) if halls else 0
        if new and (i < 2 * len(new) if halls else self.r.random() < .7):
            return new[i % len(new)]["title"]
        return films.showing(self.day(), i if halls else 7)[0]

    def saw_new(self, a, title):
        """What somebody says about a film of this city. None if it is an old one."""
        f = next((f for f in self.film_at("running") if f["title"] == title), None)
        if not f:
            return None
        m = self.mem(a["id"])
        m["films"] = [*m.get("films", ()), f["id"]][-12:]
        good = f["quality"] + self.r.uniform(-28, 28) > 50
        f = self.movie(f, seen=f["seen"] + 1, liked=f["liked"] + good)
        star = self.s["agents"].get(f["cast"][0][0])
        if star and star is not a:
            if good:
                self.shade(a, "admiration", 18, f"{social.first(star)} in {title}", star["id"])
            self.on_screen(star, fame=.6 if good else -.2)
        return self.r.choice(GOOD if good else BAD) + (f". {f['cast'][0][1]} plays the {f['cast'][0][3]}" if star else ""), "happy" if good else "tired"

    def cinema_pays(self, cinema, title):
        """A part of every ticket goes to the people who made the film."""
        if any(f["title"] == title for f in self.film_at("running")) and self.s["shops"].get(cinema, {}).get("till", 0) > 600:
            self.emit("money", None, {"from": cinema, "to": WINDOW, "amount": 60, "why": f"the share of {title}"})

    def posters(self):
        """For the page: all films of the city, the newest first."""
        name = lambda i, n: dict(id=i if i in self.s["agents"] else None, name=n)
        rows = sorted(self.s["films"].values(), key=lambda f: (("casting", "shooting", "cutting", "running", "done").index(f["stage"]) == 4, -f["day"], f["id"]))
        return [dict(id=f["id"], title=f["title"], kind=f["kind"], stage=f["stage"], where=f["where"], x=f["x"], z=f["z"], hue=f["hue"], director=name(*f["director"]), heard=len(f["heard"]), seen=f["seen"], liked=f["liked"],
                     verdict=f["verdict"], days=self.day() - f["day"], cast=[dict(name(c[0], c[1]), role=c[3]) for c in f["cast"]]) for f in rows]
