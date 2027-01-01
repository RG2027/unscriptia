"""Missions: real places near by, the server looks whether somebody is there, friends and people of the city take part, and nobody is paid twice."""
import json
import math
import random

import pytest
from test_safety import on_loop, person, town as server  # noqa: F401
from test_players import body
from test_ties import City

from unscriptia.api import lives as L, missions as M
from unscriptia.world import layout

AT = (layout.PLACES["andheri_chai"]["x"], layout.PLACES["andheri_chai"]["z"])


@pytest.fixture
def city(make):
    c = City(make())
    c.m = M.Missions(c.e, c.lives, c.players, c.ties)
    c.say = lambda user, do, **more: c.m.do(user, c.keys[user], dict(more, do=do))
    c.on = lambda user: c.m.on.get(c.lives.on[user]["id"])
    c.pid = lambda user: c.lives.on[user]["id"]
    return c


def have(c, user):
    return c.lives.have(c.lives.on[user])


def go(c, user, s, seconds=None):
    """He goes there, and it takes as long as it takes on foot, or by train."""
    p = c.ties.player(c.lives.on[user])
    c.e.t += seconds if seconds is not None else min(math.dist((p.x, p.z), (s["x"], s["z"])) / 3, 300 + math.dist((p.x, p.z), (s["x"], s["z"])) / 15)
    c.stand(user, (s["x"] + 5, s["z"]))


def test_every_part_of_the_city_has_something_to_do(city):
    c = city
    c.join("u1", "Asha", AT)
    places = [layout.PLACES[k] for k in layout.PLACES if k.endswith("_station")]
    for p in places:
        c.stand("u1", (p["x"] + 20, p["z"] + 40))
        out = c.say("u1", "look")["offers"]
        assert len([o for o in out if o["kind"] not in ("guest", "lost")]) >= 2, p["name"]
        for o in out:
            assert 150 <= o["pay"] <= 3000 and 120 <= o["secs"] <= 6000 and o["pay"] / o["secs"] < 9 and len(o["stops"]) >= 1, o
            assert o["pay"] % 10 == 0 and o["title"] and o["text"]
    c.stand("u1", AT)
    assert c.say("u1", "look")["offers"] == c.say("u1", "look")["offers"], "the same as long as one stays"


@pytest.mark.parametrize("kind", ["tiffins", "pictures", "letter", "lost"])
def test_alone(city, kind):
    c = city
    c.join("u1", "Asha", AT)
    offer = next(o for o in c.say("u1", "look")["offers"] if o["kind"] == kind)
    was, on = have(c, "u1"), c.say("u1", "take", kind=kind)["on"]
    assert [s["name"] for s in on["stops"]] == offer["stops"] and on["pay"] == offer["pay"] and on["left"] == offer["secs"]
    with pytest.raises(L.No, match="One after the other"):
        c.say("u1", "take", kind="tiffins")
    with pytest.raises(L.No, match="not here"):
        c.say("u1", "here")
    if kind == "tiffins":  # not in another order
        go(c, "u1", on["stops"][1])
        with pytest.raises(L.No, match="not here"):
            c.say("u1", "here")
    for i in range(len(on["stops"])):
        stops = c.say("u1", "look")["on"]["stops"]
        go(c, "u1", stops[i])
        s = c.say("u1", "look")["on"]["stops"][i]
        c.stand("u1", (s["x"] + 3, s["z"]))
        out = c.say("u1", "here")
    assert out["end"]["n"] == offer["pay"] and not out["end"]["late"] and have(c, "u1") == was + offer["pay"] and "on" not in out and out["n"] == 1
    with pytest.raises(L.No, match="no mission"):
        c.say("u1", "here")
    if kind == "lost":
        assert c.ties.score("u1", c.e.s["agents"][on["stops"][0]["who"]]) >= 1, "somebody is glad"


def test_late_is_a_half_and_nobody_flies(city):
    c = city
    c.join("u1", "Asha", AT)
    on = c.say("u1", "take", kind="letter")["on"]
    go(c, "u1", on["stops"][0], 20)
    with pytest.raises(L.No, match="that fast"):
        c.say("u1", "here")
    c.e.t += on["left"] + 60
    was, out = have(c, "u1"), c.say("u1", "here")
    assert out["end"]["late"] and out["end"]["n"] == on["pay"] // 2 == have(c, "u1") - was
    c.stand("u1", AT)
    c.say("u1", "take", kind="tiffins")
    c.e.t += 4000
    assert "on" not in c.say("u1", "look"), "nobody waits for ever"


def test_the_first_of_a_day_and_a_name(city):
    c = city
    c.join("u1", "Asha", AT)
    plain = c.m.pays("u1", 1000, 1)
    assert plain == 1500
    c.m.of("u1").update(today=3, day=c.e.day(), n=5)
    assert c.m.pays("u1", 1000, 1) == 1000 and c.say("u1", "look")["next"] == 8
    c.m.of("u1")["n"] = 60
    assert c.m.pays("u1", 1000, 1) == 1300 and c.m.pays("u1", 1000, 4) == 2270 and c.say("u1", "look")["name"] == M.STEPS[0][2]
    c.m.of("u1")["day"] -= 1
    assert c.m.pays("u1", 1000, 1) == 1950


def friends(c, *users):
    for u, n in zip(users, ("Asha", "Bharat", "Chitra", "Dev", "Esha")):
        c.join(u, n, AT)


def test_six_lamps_by_two(city):
    c = city
    friends(c, "u1", "u2")
    on = c.say("u1", "take", kind="lamps")["on"]
    assert len(on["stops"]) == 7 and on["need"] == 2
    go(c, "u1", on["stops"][0])
    with pytest.raises(L.No, match="two of you"):
        c.say("u1", "here")
    c.stand("u1", AT)
    with pytest.raises(L.No):
        c.say("u2", "yes")
    c.say("u1", "ask", to=c.pid("u2"))
    asked = [json.loads(t) for _, t in c.hub.sent if '"ask"' in t][-1]
    assert asked["me"]["mission"]["ask"]["name"] == "Asha"
    assert len(c.say("u2", "yes")["on"]["crew"]) == 2
    was = have(c, "u1"), have(c, "u2")
    for i in range(6):
        u = ("u1", "u2")[i % 2]
        go(c, u, on["stops"][i])
        out = c.say(u, "here")
        assert sum(s["got"] is not None for s in out["on"]["stops"]) == i + 1
        with pytest.raises(L.No):
            c.say(u, "here")
    go(c, "u1", on["stops"][6])
    with pytest.raises(L.No, match="all of you"):
        c.say("u1", "here")
    go(c, "u2", on["stops"][6])
    pay = c.say("u1", "look")["on"]["pay"]
    assert c.say("u1", "here")["end"]["n"] == pay and (have(c, "u1"), have(c, "u2")) == (was[0] + pay, was[1] + pay) and not c.on("u1") and not c.on("u2")
    assert c.m.of("u2")["n"] == 1


def test_two_bells_want_two(city):
    c = city
    friends(c, "u1", "u2")
    on = c.say("u1", "take", kind="bells")["on"]
    c.say("u1", "ask", to=c.pid("u2"))
    c.say("u2", "yes")
    a, b = on["stops"]
    go(c, "u1", a)
    c.say("u1", "here")
    c.e.t += 90
    go(c, "u2", b)
    out = c.say("u2", "here")
    assert "Too far apart" in out["say"] and [s["got"] is not None for s in out["on"]["stops"]] == [False, True]
    out = c.say("u1", "here") if c.e.t - c.on("u1")["at"][1] < 60 else None
    assert out["end"]["n"] > 0
    # One alone cannot be both of them
    c.stand("u1", AT), c.stand("u2", AT)
    c.m.of("u1")["k"]["bells"] = 5
    on = c.say("u1", "take", kind="bells")["on"]
    c.say("u1", "ask", to=c.pid("u2"))
    c.say("u2", "yes")
    a, b = on["stops"]
    go(c, "u1", a)
    c.say("u1", "here")
    c.e.t += 50
    c.stand("u1", (b["x"], b["z"]))
    with pytest.raises(L.No) if math.dist((a["x"], a["z"]), (b["x"], b["z"])) > 50 * M.FAST + 60 else _nothing():
        out = c.say("u1", "here")
        assert "say" in out and "end" not in out


class _nothing:
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_leaving_and_too_many(city):
    c = city
    friends(c, "u1", "u2", "u3", "u4", "u5")
    c.say("u1", "take", kind="pictures")
    for u in ("u2", "u3", "u4"):
        c.say("u1", "ask", to=c.pid(u))
        c.say(u, "yes")
    with pytest.raises(L.No, match="not for more"):
        c.say("u1", "ask", to=c.pid("u5"))
    pay = c.say("u2", "look")["on"]["pay"]
    c.say("u1", "drop")
    assert not c.on("u1") and len(c.on("u2")["crew"]) == 3 and c.say("u2", "look")["on"]["pay"] < pay
    c.say("u1", "take", kind="tiffins")
    with pytest.raises(L.No, match="in hand already"):
        c.say("u1", "ask", to=c.pid("u2"))
    c.say("u1", "ask", to=c.pid("u5"))
    assert "on" not in c.say("u5", "no")
    c.stand("u5", (AT[0] + 400, AT[1]))
    with pytest.raises(L.No, match="beside"):
        c.say("u1", "ask", to=c.pid("u5"))
    c.lives.anew("u2", c.keys["u2"])
    assert not c.on("u2") and len(c.on("u3")["crew"]) == 2


def test_a_guest_of_the_city(city):
    c = city
    c.join("u1", "Asha", AT)
    offers = c.say("u1", "look")["offers"]
    on = c.say("u1", "take", kind="guest")["on"]
    assert any(o["agent"] for o in offers)
    go(c, "u1", on["stops"][0])
    with pytest.raises(L.No, match="with you"):
        c.say("u1", "here")
    a = next(a for a in c.e.s["agents"].values() if a.get("resident") and a["act"]["kind"] not in ("sleep", "rough"))
    c.ties.joins(a, c.ties.player(c.lives.on["u1"]))
    c.say("u1", "here")
    go(c, "u1", on["stops"][1])
    assert c.say("u1", "here")["end"]["n"] > 0 and c.ties.score("u1", a) >= 1


def test_nonsense_is_refused(city):
    c = city
    c.join("u1", "Asha", AT)
    for bad in (dict(do="take"), dict(do="take", kind=7), dict(do="take", kind="x"), dict(do="take", kind=[1]), dict(do="ask"), dict(do="yes"), dict(do="no"), dict(do="here"), dict(do=5), {}):
        with pytest.raises(L.No):
            c.m.do("u1", c.keys["u1"], bad)
    c.say("u1", "take", kind="tiffins")
    for to in (None, 5, "x", c.pid("u1")):
        with pytest.raises(L.No):
            c.say("u1", "ask", to=to)
    c.say("u1", "drop"), c.say("u1", "drop")


def test_what_was_done_is_kept(city):
    c = city
    c.join("u1", "Asha", AT)
    on = c.say("u1", "take", kind="tiffins")["on"]
    for s in on["stops"]:
        go(c, "u1", s)
        c.say("u1", "here")
    later = M.Missions(c.e, L.Lives(c.e.store, lambda: 12), c.players, c.ties)
    assert later.of("u1")["n"] == 1 and later.of("u1")["k"] == dict(tiffins=1)
    c.lives.anew("u1", c.keys["u1"])
    assert M.Missions(c.e, L.Lives(c.e.store, lambda: 12), c.players, c.ties).of("u1")["n"] == 0, "a new life has no name yet"


def test_a_thousand_steps_in_any_order(city):
    """Four players do whatever comes to their minds: the books are right, and nobody is in two missions."""
    c, dice = city, random.Random(4)
    users = ("u1", "u2", "u3", "u4")
    friends(c, *users)
    paid = {u: 0 for u in users}
    had = {u: have(c, u) for u in users}
    for _ in range(1500):
        u = dice.choice(users)
        m = c.on(u)
        what = dice.choice(("take", "ask", "yes", "no", "here", "here", "here", "here", "go", "go", "go", "drop", "look") if dice.random() < .97 else ("drop",))
        if what == "go":
            if m:
                left = [s for i, s in enumerate(m["stops"]) if i not in m["got"]] or m["stops"]
                go(c, u, left[0] if KINDS[m["kind"]]["order"] else dice.choice(left))
            else:
                c.e.t += 30
                c.stand(u, AT)
            continue
        before = {q: have(c, q) for q in users}
        try:
            out = c.say(u, what, kind=dice.choice(list(KINDS)), to=c.pid(dice.choice(users)))
        except L.No:
            assert before == {q: have(c, q) for q in users}
            continue
        for q in users:
            gain = have(c, q) - before[q]
            assert gain == 0 or "end" in out and 0 < gain < 6000
            paid[q] += gain
        for pid, m in c.m.on.items():
            assert pid in m["crew"] and 1 <= len(m["crew"]) <= M.CREW
    assert {u: have(c, u) - had[u] for u in users} == paid and sum(paid.values()) > 0


KINDS = M.KINDS


def test_over_the_wire(server):  # noqa: F811
    app, _ = server()
    c = person(app, "asha")
    c.put("/api/play/self", json=body("Asha"))
    r = c.post("/api/play/start").json()
    assert r["mission"]["n"] == 0 and r["mission"]["name"]
    assert c.post("/api/play/mission", json=dict(key=r["key"], do="here")).status_code == 400
    assert c.post("/api/play/mission", json=dict(key="x" * 16, do="look")).status_code in (400, 409)
