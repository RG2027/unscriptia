"""The bank: a loan for a stall, a shop, a flat or a car, paid back a little every night; and the car that has to earn its own loan.

The bank lends what lies in the till of the city, so no money is made here. No model is asked.
"""
import math
import re

from . import danger, hire, layout, social, state, streets
from .feelings import HOUR
from .prices import rs

INTEREST, NIGHTS = .12, 14  # what a loan costs more than it gives, and in how many nights it is paid back
MOST = {"car": 7000, "flat": 6000}  # how much the bank lends at most, else 4500
KEEP = 11000  # what stays in the till of the city: others are paid from it too
PATIENCE = 3  # nights without an instalment before the bank takes the thing back
CAR, RESALE = 9000, .5  # the down payment for an old car
FUEL = .2  # of the meter
ASK = re.compile(r"\b(?:loan|borrow)\b.*\bbank\b|\bbank\b.*\b(?:loan|borrow)\b|\b(?:take|get|ask for|apply for) (?:a|an)\b[^.]{0,16}\bloan\b", re.I)
SELLS = ("stall", "shop", "workshop", "gallery", "garden", "newsstand")


def theirs(what):
    """In the words of somebody else."""
    return what.replace("of my own", "of their own")


def rate(loan):
    return max(100, math.ceil(loan["total"] / NIGHTS / 10) * 10)


class Bank:
    """Mixed into the engine."""

    # --- asking for it ---
    def gap(self, a):
        """What is missing for the thing they save for."""
        p = a.get("project")
        return p["coins"] + 500 - a["money"] if p else 0

    def wants_loan(self, a):
        """Saving takes weeks. Some ask the bank instead, the careful ones rarely. True if they go there."""
        p, m, day = a.get("project"), self.mem(a["id"]), self.day()
        if not p or a["loan"] or a["debt"] or a["homeless"] or a["ill"] or not 9 <= self.hour < 17 or day % 7 == 0 or m.get("bank_day") == day:
            return False
        kind, gap = p["kind"], self.gap(a)
        if m.pop("bank_go", None) == day and 1000 <= gap <= MOST.get(kind, 4500):
            m["bank_day"] = day
            return self.to_bank(a, math.ceil(gap / 500) * 500)
        if not (kind in SELLS and p.get("item") or kind in ("flat", "expand", "car")) or not 1000 <= gap <= MOST.get(kind, 4500) or a["money"] < max(700, p["coins"] * .2):
            return False
        if kind == "car" and "driving" not in a["certs"]:
            return False
        m["bank_day"] = day
        t = set(a["traits"])
        if self.r.random() > .12 + .12 * len(t & {"proud", "restless", "dreamy", "stubborn"}) - .1 * len(t & {"wary", "patient"}):
            return False
        if self.think_over("loan", a, f"You want {p['name']} and {rs(gap)} are missing. Do you ask the bank for a loan?", dict(yes="ask the bank, and pay back every week", no="go on saving"),
                           dict(you=self.about_them(a), missing=gap, interest="twelve in a hundred, back in 14 days"), lambda choice, _: choice == "yes" and m.update(bank_go=day, bank_day=None)):
            return False
        return self.to_bank(a, math.ceil(gap / 500) * 500)

    def bank_of(self, a):
        area = self.area(a)["id"]
        return next((k for k in (f"{area}_office", "hall") if k in layout.VISIT and layout.PLACES[k]["area"] == area), None)

    def to_bank(self, a, amount):
        place = self.bank_of(a)
        if not place:
            return False
        self.go(a, place, "going to the bank to ask for a loan", lambda spot: [dict(do="act", kind="wait", label=f"waiting at the loan desk in {layout.PLACES[place]['name']}", seconds=self.r.uniform(15, 40) * self.minute, spot=spot, place=place),
                                                                             dict(do="loan", amount=amount, spot=spot, place=place)])
        return True

    def refuses(self, a, amount):
        """Why the bank says no, or nothing."""
        if a["loan"]:
            return "one loan at a time"
        if a["debt"] or a["homeless"]:
            return "there are unpaid debts"
        if len([r for r in a["record"] if self.t - r.get("t", 0) < 10 * 1440 * self.minute]) >= 2:
            return "too many fines lately"
        if a["boss"] < 32:
            return "the work does not look safe"
        if self.t - a["born"] < 3 * 1440 * self.minute:
            return "too new in the city"
        if self.s["shops"]["hall"]["till"] - amount < KEEP:
            return "the bank has no money to lend this week"
        return ""

    def do_loan(self, a, q, rest):
        amount, p = q["amount"], a.get("project")
        clerk = next((o for o in self.s["agents"].values() if o["id"] != a["id"] and o["job"] == "clerk" and o["act"]["kind"] == "work" and o["act"].get("place") == q["place"]), None)
        who = clerk["name"] if clerk else "The bank"
        if no := self.refuses(a, amount):
            self.emit("memory", a["id"], dict(text=f"{who} said no to a loan of {rs(amount)}: {no}.", weight=4))
            self.touch(a, "sadness", 24, "the bank said no")
            if clerk:
                self.feel(a, clerk, -1, "said no to my loan")
            return self.fail(a, f"The bank said no: {no}.")
        what = p["name"] if p else "what they need"
        total = amount + math.ceil(round(amount * INTEREST, 4))
        self.emit("loan", a["id"], dict(loan=dict(kind=p["kind"] if p else "", what=what, total=total, left=total, missed=0, t=round(self.t, 1), thing=None)))
        self.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": amount, "why": f"a loan for {what}"})
        self.emit("memory", a["id"], dict(text=f"{who} gave me a loan of {rs(amount)} for {what}. I pay back {total}, {rate(a['loan'])} every night.", weight=6))
        self.emit("news", a["id"], dict(text=f"{social.first(a)} took a loan from the bank for {theirs(what)}."))
        self.touch(a, "hope", 34, f"the bank said yes to {what}")
        self.touch(a, "worry", 12, "has a loan to pay back")
        self.act(a, "look", "signing the papers for a loan", 14, spot=q["spot"], anim="write", place=q["place"])

    # --- paying back ---
    def instalment(self, a):
        """Every night after the rent."""
        loan = a["loan"]
        if not loan:
            return
        due = min(loan["left"], rate(loan))
        if a["money"] >= due:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": due, "why": f"an instalment for {loan['what']}"})
            left = loan["left"] - due
            if left:
                return self.emit("loan", a["id"], dict(loan=dict(loan, left=left, missed=max(0, loan["missed"] - 1))))
            self.emit("loan", a["id"], dict(loan=None))
            self.emit("memory", a["id"], dict(text=f"I paid the last instalment for {loan['what']}. It is mine now.", weight=7))
            self.emit("news", a["id"], dict(text=f"{social.first(a)} paid off the loan for {theirs(loan['what'])}."))
            self.shade(a, "relief", 40, "the loan is paid off")
            return self.touch(a, "pride", 50, "paid off the loan")
        missed = loan["missed"] + 1
        if missed >= PATIENCE:
            return self.take_back(a, loan)
        self.emit("loan", a["id"], dict(loan=dict(loan, missed=missed, left=loan["left"] + 50)))
        self.touch(a, "worry", 26, "could not pay the instalment")
        self.emit("memory", a["id"], dict(text=f"I could not pay the instalment for {loan['what']}. The bank wrote a letter.", weight=5))
        if a["owner"]:
            self.emit("owner_msg", a["id"], dict(who="agent", ai=False, text=f"I could not pay the {rs(due)} for the loan tonight. After {PATIENCE} such nights the bank takes back {loan['what']}."))

    def take_back(self, a, loan):
        """The bank has waited long enough. It takes the thing, and with it the loan is over."""
        if loan["kind"] == "car" and a["car"]:
            self.emit("car", a["id"], dict(car=None))
        elif loan["kind"] == "flat" and a["flat"]:
            self.lose_flat(a)
        elif x := next((x for x in self.s["things"].values() if x["owner"] == a["id"] and x["name"] == loan["what"]), None):
            self.emit("thing_changed", None, dict(id=x["id"], set=dict(owner=None)))
        else:
            self.owe(a, min(loan["left"], 1500), "the rest of a loan")
        self.emit("loan", a["id"], dict(loan=None))
        self.emit("news", a["id"], dict(text=f"The bank took back {theirs(loan['what'])} from {social.first(a)}."))
        self.emit("memory", a["id"], dict(text=f"The bank took back {loan['what']}. I will not borrow again so easily.", weight=8))
        self.touch(a, "sadness", 50, f"lost {loan['what']}")
        if loan["kind"] in ("car", "shop", "flat") and self.r.random() < .4:
            self.file_case(a, "bank", "the bank", .35, max(600, (loan["total"] - loan["left"]) // 2))
        self.touch(a, "shame", 24, "could not pay the bank")

    # --- a car, and the evenings it costs ---
    def buy_car(self, a):
        if a["money"] < CAR:
            return self.fail(a, f"A car costs {rs(CAR)}, and you have {a['money']}.")
        self.emit("project", a["id"], dict(project=None))
        self.act(a, "look", "getting the keys of a car", 16, [dict(do="keys")], anim="cheer")

    def do_keys(self, a, q, rest):
        if a["money"] < CAR or a["car"]:
            return self.decide(a)
        self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": CAR, "why": "a car"})
        self.emit("car", a["id"], dict(car=dict(t=round(self.t, 1), fares=0)))
        self.emit("memory", a["id"], dict(text="I have a car of my own. In the evenings I will drive guests with it.", weight=7))
        self.emit("news", a["id"], dict(text=f"{social.first(a)} bought a car and drives guests in the evening."))
        self.mood(a, "proud", "has a car of their own", 45)
        self.decide(a)

    def by_car(self, a):
        """After work, behind the wheel: the money is good, and the night gets short. True if they drive tonight."""
        m, needs, day = self.mem(a["id"]), state.needs_at(a, self.t), self.day()
        if not a["car"] or a["ill"] or not 18.5 <= self.hour < 23 or m.get("drove") == day or needs["food"] < 40 or needs["rest"] < 22:
            return False
        m["drove"] = day
        if self.r.random() > (.8 if a["loan"] else .55 if a["money"] < 3000 else .25):
            return False
        m["drive_until"] = self.t + self.r.uniform(2.5, 4.5 if a["loan"] else 3.2) * HOUR
        return self.fare(a)

    def fare(self, a):
        """One guest: from here to somewhere in this part of the city."""
        here, start = self.area(a), self.pos(a)[:2]
        lane = layout.STREETS[here["id"]]
        spots = [p for k in layout.AT.get(here["id"], ()) if (p := layout.PLACES.get(k)) and 350 < math.dist(start, (p["x"], p["z"])) < 3200]
        for p in self.r.sample(spots, min(6, len(spots))):
            path, waits = layout.path_between(start, (p["x"], p["z"]), self.t, 7.0, streets.CAR, here)
            out = lane.alight(path, streets.CAR)
            if not out or math.dist(start, out) < 250:
                continue
            fast = self.hurries(a)
            speed = danger.FAST if fast else danger.SLOW
            path, waits = layout.path_between(start, out, self.t, speed, streets.CAR, here)
            if len(path) < 2:
                continue
            self.set_off(a, path, waits, speed, f"driving a guest to {p['name']}{', much too fast' if fast else ''}", self.on_the_way(a, "wheel", fast, [dict(do="paid", fare=hire.rupees("taxi", layout.length(path), self.hour))]), None, "car")
            return True
        return False

    def do_paid(self, a, q, rest):
        pay, till = round(q.get("fare", 60) * (1 - FUEL)), self.s["shops"]["hall"]["till"]
        if till > 4000:
            self.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": pay, "why": "customers of the car, after fuel"})
        self.emit("car", a["id"], dict(car=dict(a["car"], fares=a["car"]["fares"] + 1)))
        m, needs = self.mem(a["id"]), state.needs_at(a, self.t)
        if self.t < m.get("drive_until", 0) and needs["rest"] > 10 and needs["food"] > 25 and not a["command"] and a["car"] and self.fare(a):
            return
        late = (self.hour - a["owl"]) % 24
        self.emit("memory", a["id"], dict(text="I drove guests until late. " + ("The road was empty when I came home." if late >= 22 or late < 5 else "It was a good evening."), weight=2))
        self.decide(a)
