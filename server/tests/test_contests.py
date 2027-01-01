"""Races, teams, lane cricket and the richest: the server looks for itself, a pot is shared out to the last rupee, and nobody wins by cheating."""
import math
import random

import pytest
from test_ties import City

from unscriptia.api import contests as K, lives as L
from unscriptia.api.bank import Bank
from unscriptia.api.goods import Goods

HOME = next(s for s in K.STARTS if s["id"] == "andheri")
AT = (HOME["x"], HOME["z"])


@pytest.fixture
def city(make):
    c = City(make())
    c.bank = Bank(c.e, c.lives)
    c.goods = Goods(c.e, c.lives, c.bank, c.players)
    c.k = K.Contests(c.e, c.lives, c.players, c.bank, c.goods, 2)
    c.say = lambda user, do, **more: c.k.do(user, c.keys[user], dict(more, do=do))
    c.pid = lambda user: c.lives.on[user]["id"]
    c.have = lambda user: c.lives.have(c.lives.on[user])
    for u, n in (("u1", "Asha"), ("u2", "Bharat"), ("u3", "Chitra")):
        c.join(u, n, AT)
        c.rich(u)
    return c


def runs(c, user, speed=4.0, gates=None):
    """From gate to gate, as fast as he is."""
    while (q := c.k.races.get(c.k.run.get(c.pid(user)))) and c.pid(user) not in q["home"] and gates != 0:
        g, p = q["gates"][q["at"][c.pid(user)]], c.ties.player(c.lives.on[user])
        c.e.t += math.dist((p.x, p.z), (g["x"], g["z"])) / speed
        c.stand(user, (g["x"], g["z"]))
        out = c.say(user, "gate")
        gates = gates and gates - 1
    return out


def test_every_station_has_its_courses(city):
    c = city
    for s in K.STARTS:
        c.stand("u1", (s["x"], s["z"]))
        for q in c.say("u1", "look")["races"]["courses"]:
            assert 2 <= q["gates"] <= K.WAYS[q["way"]][2] + 1 and 400 < q["far"] < 60000, (s["name"], q)


def test_alone_against_the_clock(city):
    c = city
    was = c.have("u1")
    c.say("u1", "race", way="foot", fee=0)
    with pytest.raises(L.No, match="Not yet"):
        c.say("u1", "gate")
    with pytest.raises(L.No, match="already"):
        c.say("u1", "race", way="foot", fee=0)
    c.e.t += K.WAIT + 1
    with pytest.raises(L.No, match="further"):
        c.say("u1", "gate")
    runs(c, "u1")
    best = c.say("u1", "look")["races"]["courses"][0]["best"]
    assert best[0]["me"] and 60 < best[0]["secs"] < 900 and c.have("u1") == was and "race" not in c.say("u1", "look")
    later = K.Contests(c.e, c.lives, c.players, c.bank, c.goods)
    assert any(rows and rows[0]["name"] == "Asha" for rows in later.best.values())


def test_nobody_flies_or_rides_a_run(city):
    c = city
    c.say("u1", "race", way="foot", fee=0)
    c.e.t += K.WAIT + 2
    g = c.k.races[c.k.run[c.pid("u1")]]["gates"][0]
    c.stand("u1", (g["x"], g["z"]))
    with pytest.raises(L.No, match="that fast"):
        c.say("u1", "gate")
    c.e.t += 300
    c.stand("u1", (g["x"], g["z"]), "scooter:0:@x")
    with pytest.raises(L.No, match="on foot"):
        c.say("u1", "gate")


def test_a_pot_goes_to_the_winners(city):
    c = city
    was = {u: c.have(u) for u in ("u1", "u2", "u3")}
    c.say("u1", "race", way="foot", fee=500)
    race = c.say("u2", "look")["races"]["open"][0]
    assert race["who"] == ["Asha"] and race["fee"] == 500
    for u in ("u2", "u3"):
        c.say(u, "join", race=race["id"])
    assert all(c.have(u) == was[u] - 500 for u in was)
    c.say("u3", "quit")
    assert c.have("u3") == was["u3"], "before the start he gets it back"
    c.e.t += K.WAIT + 1
    with pytest.raises(L.No, match="have started"):
        c.say("u3", "join", race=race["id"])
    c.say("u1", "team", name="Lane Lions", tone=2)
    runs(c, "u1")
    assert c.have("u1") == was["u1"] - 500, "not before the last is home"
    runs(c, "u2")
    assert (c.have("u1"), c.have("u2")) == (was["u1"] + 200, was["u2"] - 200) and sum(map(c.have, was)) == sum(was.values())
    assert c.say("u1", "look")["team"]["pts"] == 2 and not c.k.races and not c.k.run


def test_whoever_gives_up_loses_what_he_put_in_and_nobody_home_means_money_back(city):
    c = city
    was = {u: c.have(u) for u in ("u1", "u2")}
    for home in (True, False):
        race = c.say("u1", "race", way="wheels", fee=100)["race"]["id"]
        c.say("u2", "join", race=race)
        c.e.t += K.WAIT + 1
        c.say("u2", "quit")
        if home:
            runs(c, "u1", 12)
            assert (c.have("u1"), c.have("u2")) == (was["u1"] + 100, was["u2"] - 100)
        else:
            c.e.t += K.LONG + 1
            c.k.tick()
            assert (c.have("u1"), c.have("u2")) == (was["u1"] + 100, was["u2"] - 100) and not c.k.races
        c.stand("u1", AT)


def test_teams(city):
    c = city
    for bad in ("", "ab", "fuck you", 7, None, "a/b@c", "www.x.com"):
        with pytest.raises(L.No):
            c.say("u1", "team", name=bad)
    t = c.say("u1", "team", name="Bandra Bees", tone=3)["team"]
    assert t["boss"] and t["tone"] == 3
    with pytest.raises(L.No, match="that name"):
        c.say("u2", "team", name="bandra bees")
    c.say("u1", "mate", to=c.pid("u2"))
    c.say("u2", "yes")
    assert len(c.say("u1", "look")["team"]["mates"]) == 2
    with pytest.raises(L.No, match="in a team"):
        c.say("u1", "mate", to=c.pid("u2"))
    c.say("u1", "part")
    assert "team" not in c.say("u1", "look") and c.say("u2", "look")["team"]["boss"]
    c.say("u2", "part")
    assert not c.k.teams and not c.lives.store.all("SELECT * FROM teams")


def bats(c, u, off, side=None):
    b = c.say(u, "ball")["game"]["ball"]
    c.e.t += b["pace"]
    return c.say(u, "hit", off=off, side=b["line"] if side is None else side)


def test_cricket_against_the_lane(city):
    c, total = city, []
    for i in range(60):
        c.say("u1", "bat")
        for _ in range(6):
            out = bats(c, "u1", .06)
            if "ended" in out:
                break
        assert "ended" in out and "game" not in out
        total.append(next(s["runs"] for s in out["ended"]["sides"] if s["id"] != "city"))
    assert all(0 < n <= 24 and n % 4 == 0 for n in total)
    c.say("u1", "bat")
    outs = [bats(c, "u1", 9) for _ in range(1)]
    assert outs[0]["last"]["how"] in ("bowled", "missed")


def test_cricket_with_a_friend(city):
    c = city
    c.say("u1", "team", name="Lane Lions", tone=0)
    c.say("u1", "match", to=c.pid("u2"))
    c.say("u2", "yes")
    with pytest.raises(L.No, match="not your turn"):
        c.say("u2", "ball")
    with pytest.raises(L.No, match="no ball"):
        c.say("u1", "hit", off=0, side=0)
    c.say("u1", "ball")
    with pytest.raises(L.No, match="still in the hand"):
        c.say("u1", "hit", off=0, side=0)
    c.e.t += 2
    c.say("u1", "hit", off=.06, side=0)
    while c.say("u1", "look")["game"]["turn"]:
        bats(c, "u1", .06)
    while True:
        out = bats(c, "u2", 5)
        if "ended" in out:
            break
    assert not out["ended"]["won"] and c.say("u1", "look")["team"]["pts"] == 2 and not c.k.games and not c.k.bat


def test_leaving_in_the_middle(city):
    c = city
    c.say("u1", "match", to=c.pid("u2"))
    c.say("u2", "yes")
    race = c.say("u3", "race", way="foot", fee=100)["race"]["id"]
    c.say("u2", "join", race=race)
    c.k.left(c.pid("u2"))
    assert not c.k.games and not c.k.bat and len(c.k.races[race]["crew"]) == 1 and c.k.races[race]["pot"] == 100


def test_the_richest(city):
    c = city
    c.rich("u2", 90000)
    c.goods.g["u3"] = dict(i=1, own=[dict(i=1, k="vayu", n=1200000)], left=[])
    top = c.say("u1", "rich")["rich"]
    assert [q["name"] for q in top["list"]][:2] == ["Chitra", "Bharat"] and top["at"] == 3 and top["of"] == 3
    c.say("u3", "shy", on=True)
    top = c.say("u1", "rich")["rich"]
    assert "Chitra" not in [q["name"] for q in top["list"]] and c.say("u3", "rich")["rich"]["shy"]
    assert K.Contests(c.e, c.lives, c.players, c.bank, c.goods).best["shy"] == [c.pid("u3")]


def test_nonsense_and_a_thousand_steps(city):
    c, dice = city, random.Random(1)
    users = ("u1", "u2", "u3")
    for bad in ({}, dict(do=5), dict(do="race"), dict(do="race", way=[], fee=0), dict(do="race", way="foot", fee=True), dict(do="race", way="foot", fee=7), dict(do="join", race=5), dict(do="join"), dict(do="hit"), dict(do="ball"), dict(do="gate"), dict(do="yes"), dict(do="mate", to=5)):
        with pytest.raises((L.No, TypeError)) as e:
            c.k.do("u1", c.keys["u1"], bad)
        assert e.type is L.No, bad
    had = sum(map(c.have, users))
    for i in range(3000):
        u = dice.choice(users)
        do = dice.choice(("race", "join", "join", "gate", "gate", "gate", "gate", "quit", "match", "yes", "ball", "hit", "hit", "bat", "leave", "wait", "team", "mate", "part"))
        if do == "wait":
            c.e.t += dice.choice((5, 50, 950))
            c.k.tick()
            continue
        if do == "gate" and (q := c.k.races.get(c.k.run.get(c.pid(u)))) and c.pid(u) not in q["home"]:
            g = q["gates"][q["at"][c.pid(u)]]
            c.e.t += 200
            c.stand(u, (g["x"], g["z"]))
        elif do in ("race", "join", "match", "mate"):
            for q in users:
                c.stand(q, AT)
        try:
            c.say(u, do, way=dice.choice(("foot", "wheels")), fee=dice.choice((0, 100, 500)), race=dice.choice([*c.k.races, "x"]), to=c.pid(dice.choice(users)), off=dice.random() * .4 - .2, side=dice.choice((-1, 0, 1)), name=f"Team {i}", tone=1)
        except L.No:
            pass
        pots = sum(q["pot"] for q in c.k.races.values())
        assert sum(map(c.have, users)) + pots == had, (i, do)
        assert all(i in c.k.races for i in c.k.run.values()) and all(i in c.k.games for i in c.k.bat.values())
    for _ in range(3):
        c.e.t += 2000
        c.k.tick()
    assert sum(map(c.have, users)) == had and not c.k.races and not c.k.games
