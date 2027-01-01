"""Danger on the road: people look out, an accident hurts, and driving much too fast can cost the life of somebody who belongs to the city, never of a user's agent."""
import pytest
from test_heart import at_hour
from test_shades import ready

from unscriptia.mind import routines
from unscriptia.world import danger, habits, layout, press


def crash(e, a, end, how="ride", fast=True):
    e.r.choices = lambda *_, **__: [end]
    e.do_crash(a, dict(how=how, fast=fast, then=[dict(do="decide")]), [])


def test_the_words_are_there_and_nothing_is_shown():
    assert "arm" in habits.ILLS and "crash" in press.WEIGHT and len(press.SAID["crash"]) == 3 and "road" in routines.TALK
    text = open(danger.__file__, encoding="utf-8").read().split('"""', 2)[2].lower()
    assert not any(w in text for w in ("blood", "suicid", "corpse", "wound"))


@pytest.mark.parametrize("health", [100, 50, 41, 30, 9])
def test_who_lives_through_an_accident_keeps_enough_health(make, health, monkeypatch):
    monkeypatch.setattr(danger, "LAST", 0)
    e, (a, *_) = ready(make)
    a["safe"] = 0
    a["health"] = health
    for _ in range(12):
        crash(e, a, "hurt")
        assert a["id"] in e.s["agents"] and a["health"] >= min(health, danger.FLOOR)


@pytest.fixture
def worst(make, monkeypatch):
    """A town where every bad accident at far too high a speed is the last one."""
    monkeypatch.setattr(danger, "LAST", 1)
    monkeypatch.setattr(danger, "FEW", 0)
    e, people = ready(make)
    for p in people:
        p["safe"], p["owner"], p["ai"] = 0, None, None
    return e, people


def test_driving_much_too_fast_can_end_a_life_and_people_come_with_candles(worst):
    e, (a, b, *_) = worst
    aid, where = a["id"], e.area(a)
    b["opinions"][aid] = dict(score=8, met=1, notes=[])
    e.emit("bond", aid, {"with": b["id"], "name": b["name"], "kind": "friends", "was": ""})
    crash(e, a, "hurt")
    assert a["act"]["kind"] == "faint" and a["health"] >= danger.FLOOR and a["queue"][0]["last"]
    e.do_crash_help(a, a["queue"][0], [])
    assert a["act"]["by"] == "ambulance" and [q["do"] for q in a["queue"]] == ["act", "farewell"]
    e.do_farewell(a, a["queue"][1], [])
    assert aid not in e.s["agents"] and e.s["gone"][aid]["why"].startswith(danger.ROAD) and where["name"] in e.s["gone"][aid]["why"]
    assert b["inner"]["fears"]["road"] >= 45 and any("never again ask a driver to hurry" in m["text"] for m in b["memories"])
    lead = [x for x in e.stories("lead") if "did not live" in x["head"]]
    assert len(lead) == 1 and "not worth a life" in lead[0]["fact"]
    at_hour(e, 18)
    e.travel_time = lambda *_: 60
    assert e.by_candle(b) and not e.by_candle(b) and "candle" in b["act"]["label"]
    e.do_candle(b, dict(who="Asha"), [])
    assert any("candle for Asha" in m["text"] for m in b["memories"])


@pytest.mark.parametrize("change", [dict(owner="somebody"), dict(ai="cloud"), dict(safe=1e9)])
def test_a_users_agent_and_a_newcomer_never_die_on_the_road(worst, change):
    e, (a, *_) = worst
    a.update(change)
    before = a["health"]
    for how in ("ride", "wheel", "crossing"):
        assert not e.ends_a_life(a, how, True)
        crash(e, a, "hurt", how)
    assert a["id"] in e.s["agents"] and not any(q.get("last") for q in a["queue"])
    assert a["health"] == before or "safe" in change


def test_it_takes_far_too_high_a_speed_and_happens_seldom(worst, monkeypatch):
    e, (a, b, *_) = worst
    assert e.ends_a_life(a, "ride", True) and e.ends_a_life(a, "wheel", True)
    assert not any(e.ends_a_life(a, how, False) for how in danger.HOW) and not e.ends_a_life(a, "crossing", True)
    a["family"] = dict(partner=None, kids=[dict(name="Mini")])
    assert not e.ends_a_life(a, "ride", True), "no child is left alone"
    monkeypatch.setattr(danger, "FEW", 999)
    assert not e.ends_a_life(b, "ride", True), "a small city loses nobody"
    monkeypatch.setattr(danger, "FEW", 0)
    a["family"] = None
    e.do_farewell(a, dict(how="wheel", where=e.area(a)["id"]), [])
    assert not e.ends_a_life(b, "ride", True), "not twice in a month"


def test_an_agent_with_an_owner_only_gets_the_fright(make):
    e, (a, *_) = ready(make)
    a["owner"], before = "somebody", (a["health"], a["money"])
    crash(e, a, "hurt")
    assert (a["health"], a["money"]) == before and a["act"]["kind"] == "look" and a["inner"]["fears"]["road"] > 0


def test_who_is_hurt_goes_to_hospital_and_comes_home_with_a_plaster(make):
    e, (a, *_) = ready(make)
    a["money"], a["ill"] = 6000, None
    crash(e, a, "hurt")
    assert a["act"]["kind"] == "faint" and any(x["kind"] == "crash" for x in e.stories("lead"))
    e.do_crash_help(a, dict(what="a rickshaw"), [])
    assert a["act"]["by"] == "ambulance" and a["act"]["place"] == layout.CLINIC[e.area(a)["id"]]
    e.do_patched(a, dict(what="a rickshaw"), [])
    assert a["ill"]["what"] == "arm" and a["money"] == 5200 and any("woke up in hospital" in m["text"] for m in a["memories"])


def test_fear_and_a_calm_nature_make_people_careful(make):
    e, (a, *_) = ready(make)
    a["traits"], a["owner"], a["ai"] = ["restless", "blunt"], None, None
    wild = e.care(a)
    a["inner"]["fears"]["road"] = 60
    afraid = e.care(a)
    a["traits"] = ["wary", "patient"]
    assert wild < afraid < e.care(a)


def test_driving_fast_is_far_more_dangerous(make):
    e, (a, *_) = ready(make)
    slow, fast = (sum(e.risk(a, "wheel", f) for _ in range(20000)) for f in (False, True))
    assert fast > 8 * max(1, slow)


def test_a_fast_driver_pays_the_fine_and_the_dent(make):
    e, (a, *_) = ready(make)
    a["car"], a["money"] = dict(fares=0, since=e.t, name="a small car"), 5000
    crash(e, a, "bruise", "wheel")
    assert a["money"] == 5000 - danger.TICKET - danger.REPAIR


def test_who_is_very_weak_wants_to_live_and_sees_a_doctor(make):
    e, (a, *_) = ready(make)
    at_hour(e, 10)
    a["health"], a["money"], a["homeless"], a["ill"] = 38, 4000, False, None
    e.travel_time = lambda *_: 60
    assert e.by_mortal_fear(a) and not e.by_mortal_fear(a)
    e.do_looked_at(a, {}, [])
    e.commit()
    assert a["health"] == 46 and 300 in [x["data"]["amount"] for x in e.store.events() if x["type"] == "money" and x["data"]["from"] == a["id"]] and a["money"] <= 3700
