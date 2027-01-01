"""The paper about those who play, and their mayor: one login one vote, a small promise that holds for a week, and nobody named who does not want to be."""
import random

import pytest
from test_ties import City

from unscriptia.api import contests as K, fame as F, lives as L
from unscriptia.api.bank import Bank
from unscriptia.api.goods import Goods

NAMES = dict(u1="Asha", u2="Bharat", u3="Chitra", u4="Dinesh")


@pytest.fixture
def city(make):
    c = City(make())
    c.bank = Bank(c.e, c.lives)
    c.goods = Goods(c.e, c.lives, c.bank, c.players)
    c.k = K.Contests(c.e, c.lives, c.players, c.bank, c.goods, 2)
    c.f = F.Fame(c.e, c.lives, c.k)
    c.say = lambda user, do, **more: c.f.do(user, c.keys[user], dict(more, do=do))
    c.pid = lambda user: c.lives.on[user]["id"]
    for u, n in NAMES.items():
        c.join(u, n, (0, 0))
        c.rich(u, 20000)
        c.lives.on[u]["life"]["age"] = 5000
        c.lives.write(c.lives.on[u])
    c.days = lambda n: [(setattr(c.e, "t", c.e.t + 1440 * c.e.minute), c.f.tick()) for _ in range(n)] and None
    c.turn = lambda: c.days(F.WEEK - (c.e.day() - 1) % F.WEEK)
    c.f.tick()
    return c


def test_one_login_one_vote(city):
    c = city
    with pytest.raises(L.No, match="promise"):
        c.say("u1", "stand", perk="gold")
    b = c.say("u1", "stand", perk="rides")
    assert [q["name"] for q in b["stand"]] == ["Asha"] and b["stand"][0]["perk"] == "rides" and 0 < b["left"] <= 7 * 1440 * c.e.minute
    c.say("u2", "stand", perk="points")
    for _ in range(5):
        b = c.say("u3", "vote", to=c.pid("u1"))
    assert b["voted"] == 1 and b["mine"] == c.pid("u1")
    for bad in (c.pid("u3"), "", None, 7, ["x"]):
        with pytest.raises(L.No, match="stands"):
            c.say("u3", "vote", to=bad)
    c.say("u3", "vote", to=c.pid("u2"))  # one may think again
    c.say("u4", "vote", to=c.pid("u2"))
    c.say("u1", "vote", to=c.pid("u1"))
    assert c.f.perk == "" and not c.k.double
    c.turn()
    b = c.f.board()
    assert b["mayor"] == dict(id=c.pid("u2"), name="Bharat", perk="points", n=2) and c.k.double and b["stand"] == [] and b["voted"] == 0
    assert any(q["name"] == "Bharat" and "mayor" in q["t"] for q in b["lines"])
    c.turn()
    assert c.f.board()["mayor"] is None and not c.k.double  # a week, and no longer


def test_one_vote_makes_no_mayor_and_twice_is_enough(city):
    c = city
    c.say("u1", "stand", perk="school")
    c.say("u1", "vote", to=c.pid("u1"))
    c.turn()
    assert c.f.board()["mayor"] is None
    for _ in range(2):
        c.say("u1", "stand", perk="school")
        for u in ("u1", "u2"):
            c.say(u, "vote", to=c.pid("u1"))
        c.turn()
        assert c.f.perk == "school"
    with pytest.raises(L.No, match="Twice"):
        c.say("u1", "stand", perk="school")
    c.turn()
    c.say("u1", "stand", perk="school")


def test_who_has_just_come_waits(city):
    c = city
    c.lives.on["u4"]["life"]["age"] = 100
    c.say("u1", "stand", perk="doctor")
    with pytest.raises(L.No, match="quarter of an hour"):
        c.say("u4", "vote", to=c.pid("u1"))
    with pytest.raises(L.No, match="quarter of an hour"):
        c.say("u4", "stand", perk="doctor")
    c.say("u2", "vote", to=c.pid("u1"))
    assert c.say("u1", "back")["stand"] == [] and c.f.board()["voted"] == 0  # who steps back sets the votes free


def test_the_paper_about_the_rich(city):
    c = city
    c.rich("u2", 3000000)
    c.rich("u3", 12000000)
    for u in ("u2", "u3"):
        c.lives.write(c.lives.on[u])
    c.k.do("u3", c.keys["u3"], dict(do="shy", on=True))
    c.days(1)
    said = c.f.board()["lines"]
    assert {q["name"] for q in said} == {"Bharat"} and len(said) == 2  # very rich, and the richest of those who want to be seen
    c.days(3)
    assert len(c.f.board()["lines"]) == 2  # each thing once
    c.k.told(c.pid("u1"), "Asha", "won a run of 3 from Andheri")
    assert c.f.board()["lines"][0]["name"] == "Asha"


def test_restart_a_new_life_and_a_login_that_goes(city):
    c = city
    c.say("u1", "stand", perk="rides")
    for u in ("u2", "u3"):
        c.say(u, "vote", to=c.pid("u1"))
    again = F.Fame(c.e, c.lives, c.k)
    assert again.board()["voted"] == 2 and again.board()["stand"][0]["name"] == "Asha"
    c.lives.closes = lambda user, gone=False: c.f.closes(user, gone)
    c.turn()
    assert c.f.perk == "rides"
    gone = c.pid("u1")
    c.lives.forget("u1")
    assert c.f.perk == "" and c.f.board()["mayor"] is None and gone not in str(c.f.m["lines"]) and gone not in str(c.f.m["votes"])


def test_whatever_is_sent(city):
    c, r = city, random.Random(4)
    for _ in range(800):
        try:
            c.say(r.choice(list(NAMES)), r.choice(("stand", "vote", "back", "look", None, "x")), perk=r.choice((*F.PERKS, None, 3, [])), to=r.choice((c.pid("u1"), c.pid("u2"), None, {}, "zz")))
        except L.No:
            pass
        if r.random() < .05:
            c.days(1)
        b = c.f.board()
        assert b["voted"] <= 4 and len(b["stand"]) <= 4 and (b["mayor"] is None or b["mayor"]["n"] <= 4)
