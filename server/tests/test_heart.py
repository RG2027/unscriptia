"""Feelings, the boss, a call to a friend, and saying sorry."""
from unscriptia.mind import prompts
from unscriptia.world import feelings, heart, layout, state


def town(make, n=6, **more):
    e = make(**more)
    people = list(e.s["agents"].values())[:n]
    for a in people:
        a["needs"] = dict(food=80.0, rest=80.0, company=60.0, purpose=60.0)
        a["needs_t"], a["money"], a["heart"], a["traits"] = e.t, 6000, dict(v={}, keep=[]), ["curious"]
    return e, people


def at_hour(e, hour):
    e.t += ((hour - e.hour) % 24) * 60 * e.minute
    if e.day() % 7 == 0:
        e.t += 1440 * e.minute


def test_a_feeling_fades_and_has_a_reason(make):
    e, (a, *_) = town(make)
    e.touch(a, "anger", 60, "somebody took the seat")
    assert feelings.levels(a, e.t)[0] == ("anger", 60.0, "somebody took the seat")
    assert 29 < feelings.level(a["heart"], "anger", e.t + 6 * heart.HOUR) < 31 and not feelings.levels(a, e.t + 48 * heart.HOUR)
    e.mood_now(a)
    assert (a["mood"], a["why"]) == ("angry", "somebody took the seat") and state.public_agent(a)["why"]
    assert "heart" not in state.public_agent(a), "strangers see the mood, not the whole heart"


def test_the_same_thing_moves_people_differently(make):
    e, (a, b, *_) = town(make)
    a["traits"], b["traits"] = ["patient", "gentle"], ["blunt", "stubborn"]
    for p in (a, b):
        e.touch(p, "anger", 40, "a long queue")
    assert feelings.level(a["heart"], "anger", e.t) * 3 < feelings.level(b["heart"], "anger", e.t)


def shift(e, a, late):
    begins = heart.begins(a)
    at_hour(e, (begins + late / 60) % 24)
    k = next(k for k in layout.WORK if k.endswith("_office"))
    spot = layout.WORK[k][0]
    work = dict(do="act", kind="work", label="working", seconds=100, spot=spot, place=k)
    a["queue"] = []
    e.do_clock(a, dict(do="clock", spot=spot, place=k, label="working"), [work, dict(do="wage", shop=k)])
    return k


def test_who_comes_in_time_is_liked_and_who_is_late_is_told_off(make):
    e, (a, b, *_) = town(make)
    a["job"] = b["job"] = "clerk"
    shift(e, a, 5)
    assert a["boss"] == 63 and a["act"]["kind"] == "work" and a["shift"] == e.day()
    shift(e, b, 70)
    assert "70 minutes late" in b["act"]["label"] and b["queue"][0]["do"] == "told_off"
    before = b["boss"]
    q, *rest = b["queue"]
    e.do_told_off(b, dict(q, way="sorry"), rest)
    assert b["boss"] == before - 5 and b["act"]["kind"] == "work" and b["act"]["until"] - e.t > 130, "says sorry and stays longer"
    assert any("I said sorry and stayed longer" in m["text"] for m in b["memories"]) and feelings.level(b["heart"], "shame", e.t) > 20


def test_a_patience_that_ends(make):
    e, (a, b, *_) = town(make)
    a["job"] = b["job"] = "clerk"
    for p in (a, b):
        p["boss"], p["resident"] = 12, False
        shift(e, p, 100)
    a["job_t"], b["job_t"] = e.t - 40 * 1440 * e.minute, e.t - 40 * 1440 * e.minute
    b["owner"] = 1
    was = a["job"], b["job"]
    for p in (a, b):
        q, *rest = p["queue"]
        e.do_told_off(p, dict(q, way="argue"), rest)
    assert a["job"] != was[0] and b["job"] == was[1], "nobody takes the trade away from an agent that belongs to a person"
    assert any("walked out" in n["text"] for n in e.s["news"]) and any("without a day's wage" in m["text"] for m in b["memories"])
    assert a["act"]["kind"] != "work" and b["act"]["kind"] != "work"


def test_a_lonely_one_calls_a_friend(make):
    e, (a, b, *_) = town(make)
    at_hour(e, 19)
    a["needs"]["company"], a["needs_t"], b["act"]["kind"] = 5.0, e.t, "sit"
    a["opinions"][b["id"]] = dict(score=5, note="", met=3, t=e.t)
    e.touch(a, "loneliness", 60, "an empty evening")
    for _ in range(12):
        e.mem(a["id"]).pop("felt", None)
        if e.by_heart(a) and "on the phone" in a["act"]["label"]:
            break
    assert "on the phone" in a["act"]["label"]
    q, *rest = a["queue"]
    e.do_rang(a, q, rest)
    assert state.needs_at(a, e.t)["company"] > 35 and feelings.level(a["heart"], "loneliness", e.t) < 35
    assert any("called me, just like that" in m["text"] for m in b["memories"])


def test_a_hurt_stays_until_somebody_says_sorry(make):
    e, (a, b, *_) = town(make)
    e.let_down(a, b, "waited in vain", "did not come to the park")
    assert a["heart"]["keep"][0]["kind"] == "hurt" and b["heart"]["keep"][0]["kind"] == "regret"
    assert any("did not come to the park" in w for w in feelings.words(a, e.t))
    e.r.random = lambda: .1
    a["act"].update(kind="look", until=e.t + 99)
    b["act"].update(kind="look", x=a["act"]["x"] + 1, z=a["act"]["z"])
    e.do_sorry(b, dict(do="sorry", to=a["id"], words="I am sorry."), [])
    assert not a["heart"]["keep"] and not b["heart"]["keep"] and a["opinions"][b["id"]]["score"] == 2
    assert e.talks[a["id"]]["opener"] == "I am sorry."


def test_a_hurt_is_forgotten_after_days(make):
    e, (a, b, *_) = town(make)
    e.let_down(a, b, "waited in vain", "did not come")
    e.t += 7 * 1440 * e.minute
    e.touch(a, "joy", 10, "a good meal")
    assert not a["heart"]["keep"]


def test_a_model_is_told_in_a_few_words(make):
    e, (a, b, *_) = town(make)
    facts = lambda: prompts.decide_facts(e.s, a, e.t, "", [], "", None, "")["you"]
    assert "you_feel" not in facts()
    e.touch(a, "pride", 70, "won the match")
    e.let_down(a, b, "waited in vain", "did not come")
    f = facts()["you_feel"]
    assert f[0] == "pride (strong), won the match" and len(" ".join(f).split()) < 40


def test_old_worlds_get_a_heart():
    a = dict(born=0)
    state._slow(a)
    assert a["heart"] == dict(v={}, keep=[]) and a["boss"] == 60 and a["shift"] is None


def test_nobody_harms_themselves():
    """However sad somebody is: no rule, no label and no memory in this file speaks of it."""
    import re
    from pathlib import Path
    words = re.sub(r'""".*?"""', "", Path(heart.__file__).read_text(encoding="utf8"), flags=re.S)
    assert not re.search(r"suicid|kill|self.?harm|cut (my|them)sel|end it all|jump", words, re.I)


def test_a_town_lives_with_its_feelings(make):
    e = make(seed=3)
    e.r.seed(3)
    for _ in range(14400):
        e.tick(1.0)
    A = e.s["agents"].values()
    assert sum(a["shift"] is not None for a in A) > len(A) * .5, "most went to work"
    assert sum(bool(a["heart"]["v"]) for a in A) > len(A) * .5
    assert all(0 <= a["boss"] <= 100 and len(a["heart"]["keep"]) <= feelings.KEEPS for a in A)


def test_who_works_for_themselves_has_no_boss(make):
    from unscriptia.world import heart
    assert heart.OWN < set(layout.JOBS)
    e = make()
    a = next(o for o in e.s["agents"].values() if o["job"] in heart.OWN)
    a["shift"], before = None, a["boss"]
    e.mem(a["id"])["why_late"] = "I missed the bus"
    e.do_clock(a, dict(place=layout.JOBS[a["job"]][3], spot=a["act"]), [dict(do="act", kind="look", label="working", seconds=30, spot=a["act"])])
    assert a["shift"] == e.day() and a["boss"] == before and "told off" not in a["act"]["label"]
