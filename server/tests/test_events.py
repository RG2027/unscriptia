"""The list of events: what is on at every hour, and sending somebody there."""
import asyncio
import math
import time

import pytest
from conftest import add_ai, add_user, live
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import Config
from unscriptia.world import feasts, films, layout, matches, state, tasks

GROUND = layout.GROUNDS["churchgate"][0]


def run(e, seconds, dt=1.0, until=None):
    for _ in range(int(seconds / dt)):
        e.tick(dt)
        if until and until():
            return True


def mine(e, name="Vani Test", money=4000, owner="u1"):
    aid = e.add_agent(name, "A calm tailor in a green kurta.", 1, owner, area="churchgate")
    a = e.s["agents"][aid]
    a["money"] = money
    a["needs"].update(food=95.0, rest=95.0)
    return a


def event(e, kind="cricket", name="Test match", at=5, minutes=300, price=0, ground=GROUND, by=None):
    """at: minutes of the town from now."""
    return e.s["meetings"][e.announce(ground, kind, name, "Come and see", e.t + at * e.minute, minutes, price, by)]


def coins(s):
    return sum(a["money"] for a in s["agents"].values()) + sum(x["till"] for x in s["shops"].values())


# --- what is on ---
def test_something_is_on_or_near_at_every_hour_in_many_parts_of_the_city(make):
    e = make(seed=5)
    run(e, 24 * 600)
    quiet, areas, kinds, checks = 0, set(), set(), 0
    for _ in range(3 * 48):
        run(e, 300)
        checks += 1
        known = [m for m in e.s["meetings"].values() if m["until"] > e.t]
        quiet += not any(m["at"] < e.t + 5 * 60 * e.minute for m in known)
        areas |= {layout.PLACES[m["place"]]["area"] for m in known}
        kinds |= {m["kind"] for m in known}
    assert quiet <= checks * .03, "hardly ever more than fifty real minutes without anything"
    assert len(areas) >= 12 and {"cricket", "games", "music", "exercise", "stories"} <= kinds and len(kinds) >= 7


def test_what_is_on_the_list_really_happens(make):
    e, seen = make(seed=7), {}
    run(e, 24 * 600)
    for _ in range(3 * 2880):
        e.tick(5.0)
        for m in e.s["meetings"].values():
            seen[m["id"]] = m
    small = [m for m in seen.values() if m["kind"] in feasts.LEADS and m["until"] < e.t]
    gone = sum("is called off" in x["data"]["text"] for x in e.store.events(0) if x["type"] == "news")
    assert len(small) > 12 and all(m["guests"] for m in small if m["by"] and m["until"] < e.t and m["at"] + 41 * e.minute < m["until"] and e.t - m["until"] > 0) or gone
    held = sum(m["by"] in m["guests"] for m in small)
    assert held >= len(small) * .7, f"{held} of {len(small)} were held by the one who announced it"


def test_an_event_without_its_host_is_called_off(make):
    e = make()
    host = next(a for a in e.s["agents"].values())
    m = event(e, "talk", "A talk", at=1, by=host["id"])
    e.t = m["at"] + 41 * e.minute
    e.events_over()
    assert m["id"] not in e.s["meetings"] and "called off" in e.s["news"][-1]["text"]
    own = event(e, "gathering", "Tea for all", at=1, by=mine(e)["id"])
    e.t = own["at"] + 41 * e.minute
    e.events_over()
    assert own["id"] in e.s["meetings"], "what an owner's person holds stays"


def test_hosts_of_the_city_do_not_use_up_the_room_for_others(make):
    e = make()
    e.calendar()
    assert sum(m["by"] in e.s["agents"] for m in e.s["meetings"].values()) >= 8
    a = mine(e)
    e.give_task(a, "hold a party", tasks.read(e.s, a, "hold a party called Rooftop night", (0, 0)))
    run(e, 400, until=lambda: any(m["by"] == a["id"] for m in e.s["meetings"].values()))
    assert any(m["by"] == a["id"] and m["name"] == "Rooftop night" for m in e.s["meetings"].values())


# --- sending somebody ---
def test_sent_to_play_they_go_play_and_tell_what_they_did(make):
    e = make()
    a, m = mine(e), event(e, at=30)
    assert e.prospect(a, m, True)[0] == "ok"
    how, why = e.send(a["id"], m["id"], True)
    assert how == "way" and "Can be there at" in why and a["command"] == "" and a["inbox"][-1]["text"].startswith("I will go to Test match and play")
    k, x = state.step_of(a)
    assert x["target"] == m["id"] and x["play"] and e.outings_of(a)[0]["state"] == "open"
    assert run(e, 2400, .5, lambda: feasts.goals(a["queue"])) and e.prospect(a, m)[0] in ("way", "there")
    assert run(e, 2400, .5, lambda: a["id"] in m["players"]) and a["act"]["label"] == "playing gully cricket" and e.prospect(a, m)[0] == "there"
    assert run(e, 2400, .5, lambda: k["id"] not in [y["id"] for y in a["tasks"] if y["state"] == "open"])
    out = e.outings_of(a)[0]
    assert out["state"] == "done" and "runs" in out["why"] and "runs" in a["inbox"][-1]["text"] and a["calls"] == 0
    assert any(x["text"].startswith("Test match: I played") for x in a["memories"])


def test_watching_is_not_playing(make):
    e = make()
    a, m = mine(e, money=500), event(e, "tournament", "Test Cup", at=1, minutes=300, price=400)
    start = coins(e.s)
    e.tempted = lambda *_: False  # nobody runs over a red light today: the fine would take the money
    e.send(a["id"], m["id"], False)
    assert run(e, 4000, .5, lambda: a["id"] in m["guests"])
    assert a["id"] not in m["players"] and a["money"] > 400 and a["act"]["label"] == "watching the tournament" and not [x for x in e.store.events() if x["type"] == "money" and x["data"]["from"] == a["id"] and x["data"]["amount"] >= 400]
    had = a["money"]
    how, _ = e.send(a["id"], m["id"], True)
    assert run(e, 600, .5, lambda: a["id"] in m["players"]) and a["money"] == had - 400 and how == "there" and coins(e.s) == start and m["guests"].count(a["id"]) == 1


def test_only_players_win_the_cup(make):
    e = make()
    team = [mine(e, f"{n} Test", owner=None) for n in ("Asha", "Omar", "Pia")]
    m = event(e, "tournament", "Test Cup", at=0, price=400)
    e.t += 1
    for a in team:
        e.do_guest(a, dict(event=m["id"], play=a is not team[2]), [])
    assert set(m["players"]) == {team[0]["id"], team[1]["id"]} and team[2]["money"] == 4000
    e.t = m["until"] + 1
    e.events_over()
    assert team[2]["money"] == 4000 and max(a["money"] for a in team) > 4000


@pytest.mark.parametrize("change,how,words", [
    (dict(act="jail"), "no", "police"), (dict(act="hospital"), "no", "ill"), (dict(stopped=True), "no", "Stopped"), (dict(rest=5.0), "no", "sleep"), (dict(money=200), "no", "Too little money"), (dict(act="sleep"), "ok", "Asleep, but will get up")])
def test_it_says_at_once_whether_it_can_work(make, change, how, words):
    e = make()
    a, m = mine(e), event(e, "party", "Test party", price=800)
    if "act" in change:
        a["act"]["kind"] = change["act"]
    if "rest" in change:
        a["needs"]["rest"] = change["rest"]
    a["money"] = change.get("money", a["money"])
    a["stopped"] = change.get("stopped", False)
    got = e.prospect(a, m)
    assert got[0] == how and words in got[1], got
    if how == "no":
        n = len(a["tasks"])
        assert e.send(a["id"], m["id"]) == got and len(a["tasks"]) == n, "nothing is begun that cannot work"


def test_too_far_and_too_late(make):
    e = make()
    a = mine(e)
    far = event(e, at=0, minutes=60, ground=layout.GROUNDS["virar"][0] if layout.GROUNDS.get("virar") else layout.GROUNDS["vasai"][0])
    how, why = e.prospect(a, far)
    assert how == "no" and "Too far away: the trip takes" in why
    near = event(e, at=0, minutes=60)
    e.t = near["until"] + 1
    assert e.send(a["id"], near["id"]) == ("no", "This event is over")
    assert e.send(a["id"], "m00000000")[0] == "no"


def test_who_has_too_little_money_works_for_it_first(make):
    e = make()
    run(e, 60)
    a, m = mine(e, money=100), event(e, "party", "Big night", at=600, minutes=240, price=600)
    how, why = e.send(a["id"], m["id"])
    assert how == "earn" and "will work first" in why
    assert run(e, 8390, 1.0, lambda: a["id"] in m["guests"]), a["act"]  # before the party is over


def test_sending_twice_gives_one_task_and_a_lost_event_is_told(make):
    e = make()
    a, m = mine(e), event(e, at=300)
    e.send(a["id"], m["id"], True)
    e.send(a["id"], m["id"], True)
    assert sum(k["state"] == "open" for k in a["tasks"]) == 1
    e.do_guest(a, dict(event=event(e, "music", "Another one", at=-1, ground=layout.GROUNDS["andheri"][0])["id"]), [])
    assert not e.step_done(a, *state.step_of(a)), "another event is not the one"
    e.send(a["id"], m["id"], False)
    assert sum(k["state"] == "open" for k in a["tasks"]) == 1 and not state.step_of(a)[1]["play"]
    e.emit("meeting_over", None, dict(id=m["id"]))
    run(e, 200, until=lambda: not state.step_of(a)[0])
    assert e.outings_of(a)[0]["state"] == "failed" and "over before" in e.outings_of(a)[0]["why"]


def test_nobody_sleeps_through_it(make):
    e = make()
    a, m = mine(e), event(e, at=200)
    e.send(a["id"], m["id"])
    e.do_sleep(a, dict(do="sleep"), [])
    assert a["act"]["until"] < m["at"]


def test_whoever_is_expected_does_not_leave_for_another_part_of_the_city(make):
    e = make()
    a, m = mine(e, money=6000), event(e, at=240)
    far = layout.PLACES["virar_station"]
    e.walk(a, far["x"], far["z"], "off to Virar", [])
    assert a["act"]["kind"] == "walk", "free people go where they like"
    e.act(a, "look", "back", 1, spot=dict(x=GROUND["x"], z=GROUND["z"], face=0, pose="stand"))
    e.send(a["id"], m["id"])
    e.walk(a, far["x"], far["z"], "off to Virar", [])
    assert a["act"]["label"] == "passing the time before Test match"
    e.join(a, m)
    assert m["id"] in feasts.goals(a["queue"]) or a["act"]["label"].startswith("going to Test match")


# --- the talk box ---
def test_plain_words_find_the_event(make):
    e = make()
    a = mine(e)
    e.s["meetings"].clear()
    read = lambda w: tasks.read(e.s, a, w, (0, 0))
    assert read("go to the cricket match and play") == [dict(kind="attend", target="cricket", amount=0, play=True)]
    assert read("Please watch the cricket match") == [dict(kind="attend", target="cricket", amount=0)]
    m, other = event(e, name="Gully cricket with Asha"), event(e, "music", "Songs with Ravi", ground=layout.GROUNDS["andheri"][0])
    assert read("go to Songs with Ravi")[0]["target"] == other["id"]
    x = read("Join gully cricket with Asha and play")[0]
    assert x["target"] == m["id"] and x["play"] is True and tasks.say(e.s, x) == "go to Gully cricket with Asha and play"
    assert read("go to the cricket in Churchgate")[0]["target"] == m["id"]
    assert tasks.say(e.s, dict(kind="attend", target="cricket", amount=0, play=True)) == "go to a cricket match and play"


def test_go_to_the_cricket_match_and_play_typed_by_the_owner(make):
    e = make()
    a, m = mine(e), event(e, at=20)
    e.s["meetings"] = {m["id"]: m}
    e.tell(a["id"], "go to the cricket match and play")
    assert run(e, 2400, .5, lambda: a["id"] in m["players"])


def test_an_agent_with_an_ai_is_sent_without_a_thought(make):
    e = make()
    aid = add_ai(e, add_user(e), "Mira Test", "A calm tailor.")
    a = e.s["agents"][aid]
    asyncio.run(live(e, 30, .5))
    a["needs"].update(food=95.0, rest=95.0)
    m = event(e, at=10)
    e.mem(aid)["next"] = e.t + 1e6
    calls = a["calls"]
    e.send(aid, m["id"], True)
    asyncio.run(live(e, 5, .5))
    assert state.step_of(a)[1]["target"] == m["id"] and a["calls"] <= calls + 1
    assert not e.leaks(a, "Everybody goes to " + m["name"] + " this afternoon"), "the name of an event is no secret"


# --- saved worlds ---
def test_older_events_and_a_replay_are_exact(make, tmp_path):
    e = make(seed=2)
    a, m = e.s["agents"][e.add_agent("Vani Test", "A calm tailor.", 1, "u1", area="churchgate")], event(e, at=5)
    e.send(a["id"], m["id"], True)
    run(e, 3000)
    assert a["id"] in m["players"]
    s = state.upgrade(state.new_state())
    for ev in e.store.events(0):
        state.apply(s, ev)
    assert s == e.s
    old = state.upgrade(dict(state.new_state(), meetings={"m1": dict(id="m1", text="tea", at=5, place="maidan", x=1, z=2, by=None, kind="cricket")}, agents={"a1": a}))
    state.apply(old, dict(seq=9, t=1, type="guest", agent="a1", data=dict(id="m1", name="tea", kind="cricket")))
    assert old["meetings"]["m1"]["guests"] == [a["id"]] == old["meetings"]["m1"]["players"]


# --- the web ---
def test_the_routes_are_for_owners_only(tmp_path):
    app = create_app(Config(data=tmp_path, warm_days=0))
    e = app.state.engine
    with TestClient(app, base_url="http://localhost:8000") as c:
        assert c.get("/api/events/mine").status_code == 401
        assert c.post("/api/signup", json=dict(name="ann", password="a long password")).status_code == 200
        aid = c.post("/api/agents", json=dict(name="Vani Test", sentence="A calm tailor.", dream="to rest", backstory="By train.", area="churchgate")).json()["id"]
        m = event(e, at=30)
        assert c.get("/api/events/mine").json() == dict(can={}, sent=[]), "cheap as long as nothing is open"
        d = c.get("/api/events/mine", params=dict(event=m["id"])).json()
        assert d["can"][m["id"]][aid][0] in ("ok", "no") and d["sent"] == []
        e.s["agents"][aid]["needs"].update(food=95.0, rest=95.0)
        assert c.post(f"/api/agents/{aid}/send", json=dict(event=m["id"], play=True)).json()["how"] in ("way", "ok")
        assert c.get("/api/events/mine").json()["sent"][0]["event"] == m["id"]
        other = next(a["id"] for a in e.s["agents"].values() if not a["owner"])
        assert c.post(f"/api/agents/{other}/send", json=dict(event=m["id"])).status_code in (403, 404)
        assert c.post(f"/api/agents/{aid}/send", json=dict(event="x" * 40)).status_code == 422


def test_the_list_is_cheap(make):
    e = make()
    e.calendar()
    people = [mine(e, f"Vani {n}") for n in ("One", "Two")]
    t = time.perf_counter()
    for _ in range(20):
        for m in e.s["meetings"].values():
            for a in people:
                e.prospect(a, m)
    assert (time.perf_counter() - t) / 20 < .02, "one look at the list for one owner"


# --- the stadiums ---
def test_the_next_matches_are_on_the_list_and_the_result_is_told(make):
    e = make(seed=5)
    run(e, 900, 5.0)
    on = [m for m in e.s["meetings"].values() if m.get("match")]
    assert len(on) == 3 and len({m["where"] for m in on}) == 3 and on[0]["where"] == "Wankhede Stadium"
    for m in on:
        x = e.match_of(m)
        assert m["name"] == f"{x['home']} v {x['away']}" and m["at"] == round(x["at"], 1) and m["until"] > x["until"]
        assert layout.covers(layout.AREA[matches.STADIUMS[x["stadium"]]["area"]], m["x"], m["z"])
    m = on[0]
    run(e, m["until"] - e.t + 30, 5.0)
    assert m["id"] not in e.s["meetings"] and any(n["text"].startswith("Wankhede Stadium: ") for n in e.s["news"])


def test_somebody_goes_to_a_match_pays_sits_among_others_and_remembers_the_score(make):
    e = make(seed=5)
    run(e, 900, 5.0)
    m = next(m for m in e.s["meetings"].values() if m.get("match"))
    run(e, m["at"] - e.t - 700, 5.0)
    a, b = mine(e, money=6000), mine(e, "Biju Test", 6000, "u2")
    assert e.send(a["id"], m["id"])[0] in ("ok", "way") and e.send(b["id"], m["id"])[0] in ("ok", "way")
    sits = lambda p: p["act"]["label"].startswith("watching")
    assert run(e, 2500, 1.0, lambda: sits(a) and sits(b)), (a["act"], b["act"])
    s = matches.STADIUMS[m["match"][0]]
    assert a["act"]["pose"] == "sit" and [a["act"]["x"], a["act"]["z"]] != [b["act"]["x"], b["act"]["z"]]
    assert all([p["act"]["x"], p["act"]["z"]] in [q[:2] for q in s["seats"]] for p in (a, b)) and not e.approachable(a)
    assert any(x["text"].startswith("I was at") for x in a["memories"]) and {a["id"], b["id"]} <= set(m["guests"])
    assert run(e, 2600, 1.0, lambda: not sits(a))
    told = next(x["text"] for x in reversed(a["memories"]) if "I watched the match" in x["text"])
    assert "won" in told or "when I left" in told or "tie" in told
    assert run(e, 600, 1.0, lambda: a["act"]["kind"] in ("walk", "ride"))
    if a["act"]["kind"] == "walk" and a["act"].get("path"):
        assert math.dist(a["act"]["path"][0], s["gate"][:2]) < 130  # on foot out of the gate, not through the wall


def test_people_without_an_ai_go_to_matches_by_themselves(make):
    e, went = make(seed=11), set()
    for _ in range(3 * 2880):
        e.tick(5.0)
        went |= {(m["id"], g) for m in e.s["meetings"].values() if m.get("match") for g in m["guests"]}
    assert len({g for _, g in went}) >= 5


# --- the cinema ---
def test_whoever_buys_a_ticket_sees_the_film_from_a_seat_and_talks_about_it(make):
    e = make(seed=3)
    run(e, 600, 5.0)
    a = mine(e, money=6000)
    lobby = next(k for k, p in layout.PLACES.items() if p["name"] == "Teesri Ghanti Cinemas")
    halls = films.screens(lobby)
    assert len(halls) == 6
    v = layout.VISIT[lobby][0]
    a["act"].update(x=v["x"], z=v["z"], kind="look", until=e.t)
    a["act"].pop("path", None)
    e.do_buy(a, dict(do="buy", seller=lobby, eat=False, spot=v), [])
    assert a["money"] == 6000 - layout.SHOPS[lobby][1] and run(e, 400, 1.0, lambda: a["act"]["kind"] == "film"), a["act"]
    assert a["act"]["pose"] == "sit" and a["act"]["place"] in halls and "film ticket" not in {k for k, n in a["items"].items() if n} and not e.approachable(a)
    assert run(e, 1700, 1.0, lambda: a["act"]["kind"] != "film")
    assert any(x["text"].startswith("I saw the film ") for x in a["memories"])


def test_the_owner_can_send_somebody_to_the_cinema_and_to_a_stadium(make):
    e = make(seed=3)
    run(e, 900, 5.0)
    a, at = mine(e), (0, 0)
    one = lambda words: tasks.one(e.s, a, words, at)
    assert one("watch a movie") == [dict(kind="buy", target="film ticket", amount=1)] and one("go to see a film")[0]["target"] == "film ticket"
    m = next(m for m in e.s["meetings"].values() if m.get("match"))
    assert one("go to the stadium")[0]["kind"] == "attend" and one("watch the match at Wankhede stadium")[0]["target"] == m["id"]
    assert one("watch a cricket match")[0]["kind"] == "attend"
