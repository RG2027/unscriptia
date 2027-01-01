"""Missions: small stories with places to go to, alone, with friends or with somebody of the city, paid in rupees of the game.

The server makes them out of the real places around a player, and looks itself whether he is there: a browser only says "now". Whoever has a mission in hand is remembered until the server starts again; what was done is kept.
"""
import json
import math
import random
import secrets

from ..world import layout
from .lives import No

REACH, PERSON = 30, 14  # metres to a place, and to somebody
FAST = 45  # nobody gets from one place to the next faster than this, in metres a second: the express trains do not
CREW, WAIT = 4, 90  # how many do one together, and the seconds in which a friend can say yes
MORE, FIRST, FULL = .25, 1.5, 3  # what each friend adds to the pay of everybody, and what the first few of a day bring
STEPS = ((60, 1.3, "Legend of the lanes"), (25, 1.2, "Known all over the city"), (8, 1.1, "Somebody one can rely on"), (0, 1, "New in this"))  # missions done, the pay, and what one is called
# key: title, who asks, the words, what kinds of place and how many, metres from here, metres between them, in order?, alone / friends / agent, and what it is done with
KINDS = {
    "tiffins": dict(title="Tiffins in time", who="Savita, who cooks for a whole lane", text="Three tiffins are still warm, and three people wait for them. Bring them round, one after the other, before they are cold.", ends=("office", "desk", "clinic", "college", "school", "police", "temple", "street", "wear", "sweets"), n=3, near=(150, 900), order=True, pace=2.2),
    "pictures": dict(title="Pictures for the paper", who="the picture desk of The Lamplight", text="Tomorrow's page two is empty. Stand before each of these places and take a picture, in any order you like.", ends=("park", "temple", "mall", "street", "college", "chai", "sweets"), n=3, near=(150, 2500), order=False, pace=1.8),
    "letter": dict(title="A letter across the city", who="a lawyer with ink on the sleeve", text="This has to be signed today, at the other end of the city, and the post is too slow. Take the train.", ends=("office", "desk", "college"), n=1, near=(6000, 24000), order=True, pace=5),
    "guest": dict(title="A guest to show around", who="somebody new in the city", text="Take one of your friends of the city along and show them two places that you like. They have to be with you at both.", ends=("park", "temple", "mall", "sweets", "cafe"), n=2, near=(150, 1500), order=True, pace=1, agent=True),
    "lost": dict(title="Somebody has lost this", who="the woman at the counter for lost things", text="A bunch of keys, and a name on the tag. Find the one to whom they belong: they are somewhere near, and they do not stand still.", ends=(), n=1, near=(40, 1800), order=True, pace=1.4, person=True),
    "lamps": dict(title="Lamps for the lane", who="the committee of the lane", text="Six lamps have been promised, by six shops. Share the way between you: each of you can fetch any of them. Then all meet where you began.", ends=("sweets", "cafe", "dine", "food", "chai", "wear", "clinic", "desk"), n=6, near=(60, 800), order=False, pace=1.6, crew=2, home=True),
    "bells": dict(title="Two bells at once", who="an old man who counts the minutes", text="Two doors, far from each other, and one wish: that somebody stands at both in the same minute. It takes two of you.", ends=("temple", "school", "park", "college", "chai"), n=2, near=(200, 1600), order=False, pace=1.3, crew=2, once=60),
}


def stop_of(k):
    p = layout.PLACES[k]
    out = p.get("d", 0) / 2 + 2.5  # before the door, not in the middle of the house
    return dict(k=k, name=p["name"], x=round(p["x"] + math.sin(p.get("face", 0)) * out, 1), z=round(p["z"] + math.cos(p.get("face", 0)) * out, 1))


PLACES = {}
for _k in layout.PLACES:
    if "_" in _k:
        PLACES.setdefault(_k.rsplit("_", 1)[1].rstrip("2"), []).append(stop_of(_k))


def apart(a, b):
    return math.dist((a["x"], a["z"]), (b["x"], b["z"]))


def way(x, z, stops):
    """Metres from here to one after the other."""
    here, n = dict(x=x, z=z), 0
    for s in stops:
        n, here = n + apart(here, s), s
    return n


class Missions:
    def __init__(self, engine, lives, players, ties):
        self.e, self.lives, self.players, self.ties = engine, lives, players, ties
        self.done = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM missions")}
        self.on, self.asks = {}, {}  # player: the mission in hand, one for all who do it together; who is asked: (mission, by whom, until)
        closes = lives.closes
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]

    # --- what was done ---
    def of(self, user):
        return self.done.setdefault(user, dict(n=0, day=0, today=0, k={}))

    def rows(self, user):
        return [("INSERT INTO missions(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", (user, json.dumps(self.done[user], separators=(",", ":"))))]

    def closes(self, user, gone=False):
        """A new life begins without a name, and without anything in hand."""
        self.done.pop(user, None)
        for pid, m in list(self.on.items()):
            if user in m["crew"].values():
                self.leaves(pid) if m["crew"].get(pid) == user else None
        return [("DELETE FROM missions WHERE user=?", (user,))]

    def rank(self, user):
        n = self.of(user)["n"]
        return next(s for s in STEPS if n >= s[0])

    def today(self, user):
        d = self.of(user)
        return d["today"] if d["day"] == self.e.day() else 0

    # --- making one ---
    def player(self, r):
        p = self.ties.player(r)
        if not p:
            raise No("Step into the city first.")
        return p

    def makes(self, kind, x, z, dice):
        """The stops of a mission that begins here, or None if there are no such places around."""
        q, (lo, hi) = KINDS[kind], KINDS[kind]["near"]
        if q.get("person"):
            near = [a for a in self.e.s["agents"].values() if a.get("resident") and not a.get("hidden") and not a["stopped"] and a["act"]["kind"] not in ("sleep", "rough", "hospital", "jail", "court", "film", "along", "build") and not a["act"].get("by") and not a["act"].get("ride") and lo < math.dist(self.e.pos(a)[:2], (x, z)) < hi]
            if not near:
                return None
            a = dice.choice(sorted(near, key=lambda a: a["id"]))
            ax, az, _ = self.e.pos(a)
            return [dict(k=a["id"], who=a["id"], name=a["name"], x=round(ax, 1), z=round(az, 1))]
        here = dict(x=x, z=z)
        out = []
        for wider in (1, 1.8, 3.2):  # at the edge of the city the next door is further away
            near = [s for end in q["ends"] for s in PLACES.get(end, ()) if lo < apart(s, here) < hi * wider]
            dice.shuffle(near)
            for s in near:  # no two of them at the same door
                if len(out) < q["n"] and all(apart(s, o) > max(50, lo * (.8 if q.get("once") else .4)) for o in out) and not any(s["name"] == o["name"] for o in out):
                    out.append(s)
            if len(out) == q["n"]:
                break
        if len(out) < q["n"]:
            return None
        if q["order"] or not q.get("crew"):  # the short way round
            here, left, turn = dict(x=x, z=z), out, []
            while left:
                here = min(left, key=lambda s: apart(s, here))
                left = [s for s in left if s is not here]
                turn.append(here)
            out = turn
        return out

    def offers(self, r):
        """What is asked for around him today. It stays the same until the next day of the city, or until he is somewhere else."""
        p, out = self.player(r), []
        x, z = p.street or (p.x, p.z)
        for kind in KINDS:
            dice = random.Random(f"{self.e.day()} {kind} {round(x / 400)} {round(z / 400)} {self.of(r['user'])['k'].get(kind, 0)}")
            if stops := self.makes(kind, x, z, dice):
                pay, secs = self.worth(kind, x, z, stops)
                out.append(dict(kind=kind, title=KINDS[kind]["title"], who=KINDS[kind]["who"], text=KINDS[kind]["text"], stops=[s["name"] for s in stops], far=round(way(x, z, stops)), pay=self.pays(r["user"], pay, 1), secs=secs, crew=KINDS[kind].get("crew", 1), agent=bool(KINDS[kind].get("agent"))))
        return out

    def worth(self, kind, x, z, stops):
        """Rupees for the way, and the seconds in which somebody on foot who knows the city is there; far away by train."""
        q = KINDS[kind]
        n = way(x, z, stops) + (apart(stops[-1], dict(x=x, z=z)) if q.get("home") else 0)
        secs = 900 + n / 8 if n > 5000 else 120 + n / q["pace"]
        return 150 + (min(n, 3000) * .35 + max(0, n - 3000) * .035) * (1.2 if q.get("crew") else 1), round(secs / 30) * 30

    def pays(self, user, n, crew):
        """What one of them gets: more with friends, more with a name in the city, and the first few of a day bring the most."""
        return int(n * (1 + MORE * (crew - 1)) * self.rank(user)[1] * (FIRST if self.today(user) < FULL else 1) / 10) * 10

    # --- how it stands ---
    def show(self, user, pid):
        m, (least, _, name), d = self.on.get(pid), self.rank(user), self.of(user)
        out = dict(n=d["n"], name=name, next=next((s[0] for s in reversed(STEPS) if s[0] > d["n"]), 0), left=max(0, FULL - self.today(user)))
        if m:
            q = KINDS[m["kind"]]
            out["on"] = dict(id=m["id"], kind=m["kind"], title=q["title"], text=q["text"], order=q["order"], once=q.get("once", 0), need=q.get("crew", 1), agent=bool(q.get("agent")), stops=[dict(s, got=m["got"].get(i)) for i, s in enumerate(self.stops(m))], crew=[dict(id=i, name=self.lives.row(u)["self"]["name"]) for i, u in m["crew"].items()], left=max(0, round(m["until"] - self.lives.clock())), pay=self.pays(user, m["pay"], len(m["crew"])))
        return out

    def stops(self, m):
        if KINDS[m["kind"]].get("person"):  # he walks about
            s = m["stops"][0]
            if a := self.e.s["agents"].get(s["who"]):
                x, z, _ = self.e.pos(a)
                s.update(x=round(x, 1), z=round(z, 1))
        return m["stops"]

    def tell(self, m, but=None, **what):
        for pid, u in m["crew"].items():
            if pid != but:
                self.lives.tell(u, dict(mission=dict(self.show(u, pid), **what)))

    def leaves(self, pid):
        """One goes, and the others go on; whoever is too few for it goes on as well, and sees that it takes more."""
        m = self.on.pop(pid, None)
        if m:
            name = (q := self.lives.by_id(pid)) and q["self"]["name"]
            m["crew"].pop(pid, None)
            self.tell(m, say=f"{name} has left the mission." if name else "")

    def do(self, user, key, d):
        r, what, now = self.lives.hold(user, key), d.get("do"), self.lives.clock()
        pid = r["id"]
        m = self.on.get(pid)
        if m and now > m["until"] + 600:  # so late that nobody waits any more
            self.on.pop(pid)
            m["crew"].pop(pid, None)
            m = None
        if what == "look":
            return dict(self.show(user, pid), offers=self.offers(r) if not m else [])
        if what == "take":
            if m:
                raise No("One after the other: finish the one in hand, or give it up.")
            kind, p = d.get("kind"), self.player(r)
            if not isinstance(kind, str) or kind not in KINDS:
                raise No("Nobody asks for that.")
            x, z = p.street or (p.x, p.z)
            stops = self.makes(kind, x, z, random.Random(f"{self.e.day()} {kind} {round(x / 400)} {round(z / 400)} {self.of(user)['k'].get(kind, 0)}"))
            if not stops:
                raise No("There is nothing like that around here now.")
            pay, secs = self.worth(kind, x, z, stops)
            if KINDS[kind].get("home"):
                stops = [*stops, dict(k="home", name="Where you began", x=round(x, 1), z=round(z, 1))]
            self.on[pid] = dict(id=secrets.token_hex(4), kind=kind, by=pid, crew={pid: user}, stops=stops, got={}, at={}, last={pid: (now, x, z)}, until=now + secs, pay=pay)
        elif what == "drop":
            self.leaves(pid)
        elif what == "ask":
            o = self.lives.by_id(d.get("to")) if isinstance(d.get("to"), str) else None
            if not m:
                raise No("Take a mission first.")
            if not o or o is r or not o["plays"] or not self.lives.near(pid, o["id"]):
                raise No("Stand beside each other first.")
            if len(m["crew"]) >= CREW or KINDS[m["kind"]].get("person"):
                raise No("This one is not for more.")
            if o["id"] in self.on:
                raise No(f"{o['self']['name']} has a mission in hand already.")
            self.asks[o["id"]] = (m["id"], pid, now + WAIT)
            self.lives.tell(o["user"], dict(mission=dict(self.show(o["user"], o["id"]), ask=dict(id=pid, name=r["self"]["name"], title=KINDS[m["kind"]]["title"]))))
        elif what in ("yes", "no"):
            i, by, until = self.asks.pop(pid, ("", "", 0))
            m = self.on.get(by)
            if not m or m["id"] != i or until < now or len(m["crew"]) >= CREW or pid in self.on:
                raise No("That is over.")
            if what == "no":
                self.lives.tell(m["crew"][by], dict(mission=dict(self.show(m["crew"][by], by), say=f"{r['self']['name']} has no time just now.")))
            else:
                p = self.player(r)
                m["crew"][pid], m["last"][pid], self.on[pid] = user, (now, p.x, p.z), m
                self.tell(m, pid, say=f"{r['self']['name']} comes along.")
        elif what == "here":
            if not m:
                raise No("You have no mission in hand.")
            return self.here(r, m, now)
        else:
            raise No("That was not understood.")
        return self.show(user, pid)

    def here(self, r, m, now):
        """Is he where he has to be? The server looks for itself."""
        pid, q, p = r["id"], KINDS[m["kind"]], self.player(r)
        stops, last = self.stops(m), len(m["stops"]) - 1
        home = q.get("home")
        if len(m["crew"]) < q.get("crew", 1):
            raise No("This takes two of you. Stand beside a friend and ask them.")
        open_ = [i for i in range(len(stops)) if i not in m["got"]]
        if home and len(open_) > 1:
            open_ = [i for i in open_ if i != last]
        if q["order"]:
            open_ = open_[:1]
        i = next((i for i in open_ if math.dist((p.x, p.z), (stops[i]["x"], stops[i]["z"])) < (PERSON if stops[i].get("who") else REACH)), None)
        if i is None:
            raise No("It is not here. Follow the arrow.")
        t, x, z = m["last"].get(pid, (now - 5, p.x, p.z))
        if math.dist((x, z), (p.x, p.z)) > FAST * (now - t) + 60:
            raise No("Nobody gets there that fast.")
        if q.get("agent"):
            if not self.ties.with_(pid):
                raise No("Your guest has to be with you. Ask one of your friends of the city to come along.")
        if home and i == last and any(math.dist((o.x, o.z), (stops[i]["x"], stops[i]["z"])) > 2 * REACH for c in m["crew"] if (o := self.ties.by_id(c))):
            raise No("Wait until all of you are here.")
        m["last"][pid] = (now, p.x, p.z)
        m["got"][i], m["at"][i] = pid, now
        say = ""
        if q.get("once") and len(m["got"]) == len(stops):  # both at once, and two different people
            if max(m["at"].values()) - min(m["at"].values()) > q["once"] or len(set(m["got"].values())) < 2:
                first = min(m["at"], key=lambda k: m["at"][k])
                del m["got"][first], m["at"][first]
                say = "Too far apart in time. Somebody has to be at the other one again, within a minute."
        if q.get("person"):
            a = self.e.s["agents"].get(stops[i]["who"])
            if a and a["act"]["kind"] not in ("sleep", "rough"):
                self.ties.says(a, ("My keys! I have been looking everywhere. Thank you, {you}.", "You have found them, {you}? I owe you a chai."), you=self.ties.first(r))
                self.ties.warmer(r, a, "help", 2)
        elif q.get("agent"):
            for a in self.ties.with_(pid):
                self.ties.warmer(r, a, f"shown{i}")
        if len(m["got"]) < len(stops):
            self.tell(m, pid, say=say or (f"{r['self']['name']}: {stops[i]['name']}." if len(m["crew"]) > 1 else ""))
            return dict(self.show(r["user"], pid), got=stops[i]["name"], **(dict(say=say) if say else {}))
        return self.ends(r, m, now)

    def ends(self, r, m, now):
        """Done: each who is still there is paid. Late, it is a half."""
        late, out, crew = now > m["until"], None, dict(m["crew"])
        m["crew"] = {}
        for pid, u in crew.items():
            self.on.pop(pid, None)
            if not (o := self.lives.row(u)):
                continue
            n = self.pays(u, m["pay"], len(crew)) // (2 if late else 1)
            d, before = self.of(u), self.rank(u)[2]
            d.update(n=d["n"] + 1, today=self.today(u) + 1, day=self.e.day())
            d["k"][m["kind"]] = d["k"].get(m["kind"], 0) + 1
            self.lives.book(o, n, f"{KINDS[m['kind']]['title']}: done{', but late' if late else ''}.", earned=True)
            self.lives.write(o, also=self.rows(u))
            name = self.rank(u)[2]
            end = dict(title=KINDS[m["kind"]]["title"], n=n, late=late, **(dict(name=name) if name != before else {}))
            if o["user"] == r["user"]:
                out = dict(self.show(u, pid), end=end)
            else:
                self.lives.tell(u, dict(self.lives.state(o), mission=dict(self.show(u, pid), end=end)))
        return out
