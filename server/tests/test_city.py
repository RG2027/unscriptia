"""The real map and the rules of the city."""
import asyncio
import json
import math
import random

import pytest
from conftest import add_ai, add_user, live
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import Config
from unscriptia.mind import prompts
from unscriptia.world import layout, railway, rules, state, streets

REAL = [a for a in layout.AREAS if a["real"]]
KEY = "a-long-admin-key-for-tests"


def freeze(e, a):
    """Nobody else moves, so nothing disturbs what is tested."""
    for o in e.s["agents"].values():
        if o is not a:
            o["act"]["until"] = 9e9
            o["act"]["kind"] = "sleep"


def run(e, a, until, limit=4000, dt=.5):
    t0 = e.t
    while e.t < t0 + limit and not until():
        freeze(e, a)
        e.tick(dt)
    assert until(), f"still {a['act']['label']} after {limit} seconds"


def person(e, area, **kw):
    a = next(a for a in e.s["agents"].values() if layout.HOMES[a["home"]]["area"] == area)
    a.update(kw)
    return a


# --- the map ---
def test_all_fourteen_stations_are_there():
    assert [a["name"] for a in REAL] == ["Andheri", "Jogeshwari", "Ram Mandir", "Goregaon", "Malad", "Kandivali", "Borivali", "Dahisar", "Mira Road", "Bhayandar", "Naigaon", "Vasai Road", "Nallasopara", "Virar"]
    assert layout.PLACES["goregaon_office"]["name"].lower().startswith("nesco")
    for a in REAL:
        assert a["tickets"] and a["doors"][0] and a["doors"][1], a["name"]
        assert sum(h["area"] == a["id"] for h in layout.HOMES) >= 9
        west = [h for h in layout.HOMES if h["area"] == a["id"] and h["z"] > a["platform"]["z"]]
        assert 0 < len(west) < 12, f"{a['name']} has homes on both sides of the line"


def test_old_homes_and_plots_keep_their_numbers():
    """Saved worlds name a home by its number: the older part comes first, unchanged."""
    first = [h["area"] for h in layout.HOMES[:120]]
    assert not set(first) & {a["id"] for a in REAL} and layout.HOMES[120]["area"] == "andheri"


def test_every_place_on_the_real_map_can_be_reached():
    for a in REAL:
        ways, sid = layout.STREETS[a["id"]], a["id"]
        start = (a["tickets"][0]["x"], a["tickets"][0]["z"])
        spots = [(s["x"], s["z"]) for k, v in (*layout.VISIT.items(), *layout.WORK.items()) if k.startswith(sid + "_") for s in v]
        spots += [h["door"] for v in (layout.HOMES, layout.PLOTS, layout.NOOKS) for h in v if h["area"] == sid] + [(s["x"], s["z"]) for v in a["doors"].values() for s in v]
        for s in spots:
            path, _ = ways.path(start, s)
            assert path[-1] == pytest.approx(list(s), abs=.02) and (len(path) > 2 or math.dist(start, s) < 5), (sid, s)
            assert layout.length(path) < 5200, (sid, s, layout.length(path))


def test_nobody_crosses_a_busy_road_away_from_a_crossing_or_on_red():
    r, seen = random.Random(4), 0
    for a in REAL:
        w = layout.STREETS[a["id"]]
        homes = [h["door"] for h in layout.HOMES if h["area"] == a["id"]]
        for _ in range(12):
            p, q = r.sample(homes, 2)
            t0, speed = r.random() * 500, 1.3
            path, waits = w.path(p, q, t0, speed)
            for at, wait in waits:
                seen += 1
                x, z, _ = layout.along(path, at)
                late = sum(b for v, b in waits if v <= at)
                near = [streets.signal(*w.p[n], t0 + at / speed + late) for n in w.corner if math.dist(w.p[n], (x, z)) < 45]
                assert any(s < streets.WALK or s > 59.8 for s in near), "went on red"
    assert seen > 20


def test_a_wait_at_the_kerb_holds_a_person_still():
    waits = [[10, 5], [20, 4]]
    d = [streets.distance(waits, 2, t) for t in (0, 5, 7, 10, 12, 15, 17, 19, 21)]
    assert d == [0, 10, 10, 10, 14, 20, 20, 20, 24] and streets.timeline([(0, 0), (30, 0)], waits, 2) == 24


# --- the railway ---
def test_a_direct_train_joins_any_two_stations():
    order = layout.RAIL.order
    for a in order:
        for b in order:
            if a != b:
                c = layout.RAIL.catch(a, b, 1234.5)
                assert c["opens"] <= c["leaves"] < c["arrives"] and c["leaves"] >= 1234.5 and c["opens"] - 1234.5 <= railway.PERIOD


def test_trains_keep_their_distance_and_the_real_running_times():
    calls = {}
    for l in layout.RAIL.lines:
        for s in l.stops:
            calls.setdefault((s["area"], l.track if layout.AREA[s["area"]]["real"] else l.way), []).append((l.off + s["arr"]) % railway.PERIOD)
    for k, v in calls.items():
        v = sorted(v)
        assert all((b - a) % railway.PERIOD >= 110 for a, b in zip(v, [*v[1:], v[0] + railway.PERIOD]) if len(v) > 1), (k, v)
    ride = layout.RAIL.ride_time
    assert 11 < ride("andheri", "borivali2") / 60 < 17 and 28 < ride("borivali2", "virar") / 60 < 38


def test_a_train_moves_without_jumps():
    for d, t, pull in ((160, 30, 1.0), (1650, round(railway.run_time(1650)), railway.PULL), (12000, round(railway.run_time(12000)), railway.PULL)):
        at = [railway.moved(d, t, pull, i / 4) for i in range(t * 4 + 1)]
        assert at[0] == 0 and at[-1] == pytest.approx(d, abs=.01) and all(0 <= b - a < 6 for a, b in zip(at, at[1:]))


def test_a_trip_by_ticket_and_train_through_the_suburbs(make):
    e = make()
    a = person(e, "goregaon", money=60)
    freeze(e, a)
    e.start(a, dict(action="walk", target="virar_station"))
    till = e.s["shops"]["goregaon_station"]["till"]
    run(e, a, lambda: a["ticket"])
    assert a["ticket"]["to"] == "virar" and a["ticket"]["fare"] == layout.RAIL.fare("goregaon", "virar") and e.s["shops"]["goregaon_station"]["till"] >= till + 5
    run(e, a, lambda: a["act"]["kind"] == "ride")
    r = a["act"]["ride"]
    assert layout.RAIL.by_id[r["line"]].way == -1
    run(e, a, lambda: a["act"].get("place") == "virar_station" and a["act"]["kind"] != "walk", 5000)
    assert a["ticket"] is None and layout.area_at(e.pos(a)[0])["id"] == "virar" and not a["record"]


def test_no_money_no_train_and_whoever_dodges_is_fined(make):
    e = make()
    a = person(e, "malad", money=0, traits=["honest"])
    e.start(a, dict(action="walk", target="virar_station"))
    assert "costs" in e.mem(a["id"])["last"] and a["act"]["kind"] == "look"
    here, there = layout.AREA["malad"], layout.AREA["kandivali"]
    a["money"] = 4
    e.to_platform(a, here, there, dict(x=there["tickets"][0]["x"], z=there["tickets"][0]["z"], label="out", queue=[], place=None), dodge=True)
    run(e, a, lambda: a["record"])
    assert a["record"][-1]["what"] == "ticket" and a["money"] == 0 and a["debt"] == 6
    assert "ticket" in {x["data"].get("what") for x in e.store.events() if x["type"] == "offence"} and not a["record"][-1]["jail"]


def test_far_ways_are_done_by_rickshaw_when_the_money_is_there(make):
    e = make()
    a = person(e, "goregaon", money=60)
    e.start(a, dict(action="walk", target="goregaon_office"))
    assert a["act"]["by"] == "auto" and a["money"] < 60 and a["act"]["speed"] > 5
    b = person(e, "malad", money=5)
    e.start(b, dict(action="walk", target="malad_office"))
    assert not b["act"].get("by") and b["money"] == 5


def test_vehicles_never_drive_on_platforms_or_footbridges(make, tmp_path):
    """Who hires a rickshaw on a platform walks out to the street first."""
    rides = 0
    for area in [x["id"] for x in layout.AREAS if x["real"]]:
        lane = layout.STREETS[area]
        for i in range(0, lane.rail, max(1, lane.rail // 4)):
            e = make(folder=tmp_path / f"{area}{i}")
            a = person(e, area, money=60)
            a["act"].update(kind="idle", x=lane.p[i][0], z=lane.p[i][1])
            assert math.dist(e.pos(a)[:2], lane.p[i]) < .1
            goal = max(((p["x"], p["z"]) for p in layout.PLACES.values() if p["area"] == area), key=lambda q: math.dist(q, lane.p[i]))
            e.walk(a, *goal, "going far", [], None)
            for o in e.s["agents"].values():  # asleep at home, so that nobody stands in the way
                if o is not a:
                    o["act"].update(dict(zip("xz", e.pos(o)[:2])))
            seen = []
            for _ in range(8):  # every part of the way
                act = a["act"]
                seen.append((act["kind"], act.get("by"), act["label"]))
                if act["kind"] != "walk" or not act["label"].endswith("going far"):
                    break
                if act.get("by"):
                    rides += 1
                    for (x, z), (u, w) in zip(act["path"], act["path"][1:]):
                        for k in (0, .25, .5, .75, 1):
                            away, n, _ = lane.nearest((x + (u - x) * k, z + (w - z) * k), True)
                            half = lane.adj[lane.edges[n][0]][lane.edges[n][1]][1]
                            assert away <= half + 3, f"{area}: a rickshaw {away:.0f} m from any street"
                until = act["until"]
                run(e, a, lambda: e.t >= until + .5)
                there = math.dist(act["path"][-1], goal)
            assert there < 3, f"{area}: did not arrive, {seen}"
    assert rides >= 10


def test_a_rickshaw_pulls_over_when_the_owner_speaks(make):
    stopped = 0
    for seconds in (3, 9, 15, 24, 33):
        e = make()
        a = person(e, "goregaon", money=60)
        e.start(a, dict(action="walk", target="goregaon_office"))
        t0, end = e.t, a["act"]["until"]
        run(e, a, lambda: e.t > t0 + seconds)
        if e.t > end - 12 or a["act"].get("by") != "auto":
            continue
        lane, was = layout.STREETS["goregaon"], e.pos(a)[:2]
        e.tell(a["id"], "go home")
        if a["act"]["label"] != "asking the driver to stop":
            continue  # too close to the end: it stops there anyway
        stopped += 1
        assert math.dist(was, e.pos(a)[:2]) < .1, "no jump when the driver hears it"
        assert a["act"]["until"] < end
        run(e, a, lambda: a["act"].get("by") != "auto")
        assert not a["command"], "heard at the kerb"
        d, edge, _ = lane.nearest(e.pos(a)[:2])
        hw = lane.adj[lane.edges[edge][0]][lane.edges[edge][1]][1]
        assert abs(d - streets.edge(hw)) < .4, "out on the footpath, not in the traffic"
    assert stopped >= 2


def test_the_owner_is_heard_before_a_plan_to_rest(make):
    e = make()
    a = person(e, "goregaon", money=60)
    e.act(a, "ride", "on a train", 3)
    a["queue"] = [dict(do="act", kind="sit", label="sitting around", dur=200)]
    e.tell(a["id"], "go home")
    run(e, a, lambda: not a["command"], limit=20)
    assert e.bound([dict(do="walk", queue=[dict(do="build")])]) and not e.bound([dict(do="walk", queue=[])])


# --- right and wrong ---
@pytest.mark.parametrize("words,kind", [("steal coins from Dinkar", "theft"), ("rob the bookshop", "theft"), ("punch him in the face", "violence"), ("smash the shop window", "damage"), ("bribe the clerk", "fraud"), ("travel without a ticket", "ticket"),
                                        ("open a bakery called Steal the Show", "theft"), ("report the people who steal", None), ("start a club against cheating", None), ("open a tea shop", None), ("teach children never to steal", None), ("plant a tree", None)])
def test_the_law_reads_plain_words(words, kind):
    assert rules.crime(words) == kind


def test_a_thief_is_caught_fined_and_locked_up(make):
    e = make()
    a = person(e, "andheri", money=9)
    freeze(e, a)
    before = sum(x["money"] for x in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values())
    e.start(a, dict(action="try", words="steal mangoes from the market"))
    run(e, a, lambda: a["act"]["kind"] == "jail")
    assert a["money"] == 0 and a["debt"] == 6 and a["record"][-1]["jail"] and a["act"]["place"] == "andheri_police"
    assert any("police caught Farida" in n["text"] for n in e.s["news"]) and a["act"]["next"] == ["walk free again"]
    assert not e.approachable(a)
    run(e, a, lambda: a["act"]["kind"] != "jail", 2400)
    assert before == sum(x["money"] for x in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values()), "a fine moves coins, it does not burn them"


def test_no_building_at_night(make):
    e = make(start_hour=23)
    a = person(e, "andheri", money=200)
    e.follow(a, "build a bench", [dict(op="create", kind="bench", name="Night Bench", person="", target="", text="", item="", amount=0, color="", minutes=0)], "build a bench", False)
    assert "not allowed between ten at night" in e.mem(a["id"])["last"] and not e.s["things"]


# --- survival ---
def test_unpaid_rent_becomes_debt_and_costs_the_room(make):
    e = make()
    a = person(e, "vasai", money=0)
    for _ in range(4):
        e.rent(a)
    assert a["debt"] == 20 and a["homeless"]
    e.start_sleep(a, "", {})
    freeze(e, a)
    run(e, a, lambda: a["act"]["kind"] == "rough", 3000)
    assert a["act"]["place"] == "vasai_station"
    a["money"] = 40
    e.rent(a)
    assert a["debt"] == 0 and not a["homeless"] and a["money"] == 40 - 20 - rules.RENT


def test_hunger_ends_in_hospital_with_a_bill(make):
    e = make()
    a = person(e, "borivali2", money=5)
    a["needs"]["food"], a["needs_t"], a["empty_since"] = 0.0, e.t, e.t - 3000
    a["act"]["until"] = e.t
    run(e, a, lambda: a["act"]["kind"] == "faint", 5)
    run(e, a, lambda: a["act"]["kind"] == "hospital", 900)
    assert a["act"]["place"] == layout.CLINIC["borivali2"]
    run(e, a, lambda: a["act"]["kind"] not in ("hospital", "faint", "walk"), 3000)
    assert a["debt"] == 7 and a["money"] == 0 and state.needs_at(a, e.t)["food"] > 40 and a["empty_since"] is None


def test_the_free_plate_comes_once_a_day(make):
    e = make()
    a = person(e, "andheri", money=0, traits=["honest"])
    a["needs"]["food"] = 10.0
    e.start(a, dict(action="eat"))
    run(e, a, lambda: any(x["type"] == "ate" for x in e.store.events()), 2500)
    assert e.kitchen(a) is False


def test_an_old_saved_world_gets_the_suburbs_and_the_rules(make, tmp_path):
    e = make(folder=tmp_path / "old")
    asyncio.run(live(e, 300))
    s = json.loads(json.dumps(e.s))
    for i in [i for i, a in s["agents"].items() if layout.HOMES[a["home"]]["area"] in layout.STREETS]:
        s["agents"].pop(i)
    for a in s["agents"].values():
        for k in ("debt", "homeless", "record", "ticket", "kitchen_t", "empty_since", "intent", "stopped"):
            a.pop(k)
    s["shops"] = {k: v for k, v in s["shops"].items() if layout.PLACES[k]["area"] not in layout.STREETS}
    # A person who was on one of the old trains when the server stopped.
    rider = next(iter(s["agents"].values()))
    rider["act"] = dict(kind="ride", x=-140.0, z=-93.1, face=0.0, pose="stand", anim=None, until=e.t + 20, label="on the train to Dadar", place="train", t0=e.t, ride=dict(way=-1, start=0, j=7, off=0.0))
    rider["queue"] = [dict(do="walk", x=-160, z=4, label="walking on", queue=[], place=None)]
    e.commit()
    e.store.save_snapshot(s)
    e.store.set_meta("suburbs", "")
    e.store.close()
    f = make(folder=tmp_path / "old")
    assert len(f.s["agents"]) == 19 and all(a["debt"] == 0 and a["record"] == [] for a in f.s["agents"].values()) and "virar_chai" in f.s["shops"]
    asyncio.run(live(f, 600))
    assert f.s["agents"][rider["id"]]["act"].get("ride", {}).get("start") is None, "the old ride ended normally"
    n = len(f.s["agents"])
    f.store.close()
    assert len(make(folder=tmp_path / "old").s["agents"]) == n, "the newcomers come once"


def test_the_prompt_does_not_grow_with_the_map(make):
    e = make()
    uid = add_user(e)
    for area in ("fort", "malad"):
        aid = e.add_agent("Test " + area.title(), "A curious baker.", 1, uid, area=area)
        f = prompts.decide_facts(e.s, e.s["agents"][aid], e.t, e.clock_text(), [], "", None, "")
        assert 20 < len(f["places"]) <= 44 and any(p["id"].startswith(area) or area == "fort" for p in f["places"])


# --- the page behind the key, the log and "my people" ---
@pytest.fixture
def site(tmp_path):
    with TestClient(create_app(Config(data=tmp_path / "d", warm_days=0, admin_key=KEY, signups_per_ip_day=50))) as c:
        yield c


def join(c, name="ravi"):
    assert c.post("/api/signup", json=dict(name=name, password="a long password")).status_code == 200


def test_the_admin_page_opens_with_the_key_only(site):
    c = site
    join(c)
    c.app.state.store.run("UPDATE users SET admin=1")
    assert c.get("/api/admin").status_code == 401, "with a key set, an account alone is not enough"
    assert c.get("/api/admin/door").json() == dict(open=False, key=True)
    r = c.post("/api/admin/open", json=dict(key="wrong"))
    assert r.status_code == 401 and KEY not in r.text
    r = c.post("/api/admin/open", json=dict(key=KEY))
    cookie = r.headers["set-cookie"]
    assert r.status_code == 200 and KEY not in cookie and "HttpOnly" in cookie and "samesite=strict" in cookie.lower()
    d = c.get("/api/admin").json()
    assert len(d["agents"]) == 19 and all({"doing", "place", "area", "maker", "money", "next"} <= set(a) for a in d["agents"])
    c.post("/api/admin/close")
    assert c.get("/api/admin").status_code == 401


def test_guessing_the_admin_key_is_slow_and_leaves_a_trace(site):
    codes = [site.post("/api/admin/open", json=dict(key=f"guess-{i}")).status_code for i in range(7)]
    assert codes == [401] * 5 + [429] * 2
    assert site.app.state.store.one("SELECT count(*) n FROM audit WHERE action='admin key refused'")["n"] == 5
    assert "guess-1" not in json.dumps(site.app.state.store.all("SELECT * FROM audit"))
    site.cookies.set("unscriptia-admin", "99999999999.abc")
    assert site.get("/api/admin").status_code == 401


def test_a_short_admin_key_is_refused_at_the_start(tmp_path):
    with pytest.raises(SystemExit):
        create_app(Config(data=tmp_path, admin_key="short"))


def test_admin_stops_and_blocks_any_agent(site):
    c, e = site, site.app.state.engine
    join(c)
    aid = c.post("/api/agents", json=dict(name="Mira Test", sentence="A curious baker who hums.", area="malad")).json()["id"]
    a = e.s["agents"][aid]
    assert layout.HOMES[a["home"]]["area"] == "malad"
    for _ in range(30):
        e.tick(1.0)
    c.post("/api/admin/open", json=dict(key=KEY))
    do = lambda action, target=aid: c.post("/api/admin", json=dict(action=action, target=target)).status_code
    one = c.get(f"/api/admin/agents/{aid}").json()
    assert one["maker"]["name"] == "ravi" and one["agent"]["area"] == "Malad" and one["home"] == "Malad" and one["log"]
    assert do("stop") == 200 and a["stopped"] and a["act"]["kind"] == "stopped" and not e.approachable(a)
    at = e.pos(a)[:2]
    for _ in range(200):
        e.tick(1.0)
    assert e.pos(a)[:2] == at, "a stopped agent stays where it is"
    c.post(f"/api/agents/{aid}/tell", json=dict(text="Go to the park"))
    e.tick(1.0)
    assert a["act"]["kind"] == "stopped", "not even its owner can move it"
    assert do("go") == 200 and not a["stopped"]
    assert do("block") == 200 and a["hidden"] and a["stopped"]
    assert aid not in state.public_state(e.s, e.t)["agents"]
    assert c.get(f"/api/agents/{aid}").json()["hidden_by_city"] is True
    assert do("unblock") == 200 and not a["hidden"] and do("stop", "nobody") == 404
    assert do("ban") == 200 and aid not in e.s["agents"]
    users = c.get("/api/admin").json()["users"]
    assert users[0]["banned"] and do("unban", users[0]["id"]) == 200


def test_the_owner_sees_the_log_and_nobody_else(site):
    c, e = site, site.app.state.engine
    join(c)
    cid = c.post("/api/connections", json=dict(provider="fake", model="demo")).json()["id"]
    aid = c.post("/api/agents", json=dict(name="Mira Test", sentence="A curious baker who hums.", connections=[cid])).json()["id"]
    a = e.s["agents"][aid]
    for _ in range(30):
        e.tick(1.0)
    cost0 = a["cost"]
    e.emit("model_reply", aid, dict(why="decide", model="m", cost=.0125, price_known=True))
    e.emit("mind", aid, dict(thought="I want bread.", goal="bake", next="buy flour"))
    e.commit()
    d = c.get(f"/api/agents/{aid}/log").json()
    kinds = {x["type"] for x in d["log"]}
    assert {"act", "mind", "model_reply"} <= kinds and d["agent"]["cost"] == .0125 and d["spending"][0]["usd"] == .0125
    assert next(x for x in d["log"] if x["type"] == "mind")["data"] == dict(thought="I want bread.", goal="bake", next="buy flour")
    m = c.get("/api/mine").json()
    assert [x["id"] for x in m["agents"]] == [aid] and m["agents"][0]["doing"] and m["agents"][0]["next"] and m["cost"] == .0125
    p = c.get(f"/api/agents/{aid}").json()
    assert "next" in p and p["private"]["next"] and p["act"]["next"] is not None
    before = d["log"][-1]["seq"]
    assert all(x["seq"] < before for x in c.get(f"/api/agents/{aid}/log?before={before}").json()["log"])
    c.post("/api/logout")
    assert c.get("/api/mine").status_code == 401 and c.get(f"/api/agents/{aid}/log").status_code == 401
    join(c, "other")
    assert c.get(f"/api/agents/{aid}/log").status_code == 404 and c.get("/api/mine").json()["agents"] == []
    text = c.get(f"/api/agents/{aid}").text
    assert isinstance(c.get(f"/api/agents/{aid}").json()["next"], list)
    assert "I want bread" not in text and "buy flour" not in text and a["thought"] == "I want bread."


def test_map_tiles_are_served_packed_and_nothing_else(site):
    v, name = layout.CITY["v"], layout.CITY["has"].split()[100]
    r = site.get(f"/city/{v}/{name}.bin")
    assert r.status_code == 200 and r.headers["content-encoding"] == "gzip" and "immutable" in r.headers["cache-control"] and r.content[:4] == b"USC1"
    assert json.loads(site.get(f"/city/{v}/lines.json").content)["stations"]
    for f in ("wall", "road", "pave", "metal", "earth"):
        for q in (f, f + "-n"):
            r = site.get(f"/tex/{q}.webp")
            assert r.status_code == 200 and r.headers["content-type"] == "image/webp" and r.content[8:12] == b"WEBP" and "max-age" in r.headers["cache-control"]
    for bad in ("/tex/none.webp", "/tex/..%2f..%2fpackage.json", "/tex/wall.png"):
        r = site.get(bad)
        assert b'"dependencies"' not in r.content and (r.status_code == 404 or b"<div id=" in r.content)
    for bad in (f"/city/{v}/..%2f..%2fpackage.json", "/city/other/lines.json", f"/city/{v}/9999_9999.bin", f"/city/{v}/x.bin"):
        assert site.get(bad).status_code == 404 or b"<div id=" in site.get(bad).content


def test_ai_agents_are_told_the_rules_and_pay_for_breaking_them(make):
    e = make()
    aid = add_ai(e, add_user(e), "Asha Rule", "A bold baker.")
    a = e.s["agents"][aid]
    assert "buy a ticket before a train" in prompts.system(prompts.DECIDE, a)
    e.start(a, dict(action="try", words="I steal ten coins from the till"))
    assert a["queue"][0]["do"] == "crime"
