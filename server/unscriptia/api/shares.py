"""The share market of the city: parts of the six great houses, bought and sold with money of the game.

How well a house does is a walk that the server takes once in an hour of the city, and nobody else knows its next step. What the house takes in follows from it, and so does the price of its shares, in the same moment: whoever has
seen the one has seen the other. What players buy and sell moves nothing, so friends cannot push a price, and nobody can sell to a friend. On the whole a price is as likely to rise as to fall, and each trade costs a little.
"""
import json
import math
import random

from .lives import No, number

# As in web/src/play/houses.ts: rupees on an ordinary day. Then into how many shares the house is cut, and what may be written about it.
HOUSES = dict(
    isles=(4200000, 400000, ("A ship that was thought late came in with a full hold", "Two more harbours send their boxes with Seven Isles"), ("A crane stood still, and the ships waited outside", "Fewer boxes than anybody had counted on")),
    mohar=(2600000, 500000, ("The new film is sold out from the first row to the last", "A song of the house is hummed in every train"), ("The new film plays to empty rows", "Rain stopped the shooting for a week")),
    looms=(3100000, 200000, ("The new silk was gone before noon", "Every wedding wants the same red this season"), ("A whole dye came out in the wrong blue", "Cotton became dearer, and the customers wait")),
    kesar=(1900000, 600000, ("The mango pickle has run out, and people ask for it", "Lunch boxes for two more office towers"), ("A kitchen had to close for repairs", "Spices cost more, and the jars stay on the shelf")),
    tide=(5600000, 250000, ("A tower was finished before its day", "The bridge goes to High Tide Builders"), ("The ground was softer than the plans had said", "Flats stand empty longer than they used to")),
    pigeon=(1400000, 700000, ("Every parcel of the festival came in time", "The shops of a whole suburb send with Grey Pigeon"), ("A bag of parcels went to the wrong end of the city", "Fuel became dearer, and the parcels did not")),
)
VALUE, DAY_, PULL, FAR = 90, .032, .003, 1.1  # days of business that a house is worth; how far its luck moves in a day; how strongly it is drawn back; and how far it goes at most
JUMP, LEAP = 1 / 110, .08  # how often something happens that is worth a line, and how much it moves
FEE, FEW, PART = .005, 5, 200  # what each trade costs, and at the least; nobody holds more than one part in so many
GIFT, DAYS, TOLD = .003, 30, 8  # what a share brings in a week; closing prices and lines that are kept


def done(h):
    """How much of a day's business is done by an hour."""
    k = max(0, min(1, (h - 6) / 17))
    return k * k * (3 - 2 * k)


class Shares:
    def __init__(self, engine, lives, goods, seed=None):
        self.e, self.lives, self.goods, self.r = engine, lives, goods, random.Random(seed) if seed is not None else random.SystemRandom()
        self.s = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM shares")}
        row = lives.store.all("SELECT data FROM market WHERE key='now'")
        self.m = json.loads(row[0]["data"]) if row else dict(t=self.now() - DAYS * 24, h={k: dict(x=0.0, took=0.0, c=0.0, d=[]) for k in HOUSES}, told=[])
        for k in HOUSES:
            self.m["h"].setdefault(k, dict(x=0.0, took=0.0, c=0.0, d=[]))
        closes = lives.closes
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]
        self.tick()

    # --- rows ---
    def of(self, user):
        return self.s.setdefault(user, dict(own={}, left=[]))

    def rows(self, user):
        if user not in self.s:
            return [("DELETE FROM shares WHERE user=?", (user,))]
        return [("INSERT INTO shares(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", (user, json.dumps(self.s[user], separators=(",", ":"))))]

    def closes(self, user, gone=False):
        """A life is over. Its shares are sold, and what they brought is written down for who may inherit one day."""
        if gone:
            self.s.pop(user, None)
            return self.rows(user)
        if user not in self.s:
            return []
        g = self.s[user]
        if n := self.worth(user):
            g["left"] = [*g["left"], dict(d=self.e.day(), n=n)][-20:]
        g["own"] = {}
        return self.rows(user)

    # --- time ---
    def now(self):
        return int(self.e.town_minutes // 60)

    def price(self, k):
        day, n, *_ = HOUSES[k]
        return max(1, round(day * VALUE * math.exp(self.m["h"][k]["x"]) / n))

    def tick(self):
        """Every hour of the city one step, also those in which the server was away."""
        t = self.now()
        if t <= self.m["t"]:
            return
        for at in range(max(self.m["t"] + 1, t - DAYS * 24), t + 1):
            self.step(at)
        self.m["t"] = t
        self.lives.write(also=[("INSERT INTO market(key,data) VALUES('now',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", (json.dumps(self.m, separators=(",", ":")),))])

    def step(self, at):
        hour, day = at % 24, (at * 60 - 240) // 1440 + 1  # a day ends at four in the morning
        for k, (base, _, good, poor) in HOUSES.items():
            h = self.m["h"][k]
            if hour == 4:
                h["d"] = [*h["d"], [self.price(k), round(h["took"] / 1000) * 1000]][-DAYS:]
                h["took"] = 0.0
                if day % 7 == 0:
                    h["c"] = round(h["c"] + self.price(k) * GIFT, 2)
            one = DAY_ / math.sqrt(24)
            move = self.r.gauss(-one * one / 2 - PULL / 24 * h["x"], one)
            if self.r.random() < JUMP:
                up = self.r.random() < .5
                move += math.log(1 + LEAP * (1 if up else -1) * self.r.uniform(.5, 1))
                lately = [q["t"] for q in self.m["told"] if q["h"] == k][:1]  # not the same line twice in a row
                self.m["told"] = [dict(h=k, t=self.r.choice([t for t in (good if up else poor) if t not in lately] or (good if up else poor)), up=up, d=day), *self.m["told"]][:TOLD]
            h["x"] = round(max(-FAR, min(FAR, h["x"] + move)), 5)
            h["took"] = h["took"] + base * math.exp(h["x"]) * (.6 if day % 7 == 6 else 1) * max(0, done(hour + 1) - done(hour))

    # --- what one sees ---
    def board(self):
        """For everybody: what each house takes, and what a share of it costs."""
        return dict(houses={k: dict(p=self.price(k), took=round(h["took"] / 1000) * 1000, d=h["d"], most=HOUSES[k][1] // PART) for k, h in self.m["h"].items()}, told=self.m["told"], fee=FEE, few=FEW, gift=GIFT)

    def worth(self, user):
        return sum(q["n"] * self.price(k) for k, q in self.s.get(user, {}).get("own", {}).items())

    def show(self, user):
        return {k: dict(n=q["n"], cost=q["cost"]) for k, q in self.s.get(user, {}).get("own", {}).items()}

    # --- to buy and to sell ---
    def gifts(self, r):
        """What his shares have brought since he looked last."""
        n = 0
        for k, q in self.of(r["user"])["own"].items():
            n += q["n"] * (self.m["h"][k]["c"] - q["c"])
        if n < 1:
            return
        for k, q in self.s[r["user"]]["own"].items():
            q["c"] = self.m["h"][k]["c"]
        self.lives.book(r, int(n), "What your shares have brought.", own=True)
        self.lives.write(r, also=self.rows(r["user"]))

    def do(self, user, key, d):
        r, what, k = self.lives.hold(user, key), d.get("do"), d.get("h")
        self.gifts(r)
        if what in ("buy", "sell"):
            n = number(d.get("n"), 1, 1e6)
            if not isinstance(k, str) or k not in HOUSES:
                raise No("Shares of which house?")
            if n is None or n != int(n):
                raise No("How many shares?")
            n, p, own = int(n), self.price(k), self.of(user)["own"]
            if d.get("p") != p:
                raise No(f"A share costs ₹{p:,} now. Look again.")  # nobody trades at another price than the one that he has seen
            fee, has = max(FEW, math.ceil(n * p * FEE)), own.get(k)
            if what == "buy":
                if (has["n"] if has else 0) + n > HOUSES[k][1] // PART:
                    raise No(f"Nobody holds more than {HOUSES[k][1] // PART:,} shares of one house.")
                also = self.goods.pays(r, n * p + fee, f"{n:,} {'share' if n == 1 else 'shares'}", d.get("by") == "bank")
                had, c = has or dict(n=0, cost=0, c=0), self.m["h"][k]["c"]
                own[k] = dict(n=had["n"] + n, cost=had["cost"] + n * p, c=round((had["n"] * had["c"] + n * c) / (had["n"] + n), 6))  # the new ones bring nothing for the weeks before
            else:
                if not has or has["n"] < n:
                    raise No("You have not as many.")
                if n == has["n"]:
                    del own[k]
                else:
                    has.update(n=has["n"] - n, cost=has["cost"] - round(has["cost"] * n / has["n"]))
                also = []
                self.lives.book(r, max(0, n * p - fee), f"Sold {n:,} {'share' if n == 1 else 'shares'}.", own=True)
            self.lives.write(r, also=[*also, *self.rows(user)])
        elif what != "look":
            raise No("That was not understood.")
        return dict(self.board(), own=self.show(user))
