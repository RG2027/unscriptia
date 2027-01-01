"""A whole life: health and death, courses, marriage and children, a flat, land and a business.

Everything is paid with money that somebody earned, and everything that matters is an event. No model is ever asked here.
"""
import re

from . import bank, layout, prices, social, state
from .prices import rs

# --- health ---
FAINT, NIGHT, ROUGH = 34, 12, 8  # what a faint costs, what a night at home gives back, and what a night on a bench takes
WEAK = 45  # below this the owner is warned
GRACE_OLD, GRACE_NEW = 12, 6  # town days in which nobody dies: for those who lived here before these rules, and for newcomers

# --- courses: name, where it is taught, lessons, rupees for each, the trades it is for ---
COURSES = {
    "cooking": ("Cooking", "school", 3, 400, ("cook", "street cook", "chaiwala", "bhel seller", "hotel keeper")),
    "tailoring": ("Tailoring", "school", 3, 400, ("tailor",)),
    "woodwork": ("Woodwork", "school", 3, 400, ("carpenter",)),
    "gardening": ("Gardening", "school", 2, 300, ("gardener", "fruit seller")),
    "driving": ("Driving licence", "school", 3, 500, ("taxi driver", "boatman")),
    "service": ("Public service", "school", 3, 400, ("sweeper", "porter", "watchman", "traffic police", "dabbawala", "fisher")),
    "computers": ("Computer course", "college", 5, 600, ("programmer",)),
    "accounts": ("Accounts", "college", 4, 500, ("clerk", "bookseller", "paper seller")),
    "teaching": ("Teacher training", "college", 5, 500, ("teacher", "student")),
    "nursing": ("Nursing", "college", 5, 600, ("nurse",)),
    "medicine": ("Medicine", "college", 9, 800, ("doctor",)),
    "arts": ("Art and stage", "college", 4, 500, ("street painter", "singer", "writer", "projectionist", "film extra", "reporter", "editor")),
    "acting": ("Acting", "college", 4, 500, ("actor", "director")),
    "law": ("Law", "college", 6, 600, ("lawyer", "judge")),
    "business": ("Business", "college", 4, 600, ()),
}
FOR_JOB = {j: c for c, x in COURSES.items() for j in x[4]}
NEEDED = {"actor": "acting", "doctor": "medicine", "nurse": "nursing", "teacher": "teaching", "programmer": "computers", "taxi driver": "driving", "lawyer": "law", "judge": "law"}  # nobody may do this work untrained
START = 4000  # what a newcomer has in the pocket
WAGE, SKILLED, RISE = 300, 450, 50  # for one shift; three or four make a day. A day of them is what ordinary work really brings in Mumbai, a little above the legal minimum

# --- property ---
WEDDING, CHILD_COST = 3000, 100
SELL_BACK = .6
BIGGER, HOUSEHOLD = 4000, 5000  # to make a stall or a shop bigger, for each step; and what two need together before a child comes
MOST_KIDS, MOST_PEOPLE = 3, 90
YEAR = 1440  # town minutes: a child is a year older every town day
ADULT = 18
MINOR = re.compile(r"\b(?:child|kid|boy|girl|teen\w*|toddler|baby|infant|school ?(?:boy|girl|kid|child)|minor|orphan|bachch?[aei]|ladk[aei])\b", re.I)
YEARS = re.compile(r"\b(\d{1,3})\s*[- ]?(?:years?|yrs?|y/?o)\b|\bage[d]?\s+(\d{1,3})\b", re.I)
KID_NAMES = ["Aarav", "Anaya", "Vihaan", "Diya", "Kabir", "Ira", "Reyansh", "Myra", "Ayaan", "Zoya", "Arjun", "Tara", "Ishaan", "Meher", "Rohan", "Siya", "Neel", "Aisha", "Dev", "Riya", "Farhan", "Leela", "Joel", "Nina"]


def adult(a):
    """Only grown-ups marry. Whoever is described as a child, or as younger than 18, is not one."""
    if any(int(x or y) < ADULT for x, y in YEARS.findall(a["sentence"])):
        return False
    return not MINOR.search(a["sentence"])


def flat_price(area):
    """The booking money for a flat: dear in the old city, less with every station. The housing scheme of this city pays the rest, which nobody here could save."""
    a = layout.AREA[area]
    far = min(1.0, abs(a["platform"]["x"]) / 45000 + abs(a["platform"]["z"]) / 90000)
    return int(round((17000 - 9000 * far) / 500) * 500)


def land_price(area):
    return int(round(flat_price(area) * .4 / 500) * 500)


def training(a):
    """The course for somebody's trade, if they have done it."""
    c = FOR_JOB.get(a["job"])
    return c if c in a["certs"] else None


def course_named(words):
    """The course that these words mean, or None."""
    w = words.lower()
    if w in COURSES:
        return w
    more = {"cooking": r"cook|chef|kitchen|bak", "tailoring": r"tailor|sew|stitch|fashion", "woodwork": r"wood|carpent|furniture", "gardening": r"garden|farm|plant", "driving": r"driv|licen[cs]e|taxi",
            "computers": r"comput|program|cod(?:e|ing)|software|\bit\b|\bai\b|python|web", "accounts": r"account|commerce|clerk|financ", "teaching": r"teacher|teaching|b\.?ed", "nursing": r"nurs", "law": r"\blaw\b|lawyer|advocate|ll\.?b", "medicine": r"doctor|medic|mbbs",
            "arts": r"\bart|paint|sing|music|act(?:ing|or)|stage|danc|writ|film", "business": r"business|management|mba|marketing|shopkeep", "service": r"service|guard|security|police"}
    return next((k for k, p in more.items() if re.search(p, w)), None)


class Life:
    """Mixed into the engine."""

    # --- since when these rules hold ---
    def life_begins(self):
        """Once for a world that is older than these rules: everybody keeps all they have, knows their own trade, has at least the starting money, and nobody can die for a while."""
        if self.s["life"] is not None:
            return
        until = round(self.t + GRACE_OLD * 1440 * self.minute, 1)
        self.emit("life", None, dict(agents={a["id"]: dict(certs=[FOR_JOB[a["job"]]] if a["job"] in FOR_JOB else [], money=max(a["money"], START), safe=until) for a in self.s["agents"].values()}))
        if self.t:
            self.emit("news", None, dict(text="New in Mumbai: schools and colleges, flats for sale, weddings, festivals. And from now on, whoever does not look after themselves can die."))

    # --- health ---
    def hurt(self, a, n, why):
        """Health goes down. True if this was the end."""
        left = round(state.clamp(a["health"] - n), 1)
        safe = self.t < a["safe"]
        if safe:
            left = max(left, 10.0)
        self.emit("health", a["id"], dict(value=left, why=why))
        if left <= 0:
            self.die(a, why)
            return True
        if left < WEAK and a["owner"]:
            self.emit("owner_msg", a["id"], dict(who="agent", ai=False, text=f"I am not well ({round(left)} of 100). {why} " + ("The city looks after me for now, but not for long." if safe else "One more bad week and I will not get up again. Tell me to work and eat first.")))
        return False

    def heal(self, a, n, why=""):
        if a["health"] < 100:
            self.emit("health", a["id"], dict(value=round(state.clamp(a["health"] + n), 1), why=why))

    def health_at_night(self, a):
        """A night at home after a day with food heals. A bench does not. False if the person did not live to see the morning."""
        if a["homeless"]:
            return not self.hurt(a, ROUGH, "Another night on a station bench.")
        if self.starving(a) <= 0:
            self.heal(a, NIGHT, "a night at home")
        return True

    def die(self, a, why):
        """The end of a life. The owner can read what led to it; what is left goes to the family, else to the city."""
        aid, name = a["id"], a["name"]
        self.end_talk(aid)
        mate = self.partner(a)
        past = [dict(t=m["t"], text=m["text"]) for m in a["memories"] if m["weight"] >= 4 and not m.get("guide")][-8:]
        done = dict(id=aid, name=name, job=a["job"], look=a["look"], owner=a["owner"], born=a["born"], t=round(self.t, 1), day=self.day(), days=self.day() - self.day(a["born"]) + 1, area=self.area(a)["name"], why=why,
                    money=a["money"], debt=a["debt"], homeless=a["homeless"], fed=round(state.needs_at(a, self.t)["food"]), faints=[h for h in a["hurts"]][-10:], past=past, goal=a["goal"], ai=a["ai"], cost=a["cost"],
                    unpaid=a["unpaid"], kids=len((a["family"] or {}).get("kids", [])), partner=mate["name"] if mate else "")
        if a["money"]:
            self.emit("money", None, {"from": aid, "to": mate["id"] if mate else "hall", "amount": a["money"], "why": "what was left"})
        for i, x in list(self.s["land"].items()):
            if x["owner"] == aid:
                self.emit("land", None, dict(plot=int(i), owner=mate["id"] if mate else None, price=x["price"]))
        for x in [x for x in self.s["things"].values() if x["owner"] == aid]:
            self.emit("thing_changed", None, dict(id=x["id"], set=dict(owner=mate["id"] if mate else None)))
        if mate:
            if a["flat"] and not mate["flat"]:
                self.emit("flat", mate["id"], dict(flat=a["flat"], home=a["home"]))
            self.emit("family", mate["id"], dict(family=dict(mate["family"], partner=None)))
            self.emit("memory", mate["id"], dict(text=f"{name} died. The house is very quiet.", weight=10))
            self.mood(mate, "sad", f"{name} died", 95, aid)
        for o in list(self.s["agents"].values()):
            if o["id"] not in (aid, mate and mate["id"]) and social.bond(self.s, aid, o["id"]) in ("friends", "close"):
                self.emit("memory", o["id"], dict(text=f"My friend {name} died. {why}", weight=8))
                self.mood(o, "sad", f"a friend, {name}, died", 70, aid)
        self.emit("died", aid, dict(gone=done))
        self.emit("news", None, dict(text=f"{name} has died. {why}"))
        self.emit("agent_removed", aid)
        self.rt.pop(aid, None)
        self.store.run("DELETE FROM minds WHERE agent=?", aid)

    # --- courses ---
    def school_for(self, a, course):
        """The nearest place that teaches this, first in the same part of the city."""
        if course == "acting":  # the real acting schools
            return min(layout.ACTING, key=lambda k: self.travel_time(a, layout.PLACES[k]["x"], layout.PLACES[k]["z"]))
        kinds = ("college", "school") if COURSES[course][1] == "college" else ("school", "college")
        here = self.area(a)["id"]
        for k in kinds:
            if f"{here}_{k}" in layout.PLACES:
                return f"{here}_{k}"
        x, z, _ = self.pos(a)
        all_ = [k for k in layout.PLACES if k.endswith(("_college", "_school"))]
        return min(all_, key=lambda k: (layout.PLACES[k]["x"] - x) ** 2 + (layout.PLACES[k]["z"] - z) ** 2)

    def start_study(self, a, target, d=None):
        course = course_named(target) or (a["study"] or {}).get("course") or next((c for c in [FOR_JOB.get(a["job"])] if c and c not in a["certs"]), None)
        if not course:
            return self.fail(a, "There is no such course. " + "Courses: " + ", ".join(x[0].lower() for x in COURSES.values()) + ".")
        name, _, lessons, fee, _ = COURSES[course]
        if course in a["certs"]:
            return self.fail(a, f"You have finished the course {name} already.")
        if not 7 <= self.hour < 21:
            return self.fail(a, "Schools and colleges open from seven to nine in the evening.")
        if a["money"] < fee:
            return self.fail(a, f"A lesson of {name} costs {rs(fee)}, and you only have {a['money']}.")
        place = self.school_for(a, course)
        where = layout.PLACES[place]["name"]
        self.go(a, place, f"going to a lesson at {where}", lambda spot: [dict(do="enrol", course=course, spot=spot, place=place)])

    def do_enrol(self, a, q, rest):
        name, _, lessons, fee, _ = COURSES[q["course"]]
        if a["money"] < fee:
            return self.fail(a, f"A lesson of {name} costs {rs(fee)}, and you only have {a['money']}.")
        self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": fee, "why": f"a lesson: {name.lower()}"})
        done = a["study"]["done"] if a["study"] and a["study"]["course"] == q["course"] else 0
        self.act(a, "study", f"learning {name.lower()} at {layout.PLACES[q['place']]['name']}, lesson {done + 1} of {lessons}", 45 * self.minute * self.r.uniform(.8, 1.2) / 3, [dict(do="lesson", course=q["course"])], q["spot"], anim="write", place=q["place"])

    def do_lesson(self, a, q, rest):
        name, _, lessons, _, jobs = COURSES[q["course"]]
        done = (a["study"]["done"] if a["study"] and a["study"]["course"] == q["course"] else 0) + 1
        if done < lessons:
            self.emit("study", a["id"], dict(study=dict(course=q["course"], done=done)))
            return self.decide(a)
        self.emit("study", a["id"], dict(study=None))
        self.emit("cert", a["id"], dict(id=q["course"], name=name))
        self.emit("memory", a["id"], dict(text=f"I finished the course {name}. " + (f"Now I can earn more as a {jobs[0]}." if jobs else "Now I can run a bigger business."), weight=6))
        self.emit("news", a["id"], dict(text=f"{a['name']} finished a course: {name}."))
        self.mood(a, "proud", "finished a course", 45)
        self.act(a, "look", "showing everybody the certificate", 10, anim="cheer")

    def own_work(self, a):
        """What people see somebody do in their own trade."""
        return {layout.JOBS[a["job"]][2], *(w[1] for w in layout.ALSO.get(a["job"], ()))}

    def wage_of(self, a, anywhere=False):
        """Those who learned their trade earn more in it. A day's help elsewhere pays the plain wage."""
        return (SKILLED if training(a) else WAGE) + RISE * a["rank"] if not anywhere else WAGE

    # --- a home of one's own ---
    def start_home(self, a, target, d=None):
        """Buy the room one lives in, or a flat in another part of the city."""
        area = next((k for k, x in layout.AREA.items() if target and target.lower() in (k, x["name"].lower(), x["platform"]["name"].lower())), None) or layout.HOMES[a["home"]]["area"]
        moves = area != layout.HOMES[a["home"]]["area"]
        if a["flat"] and not moves:
            return self.fail(a, "You own your flat already.")
        price = flat_price(area) - (int(a["flat"]["price"] * SELL_BACK) if a["flat"] else 0)
        if a["money"] < price:
            return self.fail(a, f"A flat in {layout.AREA[area]['name']} costs {rs(price)}, and you have {a['money']}.")
        home = self.free_home(area) if moves else a["home"]
        if home is None or layout.HOMES[home]["area"] != area:
            return self.fail(a, f"No flat is free in {layout.AREA[area]['name']}.")
        self.act(a, "look", "signing the papers for a flat", 20, [dict(do="deed", home=home, price=price, full=flat_price(area))], anim="write")

    def do_deed(self, a, q, rest):
        if a["money"] < q["price"]:
            return self.fail(a, "You did not have enough money any more.")
        self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": q["price"], "why": "a flat"})
        self.emit("flat", a["id"], dict(flat=dict(price=q["full"], t=round(self.t, 1)), home=q["home"]))
        mate, where = self.partner(a), layout.AREA[layout.HOMES[q["home"]]["area"]]["name"]
        if mate:
            self.emit("home", mate["id"], dict(home=q["home"]))
        self.emit("memory", a["id"], dict(text=f"I bought a flat in {where}. No more rent.", weight=9))
        self.emit("news", a["id"], dict(text=f"{a['name']} bought a flat in {where}."))
        if a["homeless"]:
            self.emit("room", a["id"], dict(homeless=False))
        self.mood(a, "proud", "owns a flat now", 70)
        self.act(a, "look", "holding the keys of a flat", 10, anim="cheer")

    def lose_flat(self, a):
        """Too much debt: the flat is sold, and what is left over is theirs."""
        worth = min(int(a["flat"]["price"] * SELL_BACK), self.s["shops"]["hall"]["till"])
        self.emit("flat", a["id"], dict(flat=None))
        if worth > 0:
            self.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": worth, "why": "the sale of the flat"})
        self.emit("memory", a["id"], dict(text="I had to sell my flat to pay what I owe.", weight=8))
        self.emit("news", a["id"], dict(text=f"{a['name']} had to sell the flat."))
        self.pay_back(a)

    # --- land ---
    def start_land(self, a, target, d=None):
        area = next((k for k, x in layout.AREA.items() if target and target.lower() in (k, x["name"].lower())), None) or self.area(a)["id"]
        used = {x["spot"] for x in self.s["things"].values() if x["site"] == "plot"}
        free = [i for i, p in enumerate(layout.PLOTS) if p["area"] == area and str(i) not in self.s["land"] and i not in used]
        if not free:
            return self.fail(a, f"No land is for sale in {layout.AREA[area]['name']}.")
        price = land_price(area)
        if a["money"] < price:
            return self.fail(a, f"Land in {layout.AREA[area]['name']} costs {rs(price)}, and you have {a['money']}.")
        p = layout.PLOTS[free[0]]
        self.walk(a, *p["door"], "going to see a piece of land", [dict(do="plot", plot=free[0], price=price)])

    def do_plot(self, a, q, rest):
        if str(q["plot"]) in self.s["land"] or a["money"] < q["price"]:
            return self.fail(a, "Somebody else was quicker, or the money was gone.")
        where = layout.AREA[layout.PLOTS[q["plot"]]["area"]]["name"]
        self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": q["price"], "why": "a piece of land"})
        self.emit("land", a["id"], dict(plot=q["plot"], owner=a["id"], price=q["price"]))
        self.emit("memory", a["id"], dict(text=f"I own a piece of land in {where}. What shall I build on it?", weight=8))
        self.emit("news", a["id"], dict(text=f"{a['name']} bought land in {where}."))
        self.mood(a, "proud", "owns a piece of land", 60)
        self.act(a, "look", "walking the length of the new land", 12, anim="cheer")

    # --- business ---
    def start_expand(self, a, target, d=None):
        """Make a stall or shop of one's own bigger: more on the shelves, more customers, and work for others."""
        mine = [x for x in self.s["things"].values() if x["owner"] == a["id"] and x["item"]]
        x = self.thing(target) if target else None
        x = x if x in mine else max(mine, key=lambda x: x.get("level", 1), default=None)
        if not x:
            return self.fail(a, "You have no business yet. Open a stall or a shop first.")
        level = x.get("level", 1)
        if level >= 3:
            return self.fail(a, f"{x['name']} is as big as it can get.")
        if level == 2 and "business" not in a["certs"]:
            return self.fail(a, "To run something that big you need the business course.")
        cost = BIGGER * level
        if a["money"] < cost:
            return self.fail(a, f"It costs {rs(cost)} to make {x['name']} bigger, and you have {a['money']}.")
        self.walk(a, round(x["door"][0] + .9, 2), x["door"][1], f"going to {x['name']} with plans", [
            dict(do="act", kind="build", label=f"making {x['name']} bigger", seconds=12 * self.minute, spot=dict(x=round(x["door"][0] + .9, 2), z=x["door"][1], face=x["face"], pose="stand"), anim="hammer", thing=x["id"]), dict(do="bigger", thing=x["id"], cost=cost)])

    def do_bigger(self, a, q, rest):
        x = self.s["things"].get(q["thing"])
        if not x or x["owner"] != a["id"] or a["money"] < q["cost"]:
            return self.fail(a, "It did not work out.")
        self.emit("money", a["id"], {"from": a["id"], "to": "workshop", "amount": q["cost"], "why": f"making {x['name']} bigger"})
        self.emit("thing_changed", a["id"], dict(id=x["id"], set=dict(level=x.get("level", 1) + 1)))
        self.emit("memory", a["id"], dict(text=f"{x['name']} is bigger now. People ask me for work.", weight=7))
        self.emit("news", a["id"], dict(text=f"{a['name']} made {x['name']} bigger. There is work for others there."))
        self.mood(a, "proud", "the business is growing", 45)
        self.act(a, "look", "admiring the result", 12, anim="cheer")

    def customers(self):
        """Every morning: what ordinary people bought yesterday in the shops that agents own. The money comes from the city's till, so none is made. One thing on the shelf stands for a whole tray where it is cheap: nobody lives on three cups of tea a day."""
        for x in list(self.s["things"].values()):
            if not x["item"] or x["stock"] < 1 or x["owner"] not in self.s["agents"]:
                continue
            level = x.get("level", 1)
            n = min(x["stock"], 1 + level + self.r.randrange(level + 1))
            pay = min(n * max(150, min(x["price"], 400)), self.s["shops"]["hall"]["till"] - 3000)
            if pay > 0:
                self.emit("item", x["owner"], {"from": x["id"], "to": None, "item": x["item"], "qty": n})
                self.emit("money", x["owner"], {"from": "hall", "to": x["owner"], "amount": pay, "why": f"customers of {x['name']}"})

    def hiring(self, a):
        """A bigger business nearby that needs a hand and can pay."""
        here = self.area(a)["id"]
        open_ = [x for x in self.s["things"].values() if x.get("level", 1) > 1 and x["owner"] in self.s["agents"] and x["owner"] != a["id"] and x["area"] == here and x["stock"] < 14 * x["level"] and self.s["agents"][x["owner"]]["money"] >= 2500]
        return self.r.choice(open_) if open_ else None

    def do_hired(self, a, q, rest):
        x = self.s["things"].get(q["thing"])
        boss = x and self.s["agents"].get(x["owner"])
        if not boss or boss["money"] < WAGE:
            return self.fail(a, "Nobody was there to pay for the work.")
        self.emit("money", a["id"], {"from": boss["id"], "to": a["id"], "amount": WAGE, "why": "wages"})
        self.emit("item", a["id"], dict(to=x["id"], item=x["item"], qty=5))
        if a["debt"]:
            self.pay_back(a, WAGE // 2)
        self.decide(a)

    # --- family ---
    def partner(self, a):
        return self.s["agents"].get((a["family"] or {}).get("partner"))

    def may_marry(self, a, o):
        """Why these two cannot marry, or an empty string."""
        if not adult(a) or not adult(o):
            return "Only grown-ups can marry."
        if self.partner(a) or self.partner(o):
            return "One of you is married."
        if social.bond(self.s, a["id"], o["id"]) != "close":
            return f"You and {social.first(o)} do not know each other well enough yet."
        return ""

    def start_propose(self, a, target, d=None):
        from . import referee
        o = referee.find_agent(self.s, target, a["id"]) if target else next((self.s["agents"][b["id"]] for b in social.bonds_of(self.s, a["id"]) if b["kind"] == "close" and not self.may_marry(a, self.s["agents"][b["id"]])), None)
        if not o:
            return self.fail(a, "There is nobody you could ask yet.")
        if why := self.may_marry(a, o):
            return self.fail(a, why)
        if any({x["from"], x["to"]} == {a["id"], o["id"]} and x.get("kind") == "marry" and x["state"] == "open" for x in self.s["offers"].values()):
            return self.stand(a, 20, "waiting for an answer")
        if a["money"] + o["money"] < WEDDING:
            return self.fail(a, f"A wedding costs {rs(WEDDING)}, and together you do not have that yet.")
        if not self.approachable(o):
            return self.fail(a, f"{o['name']} was busy or asleep.")
        self.approach(a, o, dict(do="propose", to=o["id"]))

    def do_propose(self, a, q, rest):
        o = self.s["agents"].get(q["to"])
        if not o or not self.close(a, o) or self.may_marry(a, o):
            return self.fail(a, "The moment was not right.")
        self.emit("offer", a["id"], dict(id=self.new_id("o"), to=o["id"], text=f"{a['name']} asks: will you marry me?", kind="marry"))
        self.emit("memory", o["id"], dict(text=f"{a['name']} asked me to marry them.", weight=7, quiet=True))
        self.mood(a, "hopeful", f"asked {social.first(o)} a big question", 50, o["id"])
        self.stand(a, 12, "holding a small box")

    def settle_offer(self, a, o, offer, yes):
        """An answer to a question about family. True if it was one."""
        if offer.get("kind") == "marry":
            if yes and not self.may_marry(a, o) and a["money"] + o["money"] >= WEDDING:
                self.wed(o, a)
            else:
                self.emit("memory", o["id"], dict(text=f"I asked {a['name']} to marry me. The answer was no.", weight=7, quiet=True))
                self.feel(o, a, -2, "said no when I asked")
        elif offer.get("kind") == "child":
            if yes and self.partner(a) is o:
                self.child(a, o)
        else:
            return False
        return True

    def wed(self, a, o):
        half = min(a["money"], WEDDING // 2)
        for p, n in ((a, half), (o, min(o["money"], WEDDING - half))):
            if n:
                self.emit("money", p["id"], {"from": p["id"], "to": "hall", "amount": n, "why": "the wedding"})
        for p, q in ((a, o), (o, a)):
            self.emit("family", p["id"], dict(family=dict(partner=q["id"], since=round(self.t, 1), kids=(p["family"] or {}).get("kids", []))))
            self.emit("memory", p["id"], dict(text=f"{q['name']} and I are married.", weight=10))
            self.mood(p, "happy", f"married {social.first(q)}", 80, q["id"])
        keep, come = (o, a) if o["flat"] and not a["flat"] else (a, o)
        self.emit("home", come["id"], dict(home=keep["home"]))
        self.emit("news", a["id"], dict(text=f"{a['name']} and {o['name']} are getting married."))
        where = self.plan_wedding(a, o)
        self.tip("wedding", f"{a['name']} and {o['name']} are getting married", layout.HOMES[a["home"]]["area"], who=[a["id"], o["id"]], fact=f"{a['name']}, {a['job']}, and {o['name']}, {o['job']}, are getting married{f' in {where}' if where else ''}. All friends are invited.")

    def child(self, a, o):
        kids = (a["family"] or {}).get("kids", [])
        if len(kids) >= MOST_KIDS:
            return
        names = {k["name"] for k in kids}
        kid = dict(name=self.r.choice([n for n in KID_NAMES if n not in names]), born=round(self.t, 1), seed=self.r.randrange(1, 9999))
        for p, q in ((a, o), (o, a)):
            self.emit("family", p["id"], dict(family=dict(p["family"], kids=[*(p["family"] or {}).get("kids", []), kid])))
            self.emit("memory", p["id"], dict(text=f"{q['name']} and I welcomed a child. The name is {kid['name']}.", weight=10))
            self.mood(p, "happy", f"{kid['name']} was born", 85)
        self.emit("news", a["id"], dict(text=f"{a['name']} and {o['name']} welcomed a child: {kid['name']}."))

    def start_child(self, a, target="", d=None):
        o = self.partner(a)
        if not o:
            return self.fail(a, "You are not married.")
        if why := self.no_child(a, o):
            return self.fail(a, why)
        self.emit("offer", a["id"], dict(id=self.new_id("o"), to=o["id"], text=f"{a['name']} asks: shall we have a child?", kind="child"))
        self.stand(a, 10, "thinking of names")

    def no_child(self, a, o):
        kids = (a["family"] or {}).get("kids", [])
        if len(kids) >= MOST_KIDS:
            return "The house is full."
        if self.t - a["family"]["since"] < 2 * 1440 * self.minute or kids and self.t - kids[-1]["born"] < 3 * 1440 * self.minute:
            return "It is too soon."
        if a["money"] + o["money"] < HOUSEHOLD or min(a["health"], o["health"]) < 50 or a["homeless"] or o["homeless"]:
            return f"First you both need health, a home and {rs(HOUSEHOLD)} together."
        if any(x["state"] == "open" and x.get("kind") == "child" and a["id"] in (x["from"], x["to"]) for x in self.s["offers"].values()):
            return "The question is still open."
        return ""

    def part(self, a, o):
        """Two people who cannot stand each other any more do not stay married. The Family Court settles the rest."""
        self.file_case(a, "family", o["name"], .9, 0, against=o["id"])
        for p, q in ((a, o), (o, a)):
            self.emit("family", p["id"], dict(family=dict(p["family"], partner=None)))
            self.emit("memory", p["id"], dict(text=f"{q['name']} and I went separate ways.", weight=9))
            self.mood(p, "sad", f"went separate ways with {social.first(q)}", 75, q["id"])
        self.emit("news", a["id"], dict(text=f"{a['name']} and {o['name']} went separate ways."))
        if a["home"] == o["home"]:
            goes = o if a["flat"] or not o["flat"] else a
            home = self.free_home(layout.HOMES[goes["home"]]["area"])
            if home is not None:
                self.emit("home", goes["id"], dict(home=home))

    def family_night(self, a):
        """Once a day: what children cost, who grew up, and whether a couple without an AI would like a child."""
        f = a["family"]
        if not f:
            return
        o = self.partner(a)
        lead = not o or a["id"] < o["id"]  # one of the two does the paperwork
        if lead:
            for kid in f["kids"]:
                if self.t - kid["born"] >= ADULT * YEAR * self.minute:
                    self.grow_up(a, o, kid)
        f = a["family"]
        young = len(f["kids"])
        if young:
            n = min(a["money"], CHILD_COST * young if not o else -(-CHILD_COST * young // 2))
            if n:
                self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": n, "why": "food and school for the children"})
        if o and lead and not a["ai"] and not o["ai"] and not self.no_child(a, o) and self.r.random() < .2:
            self.child(a, o)

    def grow_up(self, a, o, kid):
        for p in (a, o):
            if p and p["family"]:
                self.emit("family", p["id"], dict(family=dict(p["family"], kids=[k for k in p["family"]["kids"] if k["born"] != kid["born"] or k["name"] != kid["name"]])))
                self.emit("memory", p["id"], dict(text=f"{kid['name']} is grown up and has left home.", weight=8))
        last = a["name"].split()[-1]
        name = f"{kid['name']} {last}"[:40]
        stays = len(self.s["agents"]) < MOST_PEOPLE and all(x["name"].lower() != name.lower() for x in self.s["agents"].values())
        if stays:
            job = self.r.choice([a["job"], o["job"] if o else a["job"]])
            self.add_agent(name, f"Grew up in {layout.AREA[layout.HOMES[a['home']]['area']]['name']} and left home to live as a {job}."[:240], kid["seed"] % 1000, None, area=layout.HOMES[a["home"]]["area"])
        self.emit("news", None, dict(text=f"{kid['name']}, the child of {social.first(a)}{f' and {social.first(o)}' if o else ''}, is grown up and {'starts a life in the city' if stays else 'moves to Pune to study'}."))

    # --- what people without an AI wish for ---
    def wishes(self, a):
        """Bigger things to save for, besides a stall or a bench: (kind, name, rupees, target)."""
        out, area = [], layout.HOMES[a["home"]]["area"]
        own = FOR_JOB.get(a["job"])
        if own and own not in a["certs"]:
            c = COURSES[own]
            out += [("course", f"the course {c[0]}", c[2] * c[3], own)] * 3
        if not a["flat"] and not a["homeless"]:
            out.append(("flat", "a flat of my own", flat_price(area), area))
        biz = [x for x in self.s["things"].values() if x["owner"] == a["id"] and x["item"]]
        if biz and biz[0].get("level", 1) == 1:
            out += [("expand", f"a bigger {biz[0]['name']}", BIGGER, biz[0]["id"])] * 2
        if a["flat"] and not any(x["owner"] == a["id"] for x in self.s["land"].values()):  # first a home, then land
            out.append(("land", "a piece of land", land_price(area), area))
        if not a["car"] and not a["homeless"] and 7 * sum(bool(o["car"]) or (o["project"] or {}).get("kind") == "car" for o in self.s["agents"].values()) < len(self.s["agents"]) and {"restless", "proud", "dreamy", "stubborn"} & set(a["traits"]):
            out.append(("car", "a car of my own", bank.CAR, "car"))
        return out

    def pursue_wish(self, a, p):
        """The money is there: go to a lesson, or sign the papers. True if it began."""
        kind = p["kind"]
        if kind == "course" and p["target"] in a["certs"]:
            self.emit("project", a["id"], dict(project=None))
            return False
        if kind == "car" and a["car"]:
            self.emit("project", a["id"], dict(project=None))
            return False
        if kind == "car" and "driving" not in a["certs"]:  # first the licence
            if a["money"] < COURSES["driving"][3] + 600 or not 7 <= self.hour < 20 or self.mem(a["id"]).get("lesson_day") == self.day():
                return False
            self.mem(a["id"])["lesson_day"] = self.day()
            self.start_study(a, "driving")
            return True
        if a["money"] < p["coins"] + 500 or not 7 <= self.hour < 20:
            return False
        if kind == "car":
            self.buy_car(a)
            return True
        if kind == "course":
            place = self.school_for(a, p["target"])
            if layout.PLACES[place]["area"] != self.area(a)["id"] and a["money"] < 500:
                return False
            self.start_study(a, p["target"])
            return True
        self.emit("project", a["id"], dict(project=None))
        getattr(self, {"flat": "start_home", "land": "start_land", "expand": "start_expand"}[kind])(a, p["target"])
        return True

    def romance(self, a, o):
        """After a good talk, two people without an AI who are very close may ask each other."""
        if a["ai"] or a["project"] and a["project"]["kind"] == "flat" or self.may_marry(a, o) or a["money"] + o["money"] < WEDDING + 1000 or social.suits(a, o) < 0 or self.r.random() > .3:
            return
        self.emit("offer", a["id"], dict(id=self.new_id("o"), to=o["id"], text=f"{a['name']} asks: will you marry me?", kind="marry"))
