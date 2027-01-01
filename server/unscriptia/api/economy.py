"""The economy of those who play: prices that move a little each day, wages that follow them, a tax on large takings, and what the city does with it.

Once a day of the city it is counted what people have made. If most of them make more than before, prices rise slowly, and wages after them; if they make less, prices fall. What counts is the one in the middle, so a few
rich people move nothing, and neither do friends who pass money around. Every number has a floor and a ceiling and goes only a small step a day. Only money of the game. The page counts with the same numbers (web/src/play/economy.ts).
"""
import json
import math
import random

from .lives import No

LOW, HIGH, STEP, WAGES, AFTER = .92, 1.2, .01, (.95, 1.15), .005  # how far prices go as a whole, and how much in a day; how far wages go, and how much they follow in a day
USUAL, FEW, LEAST, TILT = 6000, 5, 500, .07  # what the one in the middle makes on a day on which prices stay; how many it takes before anything is counted, and how much makes one of them; how strongly prices follow
WAVES = dict(food=(.1, .012), fuel=(.08, .01), rooms=(.05, .006))  # what is dearer or cheaper for a while by itself: how far, and how much a day
MOST, RAIN = .025, .004  # no price moves more than this in a day; what a day of rain makes vegetables dearer
WEEK, TAX = 7, ((2500000, .2), (500000, .12), (50000, .05))  # days; rupees of takings in a week, and the part of what goes beyond that the city keeps
HELP, POOR, WORKED, KEPT = 600, 1500, 1500, 28  # what the city gives to somebody in need once a week, when he counts as such, what he has earned in all by then; days that are kept


def clamp(n, lo, hi):
    return max(lo, min(hi, n))


def tax(had, n):
    """What the city keeps of `n` rupees of takings, for somebody who has had `had` already this week."""
    out, top = 0, had + n
    for least, part in TAX:
        if top > least:
            out += (top - max(least, had)) * part
            top = max(least, had)
    return math.floor(out)


def aim(made):
    """Where prices want to go, by what people have made in a day."""
    made = sorted(n for n in made if n >= LEAST)
    return 1 if len(made) < FEW else clamp(1 + TILT * math.log2(made[len(made) // 2] / USUAL), LOW, HIGH)


class Economy:
    def __init__(self, engine, lives, bank, wealth=None, seed=None):
        self.e, self.lives, self.bank, self.r, self.fresh = engine, lives, bank, random.Random(seed), False
        self.wealth = wealth or (lambda r: 0)  # what somebody has besides the money in his pocket
        row = lives.store.all("SELECT data FROM market WHERE key='economy'")
        if row:
            self.m = json.loads(row[0]["data"])
        else:  # it begins today: what lies in a till by now is not taxed
            self.m = dict(day=engine.day(), level=1.0, wage=1.0, before=1.0, waves=dict.fromkeys(WAVES, 0.0), price=dict.fromkeys(WAVES, 1.0), made={}, week=self.week(), took={}, paid={}, helped={}, chest=0, got=0, gave=0, days=[])
            for f in lives.firms.values():
                f.update(old=f["till"], dirty=True)
            lives.write(firms=list(lives.firms), also=self.rows())
        earned, closes = lives.earned, lives.closes

        def made(user, n):
            earned(user, n)
            if n > 0:
                self.m["made"][user] = self.m["made"].get(user, 0) + int(n)
                self.fresh = True
        lives.earned = made
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]
        lives.tax, lives.index, lives.most = self.taxes, lambda: self.m["level"], lambda: max(1, self.m["wage"], self.m["before"])
        lives.pays = lambda: self.m["wage"]

    # --- rows ---
    def rows(self):
        self.fresh = False
        return [("INSERT INTO market(key,data) VALUES('economy',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", (json.dumps(self.m, separators=(",", ":")),))]

    def keep(self):
        if self.fresh:
            self.lives.write(also=self.rows())

    def closes(self, user, gone=False):
        """A new life goes on with its week, or one could begin again to pay less. When the login is gone, nothing of it stays."""
        if gone:
            for k in ("made", "took", "paid", "helped"):
                self.m[k].pop(user, None)
        return self.rows() if gone else []

    # --- time ---
    def week(self):
        return (self.e.day() - 1) // WEEK

    def tick(self):
        day = self.e.day()
        if day == self.m["day"]:
            return
        for _ in range(min(KEPT, max(1, day - self.m["day"]))):
            self.turns()
        self.m["day"] = day
        if self.week() != self.m["week"]:
            self.m.update(week=self.week(), took={}, paid={}, helped={}, got=0, gave=0)
        self.lives.write(also=self.rows())
        for r in list(self.lives.on.values()):
            if r["plays"]:
                self.lives.tell(r["user"], dict(self.lives.state(r), economy=self.show(r["user"])))

    def turns(self):
        """One day is over."""
        m = self.m
        m["level"] += clamp(aim(m["made"].values()) - m["level"], -STEP, STEP)
        m["before"] = m["wage"]
        m["wage"] = clamp(m["wage"] + clamp(m["level"] - m["wage"], -AFTER, AFTER), *WAGES)
        for k, (far, much) in WAVES.items():
            rain = RAIN if k == "food" and self.lives.air()[0] == "rain" else 0
            m["waves"][k] = clamp(m["waves"][k] * .95 + self.r.gauss(0, much) + rain, -far, far)
            m["price"][k] += clamp(m["level"] * (1 + m["waves"][k]) - m["price"][k], -MOST, MOST)
        m["days"] = [*m["days"], [self.m["day"], *(round(n, 4) for n in (m["level"], m["wage"], *m["price"].values()))]][-KEPT:]
        m["made"] = {}

    # --- tax ---
    def taxes(self, user, n, free=0):
        """Takes the city's part of somebody's takings and returns what is left. free: what of it is from before there was a tax."""
        m, due = self.m, max(0, n - max(0, free))
        part = tax(m["took"].get(user, 0), due)
        m["took"][user] = m["took"].get(user, 0) + due
        if part:
            m["paid"][user] = m["paid"].get(user, 0) + part
            m["chest"] += part
            m["got"] += part
        self.fresh = True
        return n - part

    def needs(self, r):
        """Why the city does not help somebody now, or nothing."""
        user, m = r["user"], self.m
        if m["helped"].get(user) is not None:
            return "The city has helped you this week."
        if self.bank.of(user)["earned"] < WORKED:
            return f"The city helps those who have worked. Earn ₹{WORKED:,} in all first."
        if self.lives.have(r) + self.wealth(r) >= POOR:
            return f"The city helps whoever has less than ₹{POOR:,}."
        return "" if m["chest"] >= HELP else "There is nothing in the city's purse just now."

    # --- what one sees ---
    def board(self):
        """For everybody."""
        m = self.m
        return dict(day=m["day"], wage=round(m["wage"], 4), level=round(m["level"], 4), price={k: round(v, 4) for k, v in m["price"].items()}, days=m["days"], chest=m["chest"], got=m["got"], gave=m["gave"], left=max(0, round(((m["week"] + 1) * WEEK * 1440 + 240 - self.e.town_minutes) * self.e.minute)))

    def show(self, user):
        m, r = self.m, self.lives.row(user)
        return dict(self.board(), took=int(m["took"].get(user, 0)), paid=m["paid"].get(user, 0), no=self.needs(r) if r else "")

    def do(self, user, key, d):
        r, what, m = self.lives.hold(user, key), d.get("do"), self.m
        if what == "help":
            if no := self.needs(r):
                raise No(no)
            m["chest"] -= HELP
            m["gave"] += HELP
            m["helped"][user] = HELP
            self.lives.book(r, HELP, "Help from the city's purse.", own=True)
            self.lives.write(r, also=self.rows())
        elif what != "look":
            raise No("That was not understood.")
        return self.show(user)
