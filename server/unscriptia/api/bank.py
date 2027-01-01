"""The bank for those who play: a card of the city for everybody, accounts, fixed deposits and loans. All of it is money of the game.

The bank lives by the clock of the city: a month is five of its days, a year sixty. Nothing runs for it in between: what has grown is worked out when somebody looks. Only a loan counts by the time that its owner
plays, so that nobody comes back to a debt that has grown while he was away. Money leaves the pocket and reaches an account in one step on the disk, or not at all.

No trick makes money here. A deposit brings less than a loan costs; one loan at a time, never more than a half of what somebody has earned himself since the last one that he did not pay back; borrowed money cannot be given
away; and whoever begins a new life loses his accounts, and whoever does it with a loan has to earn again before he gets another.
"""
import json
import math

from .lives import No, number

MONTH_DAYS, QUARTER = 5, 3
SAVINGS, FIXED, EARLY, LOAN = .03, {3: .055, 6: .065, 12: .0725}, .01, .12  # a year, as in a bank of today; what is lost by breaking a deposit
LEAST_FD, MOST_FDS, KEEP = 1000, 5, 5000  # the smallest deposit, how many at a time, and what has to stay in a current account
ATM_ONCE, ATM_DAY, ATM_FREE, ATM_FEE = 10000, 25000, 5, 23
MACHINE = .01  # of the takings, for the machine that brings them into the current account
EMI, FEE, BOUNCED, PATIENCE = 2400, .01, 250, 3  # seconds of play between two instalments; of a loan at its start; for one that cannot be paid; how many of them until the bank helps itself
LEAST, MOST, FAIR, GOOD, BEST, WORST = 2000, 500000, 600, 700, 900, 300  # loans, and the score: 700 for who is new, below 600 no loan
LINES = 60


def instalment(n, months):
    r = LOAN / 12
    return math.ceil(n * r * (1 + r) ** months / ((1 + r) ** months - 1))


class Bank:
    MACHINE = MACHINE

    def __init__(self, engine, lives, day=14400):
        self.e, self.lives, self.month = engine, lives, MONTH_DAYS * day
        self.b = {r["user"]: json.loads(r["data"]) for r in lives.store.all("SELECT user,data FROM bank")}
        self.fresh = set()
        lives.owes = lambda user: (self.b.get(user) or {}).get("loan") and self.b[user]["loan"]["left"] or 0
        lives.earned, lives.closes, lives.purse = self.earned, self.closes, self.purse

    # --- rows ---
    def of(self, user):
        return self.b.setdefault(user, dict(card=0, earned=0, score=GOOD, sav=None, cur=None, fds=[], loan=None, book=[], atm=[0, 0, 0, 0]))

    def rows(self, *users):
        """For the same step on the disk as the lives."""
        self.fresh -= set(users)
        return [("INSERT INTO bank(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data", (u, json.dumps(self.b[u], separators=(",", ":"), ensure_ascii=False))) if u in self.b else ("DELETE FROM bank WHERE user=?", (u,)) for u in users]

    def keep(self):
        if self.fresh:
            self.lives.write(also=self.rows(*self.fresh))

    def line(self, b, which, n, text):
        b["book"] = [*b["book"], dict(d=self.e.day(), k=which, n=int(n), t=text, b=int(b[which]["n"]))][-LINES:]

    def put(self, b, which, n, text):
        b[which]["n"] += int(n)
        self.line(b, which, n, text)

    def earned(self, user, n):
        """What somebody has made himself: the bank lends by it. Who has no card yet begins the same way."""
        if n > 0:
            self.of(user)["earned"] += int(n)
            self.fresh.add(user)

    # --- time ---
    def grows(self, f, at):
        """What a deposit is worth at a time, in full if it has run to its end, else with the rate for the time that it was there, less a penalty."""
        held = max(0, (at - f["t"]) / self.month)
        rate = f["rate"] if held >= f["m"] - 1e-9 else max(0, max([FIXED[m] for m in FIXED if m <= held], default=SAVINGS) - EARLY)
        return f["n"] * (1 + rate * QUARTER / 12) ** (min(held, f["m"]) / QUARTER)

    def settle(self, b):
        """Everything that has happened by now: interest every quarter of a year, and deposits that have come to their end."""
        s, now, q = b["sav"], self.e.t, QUARTER * self.month
        while s:
            end = (math.floor(s["at"] / q) + 1) * q
            due = min(b["fds"], key=lambda f: f["t"] + f["m"] * self.month, default=None)
            over = due["t"] + due["m"] * self.month if due else math.inf
            t = min(now, end, max(over, s["at"]))
            s["acc"] += s["n"] * SAVINGS * max(0, t - s["at"]) / (12 * self.month)
            s["at"] = max(t, s["at"])
            if due and over <= t:
                b["fds"].remove(due)
                self.put(b, "sav", round(self.grows(due, over)), f"Fixed deposit of ₹{due['n']:,} has come to its end")
            elif t >= end:
                n, s["acc"] = int(s["acc"]), s["acc"] % 1
                if n:
                    self.put(b, "sav", n, "Interest")
                if not b["loan"] and b["score"] < GOOD and not b.get("until"):
                    b["score"] = min(GOOD, b["score"] + 25)  # the bank forgets slowly
            else:
                break
        return b

    def tick(self, dt):
        """Time of play: the instalments, and the takings that go to the bank by themselves."""
        for user in [u for u, r in self.lives.on.items() if r["plays"] and u in self.b]:
            b = self.b[user]
            if b["loan"]:
                b["loan"]["due"] -= dt
                self.fresh.add(user)
                if b["loan"]["due"] <= 0:
                    self.collects(user, self.settle(b))
            for i in self.lives.of(self.lives.on[user]) if b["cur"] else ():
                if (f := self.lives.firms[i])["till"] >= self.lives.till(f) - .5:
                    self.lives.sweep(i, self)

    def tell(self, user, say):
        self.lives.tell(user, dict(bank=self.show(user), say=say))

    def takes(self, b, n):
        """Out of the accounts, as far as it goes: first the savings, then what is in the current one."""
        got = 0
        for k in ("sav", "cur"):
            if b[k] and got < n and b[k]["n"] > 0:
                m = min(n - got, b[k]["n"])
                self.put(b, k, -m, "Loan instalment")
                got += m
        return got

    def collects(self, user, b):
        """An instalment is due."""
        q = b["loan"]
        q["due"] += EMI
        grown = q["left"] + math.ceil(q["left"] * LOAN / 12)
        want = grown if grown <= q["emi"] + 12 else q["emi"]  # the last one takes the odd rupees along
        has = sum(b[k]["n"] for k in ("sav", "cur") if b[k])
        if has >= want:
            q["left"], q["missed"], b["score"] = grown - self.takes(b, want), 0, min(BEST, b["score"] + 12)
            if q["left"] <= 0:
                b["loan"] = None
                return self.tell(user, "The loan is paid back. Well done.")
            return self.tell(user, f"Instalment paid: ₹{want:,}. ₹{q['left']:,} of the loan is left.")
        q["left"], q["missed"], b["score"] = grown + BOUNCED, q["missed"] + 1, max(WORST, b["score"] - 60)
        if q["missed"] < PATIENCE:
            return self.tell(user, f"The instalment of ₹{want:,} could not be paid: too little in the bank. ₹{BOUNCED} is added. Put money in before the next one.")
        q["late"] = True
        for f in b["fds"]:
            self.put(b, "sav", round(self.grows(f, self.e.t)), "Fixed deposit taken for the loan")
        b["fds"] = []
        q["left"] -= self.takes(b, q["left"])
        if q["left"] <= 0:
            b["loan"] = None
        self.tell(user, "Three instalments were missed, so the bank has taken what was in your accounts." + (" Until the loan is paid, a half of what your business brings goes there too." if b["loan"] else " The loan is over with that."))

    def purse(self, user, n):
        """Money that reaches somebody through the server. Who has let a loan go bad pays a half of it to the bank. Returns what is left for him."""
        b = self.b.get(user)
        q = b and b["loan"]
        if not q or not q.get("late") or n <= 0:
            return n
        part = min(q["left"], int(n) // 2)
        q["left"] -= part
        self.fresh.add(user)
        if q["left"] <= 0:
            b["loan"] = None
        return n - part

    def closes(self, user, gone=False):
        """A life is over. The accounts are closed: what was in them pays the loan, and what is left is written down for who may inherit one day. The card stays, as the login does."""
        b = self.b.get(user)
        if gone:
            self.b.pop(user, None)
            return self.rows(user)
        if not b:
            return []
        self.settle(b)
        rest = sum(b[k]["n"] for k in ("sav", "cur") if b[k]) + sum(round(self.grows(f, self.e.t)) for f in b["fds"]) - (b["loan"]["left"] if b["loan"] else 0)
        if b["loan"] and rest < 0:
            b.update(score=WORST, until=self.e.t + 12 * self.month)
        b.update(earned=0, sav=None, cur=None, fds=[], loan=None, book=[], left=[*b.get("left", []), dict(d=self.e.day(), n=max(0, rest))][-20:])
        return self.rows(user)

    # --- what one sees ---
    def most(self, user, b):
        """The largest loan that somebody gets now, or why he gets none."""
        if b["loan"]:
            return 0, "One loan at a time: pay this one back first."
        if b.get("until", 0) > self.e.t:
            return 0, "The last loan was never paid back. Ask again in some days."
        if b["score"] < FAIR and not b.get("until"):
            return 0, "Your score is too low. It rises again while you work and save."
        n = min(MOST, b["earned"] // 2 // 500 * 500)
        return (n, "") if n >= LEAST else (0, f"The bank lends a half of what you have earned yourself: ₹{b['earned']:,} so far, and ₹{LEAST * 2:,} is the least.")

    def atm(self, b):
        """Drawn today, and how many times this month."""
        day, n, month, times = b["atm"]
        m = int(self.e.t // self.month)
        return [self.e.day(), n if day == self.e.day() else 0, m, times if month == m else 0]

    def worth(self, user):
        """All that lies in his accounts, less what he owes."""
        b = self.of(user)
        return sum(a["n"] for a in (b["sav"], b["cur"]) if a) + sum(f["n"] for f in b["fds"]) - (b["loan"]["left"] if b["loan"] else 0)

    def show(self, user):
        b, t = self.of(user), self.e.t
        if not b["card"]:
            return dict(card=0)
        self.settle(b)
        a, (most, why) = self.atm(b), self.most(user, b)
        left = lambda f: max(0, round(f["t"] + f["m"] * self.month - t))
        return dict(card=b["card"], score=b["score"], sav=b["sav"] and dict(n=b["sav"]["n"], acc=int(b["sav"]["acc"])), cur=b["cur"] and dict(n=b["cur"]["n"]), month=self.month, atm=dict(day=ATM_DAY - a[1], free=max(0, ATM_FREE - a[3])),
                    fds=[dict(i=f["i"], n=f["n"], m=f["m"], rate=f["rate"], left=left(f), now=round(self.grows(f, t)), end=round(f["n"] * (1 + f["rate"] * QUARTER / 12) ** (f["m"] / QUARTER))) for f in b["fds"]],
                    loan=b["loan"] and {k: b["loan"].get(k) for k in ("n", "left", "emi", "missed", "late")} | dict(due=max(0, round(b["loan"]["due"]))), most=most, why=why, book=b["book"])

    # --- at the counter and at the machine ---
    def do(self, user, key, d):
        r = self.lives.hold(user, key)
        b, what, which = self.settle(self.of(user)), d.get("do"), "cur" if d.get("from") == "cur" else "sav"
        n = number(d.get("n"), 1, 1e9)
        whole = n is not None and n == int(n)
        n = int(n) if whole else 0
        have, rupees = self.lives.have(r), lambda x: f"₹{x:,}"
        if what == "card":
            if not b["card"]:
                b["card"] = self.e.day()
        elif not b["card"]:
            raise No("The bank asks for your city card first.")
        elif what == "open":
            if b["sav"]:
                raise No("You have a savings account.")
            b["sav"] = dict(n=0, acc=0.0, at=self.e.t)
        elif not b["sav"]:
            raise No("Open a savings account first.")
        elif what == "current":
            if b["cur"]:
                raise No("You have a current account.")
            if r["firm"] not in self.lives.firms:
                raise No("A current account is for who runs a business.")
            if have < KEEP:
                raise No(f"It begins with {rupees(KEEP)}.")
            b["cur"] = dict(n=0)
            self.lives.book(r, -KEEP, "Opened a current account.")
            self.put(b, "cur", KEEP, "Opened with cash")
        elif what == "close":
            if not b["cur"]:
                raise No("You have no current account.")
            n = b["cur"]["n"]
            self.put(b, "sav", n, "From the current account, which is closed")
            b["cur"] = None
        elif not whole and what in ("in", "out", "atm", "move", "fd", "loan", "repay", "bill"):
            raise No("How many rupees?")
        elif what == "in":
            if not b[which]:
                raise No("You have no current account.")
            if n > have:
                raise No("Not enough money.")
            self.lives.book(r, -n, "Put into the bank.")
            self.put(b, which, n, "Cash put in")
        elif what in ("out", "atm", "move"):
            if not b[which]:
                raise No("You have no current account.")
            if what == "move" and not b["cur"]:
                raise No("You have no current account.")
            free, a = b[which]["n"] - (KEEP if which == "cur" else 0), self.atm(b)
            fee = ATM_FEE if what == "atm" and which == "sav" and a[3] >= ATM_FREE else 0
            if what == "atm":
                if n % 100:
                    raise No("The machine gives notes of ₹100, ₹200 and ₹500.")
                if n > ATM_ONCE:
                    raise No(f"The machine gives {rupees(ATM_ONCE)} at a time.")
                if which == "sav" and a[1] + n > ATM_DAY:
                    raise No(f"{rupees(ATM_DAY)} a day from the machine: {rupees(ATM_DAY - a[1])} is left today. The counter gives more.")
            if n + fee > free:
                raise No(f"{rupees(KEEP)} has to stay in a current account." if which == "cur" and n <= b[which]["n"] else "There is not as much in the account.")
            if what == "move":
                self.put(b, which, -n, "To the other account")
                self.put(b, "sav" if which == "cur" else "cur", n, "From the other account")
            else:
                self.put(b, which, -n, "Cash from the machine" if what == "atm" else "Cash at the counter")
                if what == "atm" and which == "sav":
                    b["atm"] = [a[0], a[1] + n, a[2], a[3] + 1]
                if fee:
                    self.put(b, which, -fee, "Fee of the machine")
                self.lives.book(r, n, "Cash from the bank.", own=True)
        elif what == "fd":
            m = d.get("m")
            if type(m) is not int or m not in FIXED:
                raise No("For how long?")
            if n < LEAST_FD:
                raise No(f"{rupees(LEAST_FD)} is the least.")
            if len(b["fds"]) >= MOST_FDS:
                raise No(f"{MOST_FDS} deposits at a time, not more.")
            if n > b["sav"]["n"]:
                raise No("There is not as much in the savings account.")
            self.put(b, "sav", -n, f"Fixed deposit for {m} months")
            b["fds"].append(dict(i=b.get("i", 0) + 1, n=n, rate=FIXED[m], t=self.e.t, m=m))
            b["i"] = b.get("i", 0) + 1
        elif what == "break":
            f = next((f for f in b["fds"] if f["i"] == d.get("i")), None)
            if not f:
                raise No("That deposit is not there any more.")
            b["fds"].remove(f)
            self.put(b, "sav", round(self.grows(f, self.e.t)), "Fixed deposit ended early")
        elif what == "loan":
            m, (most, why) = d.get("m"), self.most(user, b)
            if type(m) is not int or m not in FIXED:
                raise No("For how long?")
            if why:
                raise No(why)
            if not LEAST <= n <= most:
                raise No(f"From {rupees(LEAST)} to {rupees(most)}.")
            b.pop("until", None)
            b["score"] = max(b["score"], FAIR)
            b["loan"] = dict(n=n, left=n, emi=instalment(n, m), missed=0, due=EMI)
            self.put(b, "sav", n, f"Loan, back in {m} instalments")
            self.put(b, "sav", -math.ceil(n * FEE), "Fee for the loan")
        elif what == "bill":  # the rent or the power of his room: money that leaves the city's pockets for good
            if d.get("k") not in ("rent", "power", "care"):
                raise No("The bank does not know this bill.")
            if n > b["sav"]["n"]:
                raise No("There is not as much in the savings account.")
            self.put(b, "sav", -n, dict(rent="Rent", power="Power bill", care="Upkeep of a home")[d["k"]])
        elif what == "repay":
            q = b["loan"]
            if not q:
                raise No("There is no loan to pay back.")
            n = min(n, q["left"])
            if n > b["sav"]["n"]:
                raise No("There is not as much in the savings account.")
            self.put(b, "sav", -n, "Paid back of the loan")
            q["left"] -= n
            if q["left"] <= 0:
                b["loan"] = None
        else:
            raise No("The bank does not do that.")
        self.lives.write(r, also=self.rows(user))
        return dict(self.lives.state(r), bank=self.show(user))
