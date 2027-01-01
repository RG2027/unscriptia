"""What somebody owns who plays: vehicles, homes and fine things to wear. All of it is bought with money of the game.

The server keeps it, and not the life in the browser, because things can be sold again: a browser that could say "I had a car and sold it" could say it every day. So whatever is sold here was paid for here, and it brings
less than it cost. A price is worked out here too; the page shows the same one (web/src/play/goods.ts).
"""
import json
import math

from .lives import No, number

VEHICLES = dict(scooter=18000, auto=45000, car=120000, vayu=1200000, mahal=1600000)
WEAR = dict(shades=900, watch=12000, chain=35000, suit=6000, sherwani=9000)  # what each costs in a shop
TONES = dict(scooter=4, auto=1, car=4, vayu=4, mahal=4)  # how many paints there are
HOME, SHARE = 250000, dict(home=.9, vehicle=.6, wear=.4)  # a flat at the edge of things, and what comes back of the price
MOST = dict(home=3, vehicle=5, wear=5)
NAMES = dict(scooter="a scooter", auto="a rickshaw", car="a car", vayu="a Rajhans Vayu", mahal="a Rajhans Mahal", shades="sunglasses", watch="a gold watch", chain="a gold chain", suit="a suit", sherwani="a sherwani", home="a home")
WORN = {("glasses", "shades"): "shades", ("extra", "watch"): "watch", ("extra", "chain"): "chain", ("top", "suit"): "suit", ("top", "sherwani"): "sherwani"}  # what one has to own before one can be seen in it


def kind(k):
    return "vehicle" if k in VEHICLES else "wear" if k in WEAR else "home" if k == "home" else None


def rate(x, z):
    """Homes cost most at the southern tip, and less with every kilometre from it."""
    return .45 + 3.2 * math.exp(-math.hypot(x + 7000, z) / 14000)


def price(k, x=0, z=0):
    return VEHICLES.get(k) or WEAR.get(k) or int(HOME * rate(x, z) / 5000 + .5) * 5000


class Goods:
    def __init__(self, engine, lives, bank, players=None):
        self.e, self.lives, self.bank = engine, lives, bank
        self.g = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM goods")}
        closes = lives.closes
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]
        lives.wears = self.wears
        if players:
            players.owns = lambda user, k: any(q["k"] == k for q in self.g.get(user, {}).get("own", []))

    def of(self, user):
        return self.g.setdefault(user, dict(i=0, own=[], left=[]))

    def rows(self, user):
        if user not in self.g:
            return [("DELETE FROM goods WHERE user=?", (user,))]
        return [("INSERT INTO goods(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", (user, json.dumps(self.g[user], separators=(",", ":"), ensure_ascii=False)))]

    def show(self, user):
        return [dict(q, back=self.back(q)) for q in self.g.get(user, {}).get("own", [])]

    @staticmethod
    def back(q):
        return int(q["n"] * SHARE[kind(q["k"])])

    def worth(self, user):
        return sum(self.back(q) for q in self.g.get(user, {}).get("own", []))

    def closes(self, user, gone=False):
        """A life is over. What it owned is written down for who may inherit one day, and a new life begins without it. What one wears goes along: the looks are the same."""
        if gone:
            self.g.pop(user, None)
            return self.rows(user)
        if user not in self.g:
            return []
        g = self.g[user]
        g["left"] = [*g["left"], *(dict(q, e=self.e.day()) for q in g["own"] if kind(q["k"]) != "wear")][-20:]
        g["own"] = [q for q in g["own"] if kind(q["k"]) == "wear"]
        return self.rows(user)

    def wears(self, user, look):
        """May he be seen in this? Names what he would have to buy first."""
        has = {q["k"] for q in self.g.get(user, {}).get("own", [])}
        return next((NAMES[k] for (part, value), k in WORN.items() if look.get(part) == value and k not in has), None)

    def do(self, user, key, d):
        r, what = self.lives.hold(user, key), d.get("do")
        g = self.of(user)
        if what == "buy":
            k = d.get("k") if isinstance(d.get("k"), str) else None
            sort = kind(k)
            if not sort:
                raise No("Nobody sells that.")
            if sum(kind(q["k"]) == sort for q in g["own"]) >= MOST[sort]:
                raise No(f"{MOST[sort]} {dict(home='homes', vehicle='vehicles', wear='things')[sort]} are enough for one. Sell one first.")
            if sort == "wear" and any(q["k"] == k for q in g["own"]):
                raise No("You have that already.")
            more = {}
            if sort == "home":
                x, z = (number(d.get(c), -1e5, 1e5) for c in "xz")
                if x is None or z is None:
                    raise No("Stand at the door of the house first.")
                if any(q["k"] == "home" and math.hypot(q["x"] - x, q["z"] - z) < 4 for q in g["own"]):
                    raise No("This home is yours already.")
                more = dict(x=round(x, 1), z=round(z, 1), at=str(d.get("at") or "")[:60] if isinstance(d.get("at"), str) else "")
            elif sort == "vehicle":
                t = d.get("tone")
                more = dict(tone=t if type(t) is int and 0 <= t < TONES[k] else 0)
            n = price(k, more.get("x", 0), more.get("z", 0))
            if d.get("n") != n:
                raise No(f"It costs ₹{n:,} now. Look again.")  # nobody pays another price than the one that he has seen
            also = self.pays(r, n, NAMES[k], d.get("by") == "bank")
            g["i"] += 1
            g["own"].append(dict(i=g["i"], k=k, n=n, d=self.e.day(), **more))
        elif what == "sell":
            q = next((q for q in g["own"] if q["i"] == d.get("i") and type(d.get("i")) is int), None)
            if not q:
                raise No("That is not yours.")
            part = next((p for (p, v), k in WORN.items() if k == q["k"] and r["self"]["look"].get(p) == v), None)
            if part:
                raise No("You are wearing it. Change first.")
            g["own"].remove(q)
            self.lives.book(r, self.back(q), f"Sold {NAMES[q['k']]}.", own=True)
            also = []
        elif what == "look":
            return self.show(user)
        else:
            raise No("That was not understood.")
        self.lives.write(r, also=[*also, *self.rows(user)])
        return self.show(user)

    def pays(self, r, n, name, bank):
        """Out of the pocket or the savings account, whole or not at all."""
        if not bank:
            if n > self.lives.have(r):
                raise No("Not enough money.")
            self.lives.book(r, -n, f"Bought {name}.")
            return []
        b = self.bank.b.get(r["user"])
        if not b or not b["sav"]:
            raise No("You have no savings account.")
        self.bank.settle(b)
        if n > b["sav"]["n"]:
            raise No("There is not as much in the savings account.")
        self.bank.put(b, "sav", -n, f"Bought {name}")
        return self.bank.rows(r["user"])
