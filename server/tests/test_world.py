"""The world's rules, replay, limits and bad model answers."""
import asyncio
import json

import pytest
from conftest import add_ai, add_user, live

from unscriptia.models.gateway import extract_json, today
from unscriptia.mind import routines
from unscriptia.world import kit, layout, referee, state


def coins(s):
    return sum(a["money"] for a in s["agents"].values()) + sum(x["till"] for x in s["shops"].values())


def replay(store):
    s = state.new_state()
    for ev in store.events():
        state.apply(s, ev)
    return s


def step(op, **k):
    return dict(dict(op=op, kind="", name="", person="", text="", amount=0, item="", color="", minutes=0, target=""), **k)


def attempts(engine, aid):
    return [e["data"] for e in engine.store.events() if e["type"] == "attempt" and e["agent"] == aid]


def test_every_place_can_be_reached():
    nav = layout.Nav()
    doors = [h["door"] for h in layout.HOMES] + [(s["x"], s["z"]) for v in (*layout.VISIT.values(), *layout.WORK.values()) for s in v]
    doors += [p["door"] for v in (layout.PLOTS, layout.NOOKS, layout.BRIDGES) for p in v]
    doors = [d for d in doors if not layout.area_at(d[0])["real"]]  # the real map has its own test
    for d in doors:
        home = min(layout.HOMES, key=lambda h: abs(h["x"] - layout.area_at(d[0])["x"]))
        path = nav.path(home["door"], d)
        assert tuple(path[-1]) == pytest.approx(tuple(d)) and layout.length(path) < 400, d
    assert layout.length(nav.path(layout.HOMES[0]["door"], (-480, 26))) < 700, "all areas are joined by footpaths too"


def test_free_town_runs_without_any_model(make):
    e = make()
    start = coins(e.s)
    asyncio.run(live(e, 6000))
    assert len(e.s["agents"]) == 5 + 14 and not [x for x in e.store.events() if x["type"] == "model_reply"]
    kinds = {x["type"] for x in e.store.events()}
    assert {"walk", "act", "say", "ate", "money"} <= kinds
    assert coins(e.s) == start, "coins must never appear or vanish"
    assert all(a["money"] >= 0 for a in e.s["agents"].values()) and all(x["till"] >= 0 and x["stock"] >= 0 for x in e.s["shops"].values())


def test_replay_gives_exactly_the_same_world(make):
    e = make()
    uid = add_user(e)
    for i in range(4):
        add_ai(e, uid, f"Tess Row {i}x", "A restless inventor who builds things.")
    start = coins(e.s)
    asyncio.run(live(e, 2400))
    assert any(x["type"] == "thing_added" for x in e.store.events()), "someone should have built something"
    assert replay(e.store) == e.s
    assert coins(e.s) == start + 0 * start


def test_restart_loses_nothing(make, tmp_path):
    e = make(folder=tmp_path)
    asyncio.run(live(e, 900))
    before, clock = json.loads(json.dumps(e.s)), e.t
    # No clean shutdown: the second engine opens the files as a crash left them.
    again = make(folder=tmp_path)
    assert again.s == before and clock - again.t <= 6
    asyncio.run(live(again, 120))
    assert again.s["seq"] > before["seq"] and replay(again.store) == again.s


def test_log_is_append_only(make):
    e = make()
    for sql in ("DELETE FROM events", "UPDATE events SET data='{}'", "UPDATE events SET t=0"):
        with pytest.raises(Exception, match="append-only"):
            e.store.run(sql)


def build_plan(kind="shop", **k):
    return dict(possible=True, reason="", name=f"build a {kind}", steps=[step("create", kind=kind, name="The Test", item="pie", amount=4, **k)])


def test_referee_builds_for_the_right_price(make):
    e = make()
    a = next(iter(e.s["agents"].values()))
    e.emit("money", None, {"from": "hall", "to": a["id"], "amount": 60, "why": "test"})
    start, before = coins(e.s), a["money"]
    e.follow(a, "open a pie shop", build_plan()["steps"], "open a pie shop", False, build_plan())
    asyncio.run(live(e, 600))
    made = [x for x in e.s["things"].values() if x["name"] == "The Test"]
    assert len(made) == 1 and made[0]["owner"] == a["id"] and made[0]["item"] == "pie"
    paid = sum(x["data"]["amount"] for x in e.store.events() if x["type"] == "money" and x["agent"] == a["id"] and "The Test" in x["data"]["why"])
    assert paid == kit.KIT["shop"][1] and coins(e.s) == start and before >= paid
    assert e.s["skills"] and a["skills"]


@pytest.mark.parametrize("plan,why", [
    (dict(possible=False, reason="No magic here.", name="", steps=[]), "No magic"),
    (build_plan("castle"), "knows how"),
    (dict(possible=True, reason="", name="x", steps=[step("create", kind="bench"), step("create", kind="tree")]), "One thing"),
    (build_plan("bridge"), "costs"),
])
def test_referee_refuses(make, plan, why):
    e = make()
    a = next(iter(e.s["agents"].values()))
    e.emit("money", None, {"from": a["id"], "to": "hall", "amount": a["money"] - 5, "why": "test"})
    e.follow(a, "x", plan["steps"], plan["name"], False, plan)
    assert why in attempts(e, a["id"])[-1]["reason"] if e.commit() is None else False
    assert not e.s["things"] and a["money"] == 5


def test_rules_of_single_steps(make):
    e = make()
    a, b = list(e.s["agents"].values())[:2]
    run = lambda x: referee.check(e.s, a, [x], (0, 0), e.new_id, lambda o: (0, 0, 0) if o["id"] != b["id"] else (40, 40, 0), e.minute)
    for bad_step, why in ((step("pay", person=b["name"], amount=3), "too far"), (step("pay", person="Nobody", amount=3), "not in the city"),
                          (step("pay", person=b["name"], amount=10 ** 6), "costs"), (step("change", target="hall", name="Mine"), "no such thing"),
                          (step("teach", person=list(e.s["agents"].values())[2]["name"], text="flying"), "do not know"), (step("move", target="moon"), "no such place")):
        with pytest.raises(referee.Refused, match=why):
            run(bad_step)


def test_cannot_change_what_belongs_to_another(make):
    e = make()
    a, b = list(e.s["agents"].values())[:2]
    e.follow(a, "bench", build_plan("bench")["steps"], "bench", False, build_plan("bench"))
    asyncio.run(live(e, 300))
    thing = next(iter(e.s["things"].values()))
    with pytest.raises(referee.Refused, match="belongs"):
        referee.check(e.s, b, [step("change", target=thing["id"], name="Stolen")], (0, 0), e.new_id, e.pos, e.minute)


@pytest.mark.parametrize("model", ["bad-json", "nasty", "auth", "rate", "slow", "half-bad"])
def test_bad_models_never_stop_an_agent(make, model):
    e = make()
    aid = add_ai(e, add_user(e), "Pip Marsh", "A quiet sweeper who counts pigeons.", model)
    asyncio.run(live(e, 900))
    log = list(e.store.events())
    replies = [x for x in log if x["type"] == "model_reply"]
    assert replies and [x for x in log if x["agent"] == aid and x["type"] in ("walk", "act")][-1]["t"] > 700, "the agent must keep living"
    said = " ".join(json.dumps(x["data"]) for x in log if x["type"] in state.PUBLIC_EVENTS)
    assert "<" not in said
    if model == "bad-json":
        assert len(replies) % 2 == 0, "each bad answer gets exactly one repair"
    if model == "half-bad":
        assert any(x["type"] == "mind" for x in log), "the repair should succeed"
    assert replay(e.store) == e.s


def test_fallback_uses_the_owners_second_model(make):
    e = make()
    aid = add_ai(e, add_user(e), "Pip Marsh", "A quiet sweeper who counts pigeons.", models=["auth", "demo"])
    asyncio.run(live(e, 300))
    calls = [x["data"] for x in e.store.events() if x["type"] == "model_reply" and x["agent"] == aid]
    assert calls[0]["model"] == "auth" and calls[0]["error"] == "auth" and any(c["model"] == "demo" and not c.get("error") for c in calls)
    assert sum(c["model"] == "auth" for c in calls) == 1, "a refused key rests"


@pytest.mark.parametrize("limits", [dict(max_calls=3), dict(max_tokens=9000), dict(max_calls=0)])
def test_limits_stop_calls_and_life_goes_on(make, limits):
    e = make(think_gap=5.0)
    uid = add_user(e, **limits)
    aid = add_ai(e, uid, "Pip Marsh", "A quiet sweeper who counts pigeons.")
    asyncio.run(live(e, 900))
    for _ in range(5):  # somebody on a long train ride thinks less often
        if e.s["agents"][aid]["ai"]:
            asyncio.run(live(e, 600))
    used = e.store.used(today(), "user:" + uid)
    assert used["calls"] <= limits.get("max_calls", 10 ** 9) and used["tokens"] <= limits.get("max_tokens", 10 ** 9)
    assert not e.s["agents"][aid]["ai"] and e.gateway.stopped(uid, aid)
    assert max(x["t"] for x in e.store.events() if x["agent"] == aid) > 700 or e.s["agents"][aid]["act"]["until"] > e.t


def test_dollar_limit_is_reserved_before_the_call(make, monkeypatch):
    from unscriptia.models import llm
    e = make(think_gap=5.0)

    async def fake(*a, **k):
        return "{}", 1000, 500
    monkeypatch.setattr(llm, "complete", fake)
    uid = add_user(e, max_usd=.05)
    add_ai(e, uid, "Pip Marsh", "A quiet sweeper who counts pigeons.", provider="custom", price_in=5.0, price_out=25.0, base_url="https://example.com/v1")
    asyncio.run(live(e, 900))
    used = e.store.used(today(), "user:" + uid)
    assert 0 < used["usd"] <= .05


def test_residents_and_agents_without_key_cost_nothing(make):
    e = make(think_gap=1.0)
    uid = add_user(e)
    e.add_agent("Pip Marsh", "A quiet sweeper.", 0, uid)
    asyncio.run(live(e, 600))
    assert e.store.used(today(), "world")["calls"] == 0


def test_private_words_stay_private(make):
    e = make(think_gap=20.0)
    aid = add_ai(e, add_user(e), "Pip Marsh", "A quiet sweeper who counts pigeons.")
    seen = []
    e.listeners.append(lambda batch: seen.extend(filter(None, map(state.public_event, batch))))
    secret = "the purple walrus hides nine silver keys under the old stove"
    e.tell(aid, secret)
    asyncio.run(live(e, 900))
    public = json.dumps(seen) + json.dumps(state.public_state(e.s, e.t))
    assert "purple walrus" not in public
    for word in ('"memories"', '"needs"', '"thought"', '"goal"', '"inbox"', '"opinions"', '"owner"', '"command"', "model_reply"):
        assert word not in public.replace('"owner": null', "").replace(f'"owner": "{aid}"', ""), word


def test_agent_removed_erases_private_text(make, tmp_path):
    e = make()
    aid = add_ai(e, add_user(e), "Pip Marsh", "A quiet sweeper who counts pigeons.")
    e.tell(aid, "remember the word xylograph")
    asyncio.run(live(e, 60))
    e.remove_agent(aid)
    assert "xylograph" not in json.dumps([x["data"] for x in e.store.events()]) and aid not in e.s["agents"]
    e.store.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    assert b"xylograph" not in e.store.path.read_bytes()


def test_twenty_agents_for_a_town_day(make):
    e = make()
    e.store.db.execute("PRAGMA synchronous=OFF")
    for u in range(10):
        uid = add_user(e, f"user{u}")
        for k in range(2):
            assert add_ai(e, uid, f"Wren{'abcdefghij'[u]} Vell{'ab'[k]}", ["A brave farmer who loves music.", "A shy poet who wants to open a school."][k])
    start = coins(e.s)
    asyncio.run(live(e, 4 * 3600, 2.0))
    assert coins(e.s) == start and replay(e.store) == e.s
    slept = {x["agent"] for x in e.store.events() if x["type"] == "act" and x["data"]["kind"] == "sleep"}
    assert len(slept) >= 15
    assert all(a["act"]["until"] > e.t - 60 for a in e.s["agents"].values()), "nobody may freeze"


@pytest.mark.parametrize("sentence,job", [("A proud fisherman with a story for every scar.", "fisher"), ("A cheerful flower seller.", "gardener"), ("A taxi driver who sings.", "taxi driver"),
                                          ("A bookseller who hates noise.", "bookseller"), ("She takes people to the island in a ferry.", "boatman"),
                                          ("A patient school teacher who collects old maps.", "teacher"), ("A tired doctor.", "doctor"), ("A nurse who tells jokes.", "nurse"), ("A college student who is always late.", "student"),
                                          ("A software engineer who misses the hills.", "programmer"), ("A restless night watchman who secretly writes film songs.", "watchman"), ("A traffic policeman.", "traffic police"),
                                          ("A shy poet.", "writer"), ("A singer with a big laugh.", "singer"), ("A tailor who talks to the cloth.", "tailor"), ("A retired train driver who secretly writes poems.", "porter")])
def test_the_sentence_decides_the_job(sentence, job):
    from unscriptia.world import characters
    assert characters.make("Asha Test", sentence)["job"] == job


def test_a_trade_that_is_part_of_somebody_is_not_given_up_lightly(make):
    e = make()
    uid = add_user(e)
    ids = [e.add_agent(n, s, 0, uid) for n, s in (("Meher Test", "A patient school teacher."), ("Kavi Test", "Loves the smell of rain."))]
    teacher, drifter = (e.s["agents"][i] for i in ids)
    was = drifter["job"]
    e.t += 5 * 1440 * e.minute
    for _ in range(8):
        e.unpaid(teacher)
        e.unpaid(drifter)
    assert teacher["job"] == "teacher" and drifter["job"] != was
    e.t += 14 * 1440 * e.minute
    for _ in range(20):
        e.unpaid(teacher)
    assert teacher["job"] != "teacher"


def test_a_wish_survives_a_busy_friend(make):
    """The first person was busy: the agent hears so, and tries again with the same wish."""
    e = make()
    aid = add_ai(e, add_user(e), "Lata Test", "A calm nurse.")
    seen, ask = [], e.gateway.ask

    async def spy(who, size, system, facts, schema, limit):
        if schema.__name__ == "Decision" and who == aid:
            seen.append(json.loads(json.dumps(facts, default=str)))
        return await ask(who, size, system, facts, schema, limit)
    e.gateway.ask = spy
    real, calls = e.approachable, []
    e.approachable = lambda o: real(o) if len(seen) > 1 else (len(seen) == 1 and calls.append(o["id"]))
    e.tell(aid, "make a friend please")
    asyncio.run(live(e, 60))
    assert len(seen) >= 2 and calls, "it was asked once more"
    assert "friend" in seen[1]["message_from_your_guide"] and "busy" in seen[1]["last_result"]
    assert all("busy" in p for p in seen[0]["people"]) and [x for x in e.store.events() if x["type"] == "owner_msg" and x["data"]["who"] == "agent"][1:] == []


def test_people_nearby_come_to_mind_first(make):
    from unscriptia.mind import prompts, routines
    e = make()
    a, near, far = list(e.s["agents"].values())[:3]
    a["act"], near["act"], far["act"] = dict(x=0, kind="look"), dict(x=20, kind="look"), dict(path=[[0, 0], [-480, 26]], kind="walk")
    picks = [routines.choose(e.r, e.s, a, dict(rest=80, food=80, company=0, purpose=50), 12, [near["id"], far["id"]], []) for _ in range(400)]
    talks = [d["target"] for d in picks if d["action"] == "talk"]
    assert talks.count(near["id"]) > 5 * max(1, talks.count(far["id"]))
    assert "Juhu" in prompts.person(a, far, e.s)["far_away"] and "far_away" not in prompts.person(a, near, e.s)


@pytest.mark.parametrize("sentence,want", [
    ("A grumpy tailor with a red hat.", dict(hat="bucket", hatColor="#c8432f")), ("A programmer with a huge scarf.", dict(extra="scarf")), ("A girl in a bright yellow raincoat and blue boots.", dict(top="coat", topColor="#e8ae3c", shoes="#2f6f9f")),
    ("A grandmother in a green saree with long white hair.", dict(top="saree", topColor="#5f8f56", hair="long", hairColor="#f3e8d2")), ("A cook without a hat.", dict(hat="none")),
    ("A proud man in an orange turban.", dict(hat="turban", hatColor="#e07b2c")), ("A shy tailor with an orange turban and a purple vest.", dict(hat="turban", hatColor="#e07b2c", top="vest", accent="#7a4f94")), ("A cook in blue overalls.", dict(top="overalls", bottomColor="#2f6f9f")),
    ("A drummer in a purple skirt.", dict(bottom="skirt", bottomColor="#7a4f94")), ("A boy with curly hair and green eyes.", dict(hair="curly", eyes="#5f8f56"))])
def test_the_sentence_dresses_the_person(sentence, want):
    from unscriptia.world import characters
    for salt in range(12):
        look = characters.make("Asha Test", sentence, salt)["look"]
        assert {k: look[k] for k in want} == want


def test_clothes_do_not_look_like_skin():
    from unscriptia.world import characters
    for salt in range(80):
        look = characters.make("Asha Test", "A witty student.", salt)["look"]
        assert characters.apart(look["topColor"], look["skin"]) > 60, look


def test_a_man_wears_no_skirt():
    from unscriptia.world import characters
    for salt in range(60):
        look = characters.make("Kabir Test", "A restless night watchman.", salt)["look"]
        assert look["bottom"] != "skirt" and look["top"] not in ("saree", "dress")


def test_the_city_sleeps_at_night_but_never_completely(make):
    e = make(start_hour=19)
    for i in range(12):
        e.add_agent(f"Asha Test{i}", "A witty baker.", i, "u_x")
    e.add_agent("Omar Night", "A calm watchman who loves midnight.", 1, "u_x")
    asyncio.run(live(e, 7.5 * 600))  # half past two at night
    asleep = [a for a in e.s["agents"].values() if a["act"]["kind"] == "sleep"]
    early = [a for a in e.s["agents"].values() if a["owl"] < 9]  # watchmen, fishermen and a few others live at night
    assert sum(a in asleep for a in early) >= .7 * len(early) and any(a["act"]["kind"] != "sleep" for a in e.s["agents"].values())
    asyncio.run(live(e, 8.5 * 600))  # eleven in the morning
    awake = [a for a in e.s["agents"].values() if a["act"]["kind"] != "sleep"]
    assert len(awake) >= .7 * len(e.s["agents"])


@pytest.mark.parametrize("hour", [2, 11])
@pytest.mark.parametrize("ai", [True, False])
def test_a_newcomer_is_welcomed_at_any_hour(make, hour, ai):
    e = make(start_hour=(hour - 3) % 24)
    asyncio.run(live(e, 3 * 600))
    if hour == 2:
        assert sum(a["act"]["kind"] == "sleep" for a in e.s["agents"].values()) >= 3
    met = 0
    for i in range(3):
        uid = add_user(e, f"visitor{i}")
        aid = add_ai(e, uid, f"Meera Test{i}", "A curious bird watcher.") if ai else e.add_agent(f"Meera Test{i}", "A curious bird watcher.", i, uid)
        asyncio.run(live(e, 240))
        a = e.s["agents"][aid]
        assert a["act"]["kind"] != "sleep"
        met += any(x["type"] == "say" and (x["agent"] == aid or x["data"].get("to") == aid) for x in e.store.events())
    assert met >= 2
    asyncio.run(live(e, 3600 * 3))
    assert not any("welcome" in e.mem(i) for i in e.s["agents"])


def test_questions_get_true_answers_and_gossip_travels(make):
    e = make(seed=5)
    ids = [e.add_agent(n, "A witty baker who wants to open a library.", i, "u_x") for i, n in enumerate(["Asha Rao", "Omar Lee", "Noor Khan"])]
    a, o, third = (e.s["agents"][i] for i in ids)
    say = lambda kind, **needs: {routines.answer(e.r, e.s, o, kind, third["id"], dict(food=80, rest=80) | needs, "is rude") for _ in range(60)}
    assert say("food") == set(routines.EATEN) and say("food", food=20) == set(routines.HUNGRY) and say("rest", rest=10) == set(routines.WEARY)
    assert all("open a library" in x and "{" not in x for x in say("dream"))
    assert any("do not know Noor" in x for x in say("third"))
    e.emit("opinion", o["id"], dict(about=third["id"], change=-5, note=""))
    assert any("Noor is rude" in x for x in say("third"))
    e.emit("opinion", a["id"], dict(about=third["id"], change=1, note=""))
    e.hearsay(a, o, third["id"])
    assert a["opinions"][third["id"]]["score"] == 1, "a stranger's word changes nothing"
    e.emit("bond", a["id"], {"with": o["id"], "name": o["name"], "kind": "friends", "was": ""})
    e.hearsay(a, o, third["id"])
    assert a["opinions"][third["id"]]["score"] == 0
    asyncio.run(live(e, 14400))
    said = [x["data"]["text"] for x in e.store.events() if x["type"] == "say"]
    assert said and not [x for x in said if "{" in x or "}" in x]
    assert replay(e.store) == e.s


@pytest.mark.parametrize("text,ok", [('{"a":1}', True), ('Sure: ```json\n{"a":1}\n```', True), ("<think>{no}</think>{\"a\":1}", True), ("no", False), ("[1]", False), ("{broken", False)])
def test_extract_json(text, ok):
    if ok:
        assert extract_json(text) == {"a": 1}
    else:
        with pytest.raises(ValueError):
            extract_json(text)


def two(e):
    a, b = list(e.s["agents"].values())[:2]
    e.emit("mood", a["id"], dict(mood="happy"))
    return a, b


def test_a_week_of_slow_life(make):
    """Friendships, promises, savings and diaries grow by themselves, and the city never runs dry."""
    e = make(seed=3)
    for i in range(7):
        e.add_agent(f"Asha Test{i}", ["A witty baker.", "A stubborn captain.", "A shy poet.", "A proud mechanic."][i % 4], i, "u_x")
    start, met = coins(e.s), set()
    for _ in range(7):
        asyncio.run(live(e, 14400))
    seen = list(e.store.events())
    # Measured over 24 such weeks: 4.4 on average, between 2 and 9 by luck alone.
    assert sum(x["type"] == "act" and x["data"]["kind"] == "faint" for x in seen) <= 10, "hunger is real, but a working city feeds almost everyone"
    kinds = {x["type"] for x in seen}
    assert {"bond", "date", "date_over", "project", "thing_added", "diary", "new_day"} <= kinds
    met |= {x["data"]["how"] for x in seen if x["type"] == "date_over"}
    assert "kept" in met and coins(e.s) == start and replay(e.store) == e.s
    assert sum(x["type"] == "job" for x in seen) < 30, "nobody changes trades all the time"
    assert all(a["diary"] and a["money"] >= 0 for a in e.s["agents"].values())
    for a in e.s["agents"].values():
        mine = [b["kind"] for b in state_bonds(e, a)]
        assert mine.count("close") <= 2 and mine.count("friends") + mine.count("close") <= 6


def state_bonds(e, a):
    from unscriptia.world import social
    return social.bonds_of(e.s, a["id"])


def test_a_broken_promise_hurts(make):
    e = make()
    a, b = two(e)
    e.promise(a, b, dict(place="promenade", at=e.t + 300, words="at sunset"))
    assert e.date_of(a["id"]) and e.date_of(b["id"])
    e.emit("act", b["id"], dict(kind="sleep", x=b["act"]["x"], z=b["act"]["z"], face=0, pose="stand", until=e.t + 9000, label="asleep", queue=[]))
    asyncio.run(live(e, 1500))
    assert not e.date_of(a["id"]) and a["opinions"][b["id"]]["score"] <= -2 and any("Nobody came" in m["text"] for m in a["memories"])


def test_friends_find_each_other(make):
    """Marine Drive is long: two people who both came must meet, even from its two ends. And who is on the way is waited for."""
    e = make()
    a, b = two(e)
    spots = sorted(layout.VISIT["promenade"], key=lambda p: p["x"])
    e.promise(a, b, dict(place="promenade", at=e.t + 5, words="now"))
    d = e.date_of(a["id"])
    for p, spot in ((a, spots[0]), (b, spots[-1])):
        e.act(p, "wait", "waiting", 3, [dict(do="meet", date=d["id"])], spot, place="promenade")
    asyncio.run(live(e, 60))
    assert [x["data"]["how"] for x in e.store.events() if x["type"] == "date_over"] == ["kept"]
    e.promise(a, b, dict(place="promenade", at=e.t + 5, words="now"))
    d = e.date_of(a["id"])
    e.act(a, "wait", "waiting", 3, [dict(do="meet", date=d["id"])], spots[0], place="promenade")
    e.act(b, "wait", "waiting for the train", 400, [dict(do="walk", x=spots[1]["x"], z=spots[1]["z"], label="", place="promenade", queue=[dict(do="meet", date=d["id"])])], spots[-1], place="platform")
    asyncio.run(live(e, 330))
    assert e.date_of(a["id"]), "gave up on somebody who was on the way"


def test_full_tills_pay_the_city(make):
    e = make()
    before = coins(e.s)
    rich = max((k for k in e.s["shops"] if k != "hall"), key=lambda k: e.s["shops"][k]["till"])
    who = next(iter(e.s["agents"]))
    e.emit("money", None, {"from": who, "to": rich, "amount": e.s["agents"][who]["money"], "why": "test"})
    e.s["shops"][rich]["till"] += 300
    e.s["day"] = -1
    e.new_day()
    assert e.s["shops"][rich]["till"] < 300 and coins(e.s) == before + 300


def test_bonds_follow_feelings(make):
    e = make()
    a, b = two(e)
    kind = lambda: next((x["kind"] for x in state_bonds(e, a)), "")
    e.feel(a, b, 5)
    assert not kind(), "it takes two"
    e.feel(b, a, 5)
    assert kind() == "friends"
    e.feel(a, b, 4), e.feel(b, a, 4)
    assert kind() == "close"
    e.feel(a, b, -9)
    assert not kind()
    e.feel(a, b, -5), e.feel(b, a, -10), e.feel(b, a, -4)
    assert kind() == "rivals"
    e.commit()
    assert replay(e.store) == e.s


def test_diary_of_the_free_holds_nothing_private(make):
    e = make()
    a, b = two(e)
    e.emit("memory", a["id"], dict(text="My guide told me to steal the clock.", weight=9, guide=True))
    e.emit("memory", a["id"], dict(text=f"{b['name']} and I agreed: a secret pact", weight=9, quiet=True))
    e.emit("memory", a["id"], dict(text="I built The Bench. It is really there.", weight=6))
    text = e.plain_diary(a, e.day())
    assert "guide" not in text and "secret" not in text and "The Bench" in text


def test_older_saved_worlds_still_open(make, tmp_path):
    e = make(folder=tmp_path)
    asyncio.run(live(e, 200))
    old = json.loads(json.dumps(e.s))
    for k in ("bonds", "dates", "day"):
        old.pop(k)
    for a in old["agents"].values():
        for k in ("diary", "project", "unpaid", "plan", "job_t"):
            a.pop(k)
    e.store.save_snapshot(old)
    again = make(folder=tmp_path)
    asyncio.run(live(again, 400))
    assert again.s["bonds"] is not None and all("diary" in a for a in again.s["agents"].values())


def test_a_new_city_has_already_lived_a_little(make, tmp_path):
    e = make(folder=tmp_path, warm_days=2)
    e.warm_up()
    seq = e.s["seq"]
    assert e.day() >= 2 and seq > 500 and replay(e.store) == e.s and not [x for x in e.store.events() if x["type"] == "model_reply"]
    again = make(folder=tmp_path, warm_days=2)
    again.warm_up()
    assert again.s["seq"] == seq, "only a new city is warmed up"


def test_full_places_never_break_anyone(make):
    e = make()
    for job in layout.JOBS:
        for a in e.s["agents"].values():
            e.emit("job", a["id"], dict(job=job, was=a["job"]))
        e.free_spot = lambda options, a: None
        for a in e.s["agents"].values():
            e.start(a, dict(action="work"))
            assert a["act"]["label"] == "changing plans"


def test_trades_and_shops_are_complete():
    from unscriptia.mind import routines
    from unscriptia.world import characters, social
    assert set(layout.JOBS) == set(characters.DREAMS) == set(social.WISHES) == set(social.WHY_JOB) and set(layout.JOBS) <= set(routines.TALK)
    for job in layout.JOBS:
        for place, label, shop in layout.workplaces(job, 0):
            assert layout.WORK[place] and label and shop in layout.SHOPS, (job, place)
    for k in (*layout.STROLL, *layout.REST, *layout.SEATS, *social.MEET_AT):
        assert layout.VISIT[k], k
    assert all(any(s["pose"] == "sit" for s in layout.VISIT[k]) for k in (*layout.REST, *layout.SEATS))
    assert all(k in layout.VISIT for k, (item, *_) in layout.SHOPS.items() if item)


def test_people_really_take_the_train(make):
    """The walk to the platform, the wait and the ride follow the same timetable that the browser draws."""
    e = make()
    a = next(iter(e.s["agents"].values()))
    e.start(a, dict(action="walk", target="juhu"))
    assert a["act"]["label"] == "going to buy a ticket to Juhu" and a["act"]["next"][:2] == ["buy a ticket to Juhu", "walking to Juhu Beach"]
    seen, t0 = [], e.t
    while e.t < t0 + 900 and not (a["act"].get("place") == "juhu" and a["act"]["kind"] != "walk"):
        if a["act"]["kind"] not in seen[-1:]:
            seen.append(a["act"]["kind"])
        if a["act"]["kind"] == "ride":
            r = a["act"]["ride"]
            line = layout.RAIL.by_id[r["line"]]
            start = line.off + r["k"] * layout.railway.PERIOD
            assert start + line.at["fort"]["arr"] <= a["act"]["t0"] <= start + line.at["fort"]["dep"], "the doors were closed"
            assert a["act"]["until"] >= start + line.at["juhu"]["arr"], "left before the train arrived"
        for o in e.s["agents"].values():  # nobody else may disturb the trip
            o["act"]["until"] = max(o["act"]["until"], 9e9) if o is not a else o["act"]["until"]
        e.tick(.25)
    assert seen == ["walk", "look", "walk", "wait", "ride", "walk"] and a["ticket"] is None and layout.area_at(e.pos(a)[0])["id"] == "juhu"


def test_a_talk_on_the_platform_only_means_the_next_train(make):
    e = make()
    a = next(iter(e.s["agents"].values()))
    e.start(a, dict(action="walk", target="gateway"))
    while a["act"]["kind"] != "wait":
        e.t = a["act"]["until"]
        e.advance(a)
    e.t += 170
    e.advance(a)
    assert a["act"]["kind"] in ("wait", "ride") and (a["act"]["kind"] == "ride" or a["queue"][0]["do"] == "ride")
    if a["act"]["kind"] == "wait":
        e.t = a["act"]["until"]
        e.advance(a)
    assert a["act"]["kind"] == "ride"
