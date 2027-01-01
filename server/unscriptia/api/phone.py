"""The phone of those who play: contacts, money from one to another over any distance, and calls.

A call is a few words that are written beforehand, chosen by who calls and by who answers. Nobody speaks, nobody types, and only people who have swapped numbers while they stood beside each other can reach one another;
each of them can end that at any time. Money goes from the savings account of the one to that of the other, only what somebody has earned himself, and never more than a hundred thousand rupees in a day of the city.
"""
import json

from .lives import No, number

DAY, CONTACTS, LOG, RINGS, PAUSE = 100000, 60, 40, 25, 8  # rupees a day; people; lines that are kept; seconds until nobody answers; and between two calls
SAYS = ("come", "where", "work", "ride", "thanks", "bye")  # what one can say, in the words of web/src/play/phone.ts
ANSWERS = ("coming", "later", "here", "yes", "no", "welcome")


class Phone:
    def __init__(self, engine, lives, bank, players):
        self.e, self.lives, self.bank, self.players = engine, lives, bank, players
        self.p = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM phones")}
        self.asks, self.calls, self.called, self.spent = {}, {}, {}, {}  # who wants whose number; who rings where; the last call of somebody; rupees of a day

    # --- rows ---
    def of(self, user):
        return self.p.setdefault(user, dict(c=[], no=[], log=[]))

    def rows(self, *users):
        return [("INSERT INTO phones(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", (u, json.dumps(self.p[u], separators=(",", ":"), ensure_ascii=False))) for u in users if u in self.p]

    def line(self, user, k, who, n=0, text=""):
        p = self.of(user)
        p["log"] = [*p["log"], dict(d=self.e.day(), k=k, who=who, n=int(n), t=text)][-LOG:]

    def show(self, user):
        out = []
        for i in self.of(user)["c"]:
            if q := self.lives.by_id(i):
                out.append(dict(id=i, name=q["self"]["name"], on=q["plays"]))
        left = DAY - self.today(user)
        return dict(contacts=out, log=self.of(user)["log"][::-1], left=left)

    def today(self, user):
        d, n = self.spent.get(user, (0, 0))
        return n if d == self.e.day() else 0

    def tell(self, user, **what):
        self.lives.tell(user, dict(phone=dict(self.show(user), **what)))

    def forget(self, user, pid):
        """The login is gone: nobody has this number any more."""
        self.p.pop(user, None)
        also = [("DELETE FROM phones WHERE user=?", (user,))]
        for u, p in self.p.items():
            if pid in p["c"] or pid in p["no"]:
                p["c"], p["no"] = [i for i in p["c"] if i != pid], [i for i in p["no"] if i != pid]
                also += self.rows(u)
        self.lives.write(also=also)

    # --- who reaches whom ---
    def friend(self, r, pid):
        o = self.lives.by_id(pid) if isinstance(pid, str) else None
        if not o or pid not in self.of(r["user"])["c"]:
            raise No("This number is not in your phone.")
        return o

    def at(self, pid):
        return next((p for p in self.players.on.values() if p.id == pid and p.row), None)

    def do(self, user, key, d):
        r, what = self.lives.hold(user, key), d.get("do")
        me, now, first = self.of(user), self.lives.clock(), r["self"]["name"].split()[0]
        if what == "swap":
            o = self.lives.by_id(d.get("to")) if isinstance(d.get("to"), str) else None
            if not o or o is r or not o["plays"] or not self.lives.near(r["id"], o["id"]):
                raise No("Stand beside each other first.")
            if o["id"] in me["c"]:
                raise No("You have this number already.")
            if r["id"] in self.of(o["user"])["no"]:
                raise No(f"{o['self']['name']} gives no number.")
            if max(len(me["c"]), len(self.of(o["user"])["c"])) >= CONTACTS:
                raise No("The phone is full.")
            me["no"] = [i for i in me["no"] if i != o["id"]]
            self.asks[o["id"]] = (r["id"], now + 90)
            self.tell(o["user"], ask=dict(id=r["id"], name=r["self"]["name"]))
        elif what in ("yes", "no"):
            who, until = self.asks.pop(r["id"], (None, 0))
            o = who and self.lives.by_id(who)
            if not o or until < now:
                raise No("That is over.")
            if what == "no":
                self.tell(o["user"], say=f"{r['self']['name']} gives no number.")
                return self.show(user)
            me["c"].append(o["id"])
            self.of(o["user"])["c"].append(r["id"])
            self.lives.write(also=self.rows(user, o["user"]))
            self.tell(o["user"], say=f"{r['self']['name']} is in your phone now.")
        elif what in ("drop", "block"):
            o = self.friend(r, d.get("who"))
            me["c"].remove(o["id"])
            other = self.of(o["user"])
            other["c"] = [i for i in other["c"] if i != r["id"]]
            if what == "block":
                me["no"] = [*me["no"], o["id"]][-200:]
            self.lives.write(also=self.rows(user, o["user"]))
            if o["plays"]:
                self.tell(o["user"])
        elif what == "pay":
            self.pays(r, self.friend(r, d.get("to")), number(d.get("n"), 1, 1e9))
        elif what == "call":
            o = self.friend(r, d.get("to"))
            if d.get("say") not in SAYS:
                raise No("Say something else.")
            if not o["plays"]:
                raise No(f"{o['self']['name']} is not in the city just now.")
            if now - self.called.get(r["id"], -99) < PAUSE:
                raise No("Wait a moment before the next call.")
            p = self.at(r["id"])
            self.called[r["id"]] = now
            self.calls[o["id"]] = (r["id"], d["say"], now + RINGS)
            self.line(user, "out", o["self"]["name"], text=d["say"])
            self.line(o["user"], "in", r["self"]["name"], text=d["say"])
            x, z = (p.street or (p.x, p.z)) if p else (None, None)
            self.tell(o["user"], call=dict(id=r["id"], name=r["self"]["name"], say=d["say"], **(dict(x=round(x), z=round(z)) if p else {})))
        elif what == "answer":
            who, say, until = self.calls.pop(r["id"], (None, "", 0))
            o = who and self.lives.by_id(who)
            if not o or until < now or d.get("say") not in ANSWERS:
                raise No("Nobody is on the line any more.")
            p = self.at(r["id"])
            x, z = (p.street or (p.x, p.z)) if p and d["say"] == "here" else (None, None)
            if o["plays"]:
                self.tell(o["user"], answer=dict(name=first, id=r["id"], say=d["say"], **(dict(x=round(x), z=round(z)) if x is not None else {})))
        elif what != "look":
            raise No("The phone cannot do that.")
        return self.show(user)

    def pays(self, r, o, n):
        """From the one account to the other. Who has none gets it into the pocket."""
        if n is None or n != int(n):
            raise No("How many rupees?")
        n, user, b = int(n), r["user"], self.bank.b.get(r["user"])
        if not b or not b["sav"]:
            raise No("Money by phone comes out of a savings account. Open one at the bank first.")
        self.bank.settle(b)
        if n > b["sav"]["n"]:
            raise No("There is not as much in your savings account.")
        if (was := self.today(user)) + n > DAY:
            raise No(f"₹{DAY:,} a day can go out by phone: ₹{DAY - was:,} is left today.")
        self.lives.gives(r, n)
        mine, his, c = r["self"]["name"], o["self"]["name"], self.bank.b.get(o["user"])
        r["free"] -= n
        self.bank.put(b, "sav", -n, f"By phone to {his}")
        rows = [user]
        if c and c["sav"]:
            self.bank.settle(c)
            self.bank.put(c, "sav", n, f"By phone from {mine}")
            o["free"] += n
            rows.append(o["user"])
        else:
            self.lives.book(o, n, f"By phone from {mine}.")
        self.spent[user] = (self.e.day(), was + n)
        self.line(user, "paid", his, -n)
        self.line(o["user"], "paid", mine, n)
        self.lives.touch(r)
        self.lives.write(r, o, also=[*self.bank.rows(*rows), *self.rows(user, o["user"])])
        if o["plays"]:
            self.lives.tell(o["user"], dict(self.lives.state(o), bank=self.bank.show(o["user"]), phone=dict(self.show(o["user"]), say=f"₹{n:,} from {mine}.")))
