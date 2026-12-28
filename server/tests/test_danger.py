"""Danger on the road: people look out, and an accident hurts but never kills."""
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
    assert not any(w in text for w in ("blood", "suicid", "corpse", "self.die"))


@pytest.mark.parametrize("health", [100, 50, 41, 30, 9])
def test_an_accident_never_brings_anybody_near_the_end(make, health):
    e, (a, *_) = ready(make)
    a["safe"] = 0
    a["health"] = health
    for _ in range(12):
        crash(e, a, "hurt")
        assert a["id"] in e.s["agents"] and a["health"] >= min(health, danger.FLOOR)


def test_an_agent_with_an_owner_only_gets_the_fright(make):
    e, (a, *_) = ready(make)
    a["owner"], before = "somebody", (a["health"], a["money"])
    crash(e, a, "hurt")
    assert (a["health"], a["money"]) == before and a["act"]["kind"] == "look" and a["inner"]["fears"]["road"] > 0


def test_who_is_hurt_goes_to_hospital_and_comes_home_with_a_plaster(make):
    e, (a, *_) = ready(make)
    a["money"], a["ill"] = 60, None
    crash(e, a, "hurt")
    assert a["act"]["kind"] == "faint" and any(x["kind"] == "crash" for x in e.stories("lead"))
    e.do_crash_help(a, dict(what="a rickshaw"), [])
    assert a["act"]["by"] == "ambulance" and a["act"]["place"] == layout.CLINIC[e.area(a)["id"]]
    e.do_patched(a, dict(what="a rickshaw"), [])
    assert a["ill"]["what"] == "arm" and a["money"] == 52 and any("woke up in hospital" in m["text"] for m in a["memories"])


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
    a["car"], a["money"] = dict(fares=0, since=e.t, name="a small car"), 50
    crash(e, a, "bruise", "wheel")
    assert a["money"] == 50 - danger.TICKET - danger.REPAIR


def test_who_is_very_weak_wants_to_live_and_sees_a_doctor(make):
    e, (a, *_) = ready(make)
    at_hour(e, 10)
    a["health"], a["money"], a["homeless"], a["ill"] = 38, 40, False, None
    e.travel_time = lambda *_: 60
    assert e.by_mortal_fear(a) and not e.by_mortal_fear(a)
    e.do_looked_at(a, {}, [])
    assert a["health"] == 46 and a["money"] == 37
