"""Players and the people of the city: they talk, give, buy and sell, work for each other, become friends and go through the city together.

Nothing here asks a model. What somebody says is read from what everybody may know about him, so that a stranger can never spend the AI key of an owner.
Who was brought here by somebody else can be talked to, helped, paid and given things, and nothing else: only his owner takes him along, calls him or hires him. Nothing that a player does here takes money, goods or a
home from anybody: money goes from a player to people, and back only as wages that the city pays. Whoever is stopped on the way goes on to where he was going.
"""
import json
import math
import random

from ..mind import routines
from ..world import layout, prices, social, state
from .lives import LEVELS, No, number

REACH, INSIDE = 12, 60  # metres between a player and somebody in the street; in a room people sit where the browser puts them
KNOWN, FRIENDS, MOST, DEAR = 1, 3, 10, 2000  # from which score on two know each other and are friends, the highest one, and the most that anything at a stall may cost
GIFT = 5000  # rupees a day of the city that one player can give to one person
HIRED, SHIFT, MORE = 300, 300, .5  # what somebody asks for a turn at a player's stall, its seconds, and how much better it sells with a known face behind it
TOGETHER, TWO = 900, 2  # seconds that somebody goes along, and how many do at a time
WAITS = 150  # seconds for which players can keep somebody from his way in an hour
SELLS = {"chai": "chai", "fruit": "fruit", "bhel": "bhel", "vadapav": "vada pav", "flowers": "marigolds", "books": "book"}
ASLEEP = {"sleep": "asleep", "rough": "asleep", "hospital": "in hospital", "jail": "with the police", "stopped": "resting", "build": "busy building", "court": "in court"}

HELLO = ("Hello. Have we met?", "Good day. Are you new around here?", "Namaste. I do not think I know you yet.", "Yes? Ask, I have a minute.")
AGAIN = ("{you}! Good to see you again.", "Ah, {you}. How is your day?", "You again, {you}. I am glad.")
CLOSE = ("{you}, my friend! Where have you been?", "There you are, {you}. I was thinking of you.", "{you}! Come, sit with me a minute.")
OWN = ("{you}! You came yourself.", "Look who is here. {you}, in person!", "{you}. Now my day is complete.")
MOODS = ("I feel {mood} today.", "To be honest: {mood}.", "A little {mood}, if you ask me.")
DRUDGE = ("I am {job}. Somebody has to be.", "I work as {job}. It pays the rent.", "{job}, every day but Sunday. And on Sunday as well.")
NEWS = ("Have you heard? {news}", "Everybody talks about it: {news}", "I only know what people say. {news}")
QUIET = ("Nothing new. I like it that way.",)
EAT = ("Go to {at}. They have {item} for {price}, and it fills you.", "{at}, not far from here. Ask for {item}: {price}.")
NOFOOD = ("Nothing is open near here at this hour. Try the next station.",)
FRIEND = ("{other} is good company. You should meet.", "I like {other} a lot. Say hello from me.")
ALONE = ("Nobody I would call a friend yet. That can change.", "Ask me again in a week. I am still looking.")
THANKS = ("Thank you, {you}. I will not forget that.", "For me? You are kind, {you}.", "{you}, you should not have. Thank you.")
COMES = ("Good idea. Lead the way, {you}.", "I have time. Where are we going?", "With you, {you}? Always.")
WORKS = ("A deal. I am on my way to the stall.", "Good. I will look after your customers, {you}.")
HELPED = ("You work well, {you}. Come any time.", "That was a great help, {you}.")
BYE = ("Take care of yourself, {you}.", "See you around, {you}.", "Good luck, {you}.")
PART = ("I have to go now, {you}. That was a good walk.", "Here I turn off, {you}. Until soon!")
EMPTY = ("I have to eat something now, {you}. See you soon!",)
HURRY = ("I really have to go now. Another time!",)
ASKS = {"chai": ("One chai, please. Strong.",), "fruit": ("The ripe ones, please.",), "bhel": ("One bhel, and not too spicy.",), "vadapav": ("One vada pav, with extra chutney.",), "flowers": ("A string of marigolds, please.",), "books": ("This one. I read the first page standing here.",)}
SAYS = ("hello", "how", "work", "dream", "news", "eat", "friend", "bye")


def an(job):
    return ("an " if job[0] in "aeiou" else "a ") + job


class Ties:
    def __init__(self, engine, lives, players, seed=None):
        self.e, self.lives, self.players, self.r = engine, lives, players, random.Random(seed)
        self.hands = {}  # who works at a player's stall: the business, and until when
        self.sold = {}  # business: when the next of the people may come to buy
        self.known = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM ties")}
        self.fresh = set()
        engine.ties = self
        lives.helps = lambda i: MORE if any(f == i and engine.t < until for f, until in self.hands.values()) else 0
        lives.ties = lambda user, forget=False: self.forget(user) or {} if forget else self.all(user)
        players.gone_ = self.left

    # --- who is who ---
    def person(self, aid):
        a = self.e.s["agents"].get(aid) if isinstance(aid, str) else None
        if not a or a.get("hidden"):
            raise No("Nobody of that name is here.")
        return a

    def score(self, user, a):
        return self.known.get(user, {}).get(a["id"], {}).get("n", 0)

    def all(self, user):
        """Whom a player knows, and how well."""
        return {k: q["n"] for k, q in self.known.get(user, {}).items() if k in self.e.s["agents"]}

    def warmer(self, r, a, why, by=1):
        """They know each other a little better: once a day for each kind of thing."""
        mine = self.known.setdefault(r["user"], {})
        q = mine.setdefault(a["id"], dict(n=0))
        if q.get(why) == self.e.day():
            return False
        q[why], q["n"] = self.e.day(), min(MOST, q["n"] + by)
        if len(mine) > 200:  # the faintest is forgotten
            mine.pop(min((k for k in mine if k != a["id"]), key=lambda k: mine[k]["n"]))
        self.fresh.add(r["user"])
        return True

    def keep(self):
        """To the disk, together with the lives."""
        for u in list(self.fresh):
            if self.known.get(u):
                self.lives.store.run("INSERT INTO ties(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", u, json.dumps(self.known[u], separators=(",", ":")))
            else:
                self.lives.store.run("DELETE FROM ties WHERE user=?", u)
        self.fresh.clear()

    def forget(self, user):
        self.known.pop(user, None)
        self.fresh.add(user)
        self.keep()

    def player(self, r):
        return next((p for p in self.players.on.values() if p.user == r["user"] and p.row), None)

    def by_id(self, pid):
        return next((p for p in self.players.on.values() if p.id == pid and p.row), None)

    def first(self, r):
        return r["self"]["name"].split()[0]

    def own(self, r, a):
        return a["owner"] == r["user"]

    def may(self, r, a):
        """Can this player take him along or hire him? The people of the city can be asked by everybody, those of somebody else only by him."""
        if a["owner"] and not self.own(r, a):
            raise No(f"{a['name']} goes along only with whoever brought them here.")

    def beside(self, r, a):
        p = self.player(r)
        if a["act"]["kind"] == "along" and p and a["act"].get("with") == p.id:
            return p
        x, z, _ = self.e.pos(a)
        if not p or p.place and not p.place.startswith("r:") or math.dist((p.x, p.z), (x, z)) > (INSIDE if p.place else REACH):
            raise No("Go closer first.")
        return p

    def awake(self, a):
        """Somebody who can be spoken to now."""
        act, name = a["act"], a["name"].split()[0]
        if a["stopped"] or act["kind"] in ASLEEP:
            raise No(f"{name} is {ASLEEP.get(act['kind'], 'resting')}.")
        if act.get("by") or act.get("ride") or any(q["do"] in ("caught", "freed", "discharge", "fined", "build") for q in a["queue"]):
            raise No(f"{name} cannot stop just now.")
        if a["id"] in self.e.talks:
            raise No(f"{name} is talking with somebody. Wait a moment.")

    # --- what people do for it ---
    def says(self, a, lines, **k):
        text = self.r.choice(lines).format(**k)
        text = text[0].upper() + text[1:]
        self.e.emit("say", a["id"], dict(to=None, text=text, ai=False))
        return text

    def turns(self, a, p, name, seconds=16):
        """He stops for a moment and looks at whoever speaks to him, and then goes on with what he was doing. False if he has been kept for too long already."""
        e, act, m = self.e, a["act"], self.e.mem(a["id"])
        if act["kind"] == "along" or act["until"] - e.t > seconds and act["kind"] != "walk":
            return True
        since, used = m.get("kept", (e.t, 0))
        if e.t - since > 3600:
            since, used = e.t, 0
        if used + seconds > WAITS:
            return False
        m["kept"] = (since, used + seconds)
        x, z, face = e.pos(a)
        if act["kind"] == "walk":
            to = act["path"][-1]
            rest = [dict(do="walk", x=to[0], z=to[1], label=act["label"], queue=a["queue"], place=act.get("place"))]
            spot = dict(x=round(x, 2), z=round(z, 2), face=round(math.atan2(p.x - x, p.z - z), 3), pose="stand")
            e.act(a, "talk", f"talking with {name}", seconds, rest, spot)
        else:
            e.emit("act", a["id"], dict({k: act.get(k) for k in ("kind", "x", "z", "face", "pose", "anim", "label", "place", "with", "thing")}, until=round(e.t + seconds, 2), queue=a["queue"]))
        return True

    def talk(self, user, key, aid, say):
        """One question, and a true answer."""
        r, a, e = self.lives.hold(user, key), self.person(aid), self.e
        if say not in SAYS:
            raise No("Nobody understands that.")
        p, you, before = self.beside(r, a), self.first(r), self.score(user, a)
        self.awake(a)
        if say != "bye" and not self.turns(a, p, you):
            return self.out(r, a, say=self.says(a, HURRY))
        new, goal = self.warmer(r, a, "talk"), None
        if new:
            e.emit("boost", aid, dict(need="company", value=10))
            day, met = e.mem(aid).get("players", (0, 0))
            e.mem(aid)["players"] = (e.day(), met := met + 1 if day == e.day() else 1)
            if met <= 6:  # a crowd of visitors does not push out the memories of a life
                e.emit("memory", aid, dict(text=f"I talked with {r['self']['name']}, who walks through the city like one of us.", weight=1))
        if say == "hello":
            lines, k = OWN if self.own(r, a) else CLOSE if before >= FRIENDS else AGAIN if before >= KNOWN else HELLO, dict(you=you)
        elif say == "how":
            lines, k = MOODS, dict(mood=a["mood"] or "calm")
            if a["why"]:
                lines = tuple(x + " " + self.because(a["why"]) for x in lines)
        elif say == "work":
            lines, k = (*DRUDGE, *routines.TALK.get(a["job"], ())), dict(job=an(a["job"]), thing="")
        elif say == "dream":
            d = a["dream"].strip().rstrip(".")
            lines, k = tuple(x.replace("{dream}", (d[3:] if d.lower().startswith("to ") else d)[:110].replace("{", "").replace("}", "")) for x in routines.WANT), {}
        elif say == "news":
            last = [n["text"] if isinstance(n, dict) else n for n in e.s["news"][-5:]]
            lines, k = (NEWS, dict(news=self.r.choice(last))) if last else (QUIET, {})
        elif say == "eat":
            at = [(e.s["shops"][i]["price"], i) for i in e.food_places(dict(a, money=10 ** 6)) if i in e.s["shops"]]
            x, z, _ = e.pos(a)
            if at:
                price, i = min(at, key=lambda q: (q[0] + math.dist((layout.PLACES[q[1]]["x"], layout.PLACES[q[1]]["z"]), (x, z)) / 4, q[1]))
                at = layout.PLACES[i]
                lines, k, goal = EAT, dict(at=at["name"], item=e.s["shops"][i]["item"], price=prices.rs(price)), dict(name=at["name"], x=at["x"], z=at["z"])
            else:
                lines, k = NOFOOD, {}
        elif say == "friend":
            likes = [b["name"] for b in social.bonds_of(e.s, aid) if b["kind"] != "rivals"]
            lines, k = (FRIEND, dict(other=self.r.choice(likes))) if likes else (ALONE, {})
        else:
            lines, k = BYE, dict(you=you)
        return self.out(r, a, say=self.says(a, lines, **k), **(dict(goal=goal) if goal else {}))

    @staticmethod
    def because(why):
        why = why.strip().rstrip(".").replace("{", "").replace("}", "")
        return f"The reason: {why[0].lower() + why[1:] if why[1:2].islower() else why}."

    def out(self, r, a, **more):
        self.e.commit()
        return dict(self.lives.state(r), ties=self.all(r["user"]), **more)

    # --- money and goods ---
    def give(self, user, key, aid, n):
        r, a, n = self.lives.hold(user, key), self.person(aid), number(n, 1, GIFT)
        self.beside(r, a)
        self.awake(a)
        if n is None or n != int(n):
            raise No(f"From ₹1 to {prices.rs(GIFT)}.")
        if n > self.lives.have(r):
            raise No("Not enough money.")
        if n > r["free"]:
            raise No(f"You can give away what you have earned yourself: {prices.rs(r['free'])} so far." if r["free"] else "You can give away what you have earned yourself. Work first.")
        q = self.known.setdefault(user, {}).setdefault(aid, dict(n=0))
        day, given = q.get("gave", (0, 0))
        given = given if day == self.e.day() else 0
        if given + n > GIFT:
            raise No(f"That is more than {a['name'].split()[0]} can accept in one day: {prices.rs(GIFT - given)} is left.")
        q["gave"] = (self.e.day(), given + int(n))
        r["free"] -= int(n)
        self.lives.book(r, -n, f"Gave money to {a['name']}.")
        self.lives.write(r)
        e, you = self.e, r["self"]["name"]
        e.emit("money", aid, {"from": r["id"], "to": aid, "amount": int(n), "why": "a gift"})
        if n >= 50 and self.warmer(r, a, "gift", 1 if n < 500 else 2):
            e.mood(a, "happy", f"a gift from {you}", 30)
            e.emit("memory", aid, dict(text=f"{you} gave me {prices.rs(n)}.", weight=3))
        return self.out(r, a, say=self.says(a, THANKS, you=self.first(r)))

    def stall(self, r, tid):
        x, p = self.e.s["things"].get(tid) if isinstance(tid, str) else None, self.player(r)
        if not x or not x.get("item"):
            raise No("Nothing is sold there.")
        if not p or p.place or min(math.dist((p.x, p.z), x["door"]), math.dist((p.x, p.z), (x["x"], x["z"]))) > REACH:
            raise No("Go closer first.")
        return x

    def buy(self, user, key, tid):
        """Something from the stall of one of the people. The money goes to whoever owns it."""
        r = self.lives.hold(user, key)
        x, e = self.stall(r, tid), self.e
        if x["stock"] < 1:
            raise No("It is sold out.")
        if x["price"] > DEAR:
            raise No("That is far too dear.")
        if x["price"] > self.lives.have(r):
            raise No("Not enough money.")
        a, item = e.s["agents"].get(x["owner"]), x["item"]
        self.lives.book(r, -x["price"], f"Bought {item} at {x['name']}.")
        self.lives.write(r)
        e.emit("money", x["owner"] if a else None, {"from": r["id"], "to": x["owner"] if a else "hall", "amount": x["price"], "why": f"bought {item}"})
        e.emit("item", x["owner"] if a else None, {"from": x["id"], "to": None, "item": item, "qty": 1})
        if a:
            self.warmer(r, a, "buy")
        return self.out(r, a, got=dict(item=item, food=layout.FOOD.get(item, 0)))

    def help(self, user, key, tid):
        """A shift at the stall of one of the people. The city pays it as any other; the stall gets goods to sell, and its owner remembers it."""
        r = self.lives.hold(user, key)
        x, e = self.stall(r, tid), self.e
        if e.t - r.get("helped", -1e9) < 30:
            raise No("One shift after the other.")
        r["helped"] = e.t
        if x["stock"] < 20 * x.get("level", 1):
            e.emit("item", x["owner"], {"from": None, "to": x["id"], "item": x["item"], "qty": 4})
        a = e.s["agents"].get(x["owner"])
        said = None
        if a:
            if self.warmer(r, a, "help", 2):
                e.emit("memory", a["id"], dict(text=f"{r['self']['name']} worked a shift at {x['name']} and helped me.", weight=3))
            if a["act"].get("thing") == x["id"] and a["act"]["kind"] == "work":
                said = self.says(a, HELPED, you=self.first(r))
        return self.out(r, a, **(dict(say=said) if said else {}))

    def fit(self, a):
        n, name = self.e.needs(a), a["name"].split()[0]
        if a["ill"]:
            raise No(f"{name} is ill.")
        if n["food"] < 25:
            raise No(f"{name} has to eat first.")
        if n["rest"] < 20:
            raise No(f"{name} is too tired.")
        if state.step_of(a)[0]:
            raise No(f"{name} has something to finish for whoever brought them here.")

    def hire(self, user, key, aid):
        """Somebody stands behind the counter of a player's stall for a while, and is paid before."""
        r, a, e = self.lives.hold(user, key), self.person(aid), self.e
        f = self.lives.firms.get(r["firm"])
        if not f:
            raise No("You have no business.")
        self.may(r, a)
        p = self.beside(r, a)
        self.awake(a)
        self.fit(a)
        if math.dist((f["x"], f["z"]), (p.x, p.z)) > 250:
            raise No(f"That is too far from {f['name']}.")
        if any(i == r["firm"] and e.t < until for i, until in self.hands.values()):
            raise No("Somebody works there for you already.")
        if e.t < e.mem(aid).get("again", 0) and not self.own(r, a):
            raise No(f"{a['name'].split()[0]} has just worked for you. Ask again later.")
        if HIRED > self.lives.have(r):
            raise No(f"{a['name'].split()[0]} asks {prices.rs(HIRED)}.")
        self.lives.book(r, -HIRED, f"Hired {a['name']} for {f['name']}.")
        self.lives.write(r)
        e.emit("money", aid, {"from": r["id"], "to": aid, "amount": HIRED, "why": "wages"})
        self.warmer(r, a, "hire")
        said = self.says(a, WORKS, you=self.first(r))
        self.hands[aid] = (r["firm"], e.t + 60)
        s, c = math.sin(f["face"]), math.cos(f["face"])
        self.goes(a, f["x"] - s * 1.15, f["z"] - c * 1.15, f"going to work at {f['name']}", [dict(do="helps", firm=r["firm"])])
        self.hands[aid] = (r["firm"], a["act"]["until"] + 5)
        return self.out(r, a, say=said)

    def goes(self, a, x, z, label, queue):
        """To a stall that the map does not know: straight over the last steps, else through the streets."""
        e, (px, pz, _), to = self.e, self.e.pos(a), (round(x, 2), round(z, 2))
        if math.dist((px, pz), to) < 25:
            return e.set_off(a, [(round(px, 2), round(pz, 2)), to], [], round(a["gait"]["speed"], 3), label, queue, None)
        e.walk(a, *to, label, queue)

    def begins(self, a, q):
        """He has come to the stall."""
        e, f = self.e, self.lives.firms.get(q["firm"])
        if not f or math.dist(e.pos(a)[:2], (f["x"], f["z"])) > 6:
            self.hands.pop(a["id"], None)
            return e.decide(a)
        self.hands[a["id"]] = (q["firm"], e.t + SHIFT)
        e.mem(a["id"])["again"] = e.t + SHIFT + 600
        x, z, _ = e.pos(a)
        e.act(a, "work", f"working at {f['name']}", SHIFT, (), dict(x=round(x, 2), z=round(z, 2), face=f["face"], pose="stand"), anim="serve")

    # --- together ---
    def along(self, user, key, aid):
        """He goes with a player now, as a friend does."""
        r, a, e = self.lives.hold(user, key), self.person(aid), self.e
        self.may(r, a)
        p = self.beside(r, a)
        if a["act"]["kind"] == "along":
            raise No(f"{a['name'].split()[0]} is with somebody already.")
        self.awake(a)
        self.fit(a)
        if not self.own(r, a) and self.score(user, a) < FRIENDS:
            raise No(f"{a['name'].split()[0]} does not know you well enough yet.")
        if len(self.with_(p.id)) >= TWO:
            raise No("Two go along with you already.")
        said = self.says(a, COMES, you=self.first(r))
        self.joins(a, p)
        self.warmer(r, a, "walk")
        return self.out(r, a, say=said)

    def with_(self, pid):
        return [a for a in self.e.s["agents"].values() if a["act"]["kind"] == "along" and a["act"].get("with") == pid]

    def joins(self, a, p, until=None):
        """From here on the browsers draw him behind that player. Only now and then it is written down where they are."""
        x, z = p.street or (p.x, p.z)
        self.e.act(a, "along", f"going through the city with {p.name}", (until or self.e.t + TOGETHER) - self.e.t, [dict(do="parted", player=p.id)], dict(x=round(x, 2), z=round(z, 2), face=0, pose="stand"), with_=p.id)

    def part(self, user, key, aid):
        r, a = self.lives.hold(user, key), self.person(aid)
        if a["act"]["kind"] != "along" or a["act"].get("with") != r["id"]:
            raise No(f"{a['name'].split()[0]} is not with you.")
        said = self.says(a, BYE, you=self.first(r))
        self.ends(a)
        return self.out(r, a, say=said)

    def ends(self, a, p=None):
        """They go their own ways: he stands in the nearest street, and with the money for the way home."""
        e, act = self.e, a["act"]
        p = p or self.by_id(act.get("with"))
        x, z = (p.street if p and p.street else None) or (act["x"], act["z"])
        if p and p.place and not p.place.startswith("r:"):  # out of a train or a rickshaw, at a place where one can stand
            x, z = p.x, p.z
            s = min((s for k in layout.STROLL for s in layout.VISIT.get(k, ())), key=lambda s: layout.apart((s["x"], s["z"]), (x, z)))
            x, z = s["x"], s["z"]
        e.act(a, "look", "on the way home from a walk", 4, (), dict(x=round(x, 2), z=round(z, 2), face=0, pose="stand"))
        if a["money"] < 300 and layout.HOMES[a["home"]]["area"] != e.area(a)["id"]:
            e.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": 300, "why": "the way home"})

    def parted(self, a, q):
        """The walk is over by itself."""
        p = self.by_id(q["player"])
        if p:
            self.says(a, PART, you=p.name.split()[0])
        self.ends(a, p)

    def call(self, user, key, aid):
        """One's own people come from wherever they are, by the trains and buses of the city."""
        r, a, e = self.lives.hold(user, key), self.person(aid), self.e
        if not self.own(r, a):
            raise No("Only your own people come when you call.")
        p = self.player(r)
        if not p or not p.street:
            raise No("Go into a street first, so that they find you.")
        if a["act"]["kind"] == "along":
            raise No(f"{a['name'].split()[0]} is with you already.")
        self.awake(a)
        if len(self.with_(p.id)) >= TWO:
            raise No("Two go along with you already.")
        x, z = p.street
        e.walk(a, round(x, 2), round(z, 2), f"going to meet {p.name}", [dict(do="met", player=p.id, tries=3)])
        return self.out(r, a, text=f"{a['name'].split()[0]} is on the way to you.")

    def met(self, a, q):
        """He is where the player was when he called."""
        e, p = self.e, self.by_id(q["player"])
        if not p or not p.street:
            return e.decide(a)
        if math.dist(e.pos(a)[:2], p.street) < 25 and len(self.with_(p.id)) < TWO:
            self.says(a, OWN, you=p.name.split()[0])
            return self.joins(a, p)
        if q["tries"] < 1:
            return e.fail(a, f"You could not find {p.name}, who was always somewhere else.")
        e.walk(a, round(p.street[0], 2), round(p.street[1], 2), f"going to meet {p.name}", [dict(q, tries=q["tries"] - 1)])

    def left(self, pid, p):
        """A player has gone: whoever was with him goes home."""
        for a in self.with_(pid):
            self.ends(a, p)

    # --- customers ---
    def buys(self, a, q):
        """He stands before a player's stall with the money in his hand."""
        e, f = self.e, self.lives.firms.get(q["firm"])
        item = f and SELLS[f["kind"]]
        cost = prices.of(item) if f else 0
        if not f or a["money"] < cost or math.dist(e.pos(a)[:2], (f["x"], f["z"])) > 7:
            return e.decide(a)
        e.emit("money", a["id"], {"from": a["id"], "to": q["firm"], "amount": cost, "why": f"bought {item}"})
        f["till"], f["took"], f["dirty"] = min(LEVELS[f["level"]][3], f["till"] + cost), f["took"] + cost, True
        self.says(a, ASKS[f["kind"]])
        x, z, _ = e.pos(a)
        spot = dict(x=round(x, 2), z=round(z, 2), face=round(math.atan2(f["x"] - x, f["z"] - z), 3), pose="stand")
        if item in layout.FOOD:
            e.emit("ate", a["id"], dict(item=item, value=layout.FOOD[item]))
            return e.act(a, "look", f"{'drinking' if item == 'chai' else 'eating'} {item} at {f['name']}", 40, (), spot, anim="eat")
        e.emit("item", a["id"], dict(to=a["id"], item=item, qty=1))
        e.emit("boost", a["id"], dict(need="purpose", value=layout.FUN[item]))
        e.act(a, "look", f"buying {item} at {f['name']}", 15, (), spot)

    def customers(self):
        """Somebody who is hungry and near goes to a player's stall, as to any other. Never the people of another owner."""
        e = self.e
        for r in [r for r in self.lives.on.values() if r["plays"] and r["firm"] in self.lives.firms]:
            i = r["firm"]
            f = self.lives.firms[i]
            if e.t < self.sold.get(i, 0) or not (f["staff"] or self.players.serves(f) or self.lives.helps(i)) or not 6 <= e.hour < 23.5:
                continue
            self.sold[i] = e.t + 45
            item, near = SELLS[f["kind"]], []
            for a in e.s["agents"].values():
                x, z = a["act"].get("x"), a["act"].get("z")
                if x is None or a["owner"] and a["owner"] != r["user"] or a["ai"] or abs(x - f["x"]) > 250 or abs(z - f["z"]) > 250 or a["money"] < prices.of(item) + 200 or not e.approachable(a) or a["act"]["kind"] not in ("look", "sit", "wait") or state.step_of(a)[0] or a["queue"]:
                    continue
                if e.needs(a)["food"] < 70 if item in layout.FOOD else e.needs(a)["purpose"] < 70 and item not in a["items"]:
                    near.append((math.dist((x, z), (f["x"], f["z"])), a["id"]))
            if near:
                a, s, c, side = e.s["agents"][min(near)[1]], math.sin(f["face"]), math.cos(f["face"]), self.r.uniform(-.8, .8)
                self.sold[i] = e.t + 120
                self.goes(a, f["x"] + s * 1.7 + c * side, f["z"] + c * 1.7 - s * side, f"going to {f['name']}", [dict(do="buys", firm=i)])

    def tick(self):
        """Every ten seconds, and nothing at all while nobody plays."""
        e = self.e
        for k in [k for k, (_, until) in self.hands.items() if e.t >= until or k not in e.s["agents"]]:
            self.hands.pop(k)
        if not self.players.on or e.s["paused"]:
            return
        for a in [a for a in e.s["agents"].values() if a["act"]["kind"] == "along"]:
            p = self.by_id(a["act"]["with"])
            if not p:
                self.ends(a)
            elif e.needs(a)["food"] < 12:
                self.says(a, EMPTY, you=p.name.split()[0])
                self.ends(a, p)
            elif math.dist(p.street or (p.x, p.z), (a["act"]["x"], a["act"]["z"])) > 100:
                self.joins(a, p, a["act"]["until"])
        self.customers()

