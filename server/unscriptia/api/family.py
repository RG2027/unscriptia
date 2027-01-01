"""Families among those who play: up to four who both sides agreed to it, a common purse if everybody wants one, children from the children's home who grow up with them, and heirs.

Nobody owes anybody anything here. Whoever wants to leave leaves with one press, and money stays apart unless all have said yes. Children are never played by anybody: they are a few lines that grow up, they are always well, and if nobody
has time for them the school and a grandmother do the rest. What somebody leaves behind is never more than he has earned himself, and a part of it is lost each time, so that nobody gets rich by dying.
"""
import json
import random
import secrets

from .lives import No, number, worth

MATES, KIDS, YEAR, FIRST, GROWN = 4, 2, 900, 6, 18  # how many; children of one family; seconds of play that a year of a child takes; how old it comes and when it is grown
COST, CARE = 400, ("school", "read", "park")  # a year at school, and what can be done with a child once in each of its years. As in web/src/play/family.ts
HEIR, AGAIN = .7, .5  # what reaches an heir of what somebody leaves, and what a child of one's own takes into the next life
NAMES = ("Anvi", "Kabir", "Meher", "Ishaan", "Sara", "Veer", "Tara", "Zoravar", "Diya", "Arnav", "Noor", "Rehan")
TRADES = (("teacher", 2), ("nurse", 2), ("engineer", 3), ("doctor", 4), ("painter", 1), ("shopkeeper", 0), ("train driver", 1), ("cook", 0))  # what becomes of a child, and how much care it takes at least, in fives
GIFT = 250  # what a grown child sends home in a week of the city


def age(k):
    """How old a child is: a year for each quarter of an hour that somebody of its family has played."""
    return FIRST + int(k["t"] // YEAR)


class Family:
    def __init__(self, engine, lives, players, bank, goods, shares, seed=None):
        self.e, self.lives, self.players, self.bank, self.goods, self.shares, self.r = engine, lives, players, bank, goods, shares, random.Random(seed)
        rows = {r["id"]: json.loads(r["data"]) for r in lives.store.all("SELECT id,data FROM families")}
        self.f = {i[2:]: d for i, d in rows.items() if i[:2] == "f:"}
        self.p = {i[2:]: d for i, d in rows.items() if i[:2] == "p:"}  # player: whom he has named as heir, and what waits for him
        self.of = {m: i for i, f in self.f.items() for m in f["mates"]}
        self.asks, self.fresh, self.dying = {}, set(), {}
        closes, anew = lives.closes, lives.anew
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]

        def again(user, key):
            r = lives.hold(user, key)
            self.dying[user] = (r["free"], self.estate(r))
            try:
                out = anew(user, key)
            finally:
                self.dying.pop(user, None)
            self.pays(r["id"])
            for i in list(self.p):
                self.pays(i)
            return dict(out, **lives.state(r), got=r["life"].get("got", 0))
        lives.anew = again

    # --- rows ---
    def rows(self, *ids):
        out = []
        for i in ids:
            d = (self.f if i[:2] == "f:" else self.p).get(i[2:])
            out.append(("INSERT INTO families(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", (i, json.dumps(d, separators=(",", ":"), ensure_ascii=False))) if d is not None else ("DELETE FROM families WHERE id=?", (i,)))
        return out

    def me(self, pid):
        return self.p.setdefault(pid, dict(heir="", due=0))

    def keep(self):
        """Children that have grown a little: to the disk now and then."""
        if self.fresh:
            ids, self.fresh = ["f:" + i for i in self.fresh], set()
            self.lives.write(also=self.rows(*ids))

    # --- what somebody leaves behind ---
    def estate(self, r):
        """Accounts, homes, vehicles, shares and his own businesses, less what he owes."""
        things = sum(self.goods.back(q) for q in self.goods.g.get(r["user"], {}).get("own", []) if q["k"] in ("home", "scooter", "auto", "car", "vayu", "mahal"))
        firms = sum(worth(f) + f["till"] for i in self.lives.of(r) if (f := self.lives.firms.get(i)) and len(f["mates"]) == 1)
        return max(0, int(self.bank.worth(r["user"]) + things + firms + self.shares.worth(r["user"])))

    def heirs(self, pid):
        """Whom he can name: those of his family, and a child of it that is grown."""
        f = self.f.get(self.of.get(pid))
        return [*[m for m in f["mates"] if m != pid], *["kid:" + k["id"] for k in f["kids"] if age(k) >= GROWN]] if f else []

    def closes(self, user, gone=False):
        """A life is over, or a login is gone. What is left of the life is written down for the heir in the same step."""
        r = self.lives.row(user)
        if not r:
            return []
        pid, ids = r["id"], []
        if user in self.dying and not gone:
            free, left = self.dying[user]
            heir, left = self.me(pid)["heir"], min(free, left)  # never more than he has earned himself: the first four thousand rupees of a life do not come back
            if left > 0 and heir in self.heirs(pid):
                to = pid if heir[:4] == "kid:" else heir
                n = int(left * (AGAIN if to == pid else HEIR))
                if n > 0:
                    self.me(to)["due"] += n
                    self.me(to)["from"] = r["self"]["name"]
                    ids.append("p:" + to)
        if gone:
            ids += self.parts(pid, tell=True)
            self.p.pop(pid, None)
            ids.append("p:" + pid)
            for i, q in self.p.items():
                if q["heir"] == pid:
                    q["heir"] = ""
                    ids.append("p:" + i)
        return self.rows(*dict.fromkeys(ids))

    def pays(self, pid):
        """What waits for an heir reaches him, also while he is away. It is his, but not earned, so he cannot hand it on."""
        q, r = self.p.get(pid), self.lives.by_id(pid)
        if not q or not q["due"] or not r:
            return
        n, q["due"] = q["due"], 0
        self.lives.book(r, n, f"{q.pop('from', 'Somebody')} has left you this.", own=True)
        self.lives.write(r, also=self.rows("p:" + pid))
        if r["plays"]:
            self.tell(pid)

    # --- one another ---
    def name(self, pid):
        r = self.lives.by_id(pid)
        return r["self"]["name"] if r else ""

    def tell(self, pid, **what):
        r = self.lives.by_id(pid)
        if r and r["plays"]:
            self.lives.tell(r["user"], dict(self.lives.state(r), family=dict(self.show(pid), **what)))

    def tells(self, f, but=None, **what):
        for m in f["mates"]:
            if m != but:
                self.tell(m, **what)

    def parts(self, pid, tell=False):
        """He goes, and takes out of the common purse what is his part of it. The children stay with those who stay."""
        i = self.of.pop(pid, None)
        if not i:
            return []
        f = self.f[i]
        f["mates"].remove(pid)
        ids = ["f:" + i, *self.splits(f, pid)]
        for m in [pid, *f["mates"]]:  # an heir is somebody of the family
            if self.p.get(m, {}).get("heir") and self.p[m]["heir"] not in self.heirs(m):
                self.p[m]["heir"] = ""
                ids.append("p:" + m)
        if not f["mates"]:
            del self.f[i]
        elif tell:
            self.tells(f, say=f"{self.name(pid)} has left the family.")
        return ids

    def splits(self, f, pid):
        """His part of the purse, by what each has put into it."""
        put = f["put"]
        mine, all_ = put.pop(pid, 0), 0
        all_ = mine + sum(put.values())
        n = f["purse"] if not f["mates"] else int(f["purse"] * mine / all_) if all_ else 0
        f["yes"] = [m for m in f["yes"] if m != pid]
        f["purse"] -= n
        if n and (r := self.lives.by_id(pid)):
            self.lives.book(r, n, "Your part of the common purse.", own=True)
            self.lives.write(r)
        return []

    # --- time of play ---
    def tick(self, dt):
        """Children grow while somebody of the family plays, and stand still while all are away."""
        for i in {self.of[r["id"]] for r in self.lives.on.values() if r["plays"] and r["id"] in self.of}:
            for k in self.f[i]["kids"]:
                if (was := age(k)) < GROWN:
                    k["t"] += dt
                    self.fresh.add(i)
                    if age(k) > was:
                        k["did"] = []
                        if age(k) >= GROWN:
                            k["trade"], k["day"] = self.r.choice([t for t, need in TRADES if k["good"] >= need * 5] or ["cook"]), self.e.day()
                            self.tells(self.f[i], say=f"{k['name']} is grown up now, and becomes {'an' if k['trade'][0] in 'aeiou' else 'a'} {k['trade']}.")

    # --- what one sees ---
    def show(self, pid):
        q, f = self.p.get(pid, {}), self.f.get(self.of.get(pid))
        if not f:
            return dict(mates=[], heir="")
        homes = [dict(x=h["x"], z=h["z"], at=h.get("at", ""), who=self.name(m)) for m in f["mates"] if m != pid and (r := self.lives.by_id(m)) for h in self.goods.g.get(r["user"], {}).get("own", []) if h["k"] == "home"]
        return dict(mates=[dict(id=m, name=self.name(m), on=any(p.id == m and p.row for p in self.players.on.values())) for m in f["mates"] if m != pid], since=f["day"], purse=f["purse"] if len(f["yes"]) == len(f["mates"]) else None, yes=pid in f["yes"], said=len(f["yes"]), mine=f["put"].get(pid, 0),
                    kids=[dict(id=k["id"], name=k["name"], age=age(k), did=k["did"], good=k["good"], trade=k.get("trade", "")) for k in f["kids"]], homes=homes, heir=q.get("heir", ""))

    def do(self, user, key, d):
        r, what, now = self.lives.hold(user, key), d.get("do"), self.lives.clock()
        pid, i = r["id"], self.of.get(r["id"])
        f, more, ids = self.f.get(i), {}, []
        if what == "look":
            pass
        elif what == "ask":
            o = self.lives.by_id(d.get("to")) if isinstance(d.get("to"), str) else None
            if not o or o is r or not o["plays"] or not self.lives.near(pid, o["id"]):
                raise No("Stand beside each other first.")
            if o["id"] in self.of:
                raise No(f"{o['self']['name']} has a family already.")
            if f and len(f["mates"]) >= MATES:
                raise No("Four are enough for one family.")
            self.lives.bothers(r, o)
            self.asks[o["id"]] = (pid, now + 90)
            self.tell(o["id"], ask=r["self"]["name"])
        elif what in ("yes", "no"):
            by, until = self.asks.pop(pid, ("", 0))
            o = self.lives.by_id(by) if by else None
            if not o or until < now:
                raise No("That is over.")
            if what == "no":
                self.lives.refuses(pid, by)
                self.tell(by, say=f"{r['self']['name']} would rather not.")
            else:
                j = self.of.get(by)
                if f or j and len(self.f[j]["mates"]) >= MATES:
                    raise No("That is over.")
                if not j:
                    j = secrets.token_hex(4)
                    self.f[j], self.of[by] = dict(mates=[by], day=self.e.day(), purse=0, put={}, yes=[], kids=[]), j
                self.f[j]["mates"].append(pid)
                self.of[pid] = j
                if self.f[j]["purse"]:  # a new one has not said yes to the purse, so it is closed until he has
                    more["say"] = "They have a common purse. It opens again when you agree to it."
                ids.append("f:" + j)
                self.tells(self.f[j], but=pid, say=f"{r['self']['name']} is of the family now.")
        elif what == "found" and not f:  # alone with a child is a family too
            i = secrets.token_hex(4)
            self.f[i], self.of[pid] = dict(mates=[pid], day=self.e.day(), purse=0, put={}, yes=[], kids=[]), i
            ids.append("f:" + i)
        elif not f:
            raise No("You have no family here yet.")
        elif what == "leave":
            ids += self.parts(pid, tell=True)
        elif what == "purse":
            if d.get("on") is True and pid not in f["yes"]:
                f["yes"].append(pid)
            elif d.get("on") is False and pid in f["yes"]:
                f["yes"].remove(pid)
            ids.append("f:" + i)
            self.tells(f, but=pid)
        elif what in ("put", "take"):
            n = number(d.get("n"), 1, 1e9)
            if len(f["yes"]) < len(f["mates"]) or len(f["mates"]) < 2:
                raise No("Everybody of the family has to agree to a common purse first.")
            if n is None or n != int(n):
                raise No("How many rupees?")
            n = int(n)
            if what == "put":
                if n > self.lives.have(r):
                    raise No("Not enough money.")
                self.lives.gives(r, n)
                r["free"] -= n
                self.lives.book(r, -n, "Into the common purse.")
                f["purse"] += n
                f["put"][pid] = f["put"].get(pid, 0) + n
            else:
                if n > f["purse"]:
                    raise No("There is not as much in it.")
                f["purse"] -= n
                f["put"][pid] = f["put"].get(pid, 0) - n
                if f["put"][pid] < 0:  # what he takes beyond his own part is given to him by the others, each by what he has in it
                    over, f["put"][pid] = -f["put"][pid], 0
                    rest = sum(f["put"].values())
                    f["put"] = {m: max(0, v - over * v / rest) if rest else 0 for m, v in f["put"].items()}
                self.lives.book(r, n, "Out of the common purse.", own=True)
            f["put"] = {m: v for m, v in f["put"].items() if v > .01}
            self.lives.write(r, also=self.rows("f:" + i))
            self.tells(f, but=pid, say=f"{r['self']['name']} {'put' if what == 'put' else 'took'} ₹{n:,} {'into' if what == 'put' else 'out of'} the common purse.")
        elif what == "child":
            if len(f["kids"]) >= KIDS:
                raise No("Two children are enough.")
            if not any(q["k"] == "home" for m in f["mates"] if (o := self.lives.by_id(m)) for q in self.goods.g.get(o["user"], {}).get("own", [])) and not r["life"].get("room"):
                raise No("A child needs a home. Rent a room or buy one first.")
            had = {k["name"] for k in f["kids"]}
            f["kids"].append(dict(id=secrets.token_hex(3), name=self.r.choice([n for n in NAMES if n not in had]), t=0, did=[], good=0))
            ids.append("f:" + i)
            self.tells(f, but=pid, say=f"{f['kids'][-1]['name']} has come to live with you.")
        elif what in CARE:
            k = next((k for k in f["kids"] if k["id"] == d.get("kid")), None)
            if not k or age(k) >= GROWN:
                raise No("No child of that name is at home.")
            if what in k["did"]:
                raise No("Once in a year is enough. Time goes on while you play.")
            if what == "school":
                if self.lives.have(r) < COST:
                    raise No("Not enough money.")
                self.lives.book(r, -COST, f"A year at school for {k['name']}.")
                self.lives.write(r)
            k["did"] = [*k["did"], what]
            k["good"] += 1
            ids.append("f:" + i)
        elif what == "gifts":
            n = 0
            for k in f["kids"]:
                if age(k) >= GROWN and (weeks := (self.e.day() - k["day"]) // 7) > 0:
                    k["day"] += weeks * 7
                    n += min(4, weeks) * GIFT
            if not n:
                raise No("Nothing has come yet. They write once in a week of the city.")
            self.lives.book(r, n, "From the children, who are well.", own=True)
            self.lives.write(r, also=self.rows("f:" + i))
        elif what == "heir":
            to = d.get("to")
            if to and to not in self.heirs(pid):
                raise No("An heir is somebody of your family, or a child of it that is grown up.")
            self.me(pid)["heir"] = to or ""
            ids.append("p:" + pid)
        else:
            raise No("That was not understood.")
        if ids:
            self.lives.write(also=self.rows(*dict.fromkeys(ids)))
        return dict(self.show(pid), **more)
