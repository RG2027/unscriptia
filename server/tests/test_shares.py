"""The share market: a price follows the takings, no player moves it, nobody can know the next one, and nothing comes from nowhere."""
import math
import random
import statistics

import pytest
from test_ties import City

from unscriptia.api import lives as L, shares as S
from unscriptia.api.bank import Bank
from unscriptia.api.goods import Goods


@pytest.fixture
def city(make):
    c = City(make())
    c.bank = Bank(c.e, c.lives)
    c.goods = Goods(c.e, c.lives, c.bank, c.players)
    c.k = S.Shares(c.e, c.lives, c.goods, 5)
    c.say = lambda user, do, **more: c.k.do(user, c.keys[user], dict(more, do=do))
    c.have = lambda user: c.lives.have(c.lives.on[user])
    c.hours = lambda n: (setattr(c.e, "t", c.e.t + n * 60 * c.e.minute), c.k.tick())
    for u, n in (("u1", "Asha"), ("u2", "Bharat")):
        c.join(u, n, (0, 0))
        c.rich(u, 5_000_000)
    return c


def test_a_price_follows_the_takings(city):
    c = city
    b = c.say("u1", "look")
    assert set(b["houses"]) == set(S.HOUSES) and all(len(h["d"]) >= 29 and h["p"] > 50 for h in b["houses"].values())
    c.hours(24 * 200)
    for k, (base, n, *_) in S.HOUSES.items():
        d = c.k.m["h"][k]["d"]
        assert len(d) == S.DAYS and all(p > 0 and took > 0 for p, took in d)
        full = [(p, t) for p, t in d if t > .8 * max(base * p * n / (base * S.VALUE) * .8, 1)]
        ratio = [t / (p * n / S.VALUE) for p, t in d]
        assert max(ratio) < 1.35 and min(ratio) > .45 and len(full) > 15  # takings and price go together; a seventh of the days is lean


def test_it_costs_what_it_says_and_brings_it_back(city):
    c = city
    b, before = c.say("u1", "look"), c.have("u1")
    p = b["houses"]["kesar"]["p"]
    for bad in (dict(h="kesar", n=10, p=p + 1), dict(h="none", n=10, p=p), dict(h="kesar", n=1.5, p=p), dict(h="kesar", n=-3, p=p), dict(h="kesar", n=0, p=p), dict(h="kesar", n="9", p=p), dict(h=["kesar"], n=1, p=p), dict(h="kesar", n=10**6, p=p), dict(h="kesar", n=10), dict(h="kesar", n=float("nan"), p=p)):
        for do in ("buy", "sell"):
            with pytest.raises(L.No):
                c.say("u1", do, **bad)
    with pytest.raises(L.No):
        c.say("u1", "sell", h="kesar", n=1, p=p)
    assert c.have("u1") == before
    b = c.say("u1", "buy", h="kesar", n=100, p=p)
    fee = math.ceil(100 * p * S.FEE)
    assert c.have("u1") == before - 100 * p - fee and b["own"] == {"kesar": dict(n=100, cost=100 * p)} and b["houses"]["kesar"]["p"] == p  # buying moves no price
    b = c.say("u1", "sell", h="kesar", n=40, p=p)
    assert b["own"]["kesar"] == dict(n=60, cost=60 * p)
    b = c.say("u1", "sell", h="kesar", n=60, p=p)
    assert b["own"] == {} and before - c.have("u1") == fee + math.ceil(40 * p * S.FEE) + math.ceil(60 * p * S.FEE)
    with pytest.raises(L.No):  # not more than one part in two hundred
        c.say("u1", "buy", h="kesar", n=S.HOUSES["kesar"][1] // S.PART + 1, p=p)


def test_out_of_the_bank_and_not_for_a_friend(city):
    c = city
    p, r = c.say("u1", "look")["houses"]["looms"]["p"], c.lives.on["u1"]
    with pytest.raises(L.No):
        c.say("u1", "buy", h="looms", n=1, p=p, by="bank")
    c.bank.do("u1", c.keys["u1"], dict(do="card"))
    c.bank.do("u1", c.keys["u1"], dict(do="open"))
    c.bank.do("u1", c.keys["u1"], dict(do="in", n=50000))
    free, pocket = r["free"], c.have("u1")
    c.say("u1", "buy", h="looms", n=10, p=p, by="bank")
    assert c.have("u1") == pocket and c.bank.b["u1"]["sav"]["n"] == 50000 - 10 * p - math.ceil(10 * p * S.FEE)
    c.say("u1", "sell", h="looms", n=10, p=p)
    assert r["free"] == free  # what shares bring cannot be given to friends as earned money


def test_the_week_brings_its_part_once(city):
    c = city
    p = c.say("u1", "look")["houses"]["tide"]["p"]
    c.say("u1", "buy", h="tide", n=1000, p=p)
    before, was = c.have("u1"), c.k.m["h"]["tide"]["c"]
    c.hours(24 * 7)
    each = c.k.m["h"]["tide"]["c"] - was
    assert each > 0
    c.say("u1", "look")
    got = c.have("u1") - before
    assert got == int(1000 * each + 1e-6)
    c.say("u1", "look")
    assert c.have("u1") - before == got
    # One share for a week, and then a thousand more: the new ones bring nothing for that week
    q = c.k.price("pigeon")
    c.say("u2", "buy", h="pigeon", n=1, p=q)
    c.hours(24 * 7)
    q = c.k.price("pigeon")
    c.say("u2", "buy", h="pigeon", n=2000, p=q)
    now = c.have("u2")
    c.say("u2", "look")
    assert c.have("u2") - now <= 1


def test_nobody_can_know_the_next_price(make):
    """Whatever plan somebody follows that looks only at prices: after the cost of each trade he is not richer for certain, and on the whole hardly at all."""
    c = City(make())
    c.goods = Goods(c.e, c.lives, Bank(c.e, c.lives), c.players)
    gains = dict(low=[], high=[], hold=[])
    for seed in range(40):
        k = S.Shares(c.e, c.lives, c.goods, seed)
        for plan in gains:
            money, n = 1.0, None
            for day in range(60):
                for h in range(24):
                    k.step(day * 24 + h)
                p = k.price("isles")
                fair = S.HOUSES["isles"][0] * S.VALUE / S.HOUSES["isles"][1]
                want = dict(low=p < fair * .9, high=p > fair * 1.1, hold=True)[plan]
                if want and n is None:
                    money, n = money * (1 - S.FEE), p
                elif not want and n is not None:
                    money, n = money * p / n * (1 - S.FEE), None
            if n is not None:
                money *= p / n * (1 - S.FEE)
            gains[plan].append(money - 1)
    for plan, g in gains.items():
        mean = statistics.mean(g)
        assert -.12 < mean < .14, (plan, mean)  # sixty days of the city are ten of ours
    assert min(gains["hold"]) < -.1 and max(gains["hold"]) > .1  # one can win and one can lose


def test_it_survives_a_hard_restart_and_the_night(city):
    c = city
    p = c.say("u1", "look")["houses"]["mohar"]["p"]
    c.say("u1", "buy", h="mohar", n=50, p=p)
    again = S.Shares(c.e, c.lives, c.goods)
    assert again.price("mohar") == p and again.show("u1") == {"mohar": dict(n=50, cost=50 * p)} and again.worth("u1") == 50 * p
    c.e.t += 400 * 1440 * c.e.minute  # away for more than a year of the city
    late = S.Shares(c.e, c.lives, c.goods)
    assert late.m["t"] == late.now() and all(len(h["d"]) == S.DAYS for h in late.m["h"].values())


def test_a_life_that_ends_and_a_login_that_goes(city):
    c = city
    p = c.say("u1", "look")["houses"]["isles"]["p"]
    c.say("u1", "buy", h="isles", n=20, p=p)
    c.lives.anew("u1", c.keys["u1"])
    assert c.k.show("u1") == {} and c.k.s["u1"]["left"][-1]["n"] == 20 * p
    c.lives.forget("u1")
    assert "u1" not in c.k.s and not c.lives.store.all("SELECT user FROM shares WHERE user='u1'")


def test_two_friends_who_try_everything(city):
    c, r = city, random.Random(3)
    start, fees = {u: c.have(u) for u in ("u1", "u2")}, 0
    for _ in range(600):
        u, k = r.choice(("u1", "u2")), r.choice(list(S.HOUSES))
        before = c.have("u1") + c.have("u2") + c.k.worth("u1") + c.k.worth("u2")
        try:
            c.say(u, r.choice(("buy", "sell")), h=k, n=r.choice((1, 7, 50, 900)), p=c.k.price(k))
        except L.No:
            pass
        assert c.have("u1") + c.have("u2") + c.k.worth("u1") + c.k.worth("u2") <= before  # in one and the same moment nobody gains
        assert min(c.have("u1"), c.have("u2")) >= 0
    assert sum(start.values()) >= c.have("u1") + c.have("u2") + c.k.worth("u1") + c.k.worth("u2")

