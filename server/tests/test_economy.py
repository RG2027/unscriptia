"""Prices, wages and tax among those who play: small steps inside limits, nobody can push them, tax to the rupee and never on what was there before, and help only out of what has come in."""
import json
import random
import subprocess
from pathlib import Path

import pytest
from test_ties import City

from unscriptia.api import economy as E, lives as L
from unscriptia.api.bank import Bank

NAMES = dict(u1="Asha", u2="Bharat", u3="Chitra")


def node(*a):
    return subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("economy.mjs")), *a], capture_output=True, text=True, timeout=60).stdout


@pytest.fixture
def city(make):
    c = City(make())
    c.bank = Bank(c.e, c.lives)
    for u, n in NAMES.items():
        c.join(u, n, (0, 0))
        c.rich(u, 100000)
        c.lives.write(c.lives.on[u])
    c.have = lambda user: c.lives.have(c.lives.on[user])
    c.firm = lambda user, **d: c.lives.do(user, c.keys[user], d)

    def begins(seed=3):
        c.y = E.Economy(c.e, c.lives, c.bank, seed=seed)
        return c.y
    c.begins = begins
    c.say = lambda user, do: c.y.do(user, c.keys[user], dict(do=do))

    def days(n=1):
        for _ in range(n):
            c.e.t += 1440 * c.e.minute
            c.y.tick()
    c.days = days
    return c


def test_both_sides_count_alike():
    assert node().strip().endswith("RIGHT")
    d = json.loads(node("numbers", json.dumps(dict(level=1.1, wage=1.07, price={}))))
    assert [tuple(q) for q in d["TAX"]] == list(E.TAX)
    assert d["tax"] == [E.tax(*q) for q in ((0, 40000), (0, 60000), (49999, 2), (0, 600000), (450000, 3000000), (3000000, 1000))]
    assert d["wage"] == [pytest.approx(L.JOBS[k] * better * 1.07, abs=.51) for k in range(5) for better in (1, 1.25, 1.5)]


def test_tax_to_the_rupee(city):
    c = city
    assert E.tax(0, 50000) == 0 and E.tax(0, 60000) == 500 and E.tax(0, 600000) == 22500 + 12000
    c.firm("u1", do="open", kind="chai", name="Chai", x=0, z=0, face=0)
    f = c.lives.firms[c.lives.on["u1"]["firm"]]
    f["till"] = 1500.0
    y = c.begins()
    had = c.have("u1")
    c.firm("u1", do="empty")
    assert c.have("u1") == had + 1500 and y.m["took"]["u1"] == 0  # it was there before there was a tax
    f["level"] = 4
    for till, tax in ((50000, 0), (100000, 5000), (400000, 17500 + 12000 * .5), (10, 1)):
        f["till"], had, chest = float(till), c.have("u1"), y.m["chest"]
        c.firm("u1", do="empty")
        assert c.have("u1") - had + y.m["chest"] - chest == till and y.m["chest"] - chest == pytest.approx(tax, abs=1)
    assert "of tax" in c.lives.on["u1"]["news"][-2]["text"] and y.show("u1")["paid"] == y.m["got"] == y.m["chest"]
    c.days(7)
    assert y.m["took"] == {} and y.m["got"] == 0 and y.m["chest"] > 0  # a new week, and the purse stays


def test_two_share_and_each_has_his_own_week(city):
    c = city
    c.firm("u1", do="open", kind="chai", name="Chai", x=0, z=0, face=0)
    f = c.lives.firms[c.lives.on["u1"]["firm"]]
    c.firm("u1", do="ask", to=c.lives.on["u2"]["id"])
    c.lives.do("u2", c.keys["u2"], dict(do="join", firm=c.lives.on["u1"]["firm"]))
    y = c.begins()
    f.update(level=4, till=160000.0)
    a, b = c.have("u1"), c.have("u2")
    c.firm("u1", do="empty")
    assert c.have("u1") - a == c.have("u2") - b == 80000 - 1500 and y.m["chest"] == 3000
    f["till"] = 100000.0
    a, b = c.have("u1"), c.have("u2")
    c.firm("u1", do="sell")
    put = L.worth(f)
    assert c.have("u1") - a + c.have("u2") - b == pytest.approx(100000 - 5000 + put, abs=3)


def test_prices_follow_the_one_in_the_middle(city):
    c, y = city, city.begins()

    def day(*made):
        y.m["made"] = {str(i): n for i, n in enumerate(made)}
        c.days()
        return y.m["level"]
    assert day(1e9, 1e9) == 1  # two people are not a city
    assert day(*[6000] * 9) == 1 and day(*[6000] * 9, 1e12) == 1 and day(*[6000] * 5, *[1] * 400) == 1  # neither the richest nor four hundred idle logins
    was, levels = 1, []
    for _ in range(60):
        levels.append(day(*[200000] * 9))
        assert 0 <= levels[-1] - was <= E.STEP + 1e-9 and y.m["wage"] <= max(1, y.m["level"]) + 1e-9
        was = levels[-1]
    assert levels[-1] == E.HIGH and y.m["wage"] == E.WAGES[1]
    for _ in range(90):
        day(*[600] * 9)
    assert y.m["level"] == E.LOW and y.m["wage"] == E.WAGES[0]
    for _ in range(40):
        day()
    assert y.m["level"] == pytest.approx(1)


def test_wages_reach_the_server_too(city):
    c, y = city, city.begins()
    c.firm("u1", do="open", kind="chai", name="Chai", x=0, z=0, face=0)
    i, f = c.lives.on["u1"]["firm"], c.lives.firms[c.lives.on["u1"]["firm"]]
    c.lives.hour, c.lives.stands = lambda: 12, lambda *a: True
    y.m["wage"] = 1.1
    had = c.have("u2")
    c.lives.do("u2", c.keys["u2"], dict(do="work", firm=i))
    assert c.have("u2") == had + 242 and f["till"] == pytest.approx(242 * L.MORE)
    y.m.update(wage=.95, before=.96)
    assert c.lives.most() == 1  # nobody is called a cheat because wages have just fallen
    y.m.update(wage=1.08, before=1.1)
    assert c.lives.most() == 1.1


def test_help_comes_out_of_the_purse(city):
    c, y = city, city.begins()
    r = c.lives.on["u1"]
    assert "less than" in c.say("u1", "look")["no"] or "Earn" in c.say("u1", "look")["no"]
    r["life"]["money"] = 200
    with pytest.raises(L.No, match="Earn"):
        c.say("u1", "help")
    c.bank.of("u1")["earned"] = 5000
    with pytest.raises(L.No, match="nothing in"):
        c.say("u1", "help")
    y.m["chest"], free = 1000, r["free"]
    b = c.say("u1", "help")
    assert c.have("u1") == 800 and y.m["chest"] == 400 == b["chest"] and b["gave"] == 600 and r["free"] == free  # it cannot be handed on
    with pytest.raises(L.No, match="this week"):
        c.say("u1", "help")
    y.m["chest"] = 5000
    c.lives.anew("u1", c.keys["u1"])
    with pytest.raises(L.No, match="this week"):
        c.say("u1", "help")
    again = E.Economy(c.e, c.lives, c.bank)  # after a hard restart
    assert again.m["helped"] == {"u1": 600}
    for bad in ("x", None, 7, ["help"]):
        with pytest.raises(L.No):
            c.say("u1", bad)
    c.lives.forget("u1")
    assert "u1" not in json.dumps(y.m)


def test_many_days_of_a_city(city):
    """A year of city days with workers, owners and newcomers: prices stay calm, work buys as much as before or more, the purse never owes, and the rich pay most of it."""
    c = city
    for seed in range(4):
        y, r = c.begins(seed + 10), random.Random(seed)
        y.m.update(level=1.0, wage=1.0, before=1.0, chest=0, got=0, gave=0, made={}, took={}, paid={}, helped={}, days=[])
        people = [dict(k=r.choice(["new", "work", "work", "skilled", "owner", "rich"]), money=4000.0) for _ in range(60)]
        last, came, gone, paid = dict(y.m["price"]), 0, 0, dict(owner=0, rich=0)
        for day in range(364):
            for i, p in enumerate(people):
                if r.random() < .45:
                    continue
                n = dict(new=2500, work=6500, skilled=14000, owner=9000, rich=9000)[p["k"]] * r.uniform(.5, 1.5) * y.m["wage"]
                y.lives.earned(str(i), n)
                take = dict(owner=40000, rich=900000).get(p["k"], 0) * r.uniform(.3, 1.2) * y.m["level"]
                left = y.taxes(str(i), int(take))
                if take:
                    paid[p["k"]] += int(take) - left
                    came += int(take) - left
                    y.lives.earned(str(i), left)
                p["money"] += n + left - 4 * 120 * y.m["price"]["food"] - 750 * y.m["price"]["rooms"] - 200 * y.m["price"]["fuel"]
                assert p["money"] > 0  # work always pays for food and a roof, also for who has just come
                if p["k"] == "new" and day % 7 == 0 and y.m["chest"] >= E.HELP:
                    y.m["chest"] -= E.HELP
                    gone += E.HELP
            c.days()
            for k, v in y.m["price"].items():
                assert abs(v - last[k]) <= E.MOST + 1e-9 and E.LOW * .9 - 1e-9 <= v <= E.HIGH * 1.1 + 1e-9
            last = dict(y.m["price"])
            assert y.m["chest"] == came - gone >= 0 and y.m["wage"] > y.m["level"] - .13
        assert paid["rich"] > 9 * paid["owner"] and .97 < y.m["level"] <= E.HIGH and len(y.m["days"]) == E.KEPT
