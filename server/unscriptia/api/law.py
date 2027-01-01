"""Theft, the police, the court and the jail of this city, for those who play.

Small by design: only from the pocket of somebody who plays just now, never from a bank, a home, a till or anybody who is away, and whoever reports it has his money back, caught or not. Nobody is hurt, and nobody
carries anything to hurt with. The server looks itself who stands where, and a sentence goes on while its man is away.
"""
import json
import math
import random

from ..world import layout
from .lives import No

LEAST, SHARE, MOST = 300, (.04, .12), 400  # a pocket with less is left alone; the part of it that fingers find; and never more than this
WAIT, GUARD = 300, 1800  # seconds until the same hand can try again, and in which nobody tries the same pocket twice
REPORT = 600  # as long one can call the police about it
CHASE, AWAY = 45, 140  # seconds until the police are there, and the metres that are far enough by then
WANTED, POST = 900, 45  # seconds of play in which every police post knows the face, and how near is too near
SHORT, LONG = 120, 600  # a sentence, in real seconds
FINE, AGAIN = 400, .6  # rupees beside twice the loot, and what each earlier case adds to it
FORGET = 14 * 86400  # after two weeks without a case nobody speaks of it
SHIFT, WAGE, OFF = 40, 60, 25  # work inside: seconds, rupees, and the seconds less to sit
MILD = .6  # for whoever owns up
POSTS = [dict(id=k, x=layout.PLACES[k]["x"], z=layout.PLACES[k]["z"], name=layout.PLACES[k]["name"]) for k in layout.POLICE.values()]
JAIL = "r:jail:"  # behind it the police post at which its gate is: those who are caught in one part of the city sit together


def post(x, z):
    """The nearest police post."""
    return min(POSTS, key=lambda q: (q["x"] - x) ** 2 + (q["z"] - z) ** 2)


class Law:
    def __init__(self, lives, players, seed=None):
        self.lives, self.players, self.r = lives, players, random.Random(seed)
        self.p = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM laws")}
        self.hot = {}  # thief: the case that is not yet before the court
        self.tried, self.safe = {}, {}  # when a hand has last been in a pocket, and a pocket last had one in it
        closes = lives.closes
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]

    # --- rows ---
    def of(self, user):
        return self.p.setdefault(user, dict(n=0, last=0, out=0, case=None, calm=False, turned=0, did=[0, 0]))

    def rows(self, *users):
        return [("INSERT INTO laws(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", (u, json.dumps(self.p[u], separators=(",", ":")))) for u in users]

    def closes(self, user, gone=False):
        """A new life does not open the door of the jail; only when the login is gone is all of it gone."""
        if not gone:
            return []
        self.p.pop(user, None)
        return [("DELETE FROM laws WHERE user=?", (user,))]

    def player(self, pid):
        return next((p for p in self.players.on.values() if p.id == pid and p.row), None)

    def jailed(self, user):
        return max(0, self.p.get(user, {}).get("out", 0) - self.lives.clock())

    def record(self, user):
        """Earlier cases that still count."""
        d = self.of(user)
        return 0 if self.lives.clock() - d["last"] > FORGET else d["n"]

    # --- how it stands ---
    def show(self, user, pid):
        now, d, hot = self.lives.clock(), self.of(user), self.hot.get(pid)
        out = dict(calm=d["calm"], record=self.record(user))
        if left := round(self.jailed(user)):
            out["jail"] = dict(left=left, bail=self.bail(d, left), at=d.get("at") or POSTS[0]["id"])
        if d["case"]:
            out["case"] = {k: d["case"][k] for k in ("who", "n", "seen", "fine", "secs")}
        if hot and now < hot["until"]:
            out["wanted"] = dict(left=round(hot["until"] - now), **(dict(police=max(0, round(hot["comes"] - now)), x=hot["x"], z=hot["z"]) if hot.get("comes") else {}))
        return out

    def tell(self, r, **what):
        self.lives.tell(r["user"], dict(self.lives.state(r), law=dict(self.show(r["user"], r["id"]), **what)))

    def bail(self, d, left):
        return int(200 + left * 2)

    # --- theft ---
    def beside(self, r, pid):
        o = self.lives.by_id(pid) if isinstance(pid, str) else None
        p, q = self.player(r["id"]), o and self.player(o["id"])
        if not o or o is r or not q or not p or p.place != q.place or p.place.startswith(JAIL) or math.dist((p.x, p.z), (q.x, q.z)) > 5:
            raise No("Stand beside each other first.")
        return o, p, q

    def steal(self, r, pid):
        """A hand in the pocket of somebody beside him: a few rupees, or nothing and a loud word."""
        o, p, q = self.beside(r, pid)
        now, me, his = self.lives.clock(), self.of(r["user"]), self.of(o["user"])
        if me["calm"] or his["calm"]:
            raise No("You have promised to leave pockets alone." if me["calm"] else f"{o['self']['name']} keeps out of such things. Nobody can take anything there.")
        if me["case"] or r["id"] in self.hot:
            raise No("The police are looking for you already.")
        if now < self.tried.get(r["user"], 0) + WAIT:
            raise No("Your hands are shaking. Not again so soon.")
        pocket = self.lives.have(o)
        if pocket < LEAST or o["life"].get("earned", 0) < 3000 or now < self.safe.get(o["user"], 0) + GUARD:
            raise No("There is nothing to be had there.")
        self.tried[r["user"]], self.safe[o["user"]] = now, now
        if len(self.tried) > 5000:
            self.tried, self.safe = ({k: v for k, v in d.items() if now - v < GUARD} for d in (self.tried, self.safe))
        seen = sum(1 for w in self.players.on.values() if w.row and w is not p and w is not q and w.place == p.place and math.dist((w.x, w.z), (p.x, p.z)) < 25)
        felt = self.r.random() < .35 + .1 * min(3, seen)
        if felt:  # he turns round in time
            self.tell(o, say=f"{r['self']['name']} had a hand in your pocket! Nothing is gone.", felt=r["id"])
            self.stir(r, o, 0, seen + 1, p)
            return dict(self.show(r["user"], r["id"]), say="Caught in the act: your hand is empty. Get away from here.")
        n = int(min(MOST, pocket * self.r.uniform(*SHARE)))
        self.lives.book(o, -n, "Gone from your pocket.", own=True)
        self.lives.book(r, n, "Out of somebody else's pocket.", own=True)  # it can be given to nobody
        self.lives.write(r, o)
        self.stir(r, o, n, seen, p)
        self.tell(o, theft=dict(n=n, secs=REPORT))
        return dict(self.show(r["user"], r["id"]), say=f"₹{n}. Get away from here before the police come.")

    def stir(self, r, o, n, seen, p):
        now = self.lives.clock()
        self.hot[r["id"]] = dict(user=r["user"], of=o["user"], who=o["self"]["name"], n=n, seen=seen, at=now, until=now + WANTED, x=round(p.x), z=round(p.z), comes=0)
        d = self.of(r["user"])
        d["did"] = [d["did"][0] + 1, d["did"][1] + n]

    def report(self, r):
        """Whoever was robbed calls the police. His money is back at once; the thief owes it, whether they find him or not."""
        now = self.lives.clock()
        pid, hot = next(((i, h) for i, h in self.hot.items() if h["of"] == r["user"] and not h["comes"]), (None, None))
        if not hot or now > hot["at"] + REPORT:
            raise No("There is nothing to report any more.")
        t = self.lives.row(hot["user"])
        if hot["n"] and t:
            self.takes(t, hot["n"], "The police gave it back to its owner.")
            self.lives.book(r, hot["n"], "Back from the police.", own=True)
            self.lives.write(r, t)
        hot.update(comes=now + CHASE, until=max(hot["until"], now + WANTED))
        if p := self.player(pid):
            hot.update(x=round(p.x), z=round(p.z))  # where he was seen last
        if t and t["plays"]:
            self.tell(t, say=f"{r['self']['name']} has called the police. They are here in {CHASE} seconds: get {AWAY} metres away.")
        return dict(self.show(r["user"], r["id"]), say="The police are on their way." + (f" ₹{hot['n']} are yours again." if hot["n"] else ""))

    def takes(self, r, n, text):
        """Rupees that he has to give: what the pocket does not hold becomes a debt."""
        self.lives.book(r, -n, text)

    def tick(self):
        """Once in a while: are they there, and is he still near?"""
        if not self.hot:
            return
        now = self.lives.clock()
        for pid, h in list(self.hot.items()):
            p = self.player(pid)
            near = p and not p.place and any(math.dist((p.x, p.z), (q["x"], q["z"])) < POST for q in POSTS)
            if h["comes"] and p and (near or 0 < h["comes"] <= now < h["comes"] + 20 and math.dist((p.x, p.z), (h["x"], h["z"])) < AWAY):
                self.arrest(pid, h)
            elif now > h["until"]:
                del self.hot[pid]
                if (t := self.lives.on.get(h["user"])) and t["plays"]:
                    self.tell(t, say="Nobody is looking for you any more.")
            elif h["comes"] and now > h["comes"] + 20 and not h.get("lost"):
                h["lost"] = True
                if (t := self.lives.on.get(h["user"])) and t["plays"]:
                    self.tell(t, say="They have lost you. Keep away from every police post for a while.")

    def arrest(self, pid, h):
        del self.hot[pid]
        self.charge(h["user"], h["who"], h["n"], h["seen"])

    def charge(self, user, who, n, seen):
        d, k = self.of(user), 1 + AGAIN * min(4, self.record(user))
        d["case"] = dict(who=who, n=n, seen=seen, fine=int((FINE + 2 * n) * k / 10) * 10, secs=round(min(LONG, (SHORT + n / 4) * k)))
        t = self.lives.row(user)
        self.lives.write(also=self.rows(user))
        if t and t["plays"]:
            self.tell(t, say="The police have caught you. The judge is waiting.")

    # --- the court ---
    def plead(self, r, how, pays):
        """Owning up is milder. Who denies it is believed if hardly anybody has seen it. Then he pays, or sits."""
        d, now = self.of(r["user"]), self.lives.clock()
        c = d["case"]
        if not c:
            raise No("There is no case.")
        if how not in ("guilty", "not") or pays not in ("fine", "jail"):
            raise No("What do you say?")
        free = how == "not" and self.r.random() < (.5 if not c["seen"] else .2 if c["seen"] == 1 else .05)
        k = MILD if how == "guilty" else 1.25
        fine, secs = int(c["fine"] * k / 10) * 10, round(min(LONG, c["secs"] * k))
        if not free and pays == "fine" and self.lives.have(r) < fine:
            raise No(f"You do not have ₹{fine:,}.")
        d["case"] = None
        if free:
            self.lives.write(also=self.rows(r["user"]))
            return dict(self.show(r["user"], r["id"]), verdict=dict(free=True))
        d["n"], d["last"] = self.record(r["user"]) + 1, now
        if pays == "fine":
            self.lives.book(r, -fine, "A fine, by the court.")
        else:
            d["out"] = now + secs
            if p := self.player(r["id"]):
                d["at"] = post(*(p.street or (p.x, p.z)))["id"]
        self.lives.write(r, also=self.rows(r["user"]))
        return dict(self.show(r["user"], r["id"]), verdict=dict(free=False, **(dict(fine=fine) if pays == "fine" else dict(secs=secs))))

    # --- inside ---
    def work(self, r):
        """A shift in the workshop: a small wage, and a little less to sit."""
        d, now = self.of(r["user"]), self.lives.clock()
        if not self.jailed(r["user"]):
            raise No("You are free. There is better paid work outside.")
        if now < d.get("shift", 0) + SHIFT - 3:
            raise No("One shift after the other.")
        d["shift"], d["out"] = now, d["out"] - OFF
        self.lives.book(r, WAGE, "Worked in the jail workshop.", earned=True)
        self.lives.write(r, also=self.rows(r["user"]))
        return dict(self.show(r["user"], r["id"]), say=f"₹{WAGE}, and {OFF} seconds less to sit.")

    def frees(self, r, pid):
        """A friend who has come to see him pays, and he can go."""
        o = self.lives.by_id(pid) if isinstance(pid, str) else None
        p, q = self.player(r["id"]), o and self.player(o["id"])
        if not o or not p or not p.place.startswith(JAIL) or o is not r and (not q or q.place != p.place):
            raise No("Go and see them in jail first.")
        left = round(self.jailed(o["user"]))
        if not left:
            raise No("They are free already.")
        d, n = self.of(o["user"]), self.bail(self.of(o["user"]), left)
        if self.lives.have(r) < n:
            raise No(f"Bail costs ₹{n:,}.")
        d["out"] = 0
        self.lives.book(r, -n, "Bail." if o is r else f"Bail for {o['self']['name']}.")
        self.lives.write(r, o, also=self.rows(o["user"]))
        if o is not r:
            self.tell(o, say=f"{r['self']['name']} has paid your bail. You are free.")
        return dict(self.show(r["user"], r["id"]), say="You are free." if o is r else f"{o['self']['name']} is free.")

    def inside(self):
        """Who sits there now, of those who play: for whoever wants to visit somebody."""
        return [dict(id=p.id, name=p.name, left=round(self.jailed(p.user)), bail=self.bail(None, round(self.jailed(p.user))), at=self.of(p.user).get("at") or POSTS[0]["id"]) for p in self.players.on.values() if p.row and self.jailed(p.user)][:40]

    def do(self, user, key, d):
        r, what = self.lives.hold(user, key), d.get("do")
        if self.jailed(user) and what not in ("look", "work", "bail"):
            raise No("Not from in here.")
        if what == "look":
            return dict(self.show(user, r["id"]), inside=self.inside())
        if what == "steal":
            return self.steal(r, d.get("to"))
        if what == "report":
            return self.report(r)
        if what == "plead":
            return self.plead(r, d.get("say"), d.get("by"))
        if what == "work":
            return self.work(r)
        if what == "bail":
            return self.frees(r, d.get("to") or r["id"])
        if what == "calm":
            me, now = self.of(user), self.lives.clock()
            if now < me["turned"] + 3600:
                raise No("That can be changed once in an hour.")
            if r["id"] in self.hot or me["case"]:
                raise No("Not while the police are looking for you.")
            me["calm"], me["turned"] = d.get("on") is True, now
            self.lives.write(also=self.rows(user))
            return self.show(user, r["id"])
        raise No("That was not understood.")

