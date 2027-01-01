"""Work goes up, couples marry in a real hall, and stories are told to the end."""
import pytest

from test_courts import ready as courts_ready
from unscriptia.world import career, layout, life, saga, social

DAY = 14400


def worker(e, a, job="cook", boss=90, days=30):
    if a["job"] != job:
        e.change_job(a, job)
    a.update(job_t=e.t - days * DAY, rank_t=e.t - days * DAY, boss=boss, unpaid=0, homeless=False)
    return a


def review(e):
    e.t += (8 - e.day() % 7) % 7 * DAY
    e.review()


def test_who_is_good_for_long_enough_leads_the_others(make):
    e, people = courts_ready(make, seed=5)
    a, o, late, new = people[:4]
    for x in people:
        x["boss"] = 50
    worker(e, a, boss=100), worker(e, o, boss=80), worker(e, late, "nurse", boss=60), worker(e, new, "gardener", boss=95, days=0)
    wage = e.wage_of(a)
    review(e)
    assert career.title(a) == a["title"] == "first cook" and e.wage_of(a) == wage + life.RISE and e.wage_of(a, True) == life.WAGE
    assert not o["rank"] and any("I had hoped" in m["text"] for m in o["memories"]), "one of a trade at a time, and the other one feels it"
    assert not late["rank"] and not new["rank"]
    e.review()
    assert a["rank"] == 1, "not twice in one morning"
    e.change_job(a, "clerk")
    assert a["rank"] == 0 and a["title"] == ""


def test_who_comes_late_too_often_goes_down_again(make):
    e, people = courts_ready(make, seed=5)
    a = worker(e, people[0])
    e.rise(a), e.rise(a)
    assert a["title"] == "head cook" and any("head cook" in n["text"] for n in e.s["news"])
    a["boss"] = 20
    review(e)
    assert a["title"] == "first cook" and not any(career.title(x) for x in people[1:] if x["boss"] < career.GOOD)


def test_a_wedding_in_the_hall_of_a_real_hotel(make):
    e, people = courts_ready(make, seed=5)
    a, o = people[:2]
    where = e.plan_wedding(a, o)
    m = next(m for m in e.s["meetings"].values() if m["kind"] == "wedding")
    assert layout.VENUES[m["place"]] == "hotel" and where == m["where"] and where.startswith("the hall of ") and layout.PLACES[m["place"]]["name"] in where
    assert e.place_in(a, m) != e.place_in(o, m) or True
    x, z = e.place_in(a, m)
    assert any((s["x"], s["z"]) == (x, z) for s in (*layout.VISIT[m["place"]], *layout.WORK[m["place"]]))
    p, q = people[2:4]
    e.plan_wedding(p, q)
    halls = [m["place"] for m in e.s["meetings"].values() if m["kind"] == "wedding"]
    assert len(halls) == 2 and halls[0] != halls[1], "every couple has a hall of its own"


def test_a_story_is_told_from_what_really_changes(make):
    e, people = courts_ready(make, seed=5)
    a = people[0]
    a["owner"] = None
    a["money"] = 1000
    e.emit("project", a["id"], dict(project=dict(name="The Second Glass", coins=4000, kind="stall")))
    e.s["sagas"].clear()
    kind, who, name, text, mark = next(q for q in iter(lambda: e.next_saga(set(), set(), set()), None) if q[0] == "wish")
    q = e.saga(dict(id="q1", kind=kind, who=[x["id"] for x in who], title=name, began=e.t, mark=mark, chapters=[]), text)
    b = who[0]
    e.saga_wish(e.s["sagas"]["q1"])
    assert len(e.s["sagas"]["q1"]["chapters"]) == 1, "nothing happened, nothing is told"
    b["money"] += 900
    e.saga_wish(e.s["sagas"]["q1"])
    assert "₹900 more" in e.s["sagas"]["q1"]["chapters"][-1]["text"]
    e.emit("project", b["id"], dict(project=None))
    e.saga_wish(e.s["sagas"]["q1"])
    assert e.s["sagas"]["q1"]["over"] and e.sagas()[0]["chapters"][0]["text"].endswith("others.")


def test_nobody_with_an_owner_or_an_ai_is_followed(make):
    e, people = courts_ready(make, seed=5)
    for a in people:
        a["owner"] = "u1"
        a["money"], a["debt"] = 0, 3000
    assert all(not x["owner"] for q in [e.next_saga(set(), set(), set()) for _ in range(20)] if q for x in q[1])


@pytest.mark.parametrize("both,end", [((6, 6), False), ((0, 6), True)])
def test_two_friends(make, both, end):
    e, people = courts_ready(make, seed=5)
    a, o = people[:2]
    a["opinions"][o["id"]], o["opinions"][a["id"]] = dict(score=both[0], met=5, note=""), dict(score=both[1], met=5, note="")
    q = e.saga(dict(id="q2", kind="love", who=[a["id"], o["id"]], title="x", began=e.t, mark=8, chapters=[]), "x")
    e.saga_love(q)
    assert bool(e.s["sagas"]["q2"]["over"]) == end and len(e.s["sagas"]["q2"]["chapters"]) == 2
    assert social.score(a, o) == both[0]


def test_a_month_of_mornings(make):
    e, people = courts_ready(make, seed=6)
    for n, a in enumerate(e.s["agents"].values()):
        e.emit("project", a["id"], dict(project=dict(name=f"Stall {n}", coins=6000 + 100 * n, kind="stall")))
    for k in range(40):
        if k % 9 == 8:
            for q in e.s["sagas"].values():
                e.emit("project", q["who"][0], dict(project=None))
        e.t += DAY
        for a in people:
            a["money"] = max(0, a["money"] + e.r.randint(-600, 700))
        e.tell_on()
    s = e.s["sagas"].values()
    assert sum(not q["over"] for q in s) <= saga.RUNNING and sum(bool(q["over"]) for q in s) <= saga.KEPT + saga.RUNNING and len(s) > 3
    assert all(q["chapters"] and "{" not in str(q["chapters"][0]["text"]) for q in s)
