"""Illness, the doctor, soup from a friend, exercise, habits and short nights."""
from test_heart import at_hour, town

from unscriptia.world import body, feelings, habits, heart, layout, state


def ill(e, a, what="fever", days=2.0):
    e.emit("ill", a["id"], dict(ill=dict(what=what, since=e.t, until=e.t + days * body.DAY, seen=False)))


def test_habits_belong_to_a_person(make):
    e, people = town(make)
    for a in people:
        assert a["habits"] == habits.born_with(a) and 1 <= len(a["habits"]) <= 4 and set(a["habits"]) <= set(habits.HABITS)
        assert sum(h in habits.SPORT for h in a["habits"]) <= 1
    assert "run" in habits.born_with(dict(id="x1", sentence="A nurse who runs a marathon every winter."))
    assert "gym" in habits.born_with(dict(id="x2", sentence="A watchman, proud of his gym."))


def test_the_ill_walk_slowly_and_it_always_passes(make):
    e, (a, *_) = town(make)
    well = body.speed(a, e.t)
    ill(e, a)
    assert body.speed(a, e.t) < well * .75 and body.ill_words(a, e.t) == "a fever"
    e.mood_now(a)
    assert a["mood"] == "ill" and "fever" in a["why"]
    e.t += 3 * body.DAY
    assert body.speed(a, e.t) == well and body.ill_words(a, e.t) == ""
    e.ill_day(a)
    assert a["ill"] is None and any("well again" in m["text"] for m in a["memories"])


def test_a_day_of_fever_is_spent_in_bed_and_work_is_told(make):
    e, (a, *_) = town(make)
    at_hour(e, 9)
    a["job"], a["money"], a["boss"], a["shift"] = "clerk", 100, 60, None  # no money for a doctor
    a["needs_t"] = e.t
    ill(e, a)
    assert e.ill_day(a) and a["shift"] == e.day() and a["boss"] == 59
    assert any("get well soon" in m["text"] for m in a["memories"])
    left = a["ill"]["until"] - e.t
    e.do_lie(a, dict(label="in bed with a fever"), [])
    assert a["act"]["kind"] == "sleep" and "fever" in a["act"]["label"]
    e.do_rested(a, {}, [])
    assert a["ill"]["until"] - e.t < left * .8


def test_a_doctor_who_is_on_duty_treats_the_patient(make):
    e, (a, b, *_) = town(make)
    area = e.area(a)["id"]
    place = layout.CLINIC[area]
    spot = layout.VISIT[place][0]
    b["job"] = "doctor"
    e.act(b, "work", "seeing patients", 900, spot=spot, place=place)
    ill(e, a)
    left, had = a["ill"]["until"] - e.t, a["money"]
    e.do_examined(a, dict(spot=spot, place=place), [])
    assert a["money"] == had - body.FEE and a["ill"]["seen"] and a["ill"]["until"] - e.t < left * .6
    assert any(b["name"] in m["text"] for m in a["memories"]) and any("I treated" in m["text"] for m in b["memories"])
    assert a["opinions"][b["id"]]["score"] > 0 and feelings.level(b["heart"], "pride", e.t) > 5


def test_soup_from_a_friend(make):
    e, (a, b, *_) = town(make)
    ill(e, a)
    e.do_soup(b, dict(to=a["id"]), [])
    assert a["opinions"][b["id"]]["score"] >= 1 and any("hot soup" in n["text"] for n in e.s["news"])


def test_a_cold_is_passed_on_and_a_bad_back_is_not(make):
    e, (a, b, *_) = town(make)
    ill(e, a, "back")
    for _ in range(60):
        e.passes_on(a, b)
    assert "caught_from" not in e.mem(b["id"])
    ill(e, a, "cold")
    for _ in range(60):
        e.passes_on(b, a)
    assert e.mem(b["id"])["caught_from"] == "cold"


def test_exercise_makes_fit_and_short_nights_have_a_price(make):
    e, (a, *_) = town(make)
    fit, rest = a["fit"], state.needs_at(a, e.t)["rest"]
    e.do_habit(a, dict(habit="run"), [])
    assert a["fit"] == fit + 7 and state.needs_at(a, e.t)["rest"] < rest
    calm = body.stress(a, e.t)
    for night in range(2):
        at_hour(e, 6 + a["owl"])
        e.do_wake(a, dict(t0=e.t - 3 * heart.HOUR, night=True), [])
        e.t += 20 * heart.HOUR
    assert a["short"] == 2 and body.stress(a, e.t) > calm + 10
    a["job"], a["boss"], tries = "clerk", 60, 0
    while a["boss"] == 60 and tries < 200:
        e.slips(a)
        tries += 1
    assert a["boss"] == 55 and any("so tired" in m["text"] for m in a["memories"])


def test_a_night_with_a_short_break_is_one_night(make):
    e, (a, *_) = town(make)
    at_hour(e, 22 + a["owl"])
    start = e.t
    e.t += 4 * heart.HOUR
    e.do_wake(a, dict(t0=start, night=True), [])
    e.t += .5 * heart.HOUR
    again = e.t
    e.t += 3.6 * heart.HOUR
    e.do_wake(a, dict(t0=again, night=True), [])
    assert a["short"] == 0


def test_a_run_goes_round_and_ends(make):
    e, (a, *_) = town(make)
    a["habits"], a["shift"] = ["run"], e.day()
    place = e.near_ground(a, "run") or "cooperage"
    s = layout.VISIT[place][0]
    e.act(a, "look", "here", 1, spot=s, place=place)
    q, walked = dict(do="lap", place=place, habit="run", left=300.0), 0
    for _ in range(12):
        e.do_lap(a, q, [])
        act = a["act"]
        walked += layout.length(act["path"]) if act["kind"] == "walk" else 0
        q, e.t = a["queue"][0], act["until"]
        if q["left"] <= 5:
            break
    assert q["left"] <= 5 and walked > 200, (q, walked)
    fit = a["fit"]
    e.do_lap(a, q, [])
    assert a["fit"] == fit + 7


def test_a_week_of_bodies(make):
    e = make()
    seen = set()
    emit = e.emit
    e.emit = lambda t, *a, **k: (seen.add(t), emit(t, *a, **k))[1]
    for _ in range(int(6 * 14400)):
        e.tick(1.0)
    A = list(e.s["agents"].values())
    assert {"ill", "body"} <= seen and not e.s["gone"]
    assert all(8 <= a["fit"] <= 100 and 0 <= body.stress(a, e.t) <= 100 and 0 <= a["short"] <= 6 for a in A)
    assert sum(bool(body.ill_words(a, e.t)) for a in A) < len(A) * .35, "it is a city, not a hospital"
