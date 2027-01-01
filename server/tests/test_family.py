"""Families: nobody is in one without a yes, money stays apart until all agree, children are always well, and nobody gets rich by dying."""
import random

import pytest
from test_ties import City

from unscriptia.api import family as F, lives as L
from unscriptia.api.bank import Bank
from unscriptia.api.goods import Goods
from unscriptia.api.shares import Shares

NAMES = dict(u1="Asha", u2="Bharat", u3="Chitra", u4="Dinesh", u5="Esha")


@pytest.fixture
def city(make):
    c = City(make())
    c.bank = Bank(c.e, c.lives)
    c.goods = Goods(c.e, c.lives, c.bank, c.players)
    c.shares = Shares(c.e, c.lives, c.goods, 1)
    c.f = F.Family(c.e, c.lives, c.players, c.bank, c.goods, c.shares, 1)
    c.say = lambda user, do, **more: c.f.do(user, c.keys[user], dict(more, do=do))
    c.pid = lambda user: c.lives.on[user]["id"]
    c.have = lambda user: c.lives.have(c.lives.on[user])
    for u, n in NAMES.items():
        c.join(u, n, (0, 0))
        c.rich(u, 500000)
        c.lives.write(c.lives.on[u])
    c.all = lambda: sum(c.have(u) + c.bank.worth(u) + c.goods.worth(u) + c.shares.worth(u) for u in NAMES) + sum(f["purse"] for f in c.f.f.values()) + sum(q["due"] for q in c.f.p.values())

    def unite(*who):
        for w in who[1:]:
            c.say(who[0], "ask", to=c.pid(w))
            c.say(w, "yes")
    c.unite = unite
    return c


def test_only_with_a_yes_and_out_with_one_press(city):
    c = city
    c.say("u1", "ask", to=c.pid("u2"))
    assert c.say("u1", "look")["mates"] == []
    c.say("u2", "no")
    with pytest.raises(L.No, match="over"):
        c.say("u2", "yes")
    with pytest.raises(L.No, match="said no"):  # a no holds for a while
        c.say("u1", "ask", to=c.pid("u2"))
    c.lives.noes.clear()
    c.unite("u1", "u2", "u3", "u4")
    assert {m["name"] for m in c.say("u3", "look")["mates"]} == {"Asha", "Bharat", "Dinesh"}
    with pytest.raises(L.No, match="Four"):
        c.say("u2", "ask", to=c.pid("u5"))
    with pytest.raises(L.No, match="already"):
        c.say("u5", "ask", to=c.pid("u1"))
    c.stand("u5", (9000, 0))
    with pytest.raises(L.No, match="beside"):
        c.say("u5", "ask", to=c.pid("u1"))
    c.say("u1", "leave")
    assert c.say("u1", "look")["mates"] == [] and len(c.say("u2", "look")["mates"]) == 2


def test_money_stays_apart_until_all_agree(city):
    c = city
    c.unite("u1", "u2")
    before = c.all()
    c.say("u1", "purse", on=True)
    with pytest.raises(L.No, match="agree"):
        c.say("u1", "put", n=1000)
    c.say("u2", "purse", on=True)
    c.say("u1", "put", n=30000)
    c.say("u2", "put", n=10000)
    assert c.say("u2", "look")["purse"] == 40000 and c.have("u1") == 470000
    c.say("u2", "take", n=20000)  # ten of his own and ten that the other lets him have
    with pytest.raises(L.No):
        c.say("u2", "take", n=20001)
    assert c.have("u2") == 510000
    c.say("u2", "leave")  # nothing of it is his any more
    assert c.have("u2") == 510000
    c.say("u1", "leave")
    assert c.have("u1") == 490000 and c.all() == before and not c.f.f
    with pytest.raises(L.No):
        c.say("u1", "take", n=1)


def test_only_earned_money_goes_into_the_purse(city):
    c = city
    c.unite("u1", "u2")
    for u in ("u1", "u2"):
        c.say(u, "purse", on=True)
    c.lives.on["u1"]["free"] = 500
    with pytest.raises(L.No, match="earned"):
        c.say("u1", "put", n=501)
    free = c.lives.on["u2"]["free"]
    c.say("u1", "put", n=500)
    c.say("u2", "take", n=500)
    assert c.lives.on["u2"]["free"] == free


def test_children_grow_while_one_plays(city):
    c = city
    c.say("u1", "found")
    with pytest.raises(L.No, match="home"):
        c.say("u1", "child")
    c.lives.on["u1"]["life"]["room"] = dict(x=0, z=0, area="", name="")
    c.say("u1", "child")
    k = c.say("u1", "child")["kids"]
    assert len(k) == 2 and k[0]["name"] != k[1]["name"] and k[0]["age"] == F.FIRST
    with pytest.raises(L.No, match="enough"):
        c.say("u1", "child")
    had = c.have("u1")
    for what in F.CARE:
        c.say("u1", what, kid=k[0]["id"])
        with pytest.raises(L.No, match="Once"):
            c.say("u1", what, kid=k[0]["id"])
    assert c.have("u1") == had - F.COST
    for _ in range(90):
        c.f.tick(10)
    k = c.say("u1", "look")["kids"]
    assert k[0]["age"] == F.FIRST + 1 and k[0]["did"] == [] and k[0]["good"] == 3
    c.lives.on["u1"]["plays"] = False
    age = c.f.f[c.f.of[c.pid("u1")]]["kids"][0]["t"]
    c.f.tick(10)
    assert c.f.f[c.f.of[c.pid("u1")]]["kids"][0]["t"] == age  # while all are away time stands still
    c.lives.on["u1"]["plays"] = True
    for _ in range(90 * 12):
        c.f.tick(10)
    c.f.keep()
    k = c.say("u1", "look")["kids"]
    assert all(q["age"] == F.GROWN and q["trade"] for q in k) and k[1]["trade"] in ("shopkeeper", "cook")  # nobody had time for the second one, and it is well all the same
    with pytest.raises(L.No, match="Nothing"):
        c.say("u1", "gifts")
    c.e.t += 7 * 1440 * c.e.minute
    had = c.have("u1")
    c.say("u1", "gifts")
    assert c.have("u1") == had + 2 * F.GIFT
    again = F.Family(c.e, c.lives, c.players, c.bank, c.goods, c.shares)
    assert [q["name"] for q in again.show(c.pid("u1"))["kids"]] == [q["name"] for q in k]


def saves(c, user, n):
    for d in (dict(do="card"), dict(do="open"), dict(do="in", n=n)):
        c.bank.do(user, c.keys[user], d)


def test_an_heir_gets_a_part_and_nobody_gets_rich_by_dying(city):
    c = city
    saves(c, "u1", 200000)
    with pytest.raises(L.No, match="no family"):
        c.say("u1", "heir", to=c.pid("u2"))
    c.unite("u1", "u2")
    assert c.say("u1", "heir", to=c.pid("u2"))["heir"] == c.pid("u2")
    before, had, free = c.all(), c.have("u2"), c.lives.on["u2"]["free"]
    c.lives.anew("u1", c.keys["u1"])
    assert c.have("u2") == had + 140000 and c.lives.on["u2"]["free"] == free and c.have("u1") == L.START and c.all() < before
    # A new life that puts its first rupees into the bank and ends again leaves nothing
    for _ in range(5):
        c.bank.do("u1", c.keys["u1"], dict(do="open"))
        c.bank.do("u1", c.keys["u1"], dict(do="in", n=4000))
        c.lives.anew("u1", c.keys["u1"])
    assert c.have("u2") == had + 140000


def test_a_grown_child_goes_on(city):
    c = city
    saves(c, "u1", 100000)
    c.say("u1", "found")
    c.lives.on["u1"]["life"]["room"] = dict(x=0, z=0, area="", name="")
    kid = c.say("u1", "child")["kids"][0]["id"]
    with pytest.raises(L.No, match="heir"):
        c.say("u1", "heir", to="kid:" + kid)
    for _ in range(90 * 12 + 1):
        c.f.tick(10)
    c.say("u1", "heir", to="kid:" + kid)
    c.lives.anew("u1", c.keys["u1"])
    assert c.have("u1") == L.START + 50000 and c.lives.on["u1"]["free"] == 0


def test_an_heir_who_is_away_and_a_login_that_goes(city):
    c = city
    saves(c, "u1", 100000)
    c.unite("u1", "u2", "u3")
    c.say("u1", "heir", to=c.pid("u2"))
    pid = c.pid("u2")
    c.lives.stop("u2")
    c.lives.anew("u1", c.keys["u1"])
    assert c.lives.have(c.lives.by_id(pid)) == 570000
    c.lives.forget("u2")
    assert len(c.say("u1", "look")["mates"]) == 1 and c.say("u1", "look")["heir"] == "" and pid not in str(c.lives.store.all("SELECT data FROM families"))


def test_friends_who_try_everything(city):
    c, r = city, random.Random(8)
    for u in NAMES:
        saves(c, u, 100000)
    last = c.all()
    for n in range(1500):
        u, kids = r.choice(list(NAMES)), [k["id"] for f in c.f.f.values() for k in f["kids"]]
        try:
            if r.random() < .01:
                c.lives.anew(u, c.keys[u])
                last += L.START  # what every new life begins with
            else:
                c.say(u, r.choice(("ask", "yes", "yes", "no", "leave", "purse", "purse", "put", "take", "heir", "found", "child", "school", "read", "x")), to=r.choice((c.pid(r.choice(list(NAMES))), "", None, 5)), on=r.choice((True, True, False, 1)), n=r.choice((1, 999, 20000, -5, .5, None)), kid=r.choice((*kids, None, [])))
        except L.No:
            pass
        assert min(c.have(q) for q in NAMES) >= 0 and all(f["purse"] >= 0 and 1 <= len(f["mates"]) <= 4 for f in c.f.f.values())
        assert c.all() <= last + 1
        last = c.all()
    assert set(c.f.of) == {m for f in c.f.f.values() for m in f["mates"]}
