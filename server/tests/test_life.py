"""A whole life: tasks, health and death, courses, family, property, business, events."""
import asyncio
import json
import re

import pytest
from conftest import add_ai, add_user, live
from test_safety import on_loop, person as client, town  # noqa: F401
from test_world import coins, replay

from unscriptia.world import feasts, kit, layout, life, rules, state, tasks


def person(e, name="Tara Test", sentence="A calm tailor from Dadar.", owner=None, area="dadar2", money=None):
    aid = e.add_agent(name, sentence, 1, owner, area=area if area in layout.AREA else None)
    a = e.s["agents"][aid]
    if money is not None:
        give(e, a, money)
    return a


def give(e, a, money):
    """Coins for a test come out of the hall, so that the sum stays the same."""
    n = money - a["money"]
    e.emit("money", None, {"from": "hall" if n > 0 else a["id"], "to": a["id"] if n > 0 else "hall", "amount": abs(n), "why": "a test"})


def run(e, seconds):
    asyncio.run(live(e, seconds))


def kinds(e, aid, type_):
    return [x["data"] for x in e.store.events() if x["agent"] == aid and x["type"] == type_]


# --- tasks ---
@pytest.mark.parametrize("words,want", [
    ("Go to Juhu Beach.", [("go", "juhu")]), ("please take the train to Andheri", [("go", "andheri_station")]), ("Go home", [("go", "home")]), ("visit the gateway of india", [("go", "gateway")]),
    ("Earn 50 coins", [("earn", 5000)]), ("Earn ₹1,500", [("earn", 1500)]), ("Save up 12000 rupees then buy a flat in Virar", [("save", 12000), ("home", "virar")]), ("Can you learn cooking?", [("learn", "cooking")]), ("do a computer course", [("learn", "computers")]),
    ("Become a doctor.", [("job", "doctor")]), ("Open a tea stall called Morning Glass", [("build", "stall")]), ("open a bakery", [("build", "shop")]), ("Plant a tree", [("build", "tree")]), ("get married and have a child", [("marry", ""), ("child", "")]),
    ("Buy two mangoes", [("buy", "mango")]), ("buy a piece of land", [("land", "")]), ("Hold a party with entry 300 rupees", [("host", "")]), ("go to a party", [("attend", "party")]), ("play cricket", [("attend", "cricket")]),
    ("make two friends", [("friend", 2)]), ("start a big business", [("build", "stall"), ("learn", "business"), ("expand", 3)]), ("Pay back your debts", [("debt", "")]), ("work three shifts", [("work", 3)]),
    ("stop", "stop"), ("never mind", "stop"), ("How are you?", None), ("What do you think of the sea?", None), ("Fly to the moon", None), ("Marry the sea", None), ("I like your hat", None), ("", None)])
def test_plain_words_become_steps(make, words, want):
    e = make()
    a = person(e)
    got = tasks.read(e.s, a, words, e.pos(a)[:2])
    if isinstance(got, list):
        got = [(k["kind"], k["amount"] if isinstance(w[1], int) else k["target"]) for k, w in zip(got, want or [(0, "")] * len(got))] + [(k["kind"],) for k in got[len(want or got):]]
    assert got == want


def test_people_are_found_by_name(make):
    e = make()
    a = person(e)
    other = next(o for o in e.s["agents"].values() if o["resident"])
    first = other["name"].split()[0]
    assert tasks.read(e.s, a, f"Talk to {other['name']}", (0, 0))[0]["target"] == other["id"]
    steps = tasks.read(e.s, a, f"meet {first} and give {first} 300 rupees", (0, 0))
    assert [k["kind"] for k in steps] == ["meet", "give"] and steps[1]["amount"] == 300 and all(k["target"] in e.s["agents"] for k in steps)
    assert tasks.read(e.s, a, "become friends with Zzyzx", (0, 0)) is None, "nobody of that name lives here"


@pytest.mark.parametrize("words,days,check", [
    ("Go to Juhu Beach", 1, lambda e, a: any(x.get("place") == "juhu" and x["kind"] != "walk" for x in kinds(e, a["id"], "act"))),
    ("Earn 3000 rupees", 1, lambda e, a: sum(x["amount"] for x in kinds(e, a["id"], "money") if x["to"] == a["id"] and x["why"] == "wages") >= 3000),
    ("Open a tea stall called Two Steps, then buy a book", 2.5, lambda e, a: any(x["name"] == "Two Steps" and x["item"] == "chai" and x["owner"] == a["id"] for x in e.s["things"].values()) and "book" in str(kinds(e, a["id"], "item"))),
    ("Learn cooking", 2.5, lambda e, a: "cooking" in a["certs"]),
    ("Make a friend", 4, lambda e, a: any(b["kind"] in ("friends", "close") for b in kinds(e, a["id"], "bond")))])
def test_a_given_task_is_finished_without_any_model(make, words, days, check):
    e = make()
    a = person(e, owner=add_user(e), area=None)
    run(e, 5)
    start = coins(e.s)
    e.tell(a["id"], words)
    for _ in range(int(days * 8)):
        run(e, 1800)
        if a["tasks"] and a["tasks"][0]["state"] != "open":
            break
    assert a["tasks"][0]["state"] == "done", a["tasks"][0]
    assert check(e, a), "it must have happened in the world, not only in what they say"
    assert [m["text"] for m in a["inbox"] if m["who"] == "agent"][-1].startswith("Done: ")
    assert not [x for x in e.store.events() if x["type"] == "model_reply"] and coins(e.s) == start


def test_a_task_can_be_stopped_and_waits_behind_a_newer_one(make):
    e = make()
    a = person(e, owner=add_user(e))
    run(e, 3)
    e.tell(a["id"], "Buy a flat")
    run(e, 5)
    e.tell(a["id"], "Eat something")
    run(e, 20)
    assert [k["state"] for k in a["tasks"]] == ["open", "open"] and state.step_of(a)[1]["kind"] == "eat", "the newest first"
    run(e, 1500)
    assert [k["state"] for k in a["tasks"]] == ["open", "done"] and state.step_of(a)[1]["kind"] == "home", "then back to the older one"
    e.tell(a["id"], "Stop")
    run(e, 400)
    assert [k["state"] for k in a["tasks"]] == ["dropped", "done"] and state.step_of(a) == (None, None)


def test_the_owner_hears_why_something_is_impossible(make):
    e = make()
    uid = add_user(e)
    a = person(e, "Rohan Test", "A 15 year old boy who loves trains.", owner=uid)
    run(e, 3)
    e.tell(a["id"], "Get married")
    run(e, 400)
    assert a["tasks"][0]["state"] == "failed" and "grown-ups" in a["inbox"][-1]["text"]
    e.tell(a["id"], "Fly to the moon")
    run(e, 400)
    assert len(a["tasks"]) == 1 and "did not understand" in a["inbox"][-1]["text"]


def test_an_ai_works_at_a_task_without_more_model_calls(make, tmp_path):
    """One answer to the owner, then code goes after it: a task costs no more than a free life. Counted over ten lives, because a single one or a few have many or few talks and meals by chance."""
    calls = {False: 0, True: 0}
    for seed in range(1, 11):
        for given in calls:
            e = make(seed, folder=tmp_path / f"{given}{seed}")
            aid = add_ai(e, add_user(e), "Lata Test", "A calm tailor.")
            run(e, 3)
            if given:
                e.tell(aid, "Earn 4000 rupees, then learn cooking")
            run(e, 7200)
            calls[given] += sum(x["why"] != "talk" for x in kinds(e, aid, "model_reply"))  # talks depend on who comes by
            if given:
                assert e.s["agents"][aid]["tasks"][0]["steps"][0]["kind"] == "earn" and e.s["agents"][aid]["tasks"][0]["at"] >= 1
    assert calls[True] <= calls[False] + 1, calls


# --- health and death ---
def hungry(e, a):
    """Nobody can feed this person: every way to food is closed."""
    real = e.decide

    def decide(b):
        if b["id"] != a["id"]:
            return real(b)
        e.stand(b, 30, "sitting still")
    e.decide = decide


def test_who_does_not_look_after_themselves_dies_and_the_owner_can_read_why(make):
    e = make()
    uid = add_user(e)
    aid = add_ai(e, uid, "Vani Test", "A calm tailor.")
    a = e.s["agents"][aid]
    e.emit("life", None, dict(agents={aid: dict(certs=[], money=a["money"], safe=0.0)}))
    start, before = coins(e.s), len(e.s["agents"])
    hungry(e, a)
    for _ in range(40):
        run(e, 3600)
        if aid not in e.s["agents"]:
            break
    assert aid not in e.s["agents"] and len(e.s["agents"]) == before - 1
    g = e.s["gone"][aid]
    assert g["owner"] == uid and "hunger" in g["why"] and len(g["faints"]) >= 3 and g["faints"][-1]["left"] <= 0 and g["past"]
    warned = [m["text"] for m in kinds(e, aid, "owner_msg") if m["who"] == "agent"]
    assert any("not well" in w for w in warned), "the owner was warned before"
    assert coins(e.s) == start, "what is left goes to the city"
    assert not e.store.one("SELECT 1 FROM minds WHERE agent=?", aid), "the place of the owner is free again"
    assert replay(e.store) == e.s
    assert not re.search(r"\bVani\b", json.dumps(state.public_state(e.s, e.t)["agents"])) and "gone" not in state.public_state(e.s, e.t)


def test_nobody_dies_in_the_days_of_grace(make):
    e = make()
    a = person(e, owner=add_user(e))
    for _ in range(9):
        assert not e.hurt(a, 40, "A test.")
    assert a["health"] == 10 and a["safe"] == pytest.approx(e.t + life.GRACE_NEW * 14400, abs=1)
    e.t = a["safe"] + 1
    assert e.hurt(a, 40, "A test.") and a["id"] not in e.s["agents"]


def test_food_and_a_home_heal(make):
    e = make()
    a = person(e)
    e.hurt(a, 50, "A test.")
    e.health_at_night(a)
    assert a["health"] == 50 + life.NIGHT
    e.emit("room", a["id"], dict(homeless=True))
    e.health_at_night(a)
    assert a["health"] == 50 + life.NIGHT - life.ROUGH


def test_an_older_world_keeps_everybody_when_the_rules_of_life_begin(make, tmp_path):
    """The live city has people from before these rules: all stay, nobody is poorer or ill, and nobody can die at once."""
    e = make(folder=tmp_path)
    run(e, 3000)
    e.snapshot()
    old = json.loads(json.dumps(e.s))
    for k in ("life", "festival", "land", "gone"):
        old.pop(k)
    for a in old["agents"].values():
        for k in ("health", "safe", "hurts", "certs", "study", "flat", "family", "tasks"):
            a.pop(k)
        a["money"] = min(a["money"], 1200)
    old["meetings"] = {"m1": dict(id="m1", text="tea", at=e.t + 500, place="maidan", x=1, z=2, by=None)}
    e.store.save_snapshot(old)
    again = make(folder=tmp_path)
    assert set(again.s["agents"]) == set(old["agents"]) and again.s["life"] == pytest.approx(again.t, abs=1)
    for a in again.s["agents"].values():
        assert a["health"] == 100 and a["money"] >= 4000 and a["safe"] >= again.t + life.GRACE_OLD * 14400 - 1 and (life.FOR_JOB[a["job"]] in a["certs"])
    run(again, 1200)
    assert make(folder=tmp_path).s["life"] == again.s["life"], "only once"


# --- courses ---
def test_a_course_is_paid_lesson_by_lesson_and_raises_the_wage(make):
    e = make()
    a = person(e, sentence="A quiet person who likes rain.", money=6000)
    e.emit("job", a["id"], dict(job="tailor", was=a["job"]))
    a["certs"].clear()
    assert e.wage_of(a) == life.WAGE
    hall = e.s["shops"]["hall"]["till"]
    name, _, lessons, fee, _ = life.COURSES["tailoring"]
    for n in range(lessons):
        e.do_enrol(a, dict(course="tailoring", spot=layout.VISIT["dadar2_school" if "dadar2_school" in layout.VISIT else "maidan"][0], place="dadar2_school" if "dadar2_school" in layout.PLACES else "maidan"), [])
        assert a["money"] == 6000 - fee * (n + 1)
        e.do_lesson(a, dict(course="tailoring"), [])
    assert a["certs"] == ["tailoring"] and a["study"] is None and e.wage_of(a) == life.SKILLED and e.wage_of(a, True) == life.WAGE
    assert e.s["shops"]["hall"]["till"] == hall + fee * lessons


def test_some_trades_need_their_course(make):
    e = make()
    a = person(e, sentence="A quiet person who likes rain.")
    e.emit("job", a["id"], dict(job="sweeper", was=a["job"]))
    a["certs"].clear()
    e.start_job(a, "doctor", {})
    assert a["job"] == "sweeper" and "Medicine" in e.mem(a["id"])["last"]
    for course, x in life.COURSES.items():
        assert life.course_named(x[0]) == course and all(j in layout.JOBS for j in x[4]) and x[2] * x[3] <= 8000
    assert set(life.FOR_JOB) == set(layout.JOBS), "every trade can be learned"


# --- family ---
def close(e, a, o):
    for p, q in ((a, o), (o, a)):
        e.emit("opinion", p["id"], dict(about=q["id"], change=9, note="a test"))
    e.check_bond(a, o)


@pytest.mark.parametrize("sentence,ok", [("A calm tailor.", True), ("A 34 year old nurse.", True), ("A 15 year old student.", False), ("A schoolgirl who paints.", False), ("A teenager with a guitar.", False), ("A boy who sells tea.", False), ("a kid from Dadar", False), ("aged 17, loves cricket", False)])
def test_only_grown_ups_marry(make, sentence, ok):
    e = make()
    a, o = person(e, "Asha Test", sentence, money=6000), person(e, "Omar Test", money=6000)
    close(e, a, o)
    assert (e.may_marry(a, o) == "") is ok and (e.may_marry(o, a) == "") is ok


def test_a_family_from_the_question_to_grown_children(make):
    e = make()
    a, o = person(e, "Asha Test", money=8000), person(e, "Omar Test", "A patient cook.", money=8000)
    assert "well enough" in e.may_marry(a, o)
    close(e, a, o)
    start, people = coins(e.s), len(e.s["agents"])
    e.emit("offer", a["id"], dict(id="o1", to=o["id"], text="will you marry me?", kind="marry"))
    e.answer(o, e.s["offers"]["o1"], True)
    assert e.partner(a) is o and e.partner(o) is a and a["home"] == o["home"]
    m = next(m for m in e.s["meetings"].values() if m["kind"] == "wedding")
    assert set(m["couple"]) == {a["id"], o["id"]} and m["at"] > e.t
    assert e.no_child(a, o) == "It is too soon."
    e.t += 3 * 14400
    e.child(a, o)
    kid = a["family"]["kids"][0]
    assert o["family"]["kids"] == [kid] and len(e.s["agents"]) == people, "a child is no agent and thinks nothing"
    e.t = kid["born"] + 18 * 14400 + 1
    lead = min((a, o), key=lambda p: p["id"])
    chance, e.r.random = e.r.random, lambda: .99  # no other child on the same evening
    e.family_night(lead)
    e.r.random = chance
    assert not a["family"]["kids"] and not o["family"]["kids"] and len(e.s["agents"]) == people + 1
    grown = next(x for x in e.s["agents"].values() if x["name"].startswith(kid["name"]))
    assert life.adult(grown) and grown["owner"] is None and not grown["ai"]
    e.commit()
    assert coins(e.s) == start + life.START, "somebody new brings as much as everybody"
    e.die(a, "A test.")
    assert o["family"]["partner"] is None and o["money"] > 0 and replay_ok(e)


def replay_ok(e):
    e.commit()
    return replay(e.store) == e.s


def test_a_question_about_marriage_costs_the_other_owner_nothing(make):
    e = make()
    aid = add_ai(e, add_user(e), "Lata Test", "A calm tailor.")
    o = person(e, "Omar Test", money=8000)
    run(e, 400)
    a, n = e.s["agents"][aid], len(kinds(e, aid, "model_reply"))
    close(e, a, o)
    e.mem(aid)["next"] = e.t + 5000
    e.emit("offer", o["id"], dict(id="o1", to=aid, text="will you marry me?", kind="marry"))
    run(e, 600)
    decided = [x for x in kinds(e, aid, "model_reply")[n:] if x["why"] == "decide"]
    assert not decided and e.s["offers"]["o1"]["state"] == "open", "it waits for the next regular thought"


# --- home, land and business ---
def test_a_flat_ends_the_rent_and_is_sold_when_debts_grow(make):
    e = make()
    a = person(e, money=0)
    area = layout.HOMES[a["home"]]["area"]
    e.start_home(a, "")
    assert not a["flat"] and "costs" in e.mem(a["id"])["last"]
    give(e, a, life.flat_price(area) + 2000)
    start = coins(e.s)
    e.do_deed(a, dict(home=a["home"], price=life.flat_price(area), full=life.flat_price(area)), [])
    assert a["flat"] and a["money"] == 2000
    e.t += 7200
    e.rent(a)
    assert a["money"] == 2000 - rules.UPKEEP, "only the upkeep"
    e.emit("debt", a["id"], dict(amount=3000, why="a test"))
    give(e, a, 0)
    e.rent(a)
    assert a["flat"] is None and not a["homeless"] and coins(e.s) == start
    prices = {k: life.flat_price(k) for k in layout.AREA}
    assert prices["churchgate"] == max(prices.values()) and min(prices.values()) >= 7500 and prices["virar"] < prices["bandra2"]


def test_nobody_builds_on_land_of_others(make):
    from unscriptia.world import referee
    e = make()
    a, o = person(e, "Asha Test", money=10000), person(e, "Omar Test", money=10000)
    area = e.area(a)["id"]
    i = next(i for i, p in enumerate(layout.PLOTS) if p["area"] == area)
    e.do_plot(a, dict(plot=i, price=life.land_price(area)), [])
    assert e.s["land"][str(i)]["owner"] == a["id"]
    assert referee.free_site(e.s, "plot", e.pos(o), me=o["id"])[0] != i and referee.free_site(e.s, "plot", e.pos(a), me=a["id"])[0] == i
    steps = [dict(tasks.STEP, kind="shop")]
    assert referee.needs(steps, False, referee.own_land(e.s, a["id"]))[0] == kit.KIT["shop"][1] - kit.KIT["shop"][1] // 2 and referee.needs(steps, False)[0] == kit.KIT["shop"][1]
    e.die(a, "A test.")
    assert not e.s["land"]


def test_a_bigger_business_gives_work_to_others(make):
    e = make()
    a, o = person(e, "Asha Test", money=20000), person(e, "Omar Test", money=1000)
    spot = next(p for p in layout.PLOTS if p["area"] == e.area(a)["id"])
    thing = dict(id="x1", kind="stall", name="Asha's", owner=a["id"], maker=a["name"], text="", color="#fff", site="plot", spot=layout.PLOTS.index(spot), x=spot["x"], z=spot["z"], face=0, door=spot["door"], area=spot["area"], item="chai", price=300, stock=6, members=[a["id"]], t=0)
    e.emit("thing_added", a["id"], dict(thing=thing))
    x, start = e.s["things"]["x1"], coins(e.s)
    e.do_bigger(a, dict(thing="x1", cost=4000), [])
    assert x["level"] == 2 and a["money"] == 16000
    e.start_expand(a, "")
    assert "business course" in e.mem(a["id"])["last"]
    assert e.hiring(o) is x and e.hiring(a) is None
    e.do_hired(o, dict(thing="x1"), [])
    e.commit()
    ride = sum(q["data"]["amount"] for q in e.store.events() if q["type"] == "money" and q["agent"] == o["id"] and "scooter" in q["data"]["why"])  # who has little money may leave on the back seat of one
    assert o["money"] == 1300 - ride and ride <= 15 and a["money"] == 15700 and x["stock"] == 11
    e.customers()
    assert a["money"] > 15700 and x["stock"] < 11 and coins(e.s) == start, "ordinary people buy, and the city's till pays for them"


# --- events ---
def test_the_calendar_brings_festivals_on_their_real_day(make):
    e = make()
    assert {k: feasts.FIXED[k] for k in ((12, 31), (1, 1), (1, 26), (8, 15), (12, 25))} == {(12, 31): "newyear", (1, 1): "newyear", (1, 26): "republic", (8, 15): "independence", (12, 25): "christmas"}
    assert set(feasts.ROUND) | set(feasts.FIXED.values()) == set(feasts.NAMES)
    e.real_day = lambda: (12, 31)
    run(e, 20)
    e.calendar()
    assert e.s["festival"]["id"] == "newyear"
    party = next(m for m in e.s["meetings"].values() if m["kind"] == "party")
    assert party["name"] == "New Year party" and party["price"] == 500 and (party["x"], party["z"]) in [(g["x"], g["z"]) for v in layout.GROUNDS.values() for g in v]
    e.real_day = lambda: (3, 3)
    e.t = e.s["festival"]["until"] + 1
    e.calendar()
    assert e.s["festival"] is None or e.s["festival"]["id"] != "newyear"


def test_a_party_is_for_those_who_can_pay(make):
    e = make()
    host, rich, poor = person(e, "Asha Test", money=6000), person(e, "Omar Test", money=4000), person(e, "Pia Test", money=300)
    mid = e.announce(layout.GROUNDS["churchgate"][0], "party", "Asha's party", "Dance", e.t - 1, 240, 800, host["id"])
    m, start = e.s["meetings"][mid], coins(e.s)
    for a in (rich, poor):
        e.do_guest(a, dict(event=mid), [])
    assert m["guests"] == [rich["id"]] and rich["money"] == 3200 and host["money"] == 6800 and poor["money"] == 300 and "entry" in e.mem(poor["id"])["last"]
    e.do_guest(rich, dict(event=mid), [])
    assert rich["money"] == 3200, "the entry is paid once"
    assert not e.could_join(poor, m) and coins(e.s) == start
    e.t = m["until"] + 1
    e.events_over()
    assert mid not in e.s["meetings"]


def test_a_tournament_pays_its_winners(make):
    e = make()
    team = [person(e, f"{n} Test", money=3000) for n in ("Asha", "Omar", "Pia", "Raj")]
    mid = e.announce(layout.GROUNDS["churchgate"][0], "tournament", "A cup", "Cricket", e.t - 1, 200, 400)
    start = coins(e.s)
    for a in team:
        e.do_guest(a, dict(event=mid), [])
    assert [a["money"] for a in team] == [2600] * 4
    e.t += 201 * e.minute
    e.events_over()
    won = [a for a in team if a["money"] > 2600]
    assert len(won) == 2 and coins(e.s) == start and "won A cup" in e.s["news"][-1]["text"]


def test_people_go_to_events_by_themselves(make):
    e = make(seed=3)
    run(e, int(14400 * 3.2))
    seen = [x for x in e.store.events() if x["type"] == "guest"]
    held = {x["data"]["kind"] for x in e.store.events() if x["type"] == "meeting"}
    assert len(seen) >= 3 and {"cricket", "party"} <= held and not [x for x in e.store.events() if x["type"] == "model_reply"]
    assert all(x["data"]["until"] > x["data"]["at"] for x in e.store.events() if x["type"] == "meeting") and replay(e.store) == e.s


# --- what owners and strangers see ---
def test_the_owner_sees_tasks_health_and_why_somebody_died(town):
    app, c = town()
    me, other = client(app, "asha"), client(app, "omar")
    aid = me.post("/api/agents", json=dict(name="Vani Test", sentence="A calm tailor.", salt=1, dream="to rest", backstory="Came by train.", connections=[], area="")).json()["id"]
    e = app.state.engine
    assert me.post(f"/api/agents/{aid}/tell", json=dict(text="Earn 4000 rupees, then learn cooking")).status_code == 200

    def later():
        for _ in range(60):
            e.tick(1.0)
        a = e.s["agents"][aid]
        e.emit("health", aid, dict(value=30, why="A test."))
        e.commit()
        return a["safe"]
    on_loop(app, later)
    mine, seen = me.get(f"/api/agents/{aid}").json(), other.get(f"/api/agents/{aid}").json()
    task = mine["private"]["tasks"][0]
    assert task["state"] == "open" and task["steps"] == ["earn ₹4,000", "finish the course Cooking"] and task["got"].endswith("of ₹4,000")
    assert mine["private"]["health"] == 30 and mine["private"]["hurts"][0]["why"] == "A test." and mine["life"]["partner"] is None
    assert "private" not in seen and "learn cooking" not in json.dumps(seen) and "health" not in json.dumps(seen["life"]) and seen["life"]["certs"] == ["Tailoring"]
    card = me.get("/api/mine").json()
    assert card["agents"][0]["health"] == 30 and card["agents"][0]["task"] == "earn ₹4,000" and card["gone"] == []
    log = me.get(f"/api/agents/{aid}/log").json()["log"]
    assert any(x["type"] == "task" and x["data"]["state"] == "open" for x in log) and any(x["type"] == "health" for x in log)
    on_loop(app, lambda: (e.die(e.s["agents"][aid], "A test."), e.commit()))
    left = me.get("/api/mine").json()
    assert left["agents"] == [] and left["gone"][0]["why"] == "A test." and left["gone"][0]["name"] == "Vani Test"
    assert other.get("/api/mine").json()["gone"] == [] and "Vani" not in c.get("/api/me").text and me.get("/api/me").json()["user"]["agents"] == []
    assert other.delete(f"/api/gone/{aid}").status_code == 404
    assert me.delete(f"/api/gone/{aid}").status_code == 200 and me.get("/api/mine").json()["gone"] == []
    private = [x for x in on_loop(app, lambda: e.store.all("SELECT data FROM events WHERE agent=? AND private=1", aid))]
    assert private and all("erased" in x["data"] for x in private), "the private words are gone for good"
    again = me.post("/api/agents", json=dict(name="Vani Test", sentence="A calm tailor.", salt=1, dream="to rest", backstory="Came by train.", connections=[], area=""))
    assert again.status_code == 200, "the place and the name are free again"


def test_events_reach_everybody_who_opens_the_page(town):
    app, c = town()
    e = app.state.engine

    def set_up():
        e.real_day = lambda: (12, 25)
        for _ in range(30):
            e.tick(1.0)
        e.commit()
    on_loop(app, set_up)
    with c.websocket_connect("/ws") as ws:
        hello = ws.receive_json()["hello"]
    assert hello["festival"]["id"] == "christmas" and any(m["kind"] == "festival" for m in hello["meetings"].values())
    m = next(iter(hello["meetings"].values()))
    assert {"id", "name", "kind", "at", "until", "price", "place", "x", "z", "guests"} <= set(m) and "gone" not in hello and all("tasks" not in a and "health" not in a for a in hello["agents"].values())


def test_every_ground_can_be_reached_on_foot(make):
    """Events stand on real open grounds. Whoever goes there finds the way, and nobody is sent through another suburb."""
    n = 0
    for area, grounds in layout.GROUNDS.items():
        home = layout.VISIT[f"{area}_station"][0]
        for g in grounds:
            n += 1
            assert g["r"] >= 13 and layout.between((home["x"], home["z"]), (g["x"], g["z"]))[0] is layout.between((home["x"], home["z"]), (g["x"], g["z"]))[1], g  # a ground between two stations belongs to both
            path, _ = layout.path_between((home["x"], home["z"]), (g["x"], g["z"]), 0, 1.3)
            assert path[-1][0] == pytest.approx(g["x"], abs=.1) and path[-1][1] == pytest.approx(g["z"], abs=.1)
            assert layout.length(path) < 6000 and g["area"] == area and layout.PLACES[feasts.place_of(g)]["area"] == area
    assert n >= 110 and sum(bool(v) for v in layout.GROUNDS.values()) >= 65
