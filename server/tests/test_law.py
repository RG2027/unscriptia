"""Theft, police, court and jail: small, never from anybody who is away, always given back to whoever reports it, and nobody gets rich by it."""
import json
import random

import pytest
from test_players import body
from test_ties import City

from unscriptia.api import law as W, lives as L

SPOT = (W.POSTS[0]["x"] + 900, W.POSTS[0]["z"] + 20)


@pytest.fixture
def city(make):
    c = City(make())
    c.w = W.Law(c.lives, c.players, 3)
    c.say = lambda user, do, **more: c.w.do(user, c.keys[user], dict(more, do=do))
    c.pid = lambda user: c.lives.on[user]["id"]
    c.have = lambda user: c.lives.have(c.lives.on[user])
    for u, n in (("thief", "Asha"), ("rich", "Bharat")):
        c.join(u, n, SPOT)
        c.rich(u)
        c.lives.on[u]["life"]["earned"] = 9000
    return c


def heard(c, user):
    return [json.loads(t)["me"].get("law") for q, t in c.hub.sent if q == user and '"me"' in t]


def steals(c, felt=None, tries=60):
    """Until it goes as it should."""
    for _ in range(tries):
        c.e.t += W.GUARD + 1
        c.w.hot.clear()
        c.stand("thief", SPOT)
        was = c.have("rich")
        out = c.say("thief", "steal", to=c.pid("rich"))
        if felt is None or felt == (c.have("rich") == was):
            return out, was - c.have("rich")
    raise AssertionError("never")


def test_a_few_rupees_and_back_again(city):
    c = city
    had, mine = c.have("rich"), c.have("thief")
    out, n = steals(c, felt=False)
    had = c.have("rich") + n
    assert 0 < n <= W.MOST and out["wanted"]["left"] == W.WANTED and heard(c, "rich")[-1]["theft"]["n"] == n and "Asha" not in json.dumps(heard(c, "rich")[-1])
    before = c.have("thief")
    c.say("rich", "report")
    assert c.have("rich") == had and c.have("thief") == before - n, "whoever reports it has all of it back"
    with pytest.raises(L.No, match="nothing to report"):
        c.say("rich", "report")
    assert "called the police" in heard(c, "thief")[-1]["say"] and mine


def test_thieves_who_have_spent_it_owe_it(city):
    c = city
    _, n = steals(c, felt=False)
    r = c.lives.on["thief"]
    r["life"]["money"] = 0
    r["news"] = []
    c.say("rich", "report")
    assert c.have("thief") == -n, "the browser makes a debt of it"


def test_nobody_who_is_away_or_poor_or_keeps_out(city):
    c = city
    with pytest.raises(L.No, match="beside"):
        c.say("thief", "steal", to=c.pid("thief"))
    c.stand("rich", (SPOT[0] + 30, SPOT[1]))
    with pytest.raises(L.No, match="beside"):
        c.say("thief", "steal", to=c.pid("rich"))
    c.stand("rich", SPOT)
    c.lives.on["rich"]["life"]["earned"] = 100
    with pytest.raises(L.No, match="nothing to be had"):
        c.say("thief", "steal", to=c.pid("rich"))
    c.lives.on["rich"]["life"]["earned"] = 9000
    c.say("rich", "calm", on=True)
    with pytest.raises(L.No, match="keeps out"):
        c.say("thief", "steal", to=c.pid("rich"))
    with pytest.raises(L.No, match="once in an hour"):
        c.say("rich", "calm", on=False)
    with pytest.raises(L.No, match="promised"):
        c.say("rich", "steal", to=c.pid("thief"))
    c.e.t += 3700
    c.say("rich", "calm", on=False)
    pid = c.pid("rich")
    c.players.leaves("rich")
    with pytest.raises(L.No, match="beside"):
        c.say("thief", "steal", to=pid)


def test_not_again_and_again(city):
    c = city
    c.say("thief", "steal", to=c.pid("rich"))
    for wait in (0, W.WANTED + 30):
        c.e.t += wait
        c.w.tick()
        with pytest.raises(L.No):
            c.say("thief", "steal", to=c.pid("rich"))


def caught(c):
    steals(c, felt=False)
    c.say("rich", "report")
    c.e.t += W.CHASE + 1
    c.w.tick()
    assert c.say("thief", "look")["case"]["who"] == "Bharat"


def test_whoever_runs_gets_away_and_whoever_stays_is_caught(city):
    c = city
    caught(c)
    c.say("thief", "plead", say="guilty", by="fine")
    steals(c, felt=False)
    c.say("rich", "report")
    c.stand("thief", (SPOT[0] + W.AWAY + 20, SPOT[1]))
    for _ in range(8):
        c.e.t += 10
        c.w.tick()
    look = c.say("thief", "look")
    assert "case" not in look and look["wanted"]["left"] > 0 and "lost you" in heard(c, "thief")[-1]["say"]
    c.stand("thief", (W.POSTS[0]["x"] + 10, W.POSTS[0]["z"]))
    c.w.tick()
    assert "case" in c.say("thief", "look"), "every post knows the face"
    c.say("thief", "plead", say="guilty", by="fine")
    steals(c, felt=False)
    c.stand("thief", (SPOT[0] + 500, SPOT[1]))
    c.e.t += W.WANTED + 1
    c.w.tick()
    assert "wanted" not in c.say("thief", "look"), "nobody looks for him for ever"


def test_the_court(city):
    c = city
    caught(c)
    case, had = c.say("thief", "look")["case"], c.have("thief")
    for bad in (dict(), dict(say="guilty"), dict(say=5, by="fine"), dict(say="guilty", by=[])):
        with pytest.raises(L.No, match="say"):
            c.say("thief", "plead", **bad)
    out = c.say("thief", "plead", say="guilty", by="fine")
    assert out["verdict"]["fine"] == int(case["fine"] * W.MILD / 10) * 10 == had - c.have("thief") and out["record"] == 1
    caught(c)
    assert c.say("thief", "look")["case"]["fine"] > case["fine"] * 1.3, "the second time it costs more"
    c.lives.on["thief"]["life"]["money"] = 0
    c.lives.on["thief"]["news"] = []
    with pytest.raises(L.No, match="do not have"):
        c.say("thief", "plead", say="guilty", by="fine")
    c.e.t += W.FORGET + 1
    assert c.w.record("thief") == 0, "nobody speaks of it any more"


def test_denying_it(city):
    c, free = city, 0
    for i in range(300):
        c.w.charge("thief", "Bharat", 100, 0)
        c.w.of("thief")["n"] = 0
        c.w.of("thief")["out"] = 0
        free += c.say("thief", "plead", say="not", by="jail")["verdict"]["free"]
    assert 110 < free < 190


def test_the_jail(city):
    c = city
    caught(c)
    secs = c.say("thief", "plead", say="guilty", by="jail")["verdict"]["secs"]
    assert 60 <= secs <= W.LONG
    for do in ("steal", "report", "plead", "calm"):
        with pytest.raises(L.No, match="from in here"):
            c.say("thief", do, to=c.pid("rich"))
    c.e.t += 41
    had = c.have("thief")
    assert c.say("thief", "work")["jail"]["left"] <= secs - 41 - W.OFF + 1 and c.have("thief") == had + W.WAGE
    with pytest.raises(L.No, match="One shift"):
        c.say("thief", "work")
    # While he is away it goes on, and a new life or a new start of the server opens no door
    left = c.w.jailed("thief")
    c.players.leaves("thief")
    later = W.Law(c.lives, c.players)
    assert later.jailed("thief") == left
    c.lives.start("thief")
    c.lives.closes("thief")
    assert c.w.jailed("thief") == left
    c.e.t += left + 1
    assert not c.w.jailed("thief")


def test_bail(city):
    c = city
    caught(c)
    c.say("thief", "plead", say="guilty", by="jail")
    with pytest.raises(L.No, match="in jail first"):
        c.say("rich", "bail", to=c.pid("thief"))
    jail, had = c.say("thief", "look")["jail"], c.have("rich")
    assert jail["at"] == W.post(*SPOT)["id"]
    for u in ("thief", "rich"):
        c.stand(u, (0, 0), W.JAIL + jail["at"])
    assert c.say("rich", "look")["inside"][0]["name"] == "Asha"
    c.say("rich", "bail", to=c.pid("thief"))
    assert c.have("rich") == had - jail["bail"] and not c.w.jailed("thief") and "paid your bail" in heard(c, "thief")[-1]["say"]
    with pytest.raises(L.No, match="free already"):
        c.say("rich", "bail", to=c.pid("thief"))


def test_nonsense(city):
    c = city
    for bad in ({}, dict(do=5), dict(do="steal"), dict(do="steal", to=7), dict(do="plead"), dict(do="work"), dict(do="bail"), dict(do="report")):
        with pytest.raises(L.No):
            c.w.do("thief", c.keys["thief"], bad)


def test_nobody_gets_rich_by_it(city):
    """Two friends who rob each other, report it, own up and deny it a thousand times: together they never have more, but for the wages of the workshop."""
    c, dice, wages = city, random.Random(5), 0
    sums, free = c.have("thief") + c.have("rich"), sum(c.lives.on[u]["free"] for u in ("thief", "rich"))
    for _ in range(4000):
        u = dice.choice(("thief", "rich"))
        o = "rich" if u == "thief" else "thief"
        do = dice.choice(("steal", "steal", "report", "plead", "work", "bail", "wait", "wait"))
        if do == "wait":
            c.e.t += dice.choice((10, 50, 400))
            c.w.tick()
            continue
        for q in (u, o):
            c.stand(q, SPOT, W.JAIL + "x" if c.w.jailed(u) or c.w.jailed(o) else "")
        try:
            out = c.say(u, do, to=c.pid(o), say=dice.choice(("guilty", "not")), by=dice.choice(("fine", "jail")))
        except L.No:
            continue
        wages += W.WAGE if do == "work" else 0
        now = c.have("thief") + c.have("rich")
        assert now <= sums + wages, (do, out)
    assert sum(c.lives.on[u]["free"] for u in ("thief", "rich")) <= free + wages, "and there is no more to give away"
