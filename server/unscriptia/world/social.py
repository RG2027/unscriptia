"""Slow life: friendships, rivalries, promises to meet, projects over days, jobs and diaries.

Everything follows from what really happened to a person. Nothing here is a written story: a rivalry
needs broken promises, lost wages or two people who simply do not suit each other.
"""
import hashlib
import math

from ..mind import prompts, routines
from ..mind.schemas import Night
from . import characters, kit, layout, life, prices, referee, state
from .feelings import level
from .prices import rs

FRIENDS, CLOSE, RIVALS = 4, 8, -4
ORDERS = 8000  # what the city puts into an empty till every morning: some twenty shifts
LATE = 22  # town minutes someone waits before giving up
SLOTS = [(8.5, "at half past eight"), (13.0, "at one"), (17.9, "at sunset"), (20.0, "at eight tonight")]
SUITS = {"warm": {"gentle", "honest", "dreamy", "wary"}, "witty": {"curious", "warm", "blunt", "restless"}, "patient": {"stubborn", "restless", "dreamy"},
         "honest": {"blunt", "patient", "curious"}, "curious": {"dreamy", "curious"}, "gentle": {"wary", "patient"}, "proud": {"honest"}, "stubborn": {"gentle"}}
CLASH = {"proud": {"proud", "blunt", "witty"}, "stubborn": {"stubborn", "restless", "blunt"}, "wary": {"witty", "restless"}, "blunt": {"dreamy", "gentle"}}
GOOD = {"curious": "asks good questions", "stubborn": "never gives up on anything", "warm": "is kind to everyone", "wary": "thinks before speaking", "witty": "makes me laugh", "patient": "really listens",
        "restless": "always has a plan", "honest": "says what is true", "proud": "takes pride in good work", "gentle": "is easy to be with", "blunt": "says it straight", "dreamy": "sees things nobody else sees"}
ILL = {"curious": "asks too many questions", "stubborn": "never admits a mistake", "warm": "is too sweet to be true", "wary": "does not trust me", "witty": "makes jokes about me", "patient": "talks far too slowly",
       "restless": "never lets me finish", "honest": "has an opinion on everything I do", "proud": "looks down on me", "gentle": "agrees with whoever spoke last", "blunt": "is rude", "dreamy": "never listens"}
# What someone may save up for: kind, name, what it sells, line on the sign.
WISHES = {
    "chaiwala": [("stall", "The Second Glass", "chai", "Sit. Drink. Stay."), ("table", "The Long Chai Table", "", "")],
    "cook": [("stall", "Paper & Butter Dosa", "dosa", "Crisp or nothing"), ("table", "The Neighbours' Table", "", "")],
    "street cook": [("stall", "Extra Chutney", "samosa", "Green, red, or both"), ("bench", "The Eating Bench", "", "")],
    "bhel seller": [("stall", "Slow Melt Kulfi", "kulfi", "Worth the queue"), ("bench", "Tired Feet Bench", "", "")],
    "fruit seller": [("stall", "The Juice Corner", "juice", "Squeezed while you wait"), ("tree", "The Mango Promise", "", "")],
    "carpenter": [("bench", "The Good Teak Bench", "", ""), ("stall", "Spare Parts & Tea", "chai", "Things that still work"), ("pavilion", "The Shade", "", "")],
    "hotel keeper": [("stage", "The Lobby Stage", "", "Songs after eight"), ("lamp", "The Landing Lamp", "", "")],
    "bookseller": [("newsstand", "The Lane Letter", "newspaper", "All of it true, most of it kind"), ("school", "The Open Page School", "", "Everyone welcome")],
    "clerk": [("noticeboard", "Notices, In Order", "", "Please write clearly"), ("newsstand", "The Third Copy", "newspaper", "Stamped and approved")],
    "gardener": [("garden", "The Quiet Beds", "fruit", "Please walk softly"), ("tree", "Tomorrow's Shade", "", ""), ("flowers", "The Yellow Corner", "", "")],
    "fisher": [("statue", "The One That Looked Back", "", "It was bigger"), ("bench", "The Waiting Bench", "", "")],
    "sweeper": [("flowers", "The Clean Corner", "", ""), ("lamp", "The Early Lamp", "", "")],
    "porter": [("pavilion", "The Waiting Room", "", "Put your bags down"), ("bench", "The Bag Bench", "", "")],
    "projectionist": [("stage", "The Open Reel", "", "Films under the sky"), ("sign", "Now Showing: The Sea", "", "")],
    "boatman": [("sign", "Mind The Wet Step", "", ""), ("bench", "The Last Boat Bench", "", "")],
    "dabbawala": [("stall", "Lunch, On Time", "samosa", "Never late since we began"), ("pavilion", "The Lunch Hour", "", "Shade for tired feet")],
    "street painter": [("gallery", "The Wall Indoors", "print", "Please do lean on it"), ("sign", "Wet Paint, Always", "", "")],
    "film extra": [("stage", "The Second Hero", "", "Tonight, a speaking part"), ("statue", "Man Who Walked Past", "", "Third from the left")],
    "teacher": [("school", "The Big Tree School", "", "Bring a question"), ("bench", "The Back Bench", "", "")],
    "doctor": [("pavilion", "The Free Clinic", "", "Sit down, breathe in"), ("garden", "The Healing Beds", "", "Smell before you ask")],
    "nurse": [("bench", "The Get Well Bench", "", ""), ("flowers", "Flowers For Ward Four", "", "")],
    "student": [("table", "The Study Table", "", ""), ("lamp", "The Exam Lamp", "", "")],
    "programmer": [("sign", "Hello, Mumbai", "", ""), ("club", "The Midnight Club", "", "We fix things after dark")],
    "writer": [("newsstand", "The Evening Tide", "newspaper", "Small news, well told"), ("bench", "The Second Draft", "", "")],
    "actor": [("stage", "The Second Take", "", "Everybody may try a scene here"), ("noticeboard", "Auditions This Week", "", "Come early, know your lines")],
    "director": [("statue", "The Empty Chair", "", "For whoever says: once more, please"), ("stage", "The Short Film Corner", "", "Ten minutes, and then we talk")],
    "singer": [("stage", "The Small Stage", "", "One song, every sunset"), ("club", "The Humming Club", "", "Words not needed")],
    "tailor": [("shop", "Straight Seams", "", "Ready by Thursday, truly"), ("sign", "Hems While You Wait", "", "")],
    "traffic police": [("sign", "Please, Not So Loud", "", ""), ("lamp", "The Crossing Lamp", "", "")],
    "watchman": [("lamp", "The Two O'Clock Lamp", "", ""), ("bench", "The Night Chair", "", "")],
    "lawyer": [("noticeboard", "Your Rights, On One Page", "", "Free to read"), ("bench", "The Long Bench", "", "")],
    "judge": [("bench", "The Quiet Bench", "", ""), ("tree", "The Witness", "", "")],
    "reporter": [("noticeboard", "What Nobody Printed", "", "True, and too small for the paper"), ("lamp", "The Late Edition", "", "")],
    "editor": [("bench", "The Second Reading", "", ""), ("noticeboard", "Corrections", "", "We were wrong, and here it says so")],
    "paper seller": [("newsstand", "The First Bundle", "newspaper", "Warm from the van"), ("lamp", "The Five O'Clock Lamp", "", "")],
    "taxi driver": [("stall", "Meter Down Snacks", "samosa", "No tip needed"), ("sign", "Left At The Sea", "", "")],
}
WHY_JOB = {"chaiwala": "is pouring chai", "boatman": "is taking people out on the water", "dabbawala": "is carrying lunch boxes", "street painter": "is painting walls", "film extra": "is walking past heroes in films",
           "cook": "is cooking at a café", "street cook": "is frying vada pav", "bhel seller": "is selling snacks on the beach", "fruit seller": "is selling at the market",
           "carpenter": "is working with wood", "hotel keeper": "is working at a hotel", "bookseller": "is selling old books", "clerk": "is working at the Ward Office", "gardener": "is looking after a park",
           "fisher": "is fishing for a living", "sweeper": "is sweeping Station Road", "porter": "is carrying bags at a station", "projectionist": "is showing films", "taxi driver": "is finding passengers for the taxis",
           "teacher": "is teaching children under a tree", "doctor": "is seeing patients at a free clinic", "nurse": "is helping at a free clinic", "student": "is studying for a big exam", "programmer": "is fixing the city's computers",
           "writer": "is writing a book", "singer": "is singing for anyone who stops", "actor": "is acting in films", "director": "is making films", "tailor": "is sewing clothes", "traffic police": "is directing the traffic", "watchman": "is guarding a gate",
           "lawyer": "is speaking for people in court", "judge": "is a judge", "reporter": "is writing for The Lamplight", "editor": "is reading what the reporters of The Lamplight write", "paper seller": "is selling the morning paper"}

first = lambda a: a["name"].split()[0]
pair = lambda a, b: "|".join(sorted((a, b)))


def score(a, b):
    return a["opinions"].get(b["id"], {}).get("score", 0)


def bond(s, a, b):
    return s["bonds"].get(pair(a, b), {}).get("kind", "")


def bonds_of(s, aid):
    out = []
    for k, b in s["bonds"].items():
        ids = k.split("|")
        if aid in ids:
            other = ids[1 - ids.index(aid)]
            if other in s["agents"] and not s["agents"][other].get("hidden"):
                out.append(dict(id=other, name=s["agents"][other]["name"], kind=b["kind"], since=b["since"]))
    return sorted(out, key=lambda b: ("close", "friends", "rivals").index(b["kind"]))


def suits(a, b):
    """How well two people fit, from -3 to 3. It never changes, and nobody can see it."""
    n = sum((y in SUITS.get(x, ()) or x in SUITS.get(y, ())) - 1.3 * (y in CLASH.get(x, ()) or x in CLASH.get(y, ())) for x in a["traits"] for y in b["traits"])
    chance = hashlib.sha256(pair(a["id"], b["id"]).encode()).digest()[0] / 255 * 2.6 - 1.2
    return max(-3.0, min(3.0, n * .7 + chance))


class Social:
    """The part of the engine that looks further than the next hour."""

    def day(self, t=None):
        """A day ends at four in the morning, when even Mumbai sleeps."""
        minutes = self.config.start_hour * 60 + (self.t if t is None else t) / self.minute
        return int((minutes - 240) // 1440) + 1

    # --- how people feel about each other ---
    def feel(self, a, o, change, note=""):
        """Every change of heart goes through here, so bonds always follow from it."""
        self.emit("opinion", a["id"], dict(about=o["id"], change=change, note=note))
        self.check_bond(a, o)

    def check_bond(self, a, o):
        x, y, now = score(a, o), score(o, a), bond(self.s, a["id"], o["id"])
        lo, hi = min(x, y), max(x, y)
        new = now
        room = lambda kinds, n: all(sum(b["kind"] in kinds for b in bonds_of(self.s, p["id"])) < n for p in (a, o))
        if lo >= CLOSE and now != "close" and room(("close",), 2):
            new = "close"
        elif lo >= FRIENDS and not now and room(("friends", "close"), 6):  # nobody has time for more
            new = "friends"
        elif hi <= RIVALS:
            new = "rivals"
        elif now in ("friends", "close") and lo <= 1 or now == "rivals" and hi >= -1:
            new = ""
        if new == now:
            return
        for p, q in ((a, o), (o, a)):
            self.emit("bond", p["id"], {"with": q["id"], "name": q["name"], "kind": new, "was": now})
        text = {"friends": "are friends now", "close": "are the closest of friends", "rivals": "cannot stand each other any more"}.get(new) or (
            "are not friends any more" if now != "rivals" else "made peace")
        self.emit("news", a["id"], dict(text=f"{first(a)} and {first(o)} {text}."))
        for p, q in ((a, o), (o, a)):
            self.emit("memory", p["id"], dict(text=f"{q['name']} and I {text}.", weight=6))

    def after_talk(self, a, o):
        """Without an AI, feelings follow from how two people suit each other."""
        fit = suits(a, o)
        good, ill = max(.05, .25 + fit * .1) * (1 - max(0, score(a, o)) / 13), max(.04, .2 - fit * .08)
        k = self.r.random()
        for p, q in ((a, o), (o, a)):
            self.talked(p, q, -1 if good <= k < good + ill else 1)
            self.between(p, q, not good <= k < good + ill)
        if k < good:
            self.feel(a, o, 1, f"{GOOD[self.r.choice(o['traits'])]}")
        elif k < good + ill:
            self.feel(a, o, -1, f"{ILL[self.r.choice(o['traits'])]}")
        else:
            self.feel(a, o, 0)

    # --- promises to meet ---
    def date_of(self, aid):
        return next((d for d in self.s["dates"].values() if aid in (d["a"], d["b"])), None)

    def invite(self, a, o):
        """A place and time to suggest, or None."""
        if self.date_of(a["id"]) or self.date_of(o["id"]) or min(score(a, o), score(o, a)) < 2 or min(self.trust(a, o["id"]), self.trust(o, a["id"])) < 3 or self.r.random() > (.75 if min(score(a, o), score(o, a)) >= 4 else .5):
            return None
        ahead = [(((h - self.hour) % 24) * 60, words) for h, words in SLOTS]
        minutes, words = self.r.choice(sorted(x for x in ahead if x[0] > 90)[:3])
        area = self.area(a)["id"]
        place = self.nearby(a, [k for k in layout.VISIT if layout.PLACES[k]["area"] == area and not k.endswith(layout.GRAVE) and layout.meeting_place(k)], 700)
        return dict(place=place, at=self.t + minutes * self.minute, words=words)

    def promise(self, a, o, plan):
        if self.date_of(a["id"]) or self.date_of(o["id"]):
            return
        self.emit("date", None, dict(id=self.new_id("d"), a=a["id"], b=o["id"], place=plan["place"], at=round(plan["at"], 1), **(dict(called=True) if plan.get("called") else {})))
        where = layout.PLACES[plan["place"]]["name"]
        for p, q in ((a, o), (o, a)):
            self.emit("memory", p["id"], dict(text=f"I promised to meet {q['name']} at {where} {plan['words']}.", weight=2, quiet=True))
            if score(p, q) >= 4:
                self.shade(p, "excitement", 30, f"meeting {first(q)} {plan['words']}", q["id"], .5)

    def way_to(self, a, d):
        """The seconds that somebody needs to the place of a promise, with the train and the stations."""
        p = layout.PLACES[d["place"]]
        return max(self.travel_time(a, p["x"], p["z"]) * 1.15, self.trip(a, dict(place=d["place"], x=p["x"], z=p["z"])))

    def due(self, a, ahead=0):
        """The promise that this person should leave for now, or in some seconds from now."""
        d = self.date_of(a["id"])
        if not d:
            return None
        travel = self.way_to(a, d) + 45  # people are never ready the moment they should be
        if level(a["heart"], "excitement", self.t) >= 20:  # and whoever cannot wait is there early
            travel += 25 * self.minute
        return d if self.t >= d["at"] - travel - ahead else None

    def keep(self, a, d):
        o = self.s["agents"].get(d["b"] if d["a"] == a["id"] else d["a"])
        if not o:
            return self.emit("date_over", None, dict(id=d["id"], how="gone"))
        where = layout.PLACES[d["place"]]["name"]
        here, there = self.area(a), layout.AREA[layout.PLACES[d["place"]]["area"]]
        if here is not there and a["money"] < 2 * layout.RAIL.fare(here["id"], there["id"]):
            self.emit("date_over", None, dict(id=d["id"], how="no money"))
            self.emit("memory", a["id"], dict(text=f"I could not pay the train to meet {o['name']} at {where}.", weight=3))
            return False
        self.go(a, d["place"], f"going to meet {first(o)} at {where}", lambda spot: [
            dict(do="act", kind="sit" if spot["pose"] == "sit" else "wait", label=f"waiting for {first(o)} at {where}", seconds=8, spot=spot, place=d["place"]), dict(do="meet", date=d["id"])], self.beside(o, d["place"]))
        return True

    def beside(self, o, place):
        """The spots of a place closest to someone who is already there: Marine Drive is long, and friends look for each other."""
        if o["act"].get("place") != place or o["act"]["kind"] == "walk":
            return None
        x, z, _ = self.pos(o)
        return sorted(layout.VISIT[place], key=lambda p: math.dist((p["x"], p["z"]), (x, z)))[:5]

    def do_meet(self, a, q, rest):
        d = self.s["dates"].get(q["date"])
        if not d:
            return self.decide(a)
        o = self.s["agents"].get(d["b"] if d["a"] == a["id"] else d["a"])
        if not o:
            self.emit("date_over", None, dict(id=d["id"], how="gone"))
            return self.decide(a)
        where = layout.PLACES[d["place"]]["name"]
        away = math.dist(self.pos(a)[:2], self.pos(o)[:2])
        near = away < 230 and o["act"].get("place") == d["place"] or away < 14
        if near and self.approachable(o) and o["act"]["kind"] != "walk":
            self.emit("date_over", None, dict(id=d["id"], how="kept"))
            for p, r in ((a, o), (o, a)):
                self.feel(p, r, 1, f"came to {where}, as promised")
                self.trusts(p, r["id"], .8)
                self.emit("memory", p["id"], dict(text=f"{r['name']} kept a promise and met me at {where}.", weight=4))
            return self.approach(a, o, dict(do="talk", to=o["id"], words=self.r.choice(routines.MET).format(other=first(o), place=where)))
        coming = repr(d["id"]) in repr(o["queue"])  # on the way, and has said so
        if self.t > d["at"] + LATE * self.minute * (1 if not coming and not d.get("called") else 5 if coming and self.way_to(o, d) < 30 * self.minute else 3):  # whoever comes from across the city and has called may be late, and nobody leaves when the other is nearly there
            self.emit("date_over", None, dict(id=d["id"], how="missed"))
            self.feel(a, o, -2, f"did not come to {where}")
            self.emit("memory", a["id"], dict(text=f"I waited for {o['name']} at {where}. Nobody came.", weight=5))
            self.emit("memory", o["id"], dict(text=f"I forgot that {a['name']} was waiting for me at {where}.", weight=4))
            self.mem(a["id"])["last"] = f"You waited for {o['name']}, who did not come."
            self.let_down(a, o, f"waited for {first(o)} in vain", f"did not come to {where}")
            self.show(a, "sad", f"waited for {first(o)} in vain")
            return self.stand(a, 12, "giving up on waiting")
        act = a["act"]
        self.act(a, "sit" if act.get("pose") == "sit" else "wait", f"waiting for {first(o)} at {where}", 14, [q], spot=act)

    # --- saving up for something ---
    def owns(self, a):
        return sum(x["owner"] == a["id"] for x in self.s["things"].values())

    def dream_up(self, a):
        """A free person sometimes decides to make something, and then works for it for days."""
        if a.get("project") or self.r.random() > .3:
            return
        if self.r.random() < .5 and (wish := self.wishes(a)):
            def save(i, why=""):
                if a.get("project") or a["id"] not in self.s["agents"]:
                    return
                kind, name, coins, target = wish[i]
                self.emit("project", a["id"], dict(project=dict(kind=kind, name=name, item="", text="", coins=life.COURSES[target][3] if kind == "course" else coins, target=target, since=self.t)))
                self.emit("memory", a["id"], dict(text=f"I decided to save for {name}." + (f" {why}" if why else ""), weight=3))
            each = {w[1]: str(i) for i, w in enumerate(wish)}
            if len(each) < 2 or not self.think_over("save", a, "You want to save for something bigger. For what?", {i: f"{n}, {rs(wish[int(i)][2])}" for n, i in each.items()}, dict(you=self.about_them(a)),
                                                    lambda choice, why: save(int(choice) if choice else self.r.randrange(len(wish)), why)):
                save(self.r.randrange(len(wish)))
            return
        if self.owns(a) >= 2:
            return
        used = {}
        for x in self.s["things"].values():
            used[x["site"]] = used.get(x["site"], 0) + 1
        names = {x["name"] for x in self.s["things"].values()} | {p["project"]["name"] for p in self.s["agents"].values() if p.get("project")}
        options = [w for w in WISHES[a["job"]] if used.get(kit.KIT[w[0]][0], 0) < len(layout.SITES[kit.KIT[w[0]][0]]) * .55]
        if not options:
            return
        kind, name, item, text = self.r.choice(options)
        name = name if name not in names else f"{first(a)}'s {name.removeprefix('The ')}"
        if name in names:
            return
        self.emit("project", a["id"], dict(project=dict(kind=kind, name=name[:40], item=item, text=text, coins=kit.KIT[kind][1], since=self.t)))
        self.emit("memory", a["id"], dict(text=f"I decided to save {rs(kit.KIT[kind][1])} for {name}.", weight=3))

    def pursue(self, a):
        """Start building when the money is there. True if it began."""
        p = a.get("project")
        if p and p["kind"] in ("course", "flat", "expand", "land", "car"):
            return self.pursue_wish(a, p)
        if not p or a["money"] < p["coins"] + 500 or not 7 <= self.hour < 20:
            return False
        self.emit("project", a["id"], dict(project=None))
        step = dict(op="create", kind=p["kind"], name=p["name"], person="", target="", text=p["text"], item=p["item"], amount=prices.of(p["item"]) if p["item"] else 0, color="", minutes=0)
        self.follow(a, f"build {p['name']}", [step], f"build {kit.a(p['kind'])}", False)
        return True

    # --- work ---
    def unpaid(self, a):
        """No money for an honest shift. That is somebody's fault, or a reason to leave."""
        self.emit("unpaid", a["id"], {})
        place = a["act"].get("place")
        mate = next((o for o in self.s["agents"].values() if o["id"] != a["id"] and o["job"] == a["job"] and o["act"].get("place") == place), None)
        if mate:
            self.feel(a, mate, -1, "took the shift that had the money")
        # Nobody changes trades every week. A trade that is part of who somebody is goes last of all.
        shifts, days = (20, 14) if a["resident"] or characters.trade(a["sentence"]) == a["job"] else (5, 3)
        if a["unpaid"] < shifts or self.t - a["job_t"] < days * 1440 * self.minute or self.gateway.can_think(a["id"]):
            return
        shops, crowd = self.s["shops"], [o["job"] for o in self.s["agents"].values()]
        best = max((j for j in layout.JOBS if j != a["job"] and j not in layout.ASKED and life.NEEDED.get(j) in (None, *a["certs"])), key=lambda j: shops[layout.JOBS[j][3]]["till"] / (1 + crowd.count(j)) + self.r.random() * 1200)
        self.change_job(a, best)

    def change_job(self, a, job):
        if job == a["job"] or job not in layout.JOBS:
            return
        old = a["job"]
        self.emit("job", a["id"], dict(job=job, was=old))
        self.emit("news", a["id"], dict(text=f"{a['name']} gave up being a {old}. Now {first(a)} {WHY_JOB[job]}."))
        self.emit("memory", a["id"], dict(text=f"I stopped being a {old}. Now I am a {job}.", weight=5))

    # --- the city's own books ---
    def new_day(self):
        """Every morning the Ward Office spends what it collected, so money keeps going round."""
        if self.day() <= self.s["day"]:
            return
        self.emit("new_day", None, dict(day=self.day()))
        for k, x in self.s["shops"].items():  # the morning delivery: no part of the city goes hungry
            enough = 60 if x["item"] == "wood" else 8
            if x["item"] and x["stock"] < enough:
                self.emit("item", None, dict(to=k, item=x["item"], qty=enough - x["stock"]))
        for k, x in self.s["shops"].items():  # a full till pays its share, or money would sleep in shops where nobody works
            if k != "hall" and x["till"] > 12000:
                self.emit("money", None, {"from": k, "to": "hall", "amount": (x["till"] - 10000) // 2, "why": "city dues"})
        till = lambda k: self.s["shops"][k]["till"]
        short = sum(ORDERS - till(k) for k in self.s["shops"] if k != "hall" and till(k) < 6000) + 12000 - (till("hall") - 9000)
        for k in sorted((k for k in self.s["shops"] if k != "hall" and till(k) > 7500), key=till, reverse=True):  # places where money only lies about lend it to those where people work for it
            if short <= 0:
                break
            n = min(short, (till(k) - 6500) // 2)
            short -= n
            self.emit("money", None, {"from": k, "to": "hall", "amount": n, "why": "city dues"})
        spare = till("hall") - 9000
        for k in sorted((k for k in self.s["shops"] if k != "hall" and till(k) < 6000), key=till):  # the emptiest first: somebody there waits for wages
            n = min(spare, ORDERS - till(k))
            spare -= n
            if n > 0:
                self.emit("money", None, {"from": "hall", "to": k, "amount": n, "why": "the city's orders"})
        self.customers()
        self.city_hall()
        self.bar_council()
        self.hire()
        self.review()
        self.tell_on()
        self.film_day()
        self.asked = {k for k in self.asked if k[0] in self.s["meetings"]}
        self.calendar()

    def drift(self, a):
        """People who no longer meet slowly matter less to each other, for good and for bad."""
        for i, o in list(a["opinions"].items()):
            if o["score"] and i in self.s["agents"] and self.t - o.get("t", 0) > 2 * 1440 * self.minute:
                self.feel(a, self.s["agents"][i], -1 if o["score"] > 0 else 1, o["note"])

    # --- the end of the day ---
    def close_day(self, a):
        """Once a day, at bedtime, the day becomes one line that is kept for a very long time. False if the person did not live to see the morning."""
        day = self.day()
        if a["diary"] and a["diary"][-1]["day"] >= day or self.t - a["born"] < 200 * self.minute:
            return True
        self.rent(a)
        self.drift(a)
        self.look_back(a)
        self.family_night(a)
        if not self.health_at_night(a):
            return False
        ai, aid = self.gateway.can_think(a["id"]), a["id"]
        if not ai:
            self.emit("diary", aid, dict(day=day, text=self.plain_diary(a, day)))
            self.dream_up(a)
            return True

        async def night():
            res = await self.gateway.ask(aid, "small", prompts.system(prompts.NIGHT, a), prompts.night_facts(self.s, a, self.today(a, day), self.clock_text()), Night, 500)
            self.record(a, "night", res)
            if aid in self.s["agents"]:
                d = res.data
                self.emit("diary", aid, dict(day=day, text=d.diary if d and d.diary else self.plain_diary(a, day), plan=d.plan if d else ""))
        self.background(night(), lambda: self.emit("diary", aid, dict(day=day, text=self.plain_diary(a, day))))
        return True

    def today(self, a, day):
        return [m for m in a["memories"] if self.day(m["t"]) == day]

    def plain_diary(self, a, day):
        """Only what others could have seen too: no words from the owner and no private offers."""
        seen = [m for m in self.today(a, day) if not m.get("guide") and not m.get("quiet")]
        big = sorted((m for m in seen if m["weight"] >= 2), key=lambda m: (-m["weight"], m["t"]))[:3]
        met = list(dict.fromkeys(m["text"].split("I talked with ", 1)[1].split(".")[0] for m in seen if m["text"].startswith("I talked with ")))
        parts = [m["text"] for m in sorted(big, key=lambda m: m["t"])]
        if met:
            some = [n.split()[0] for n in met[:3]]
            tail = some + ["others"] if len(met) > 3 else some
            parts.append(f"Talked with {', '.join(tail[:-1])}{' and ' if len(tail) > 1 else ''}{tail[-1]}.")
        mood = {"tired": ["My feet hurt."], "lonely": ["It was a quiet day, too quiet."], "restless": ["Tomorrow has to be different."], "proud": ["A day to remember."], "sad": ["I will sleep on it."], "happy": ["I would not change a thing."]}
        end = self.r.choice(mood.get(a["mood"], []) + ["Nothing broke today.", "The sea was still there in the evening.", "Tomorrow, again.", f"{rs(a['money'])} left.", "I can still hear the trains.", "Someone nearby is cooking with too much garlic."]
                            + (["It rained."] if self.s["weather"] == "rain" else ["Fog all day."] if self.s["weather"] == "fog" else []) + ([f"Still saving for {a['project']['name']}."] * 3 if a.get("project") else []))
        return " ".join((parts or ["Worked, ate, walked by the sea."]) + [end])[:420]
