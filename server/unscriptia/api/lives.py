"""The characters that people play themselves: one for each login, its life, and the businesses they run alone or together.

The browser plays a life and hands it over about once a minute. Here it is kept, so that it opens on every device, and here is everything that passes between players, because nobody may invent that:
money from one to another, and the whole business. What a life earns by itself is checked against what an honest player could earn in the same time. Lives are written to the disk together, every half minute.
"""
import json
import math
import secrets
import time

from ..world.life import COURSES, RISE, SKILLED, WAGE as PAID
from .guards import bad, clean

START = 4000  # what somebody comes with, as in web/src/play/life.ts
RATE, LOW, BURST, AWAY = 50, 20, 2500, 3600  # rupees a second that a life can bring in at the very most, and without having learned anything; something on top, once; and the longest time for which that counts
RANKS = (("office helper", 340, 0, ""), ("junior officer", 560, 10, "accounts"), ("manager", 900, 25, "business"), ("director", 1400, 60, "law"))  # as in web/src/play/houses.ts: the steps in a great house, what a shift there brings, the shifts on the step before, and the course
EXTRA, LESSON, READY = 100, 27, 120  # what a degree adds to a shift, the seconds of a lesson, and how many seconds somebody may be ahead of the clock
# The same numbers as in web/src/play/firm.ts: what a stall costs, how well it goes and its best hours; and for each step what it costs, rupees a minute, people, what the till holds.
TRADES = {"chai": (6000, 1, ((7, 11), (16, 20))), "flowers": (6500, 1, ((6, 11), (17, 20))), "fruit": (7000, 1.06, ((9, 20),)), "bhel": (8000, 1.16, ((16, 23),)), "vadapav": (9000, 1.26, ((8, 11), (17, 22))), "books": (10000, 1.3, ((10, 20),))}
LEVELS = ((0, 90, 1, 2000), (15000, 220, 2, 5000), (50000, 650, 4, 15000), (200000, 2200, 12, 50000), (800000, 8000, 40, 200000))
WAGE, MATES, FIRMS = 7, 4, 5  # rupees a minute for everybody who is paid, how many can run a business together, and how many businesses one person can have
JOBS, MORE, BETTER, SHIFT = (220, 260, 320, 380, 450), .25, ((40, 1.5), (15, 1.25)), 40  # what a shift at somebody else's business brings by its size, what the owner has of it, the better wage after so many shifts there, and the seconds of one
WET = dict(chai=1.25, vadapav=1.2, bhel=.65, fruit=.65, flowers=.7, books=.55)  # as in web/src/play/sky.ts: what people want to buy in a cloudburst, as a part of a dry day, and in the heat
HEAT, HOT = dict(chai=.85, vadapav=.9, bhel=1, fruit=1.25, flowers=1, books=.95), 33
SELF = {"form", "height", "build", "skin", "hair", "hairColor", "beard", "eyes", "eyeSize", "nose", "face", "brow", "cheeks", "freckles", "glasses", "top", "topColor", "accent", "bottom", "bottomColor", "shoes", "hat", "hatColor", "extra", "extraColor"}
GAIT = {"speed", "stride", "bounce", "sway", "arms", "lean", "phase"}


class No(Exception):
    """What a player wants does not go. The words are for him."""


def pack(x):
    return json.dumps(x, separators=(",", ":"), ensure_ascii=False)


def number(v, lo, hi):
    """A number that is one, within its limits, or nothing."""
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and lo <= v <= hi else None


def name_of(v, limit, other):
    v = clean(v if isinstance(v, str) else "", limit)
    if why := bad(v):
        raise No(why)
    return v or other


def body_of(raw):
    """A name, a body and a way to walk. Only words and numbers of a known kind get through; the browsers check each one again before they draw it."""
    if not isinstance(raw, dict) or not isinstance(raw.get("look"), dict):
        raise No("Nobody can be made out of that.")
    plain = lambda v: isinstance(v, bool) or number(v, -10, 10) is not None or isinstance(v, str) and len(v) <= 12 and all(c.isalnum() or c == "#" for c in v)
    look = {k: v for k, v in raw["look"].items() if k in SELF and plain(v)}
    gait = raw["gait"] if isinstance(raw.get("gait"), dict) else {}
    name = name_of(raw.get("name"), 24, "")
    if len(name) < 2 or not any(c.isalpha() for c in name):
        raise No("Your character needs a name, of two letters at least.")
    if any(not (c.isalnum() or c in " .'-" or ord(c) > 0x300) for c in name):
        raise No("Only letters, numbers and spaces in a name.")
    return dict(name=name, look=look, gait={k: v for k, v in gait.items() if k in GAIT and number(v, -10, 10) is not None})


def weathers(kind, level, air):
    """What the weather makes of a business: in a cloudburst people want chai and no books. Under a roof, from the shop on, bad weather takes only a half of it."""
    weather, much, temp = air
    q = 1 + (WET[kind] - 1) * much if weather == "rain" else HEAT[kind] if temp >= HOT + 1 else 1
    return (1 + q) / 2 if q < 1 and level >= 2 else q


def table(life, k):
    return {n: v for n, v in t.items() if number(v, 0, 1e7)} if isinstance(t := life.get(k), dict) else {}


def words(life, k):
    return {c for c in t if isinstance(c, str)} if isinstance(t := life.get(k), list) else set()


def fastest(life):
    """The most that an honest player of this life can earn in a second: with what he has learned, on the step that he has reached, without ever pausing."""
    certs, trades = words(life, "certs"), table(life, "trades")
    best = max([PAID, *(max(SKILLED, 150 * COURSES[c][2]) for c in certs if c in COURSES)])
    for (before, *_), (_, pay, after, course) in zip(RANKS, RANKS[1:]):
        if trades.get(before, 0) < after or course not in certs:
            break
        best = max(best, pay)
    return min(RATE, max(LOW, (best + 2 * RISE + EXTRA) / SHIFT))


def toil(was, life):
    """The seconds that the new steps of a life take at the very least: shifts in a great house and lessons. None if somebody has learned what he was never taught."""
    old, new, a, b = table(was, "trades"), table(life, "trades"), table(was, "study"), table(life, "study")
    if any(c not in COURSES or b.get(c, 0) < COURSES[c][2] for c in words(life, "certs") - words(was, "certs")):
        return None
    if words(life, "degrees") - words(was, "degrees") and len(words(life, "certs")) < 2:
        return None
    return SHIFT * sum(max(0, new.get(t, 0) - old.get(t, 0)) for t, *_ in RANKS) + LESSON * sum(max(0, n - a.get(c, 0)) for c, n in b.items())


def crowd(kind, hour):
    """How many come at this hour: none in the night, and most when the goods are wanted."""
    return 0 if hour < 6 or hour >= 23.5 else 1.35 if any(a <= hour < b for a, b in TRADES[kind][2]) else .7


def worth(f):
    """What somebody gives for a business without its till: a half of what was put in."""
    return (TRADES[f["kind"]][0] + sum(q[0] for q in LEVELS[1:f["level"] + 1])) / 2


class Lives:
    def __init__(self, store, hour=lambda: 12.0, clock=time.time, day=lambda: 0, air=lambda: ("clear", 1, 27)):
        self.store, self.hour, self.clock, self.day, self.air = store, hour, clock, day, air
        self.on = {}  # user: his row, while he plays or something of it is not yet written
        self.room = {}  # user: the rupees that he could have earned by now and has not, and the seconds in which he could have worked or learned
        self.noes = {}  # (who asked, who said no): until when he does not ask again
        self.asked = {}  # player: (business, who asks, until when)
        self.tell = lambda user, what: None  # how a player hears of something (players.py)
        self.near = lambda a, b: True  # do two players stand together? (players.py)
        self.serves = lambda f: 0  # how many of its owners stand behind the counter (players.py)
        self.helps = lambda i: 0  # how much better it sells because one of the people of the city works there (ties.py)
        self.ties = lambda user, forget=False: {}  # whom of the people a player knows, and how well (ties.py)
        self.owes = lambda user: 0  # what is left of a loan (bank.py)
        self.earned = lambda user, n: None  # somebody has made money himself
        self.purse = lambda user, n: n  # what reaches the pocket of money that comes in
        self.closes = lambda user, gone=False: []  # a life is over, and its accounts are
        self.tax, self.index, self.pays, self.most = lambda user, n, free=0: n, lambda: 1, lambda: 1, lambda: 1  # what is left of takings, how dear things are, how high wages are, and the highest of these days (economy.py)
        self.wears = lambda user, look: None  # what he would have to buy before he can be seen like this (goods.py)
        self.stands = lambda pid, f: True  # does a player stand at that counter? (players.py)
        self.firms = {r["id"]: json.loads(r["data"]) for r in store.all("SELECT id,data FROM firms")}
        self.mine = {}  # player: his businesses, the first one first. In the table stands only the first of them, as before there could be more
        for i, f in self.firms.items():
            for m in f["mates"]:
                self.mine.setdefault(m["id"], []).append(i)
        self.list = (0, [])  # all businesses, for those who look for work, and until when that is fresh

    # --- rows ---
    def row(self, user):
        if r := self.on.get(user):
            return r
        q = self.store.one("SELECT * FROM players WHERE user=?", user)
        return q and dict(user=user, id=q["id"], self=json.loads(q["self"]), life=json.loads(q["life"]), news=json.loads(q["news"]), seq=q["seq"], free=q["free"], firm=q["firm"], seen=self.clock(), key=None, dirty=False, plays=False)

    def by_id(self, pid):
        """Somebody's row by the name under which others know him."""
        q = next((r["user"] for r in self.on.values() if r["id"] == pid), None) or (self.store.one("SELECT user FROM players WHERE id=?", pid) or {}).get("user")
        return q and self.row(q)

    @staticmethod
    def last(r):
        """Where he stopped playing: a point of the map, or nothing."""
        at = r and r["life"].get("at")
        return at if isinstance(at, list) and len(at) == 2 and all(number(n, -1e5, 1e5) is not None for n in at) else None

    def touch(self, r):
        r["dirty"] = True
        self.on[r["user"]] = r

    def write(self, *rows, firms=(), also=()):
        """Everything in one go, so that money never leaves one without reaching the other."""
        db = self.store.db
        db.execute("BEGIN IMMEDIATE")
        try:
            for r in rows:
                db.execute("INSERT INTO players(user,id,self,life,news,seq,free,firm,made) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user) DO UPDATE SET self=excluded.self,life=excluded.life,news=excluded.news,seq=excluded.seq,free=excluded.free,firm=excluded.firm",
                           (r["user"], r["id"], pack(r["self"]), pack(r["life"]), pack(r["news"]), r["seq"], r["free"], r["firm"], self.clock()))
            for i in firms:
                if i in self.firms:
                    db.execute("INSERT INTO firms(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", (i, pack(self.firms[i])))
                else:
                    db.execute("DELETE FROM firms WHERE id=?", (i,))
            for q in also:
                db.execute(*q)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        for r in rows:
            r["dirty"] = False
            if not r["plays"]:
                self.on.pop(r["user"], None)

    def flush(self):
        rows = [r for r in self.on.values() if r["dirty"]]
        firms = [i for i, f in self.firms.items() if f.pop("dirty", None)]
        if rows or firms:
            self.write(*rows, firms=firms)

    # --- a character ---
    def dress(self, user, raw):
        """Makes the one character of a login, or changes how it looks."""
        me, r = body_of(raw), self.row(user)
        if missing := self.wears(user, me["look"]):
            raise No(f"You have to buy {missing} first.")
        if r:
            r["self"] = me
            for i in self.of(r):
                if (f := self.firms[i])["mates"][0]["id"] == r["id"]:
                    f.update(who=me["name"], dirty=True)
        else:
            r = dict(user=user, id=secrets.token_hex(5), self=me, life={}, news=[], seq=0, free=0, firm=None, seen=self.clock(), key=None, dirty=True, plays=False)
        self.write(r)
        return me

    def start(self, user):
        """Somebody begins to play here. Whoever played the same character on another device stops there."""
        r = self.row(user)
        if not r:
            raise No("Make your character first.")
        r.update(key=secrets.token_hex(8), plays=True, seen=self.clock())
        self.on[user] = r
        return dict(self.state(r), key=r["key"], id=r["id"], life=r["life"], self=r["self"], ties=self.ties(user), jobs={i: n for i, f in self.firms.items() if (n := f.get("crew", {}).get(r["id"], (0,))[0])})

    def stop(self, user):
        if r := self.on.get(user):
            r["plays"] = False
            self.asked.pop(r["id"], None)
            if not r["dirty"]:
                self.on.pop(user)

    def state(self, r):
        return dict(news=r["news"], firm=self.show(r, r["firm"]), firms=[self.show(r, i) for i in self.of(r)])

    def hold(self, user, key):
        """The row of somebody who plays, if he plays here and not somewhere else by now."""
        r = self.on.get(user) or self.row(user)
        if not r:
            raise No("Make your character first.")
        if r["key"] is None and isinstance(key, str) and 8 <= len(key) <= 32:  # the server has started again since
            r.update(key=key, seen=r["seen"] - 900)  # he may have played on while it was away
            self.on[user] = r
        if r["key"] != key:
            raise No("elsewhere")
        return r

    def save(self, user, key, life):
        """A life as the browser has played it on. True if it could be so; if not, the old one stays."""
        r, was, now = self.hold(user, key), None, self.clock()
        was = r["life"]
        if not isinstance(life, dict) or len(pack(life)) > 14000:
            raise No("That is no life.")
        money, debt = number(life.get("money"), 0, 1e12), number(life.get("debt"), 0, 1e9)
        got, had = life.get("got", 0), was.get("got", 0)
        if money is None or debt is None or not isinstance(got, int) or isinstance(got, bool) or not had <= got <= r["seq"]:
            return False
        work, left = toil(was, life), self.room.get(user, (BURST, READY))
        if work is None:
            return False
        gain = money - debt - was.get("money", START) + was.get("debt", 0) - sum(q["n"] for q in r["news"] if had < q["i"] <= got)
        # What he may earn fills up with the time that has passed, and whatever he earns takes of it: many small lies bring no more than one.
        pace, gone = fastest(life) * self.most(), min(AWAY, max(0, now - r["seen"]))
        purse, hours = min(BURST + pace * AWAY, left[0] + pace * gone), min(READY + AWAY, left[1] + gone)
        if gain > purse or work > hours:
            return False
        self.room[user] = purse - max(0, gain), hours - work
        r["free"] += max(0, int(gain))
        self.earned(user, gain)
        r["seen"] = now
        r["news"] = [q for q in r["news"] if q["i"] > got]
        r["life"] = {k: v for k, v in life.items() if k not in ("firm", "firms")}
        self.touch(r)
        return True

    def anew(self, user, key):
        """A new life with the same looks. Nothing of the old one comes along."""
        r = self.hold(user, key)
        changed = self.quits(r)
        r.update(life={"got": r["seq"]}, news=[], free=0, firm=None, seen=self.clock())
        self.write(r, *changed[0], firms=changed[1], also=self.closes(user))
        return dict(self.state(r), got=r["seq"], ties=self.ties(user, True))

    def forget(self, user):
        """The login is gone, and all of this with it."""
        if r := self.row(user):
            rows, firms = self.quits(r)
            self.on.pop(user, None)
            self.write(*[q for q in rows if q["user"] != user], firms=firms, also=self.closes(user, True))
            self.store.run("DELETE FROM players WHERE user=?", user)
            self.ties(user, True)

    # --- money ---
    def have(self, r):
        """What he has in the pocket, with what he has not heard of yet."""
        return r["life"].get("money", START) + sum(q["n"] for q in r["news"] if q["i"] > r["life"].get("got", 0))

    def book(self, r, n, text, earned=False, own=False):
        """Rupees that come or go here. The browser hears of it and writes it into the life. own: it was his before, and lay in the bank."""
        n = n if own else self.purse(r["user"], n)
        if earned:
            self.earned(r["user"], n)
        r["seq"] += 1
        r["news"] = [*r["news"], dict(i=r["seq"], n=int(n), text=text, **(dict(e=1) if earned else {}))]
        if len(r["news"]) > 200:  # nothing is forgotten: the two oldest become one line with the sum of both
            a, b, *rest = r["news"]
            r["news"] = [dict(i=b["i"], n=a["n"] + b["n"], text="Earlier bookings."), *rest]
        if n > 0 and not own:
            r["free"] += int(n)
        self.touch(r)

    def refuses(self, pid, by):
        """Somebody has said no. He is not asked again by the same one for half an hour."""
        now = self.clock()
        self.noes = {k: t for k, t in self.noes.items() if t > now} | {(by, pid): now + 1800}

    def bothers(self, r, o):
        if self.noes.get((r["id"], o["id"]), 0) > self.clock():
            raise No(f"{o['self']['name']} has said no. Let it rest for a while.")

    def gives(self, r, n):
        """Only what somebody has earned himself, or a new life would be worth four thousand rupees to a friend; and nothing that is borrowed."""
        if n > r["free"]:
            raise No(f"You can give away what you have earned yourself: ₹{r['free']:,} so far." if r["free"] else "You can give away what you have earned yourself. Work first.")
        if (owed := self.owes(r["user"])) and n > r["free"] - owed:
            raise No(f"You owe the bank ₹{owed:,}. Pay that back first.")

    def give(self, user, key, to, n):
        """Hands money to somebody who stands beside him."""
        r, o = self.hold(user, key), self.by_id(to) if isinstance(to, str) else None
        n = number(n, 1, 1e9)
        if not o or o is r or not o["plays"] or not self.near(r["id"], o["id"]):
            raise No("Stand beside each other first.")
        if n is None or n != int(n):
            raise No("How many rupees?")
        if n > self.have(r):
            raise No("Not enough money.")
        self.gives(r, n)
        r["free"] -= int(n)
        self.book(r, -n, f"Gave money to {o['self']['name']}.")
        self.book(o, n, f"Money from {r['self']['name']}.")
        self.write(r, o)
        self.tell(o["user"], self.state(o))
        return self.state(r)

    # --- a business ---
    def owners(self, f):
        return [q for m in f["mates"] if (q := self.by_id(m["id"]))]

    def of(self, r):
        """His businesses."""
        return self.mine.get(r["id"], [])

    def has(self, r, i):
        """One more is his."""
        self.mine.setdefault(r["id"], []).append(i)
        r["firm"] = self.mine[r["id"]][0]

    def lost(self, r, i):
        """One of them is no longer his."""
        self.mine[r["id"]] = [k for k in self.of(r) if k != i]
        r["firm"] = self.mine[r["id"]][0] if self.mine[r["id"]] else None
        if not r["firm"]:
            del self.mine[r["id"]]

    def pick(self, r, i):
        """The business that is meant: the one he names, or the first."""
        if i is not None and i not in self.of(r):
            raise No("That is not your business any more.")
        return i or r["firm"]

    def near_(self, r, x, z):
        """Of his businesses the one nearest to a point, or nothing."""
        return min(self.of(r), key=lambda i: math.dist((self.firms[i]["x"], self.firms[i]["z"]), (x, z)), default=None)

    def sells(self, f, n):
        """Rupees that come into the till, as far as they fit. They count for the day."""
        n = max(0, min(LEVELS[f["level"]][3] - f["till"], n))
        if n:
            f["till"], f["took"], f["dirty"], day = f["till"] + n, f["took"] + n, True, self.day()
            if not f.get("days") or f["days"][-1][0] != day:
                f["days"] = [*f.get("days", []), [day, 0]][-7:]
            f["days"][-1][1] = round(f["days"][-1][1] + n, 2)
        return n

    def show(self, r, i=None):
        """A business of his as he sees it."""
        i = i or r["firm"]
        f = self.firms.get(i)
        if not f:
            return None
        names = {q["id"]: q for q in self.owners(f)}
        return {k: f[k] for k in ("kind", "name", "level", "staff", "x", "z", "face", "area", "took")} | dict(
            id=i, till=round(f["till"], 1), today=self.day(), days=f.get("days", []), jobs=f.get("jobs", True), crew=sorted(f.get("crew", {}).values(), reverse=True)[:8], boss=f["mates"][0]["id"] == r["id"], mates=[dict(id=m["id"], put=m["put"], name=names[m["id"]]["self"]["name"], on=names[m["id"]]["plays"]) for m in f["mates"] if m["id"] in names])

    def board(self, i):
        """What everybody in the street sees of a business."""
        f = self.firms.get(i)
        return f and dict(id=i, kind=f["kind"], name=f["name"], level=f["level"], x=f["x"], z=f["z"], face=f["face"])

    def boards(self):
        """All businesses of those who play, here or not: what stands in the streets, and who takes people on. Made anew when somebody asks, at most twice a minute."""
        if self.list[0] < self.clock():
            self.list = (self.clock() + 30, [dict(self.board(i), area=f["area"], jobs=f.get("jobs", True), who=f.get("who", ""), mates=[m["id"] for m in f["mates"]]) for i, f in self.firms.items()][-500:])
        return self.list[1]

    def told(self, f, but=None):
        for q in self.owners(f):
            if q["plays"] and q is not but:
                self.tell(q["user"], self.state(q))

    def spot(self, d, own=None):
        x, z, face = (number(d.get(k), -1e6, 1e6) for k in ("x", "z", "face"))
        if x is None or z is None or face is None:
            raise No("Where should it stand?")
        if o := next((f for i, f in self.firms.items() if i != own and math.dist((f["x"], f["z"]), (x, z)) < 5), None):
            raise No(f"{o['name']} has this spot already. Go a few steps on.")
        return dict(x=round(x, 2), z=round(z, 2), face=round(face, 3), area=clean(d.get("area") or "", 40) if not bad(str(d.get("area") or "")) else "")

    def quits(self, r):
        """He leaves all of them, with nothing."""
        rows, firms = {r["user"]: r}, []
        for i in list(self.of(r)):
            changed = self.part(r, i)
            rows.update({q["user"]: q for q in changed[0]})
            firms += changed[1]
        return list(rows.values()), firms

    def part(self, r, i, back=False):
        """He is no longer one of its owners. Alone he closes it; else it goes on with the others. back: he gets a half of what he put in. Returns the rows and businesses that changed."""
        f = self.firms.get(i)
        if not f:
            return [], []
        mine = next((m for m in f["mates"] if m["id"] == r["id"]), dict(put=0))
        f["mates"] = [m for m in f["mates"] if m["id"] != r["id"]]
        self.lost(r, i)
        if back and mine["put"]:
            self.book(r, mine["put"] // 2, f"Left {f['name']}, with a half of what was put in.")
        if not f["mates"]:
            del self.firms[i]
            return [r], [i]
        left = self.owners(f)
        for q in left:
            self.book(q, 0, f"{r['self']['name']} is no longer at {f['name']}.")
        return [r, *left], [i]

    def till(self, f):
        """What the till holds."""
        return LEVELS[f["level"]][3]

    def takings(self, f, bank=None):
        """Empties the till, in equal shares. bank: by the machine, into the current account of whoever has one, for one rupee in a hundred."""
        share, rows = int(f["till"]) // len(f["mates"]), self.owners(f)
        if share < 1:
            raise No("The till is empty.")
        f["till"] -= share * len(f["mates"])
        free, f["old"] = f.get("old", 0) / len(f["mates"]), 0  # from before there was a tax
        for q in rows:
            left = self.tax(q["user"], share, free)
            text = f"The takings of {f['name']}" if len(f["mates"]) == 1 else f"Your share of the takings of {f['name']}"
            text += f", after ₹{share - left:,} of tax" if left < share else ""
            if bank and (b := bank.b.get(q["user"])) and b["cur"] and not (b["loan"] and b["loan"].get("late")):
                n = left - math.ceil(left * bank.MACHINE)
                bank.put(b, "cur", n, text)
                q["free"] += n
                self.earned(q["user"], n)
            else:
                self.book(q, left, text + ".", True)
        return rows

    def sweep(self, i, bank):
        """The till is full, and one of its owners has a current account: the takings go to the bank by themselves."""
        f = self.firms[i]
        rows = self.takings(f, bank)
        f.pop("dirty", None)
        self.write(*rows, firms=[i], also=bank.rows(*[q["user"] for q in rows if q["user"] in bank.b]))
        for q in rows:
            if q["plays"]:
                self.tell(q["user"], dict(self.state(q), **(dict(bank=bank.show(q["user"]), say=f"The takings of {f['name']} went to your current account.") if (bank.b.get(q["user"]) or {}).get("cur") else {})))

    def do(self, user, key, d):
        """One step in the business."""
        r, what = self.hold(user, key), d.get("do")
        if what == "work":
            return self.works(r, d.get("firm"))
        i = None if what in ("open", "join", "refuse") else self.pick(r, d.get("firm"))
        f = self.firms.get(i)
        mine = next((m for m in f["mates"] if m["id"] == r["id"]), None) if f else None
        boss, rows = bool(f) and f["mates"][0] is mine, [r]
        if what == "open":
            kind = d.get("kind")
            if kind not in TRADES:
                raise No("Nobody can sell that here.")
            if len(self.of(r)) >= FIRMS:
                raise No(f"{FIRMS} businesses are enough for one person.")
            if (cost := TRADES[kind][0]) > self.have(r):
                raise No(f"That costs ₹{cost:,}.")
            at, called = self.spot(d), name_of(d.get("name"), 28, "")
            if not called:
                raise No("It needs a name.")
            i = secrets.token_hex(5)
            f = self.firms[i] = dict(kind=kind, name=called, level=0, staff=0, till=0.0, took=0.0, mates=[dict(id=r["id"], put=cost)], who=r["self"]["name"], **at)
            self.has(r, i)
            self.book(r, -cost, f"Opened a business: {called}.")
        elif what == "join":
            fid, who, until = self.asked.pop(r["id"], (None, None, 0))
            f = self.firms.get(fid)
            if not f or until < self.clock() or len(f["mates"]) >= MATES:
                raise No("That offer is over.")
            if fid in self.of(r) or len(self.of(r)) >= FIRMS:
                raise No(f"{FIRMS} businesses are enough for one person.")
            i = fid
            self.has(r, i)
            f["mates"].append(dict(id=r["id"], put=0))
            for q in self.owners(f):
                self.book(q, 0, f"{r['self']['name']} runs {f['name']} with you now." if q is not r else f"You run {f['name']} now, with {', '.join(m['self']['name'] for m in self.owners(f) if m is not r)}.")
                rows.append(q)
        elif what == "refuse":
            self.asked.pop(r["id"], None)
            return self.state(r)
        elif not f:
            raise No("You have no business.")
        elif what == "grow":
            if f["level"] + 1 >= len(LEVELS):
                raise No("It cannot grow any further.")
            if (cost := LEVELS[f["level"] + 1][0]) > self.have(r):
                raise No(f"That costs ₹{cost:,}.")
            f["level"] += 1
            mine["put"] += cost
            self.book(r, -cost, f"{f['name']} has grown.")
        elif what == "hire":
            n = number(d.get("n"), -40, 40)
            f["staff"] = max(0, min(LEVELS[f["level"]][2], f["staff"] + int(n or 0)))
        elif what == "empty":
            rows += self.takings(f)
        elif what == "ask":
            o = self.by_id(d.get("to")) if isinstance(d.get("to"), str) else None
            if not boss:
                raise No("Only who opened it can take somebody in.")
            if not o or o is r or not o["plays"] or not self.near(r["id"], o["id"]):
                raise No("Stand beside each other first.")
            if i in self.of(o) or len(self.of(o)) >= FIRMS:
                raise No(f"{o['self']['name']} {'runs it with you already' if i in self.of(o) else 'has enough businesses'}.")
            if len(f["mates"]) >= MATES:
                raise No(f"{MATES} people can run it together, not more.")
            self.asked[o["id"]] = (i, r["id"], self.clock() + 90)
            self.tell(o["user"], dict(ask=dict(firm=f["name"], kind=f["kind"], who=r["self"]["name"])))
            return self.state(r)
        elif what == "leave" and not boss:
            rows, _ = self.part(r, i, True)
        elif not boss:
            raise No("Only who opened it can do that.")
        elif what == "jobs":
            f["jobs"] = d.get("on") is True
        elif what == "drop":
            o = next((q for q in self.owners(f) if q["id"] == d.get("who") and q is not r), None)
            if not o:
                raise No("Nobody of that name is there.")
            rows, _ = self.part(o, i, True)
            self.tell(o["user"], self.state(o))
        elif what == "move":
            f.update(self.spot(d, i))
        elif what == "sell":
            whole, put = worth(f), sum(m["put"] for m in f["mates"]) or 1
            for q in self.owners(f):
                m = next(m for m in f["mates"] if m["id"] == q["id"])
                till = f["till"] / len(f["mates"])
                self.book(q, whole * m["put"] / put + self.tax(q["user"], int(till), f.get("old", 0) / len(f["mates"])), f"Sold {f['name']}.")
                self.lost(q, i)
                rows.append(q)
            del self.firms[i]
        else:
            raise No("Nothing like that can be done here.")
        rows = list({q["user"]: q for q in rows}.values())
        mates = [q for q in {q["user"]: q for q in (*rows, *self.owners(f))}.values() if q is not r and q["plays"]]
        f.pop("dirty", None)
        self.write(*rows, firms=[i])
        for q in mates:
            self.tell(q["user"], self.state(q))
        return self.state(r)

    def works(self, r, i):
        """A shift at the business of somebody else is over. The customers pay for it, as everywhere: the wage, and something into the till of the owner, also while he is away."""
        f, now = self.firms.get(i) if isinstance(i, str) else None, self.clock()
        if not f:
            raise No("This business is not there any more.")
        if i in self.of(r):
            raise No("Nobody is his own employee.")
        if not f.get("jobs", True):
            raise No(f"{f['name']} needs nobody now.")
        if not crowd(f["kind"], self.hour()) and not crowd(f["kind"], (self.hour() - .2) % 24):  # whoever began before it closed has worked
            raise No("It opens again at six.")
        if not self.stands(r["id"], f):
            raise No("Go to the counter first.")
        if now - r.get("shift", 0) < SHIFT:
            raise No("One shift after the other.")
        crew = f.setdefault("crew", {})
        n = crew.get(r["id"], (0,))[0]
        pay = round(JOBS[f["level"]] * next((k for least, k in BETTER if n >= least), 1) * self.pays())
        r["shift"] = now
        if r["id"] not in crew and len(crew) >= 40:
            del crew[min(crew, key=lambda k: crew[k][0])]
        crew[r["id"]] = [n + 1, r["self"]["name"]]
        self.sells(f, pay * MORE)
        f["dirty"] = True
        self.book(r, pay, f"Worked a shift at {f['name']}.", True)
        return dict(self.state(r), jobs={i: n + 1})

    def tick(self, dt):
        """`dt` seconds of business, for those of whom an owner is playing. Wages go off what comes in."""
        hour, air, index = self.hour(), self.air(), self.index()
        for i in {i for r in self.on.values() if r["plays"] for i in self.of(r)}:
            f = self.firms[i]
            _, rate, people, _ = LEVELS[f["level"]]
            better = self.helps(i)
            n = (rate * index * weathers(f["kind"], f["level"], air) * TRADES[f["kind"]][1] * (1 + better) * min(1, (f["staff"] + self.serves(f) + (better > 0)) / people) * (c := crowd(f["kind"], hour)) - f["staff"] * WAGE * (c > 0)) * dt / 60
            if n > 0:
                self.sells(f, n)
