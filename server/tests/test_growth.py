"""Looking back on the day, and slowly becoming somebody a little different."""
from test_heart import at_hour
from test_shades import beside, feels, ready

from unscriptia.world import feelings, growth, state


def news_of(e, a):
    return [m["text"] for m in a["memories"]]


def test_the_evening_brings_one_look_back_and_a_plan(make):
    e, (a, b, *_) = ready(make, 21)
    a["ai"] = b["ai"] = False
    e.touch(a, "anger", 60, "the queue at the clinic", b["id"])
    e.r.random = lambda: .3
    assert e.by_evening(a) and a["queue"][0]["do"] == "look_back" and "going over the day" in a["act"]["label"]
    e.do_look_back(a, a["queue"][0], [])
    n = a["inner"]
    assert n["day"] == e.day() and n["aim"]["kind"] == "sorry" and n["aim"]["who"] == b["id"] and n["lean"]["blunt"] > 0
    assert any("Tomorrow I want to make it good with" in x for x in news_of(e, a))
    count = len(a["memories"])
    e.look_back(a)
    assert len(a["memories"]) == count and not e.by_evening(a), "once a day"


def test_a_kept_plan_teaches_something_for_good(make):
    e, (a, *_) = ready(make, 21)
    a["inner"]["aim"] = dict(kind="voices", day=e.day() - 1, who=None, score=0, text="x")
    e.mem(a["id"])["called"] = e.day()
    e.r.random = lambda: .3
    e.look_back(a)
    assert [x["kind"] for x in a["inner"]["learnt"]] == ["voices"] and e.wise(a, "voices") and feels(e, a, "satisfaction") > 0
    a["inner"].update(day=None, aim=dict(kind="save", day=e.day() - 1, who=None, score=0, text="x"))
    e.mem(a["id"])["treat"] = e.day()
    e.look_back(a)
    assert not e.wise(a, "save") and a["inner"]["lean"]["restless"] > 0, "a plan that was not kept"


def test_nobody_changes_overnight_and_only_one_trait_at_a_time(make):
    e, (a, *_) = ready(make, 21)
    a["traits"], a["born"] = ["restless", "warm", "witty"], e.t - 30 * 24 * feelings.HOUR
    a["inner"]["lean"] = dict(patient=growth.TURN - .1)
    e.becomes(a)
    assert a["traits"] == ["restless", "warm", "witty"]
    a["inner"]["lean"] = dict(patient=growth.TURN + 1, wary=growth.TURN + .5)
    e.becomes(a)
    assert a["traits"] == ["patient", "warm", "witty"] and a["inner"]["was"]["was"] == "restless" and not a["inner"]["lean"]
    a["inner"]["lean"] = dict(wary=99)
    e.becomes(a)
    assert "wary" not in a["traits"], "the next change takes many days"


def test_a_small_dream_is_saved_for_bought_or_given_up(make):
    e, (a, *_) = ready(make, 14)
    a["inner"]["wish"] = dict(name="a warm shawl", cost=1100, saved=1100, day=e.day() - 6)
    e.r.random = lambda: .1
    assert e.by_wish(a)
    money, wealth = a["money"], sum(x["money"] for x in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values())
    shop = next(iter(e.s["shops"]))
    e.do_wish(a, dict(do="wish", shop=shop), [])
    assert a["money"] == money - 1100 and a["inner"]["wish"] is None and feels(e, a, "joy") > 20
    assert wealth == sum(x["money"] for x in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values()), "no rupee comes from nowhere"
    a["inner"]["wish"], a["money"] = dict(name="a guitar", cost=2400, saved=200, day=e.day() - 40), 500
    e.small_dream(a)
    assert a["inner"]["wish"] is None and feels(e, a, "sadness") > 10


def test_trust_breaks_quickly_and_heals_slowly(make):
    e, (a, b, *_) = ready(make)
    for p, q in ((a, b), (b, a)):
        p["opinions"][q["id"]] = dict(score=6, note="", met=9, t=e.t)
    e.let_down(a, b, "waited in vain", "did not come")
    e.let_down(a, b, "waited in vain", "did not come")
    assert e.trust(a, b["id"]) == 1 and e.trust(b, a["id"]) == growth.SURE
    e.r.random = lambda: .4
    assert e.invite(a, b) is None, "no plans with somebody who never comes"
    e.between(a, b, True)
    assert 1 < e.trust(a, b["id"]) < 2


def test_a_word_misheard_is_cleared_up(make):
    e, (a, b, *_) = ready(make)
    a["ai"] = b["ai"] = False
    a["traits"], b["traits"] = ["warm"], ["warm"]
    e.r.random = lambda: .001
    e.between(a, b, True)
    heard = a["inner"]["mix"]["heard"]
    assert a["opinions"][b["id"]]["score"] < 0 and feels(e, a, "sadness") > 5
    beside(e, b, a)
    assert growth.MIXED[heard] in e.words_for(b, a)
    e.between(a, b, True)
    assert a["inner"]["mix"] is None and a["opinions"][b["id"]]["score"] > 0


def test_who_fears_the_night_goes_home_until_they_dare(make):
    e, (a, *_) = ready(make, 23)
    e.touch(a, "fear", 30, "an empty street late at night")
    assert a["inner"]["fears"]["night"] == 14
    a["inner"]["fears"]["night"], a["homeless"] = 60, False
    a["act"]["place"] = None
    a["inner"]["learnt"] = [dict(kind="brave", text="x", t=0)]
    assert not e.by_fear(a) and a["inner"]["fears"]["night"] == 42, "faced, it gets smaller"
    assert e.by_fear(a), "but not twice in one night"
    assert not growth.fear_of("a dog that barked") and growth.fear_of("somebody stole my purse") == "thief"


def test_old_agents_get_it_too_and_the_page_can_show_it(make):
    e, (a, *_) = ready(make)
    a.pop("inner")
    state._slow(a)
    assert a["inner"] == feelings.inner() and growth.view(a, e.s)["learnt"] == []


def test_nothing_here_speaks_of_harm_to_oneself():
    text = open(growth.__file__, encoding="utf-8").read().lower().replace("no rule here leads to harm against oneself", "")
    assert not any(w in text for w in ("suicid", "self-harm", "kill", "harm against", "end their life", "want to die"))


def test_no_part_of_the_engine_hides_a_method_of_another():
    """The engine is made of many parts. Two methods of the same name in two of them, and one would silently stop working."""
    from unscriptia.world import engine
    parts = [c for c in engine.Engine.__mro__ if c is not object]
    seen = {}
    for c in parts:
        for name in vars(c):
            if not name.startswith("__"):
                assert name not in seen, f"{name} is in {seen[name]} and in {c.__name__}"
                seen[name] = c.__name__
