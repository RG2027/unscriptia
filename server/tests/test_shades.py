"""The 27 feelings: every one has a cause in the city, fades, and makes people do something."""
import pytest
from test_heart import at_hour, town

from unscriptia.world import feelings, heart, layout, shades, state

FINE = ["admiration", "amusement", "awe", "awkwardness", "boredom", "calm", "confusion", "craving", "curiosity", "disgust", "empathy", "envy", "excitement", "nostalgia", "relief", "satisfaction", "surprise"]


def feels(e, a, f):
    return feelings.level(a["heart"], f, e.t)


def ready(make, hour=18):
    e, people = town(make)
    at_hour(e, hour)
    for p in people:
        p["needs_t"], p["money"] = e.t, 6000
        p["needs"] = dict(food=80.0, rest=80.0, company=60.0, purpose=60.0)
    return e, people


def beside(e, a, b):
    a["act"].update(kind="look", until=e.t + 99)
    b["act"].update(kind="look", x=a["act"]["x"] + 1, z=a["act"]["z"], until=e.t + 99)
    b["queue"] = []


def test_there_are_27_and_each_has_a_mood_and_a_life_of_its_own():
    assert len(feelings.FADES) == 27 == len(heart.MOOD) and set(feelings.FADES) == set(heart.MOOD) and set(FINE) < set(feelings.FADES)
    assert not {"desire", "lust"} & set(feelings.FADES)
    acts = {f for f in FINE if hasattr(shades.Shades, "out_of_" + f)}
    assert set(FINE) - acts == {"calm", "disgust"}, "these two change what people leave: worry, and a bad kitchen"


def test_nothing_here_speaks_of_harm_to_oneself():
    text = open(shades.__file__, encoding="utf-8").read().lower() + open(heart.__file__, encoding="utf-8").read().lower().replace("leads to harm against themselves", "")
    assert not any(w in text for w in ("suicid", "self-harm", "kill", "hurt themselves", "harm against", "end their life"))


def test_somebody_else_s_luck_is_admired_or_envied(make):
    e, (a, b, c, *_) = ready(make)
    b["opinions"][a["id"]], c["opinions"][a["id"]] = dict(score=5, note="", met=6, t=e.t), dict(score=-4, note="", met=6, t=e.t)
    b["traits"] = ["gentle"]
    e.r.random = lambda: .3
    e.mood(a, "proud", "owns a flat now", 70)
    assert feels(e, b, "admiration") > 20 and feels(e, c, "envy") > 20 and not feels(e, a, "envy")
    assert "owns a flat now" in b["heart"]["v"]["admiration"][2]


def test_envy_makes_the_day_longer(make):
    e, (a, b, *_) = ready(make, 11)
    e.shade(a, "envy", 60, "the flat", b["id"])
    assert e.out_of_envy(a, b, "the flat")
    assert any("back to work a little longer" in m["text"] for m in a["memories"])


def test_a_hard_time_brings_a_friend(make):
    e, (a, b, *_) = ready(make)
    b["opinions"][a["id"]] = dict(score=5, note="", met=6, t=e.t)
    e.r.random = lambda: .3
    e.mood(a, "sad", "lost the work", 70)
    assert feels(e, b, "empathy") > 20
    a["money"] = 200
    beside(e, b, a)
    before = feels(e, a, "sadness")
    e.do_comfort(b, dict(do="comfort", to=a["id"], words="I am here."), [])
    assert feels(e, a, "sadness") < before * .7 and a["money"] == 700 and b["money"] == 5500 and a["opinions"][b["id"]]["score"] >= 2
    assert e.talks[b["id"]]["opener"] == "I am here."


def test_calm_and_relief_take_the_weight_off(make):
    e, (a, *_) = ready(make)
    e.touch(a, "worry", 60, "the rent")
    e.shade(a, "calm", 30, "the sound of the sea")
    first = feels(e, a, "worry")
    e.shade(a, "relief", 30, "the wages came just in time")
    assert first < 50 and feels(e, a, "worry") < first * .6


def test_a_bad_kitchen_is_left_out_until_it_is_forgotten(make):
    e, (a, *_) = ready(make)
    e.r.random = lambda: 0.0
    e.ate_at(a, "andheri_food", "the food stall", False)
    assert feels(e, a, "disgust") > 20 and e.off_food(a, ["andheri_food", "andheri_chai"]) == ["andheri_chai"]
    assert e.off_food(a, ["andheri_food"]) == ["andheri_food"], "nobody goes hungry over it"
    e.t += 9 * 1440 * e.minute
    assert e.off_food(a, ["andheri_food", "andheri_chai"]) == ["andheri_food", "andheri_chai"]


def test_a_craving_ends_at_the_stall(make):
    e, (a, *_) = ready(make)
    e.touch(a, "craving", 40, "something hot")
    e.ate_at(a, "andheri_food", "the food stall", False)
    assert not feels(e, a, "craving") and feels(e, a, "satisfaction") > 15


def test_the_same_day_after_day_is_boring_and_two_failures_confuse(make):
    e, (a, *_) = ready(make)
    for _ in range(3):
        e.daily(a, dict(action="walk"))
    assert feels(e, a, "boredom") > 20
    assert e.out_of_boredom(a, None, "") and "new" in a["act"]["label"] + str(a["queue"])
    e.went_wrong(a)
    assert not feels(e, a, "confusion")
    e.went_wrong(a)
    assert feels(e, a, "confusion") > 20


def test_big_places_and_the_sea(make):
    e, (a, *_) = ready(make)
    e.r.random = lambda: .35
    e.takes_in(a, "gateway")
    assert feels(e, a, "awe") > 25 and e.out_of_awe(a, None, shades.GRAND["gateway"]) and "only looking" in a["act"]["label"]


def test_the_same_fine_feeling_does_not_come_again_at_once(make):
    e, (a, *_) = ready(make)
    assert e.shade(a, "surprise", 30, "a gift") and not e.shade(a, "surprise", 30, "a gift")
    e.t += shades.GAP + 1
    assert e.shade(a, "surprise", 30, "a gift")


@pytest.mark.parametrize("feeling", [f for f in FINE if f not in ("calm", "disgust")])
def test_every_deed_can_be_done(make, feeling):
    """With a friend beside them, in the evening, each of these feelings leads to a deed, and the deed takes most of the feeling with it."""
    e, (a, b, *_) = ready(make, 17.5)
    beside(e, a, b)
    a["act"]["place"] = None
    if feeling != "curiosity":
        a["opinions"][b["id"]] = dict(score=4, note="", met=9, t=e.t)
    e.r.random = lambda: .3
    e.shade(a, feeling, 60, "it", b["id"])
    before = feels(e, a, feeling)
    seq = e.seq if hasattr(e, "seq") else 0
    assert e.by_shade(a, {feeling: (before, "it")}), feeling
    assert feels(e, a, feeling) < before * .5
    for _ in range(400):  # and it comes to an end, without an error
        e.tick(1.0)
    assert seq >= 0 and state.public_agent(e.s["agents"][a["id"]])["mood"]


def test_a_life_that_feels_costs_the_server_little(make):
    e, _ = town(make, 48)
    seen = []
    emit = e.emit
    e.emit = lambda t, a=None, d=None, *x: (seen.append((t, d)), emit(t, a, d, *x))[1]
    for _ in range(14400):
        e.tick(1.0)
    hearts = [d for t, d in seen if t == "heart"]
    assert len({d["feel"] for d in hearts}) >= 12 and len(hearts) < .2 * len(seen)
    assert all(len(a["heart"]["v"]) <= 27 for a in e.s["agents"].values()) and layout.PLACES
