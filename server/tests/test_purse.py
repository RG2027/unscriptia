"""The card of the city and the bank for those who play: interest, deposits, loans, and that no trick makes a rupee."""
import json
import random
import subprocess
from pathlib import Path
from types import SimpleNamespace

import pytest
from test_players import World, body
from test_safety import on_loop, person, town as server  # noqa: F401

from unscriptia.api import bank as B, lives as L

DAY = 14400
MONTH, YEAR = 5 * DAY, 60 * DAY


class Town(World):
    def __init__(self, store):
        super().__init__(store)
        self.e = SimpleNamespace(t=0.0, day=lambda: int(self.e.t // DAY) + 1)
        self.bank = B.Bank(self.e, self.lives, DAY)

    def earn(self, user, key, n):
        for _ in range(0, n, 50000):
            super().earn(user, key, min(n, 50000))
            n -= 50000

    def go(self, user, key, do, **more):
        return self.bank.do(user, key, dict(more, do=do))["bank"]

    def opens(self, user, name, money=0):
        key, pid = self.join(user, name)
        if money:
            self.earn(user, key, money)
        self.go(user, key, "card")
        self.go(user, key, "open")
        return key, pid

    def worth(self, user):
        """All that somebody has, in the pocket and at the bank, less what he owes there."""
        b, r = self.bank.b.get(user), self.lives.row(user)
        return self.lives.have(r) + (sum(b[k]["n"] for k in ("sav", "cur") if b[k]) + sum(round(self.bank.grows(f, self.e.t)) for f in b["fds"]) - (b["loan"]["left"] if b["loan"] else 0) if b else 0)


@pytest.fixture
def town(make):
    return Town(make().store)


def no(town, user, key, do, words, **more):
    was = town.worth(user), json.dumps(town.bank.b.get(user))
    with pytest.raises(L.No, match=words):
        town.go(user, key, do, **more)
    assert (town.worth(user), json.dumps(town.bank.b.get(user))) == was


def test_first_the_card_then_the_account(town):
    key, _ = town.join("u1", "Asha")
    assert town.bank.show("u1") == dict(card=0)
    no(town, "u1", key, "open", "city card")
    assert town.go("u1", key, "card")["card"] == 1
    town.e.t = 9 * DAY
    assert town.go("u1", key, "card")["card"] == 1, "there is one card, and it keeps its day"
    no(town, "u1", key, "in", "savings account first", n=100)
    assert town.go("u1", key, "open")["sav"] == dict(n=0, acc=0)
    no(town, "u1", key, "open", "You have")


def test_in_and_out_are_one_step(town):
    key, _ = town.opens("u1", "Asha")
    out = town.go("u1", key, "in", n=3000)
    r = town.lives.on["u1"]
    assert out["sav"]["n"] == 3000 and town.lives.have(r) == 1000 and out["book"][-1]["b"] == 3000
    for n in (None, 0, -5, 2.5, "9", True, float("nan"), 1e12):
        no(town, "u1", key, "in", "How many", n=n)
        no(town, "u1", key, "out", "How many", n=n)
    no(town, "u1", key, "in", "Not enough", n=1001)
    no(town, "u1", key, "out", "not as much", n=3001)
    free = r["free"]
    assert town.go("u1", key, "out", n=3000)["sav"]["n"] == 0 and town.lives.have(r) == 4000
    assert r["free"] == free, "what has been at the bank is not earned twice"
    assert town.lives.save("u1", key, town.life("u1"))
    again = B.Bank(town.e, L.Lives(town.lives.store), DAY)
    assert again.show("u1") == town.bank.show("u1"), "it lies on the disk"


def test_the_machine(town):
    key, _ = town.opens("u1", "Asha", 60000)
    town.go("u1", key, "in", n=60000)
    no(town, "u1", key, "atm", "notes", n=150)
    no(town, "u1", key, "atm", "at a time", n=10100)
    for _ in range(5):
        out = town.go("u1", key, "atm", n=1000)
    assert out["sav"]["n"] == 55000 and out["atm"] == dict(day=20000, free=0)
    assert town.go("u1", key, "atm", n=1000)["sav"]["n"] == 54000 - 23
    town.go("u1", key, "atm", n=10000)
    no(town, "u1", key, "atm", "is left today", n=9100)
    town.e.t += DAY
    assert town.bank.show("u1")["atm"]["day"] == 25000
    town.e.t += MONTH
    assert town.bank.show("u1")["atm"]["free"] == 5


def test_interest_as_in_a_bank(town):
    key, _ = town.opens("u1", "Asha", 200000)
    town.go("u1", key, "in", n=100000)
    town.e.t = YEAR + 1
    out = town.bank.show("u1")
    assert out["sav"]["n"] == pytest.approx(100000 * (1 + .03 / 4) ** 4, abs=4)
    assert [q["t"] for q in out["book"]].count("Interest") == 4
    a = town.bank.b["u1"]["sav"]["n"]  # looked at often or once, it is the same
    k2, _ = town.opens("u2", "Ravi", 200000)
    town.go("u2", k2, "in", n=100000)
    for _ in range(600):
        town.e.t += YEAR / 600
        town.bank.show("u2")
    assert town.bank.b["u2"]["sav"]["n"] == pytest.approx(a, abs=4)


def test_a_fixed_deposit(town):
    key, _ = town.opens("u1", "Asha", 100000)
    town.go("u1", key, "in", n=50000)
    no(town, "u1", key, "fd", "the least", n=999, m=3)
    no(town, "u1", key, "fd", "how long", n=5000, m=4)
    no(town, "u1", key, "fd", "how long", n=5000, m=True)
    no(town, "u1", key, "fd", "not as much", n=50001, m=3)
    out = town.go("u1", key, "fd", n=20000, m=12)
    assert out["sav"]["n"] == 30000 and out["fds"][0]["end"] == round(20000 * (1 + .0725 / 4) ** 4)
    town.e.t += 11.99 * MONTH
    assert town.bank.show("u1")["fds"]
    town.e.t += MONTH
    out = town.bank.show("u1")
    assert not out["fds"] and [q["n"] for q in out["book"] if "come to its end" in q["t"]] == [round(20000 * (1 + .0725 / 4) ** 4)]
    for _ in range(5):
        town.go("u1", key, "fd", n=1000, m=3)
    no(town, "u1", key, "fd", "at a time", n=1000, m=3)


def test_who_breaks_a_deposit_gets_less(town):
    key, _ = town.opens("u1", "Asha", 100000)
    town.go("u1", key, "in", n=50000)
    i = town.go("u1", key, "fd", n=20000, m=12)["fds"][0]["i"]
    town.e.t += 6 * MONTH
    out = town.go("u1", key, "break", i=i)
    assert [q["n"] for q in out["book"] if "ended early" in q["t"]] == [round(20000 * (1 + .055 / 4) ** 2)], "the rate for half a year, less one in a hundred"
    no(town, "u1", key, "break", "not there", i=i)
    i = town.go("u1", key, "fd", n=20000, m=12)["fds"][0]["i"]
    was = town.worth("u1")
    town.go("u1", key, "break", i=i)
    assert town.worth("u1") == was, "at once it brings nothing"


def play(town, seconds):
    for _ in range(int(seconds // 10)):
        town.t += 10
        town.e.t += 10
        town.bank.tick(10)


def test_a_loan_and_its_instalments(town):
    key, _ = town.opens("u1", "Asha")
    no(town, "u1", key, "loan", "a half of what you have earned", n=5000, m=3)
    town.earn("u1", key, 40000)
    no(town, "u1", key, "loan", "From", n=20500, m=3)
    no(town, "u1", key, "loan", "how long", n=5000, m=5)
    town.go("u1", key, "in", n=5000)
    out = town.go("u1", key, "loan", n=20000, m=6)
    assert out["sav"]["n"] == 25000 - 200 and out["loan"]["emi"] == B.instalment(20000, 6) == 3451
    no(town, "u1", key, "loan", "One loan", n=2000, m=3)
    score, paid = out["score"], 0
    for k in range(6):
        assert town.bank.b["u1"]["loan"], k
        play(town, B.EMI)
    b = town.bank.b["u1"]
    assert not b["loan"] and b["score"] == score + 72 and any("paid back" in w.get("say", "") for _, w in town.heard)
    paid = -sum(q["n"] for q in b["book"] if q["t"] == "Loan instalment")
    assert 20000 < paid < 20000 * 1.045


def test_a_loan_waits_for_whoever_is_away(town):
    key, _ = town.opens("u1", "Asha", 40000)
    town.go("u1", key, "loan", n=10000, m=6)
    town.lives.stop("u1")
    left = town.bank.b["u1"]["loan"]["left"]
    play(town, 30 * B.EMI)
    assert town.bank.b["u1"]["loan"]["left"] == left and town.bank.b["u1"]["score"] == B.GOOD


def test_who_does_not_pay(town):
    key, _ = town.opens("u1", "Asha", 40000)
    town.go("u1", key, "in", n=10000)
    town.go("u1", key, "loan", n=20000, m=3)
    town.go("u1", key, "fd", n=9000, m=12)
    town.go("u1", key, "out", n=town.bank.b["u1"]["sav"]["n"])
    play(town, 2 * B.EMI)
    b = town.bank.b["u1"]
    assert b["loan"]["missed"] == 2 and b["score"] == B.GOOD - 120 and b["fds"]
    play(town, B.EMI)
    assert b["loan"]["late"] and not b["fds"] and b["sav"]["n"] == 0 and 0 < b["loan"]["left"] < 15000
    left, r = b["loan"]["left"], town.lives.on["u1"]
    had = town.lives.have(r)
    town.lives.book(r, 1000, "From somebody.")
    assert town.lives.have(r) == had + 500 and b["loan"]["left"] == left - 500
    town.go("u1", key, "in", n=b["loan"]["left"])
    assert town.go("u1", key, "repay", n=10 ** 8)["loan"] is None


def test_borrowed_money_is_not_given_away(town):
    key, _ = town.opens("u1", "Asha", 20000)
    _, ravi = town.join("u2", "Ravi")
    town.go("u1", key, "loan", n=10000, m=3)
    town.go("u1", key, "out", n=9000)
    with pytest.raises(L.No, match="You owe the bank"):
        town.lives.give("u1", key, ravi, 15000)
    town.lives.give("u1", key, ravi, 10000)


def test_a_new_life_and_a_loan(town):
    key, _ = town.opens("u1", "Asha", 40000)
    town.go("u1", key, "in", n=30000)
    town.go("u1", key, "loan", n=20000, m=3)
    town.go("u1", key, "out", n=49800)
    town.lives.anew("u1", key)
    b = town.bank.show("u1")
    assert b["card"] and not b["sav"] and not b["loan"] and b["score"] == B.WORST
    town.go("u1", key, "open")
    town.earn("u1", key, 40000)
    no(town, "u1", key, "loan", "never paid back", n=5000, m=3)
    town.e.t += YEAR
    assert town.go("u1", key, "loan", n=5000, m=3)["loan"], "after a year he is heard again"
    town.lives.anew("u1", key)
    assert town.lives.have(town.lives.on["u1"]) == 4000
    town.lives.forget("u1")
    assert not town.bank.b.get("u1") and not town.lives.store.all("SELECT * FROM bank")


def test_a_current_account(town):
    key, _ = town.opens("u1", "Asha", 40000)
    no(town, "u1", key, "current", "runs a business")
    town.lives.do("u1", key, dict(do="open", kind="chai", name="Asha Tea", x=0, z=0, face=0))
    assert town.go("u1", key, "current")["cur"]["n"] == 5000
    no(town, "u1", key, "out", "has to stay", n=100, **{"from": "cur"})
    f = town.lives.firms[town.lives.on["u1"]["firm"]]
    f["till"] = 2000.0
    had = town.worth("u1")
    town.bank.tick(10)
    assert f["till"] == 0 and town.bank.b["u1"]["cur"]["n"] == 6980 and town.worth("u1") == had + 1980
    assert town.go("u1", key, "move", n=1980, **{"from": "cur"})["sav"]["n"] == 1980
    assert town.go("u1", key, "close")["sav"]["n"] == 6980 and town.bank.b["u1"]["cur"] is None


def test_the_machine_shares_the_takings(town):
    (key, _), (k2, p2) = town.opens("u1", "Asha", 40000), town.opens("u2", "Ravi", 9000)
    town.lives.do("u1", key, dict(do="open", kind="chai", name="Asha Tea", x=0, z=0, face=0))
    town.lives.do("u1", key, dict(do="ask", to=p2))
    town.lives.do("u2", k2, dict(do="join"))
    town.go("u1", key, "current")
    f, ravi = town.lives.firms[town.lives.on["u1"]["firm"]], town.worth("u2")
    f["till"] = 2000.0
    town.bank.tick(10)
    assert town.bank.b["u1"]["cur"]["n"] == 5990 and town.worth("u2") == ravi + 1000


def test_thousands_of_steps_make_no_money(town):
    """Everything that the bank can do, by chance: whatever comes, the two own no more than they have earned, apart from the interest that is written in the book."""
    r, keys = random.Random(7), {}
    for u, n in (("u1", "Asha"), ("u2", "Ravi")):
        keys[u] = town.opens(u, n, 30000)[0]
    pid = {u: town.lives.on[u]["id"] for u in keys}
    for _ in range(4000):
        u, v = r.sample(list(keys), 2)
        for q in town.bank.b:
            town.bank.settle(town.bank.b[q])
            assert town.lives.save(q, keys[q], town.life(q))
        was = town.worth("u1") + town.worth("u2")
        try:
            if r.random() < .15:
                d = ("give", u)
                town.lives.give(u, keys[u], pid[v], r.choice([10, 500, 5000]))
            else:
                town.bank.do(u, keys[u], d := {"do": r.choice(["in", "out", "atm", "fd", "break", "loan", "repay", "move", "in", "out"]), "n": r.choice([100, 700, 1000, 5000, 20000]), "m": r.choice([3, 6, 12]), "i": r.randrange(40), "from": r.choice(["sav", "cur"])})
        except L.No:
            pass
        assert town.worth("u1") + town.worth("u2") <= was, f"no step makes a rupee: {d}"
        if r.random() < .3:
            town.e.t += r.random() * DAY * 3
        assert all(b[k] is None or b[k]["n"] >= 0 for b in town.bank.b.values() for k in ("sav", "cur"))
        assert all(b["loan"] is None or b["loan"]["left"] > 0 for b in town.bank.b.values())
        assert town.lives.have(town.lives.on[u]) >= 0
    years = town.e.t / YEAR
    assert town.worth("u1") + town.worth("u2") < 68000 * (1 + .0725) ** years + 50


def test_a_loan_in_a_deposit_loses(town):
    key, _ = town.opens("u1", "Asha", 100000)
    was = town.worth("u1")
    town.go("u1", key, "loan", n=50000, m=12)
    town.go("u1", key, "fd", n=40000, m=3)
    for _ in range(13):
        b = town.bank.settle(town.bank.b["u1"])
        if b["loan"] and town.lives.have(town.lives.on["u1"]) > 5000:
            town.go("u1", key, "in", n=5000)
        play(town, B.EMI)
    assert town.worth("u1") < was


def test_over_the_line(server):  # noqa: F811
    app, client = server()
    ravi = person(app, "ravi_k")
    assert ravi.post("/api/play/bank", json=dict(do="card")).status_code == 400
    ravi.put("/api/play/self", json=body("Ravi"))
    me = ravi.post("/api/play/start").json()
    assert me["bank"] == dict(card=0)
    go = lambda **q: ravi.post("/api/play/bank", json=dict(q, key=me["key"]))
    assert go(do="card").json()["bank"]["card"] and go(do="open").json()["bank"]["sav"]["n"] == 0
    got = go(do="in", n=1000).json()
    assert got["bank"]["sav"]["n"] == 1000 and got["news"][-1]["n"] == -1000
    assert go(do="steal", n=5).status_code == 400 and go(do=dict(a=1)).status_code == 400 and go(do="fd", n=1000, m=[3]).status_code == 400
    assert client.post("/api/play/bank", json=dict(do="card")).status_code == 401


def test_the_page_counts_alike():
    grow = lambda n, m: round(n * (1 + B.FIXED[m] / 4) ** (m / 3))
    told = dict(savings=B.SAVINGS, loan=B.LOAN, keep=B.KEEP, once=B.ATM_ONCE, fee=B.ATM_FEE, fixed=B.FIXED, emi=[[n, m, B.instalment(n, m)] for n in (2000, 7777, 50000, 500000) for m in (3, 6, 12)], ripe=[[n, m, grow(n, m)] for n in (1000, 7777, 50000, 499999) for m in (3, 6, 12)])
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("purse.mjs")), json.dumps(told)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
