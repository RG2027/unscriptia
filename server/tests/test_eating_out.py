"""The restaurants, cafes and shops in the streets that people go into (tools/city/eating.py)."""
import asyncio
import json
import math
import shutil
import subprocess
from collections import Counter
from pathlib import Path

import pytest
from conftest import live

from unscriptia.mind import routines
from unscriptia.world import layout, social, state, tasks

ROOT = Path(__file__).resolve().parents[2]
DOORS = {k: p for k, p in layout.PLACES.items() if "trade" in p}


def test_each_place_has_its_door_its_goods_and_its_people():
    assert len(DOORS) > 300 and len({p["area"] for p in DOORS.values()}) > 70
    for k, p in DOORS.items():
        if p["trade"] in "HO":
            jobs = {j for j, q in layout.ALSO.items() for w in q if w[0] == k}
            assert k not in layout.SHOPS and jobs - {"reporter", "editor"} == ({"nurse", "doctor"} if p["trade"] == "H" else {"programmer", "clerk"}) and all(w[2] in layout.SHOPS for q in layout.ALSO.values() for w in q if w[0] == k), k
            assert len(layout.VISIT[k]) >= 3 and len(layout.WORK[k]) == 2 and all(math.dist((s["x"], s["z"]), (p["x"], p["z"])) < 37 for s in (*layout.VISIT[k], *layout.WORK[k])), k
            continue
        if p["trade"] == "J":  # a court: judges and lawyers work there, and nothing is sold
            jobs = {j for j, q in layout.ALSO.items() for w in q if w[0] == k}
            assert k not in layout.SHOPS and k in layout.CIVIC and jobs <= {"judge", "lawyer"} and len(layout.VISIT[k]) >= 3 and len(layout.WORK[k]) == 3, k
            continue
        if p["trade"] == "F":  # acting schools, mostly on an upper floor, and the gate of the Film City: test_bolly.py
            assert k not in layout.SHOPS and (k in layout.ACTING) != (k in layout.SETS) and len(layout.VISIT[k]) >= 5 and len(layout.WORK[k]) == 3, k
            continue
        if p["trade"] in "CMPUL":  # the cinemas, markets, police stations, museums and hotels have a test of their own
            assert k in layout.VENUES and len(layout.VISIT[k]) == 8 and len(layout.WORK[k]) == 2 and all(math.dist((s["x"], s["z"]), (p["x"], p["z"])) < 37 for s in (*layout.VISIT[k], *layout.WORK[k])), k
            continue
        item, price, stock, till = layout.SHOPS[k]
        assert (k in layout.TABLES) == (p["trade"] in "rcqk") and item in (layout.FOOD if k in layout.TABLES else layout.FUN) and (10 <= price <= 7000 or item == "gold chain") and stock and till, k
        assert len(layout.VISIT[k]) >= 4 and len(layout.WORK[k]) == 1 and all(math.dist((s["x"], s["z"]), (p["x"], p["z"])) < 37 for s in (*layout.VISIT[k], *layout.WORK[k])), k
        assert any(w[0] == k == w[2] for q in layout.ALSO.values() for w in q), k
        assert not any(c.isdigit() and i > 40 for i, c in enumerate(p["name"])) and p["name"].strip()
    names = Counter(p["name"] for p in DOORS.values())
    assert max(names.values()) == 1


def test_behind_each_door_lies_its_room(tmp_path):
    """The browser finds the room by the place of the door: both have to come from the same map."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    (tmp_path / "at.json").write_text(json.dumps([[p["x"], p["z"], 1] for p in DOORS.values()]))
    r = subprocess.run([node, str(ROOT / "tools/city/rooms.mjs"), str(tmp_path / "at.json"), str(tmp_path / "rooms.json")], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, r.stderr[-1500:]
    rooms = {(round(x, 1), round(z, 1), name): k for name, k, x, z, *_ in json.loads((tmp_path / "rooms.json").read_text())}
    rooms |= {(round(x, 1), round(z, 1), k): k for _, k, x, z, *_ in json.loads((tmp_path / "rooms.json").read_text()) if k in "JCMPUL"}  # their boards say it in more words than people do
    lost = [k for k, p in DOORS.items() if p["trade"] != "F" and not any(rooms.get((round(p["x"] + a, 1), round(p["z"] + b, 1), p["trade"] if p["trade"] in "JCMPUL" else p["name"])) == p["trade"] for a in (0, .1, -.1) for b in (0, .1, -.1))]
    assert not lost, lost[:9]


def test_hospitals_and_offices_are_all_over_the_city():
    beds, desks = [[k for k, p in DOORS.items() if p["trade"] == x] for x in "HO"]
    assert len(beds) > 60 and len(desks) > 40
    assert all(layout.CLINIC[DOORS[k]["area"]] == k for k in beds) and all(v in layout.PLACES for v in layout.CLINIC.values())
    assert layout.is_open(desks[0], 10) and not layout.is_open(desks[0], 22)


def test_a_friend_comes_to_the_hospital(make):
    e = make(7)
    a, b, c = list(e.s["agents"].values())[:3]
    k = layout.CLINIC["dadarc"]
    assert k == "dadarc_ward"
    for i, x in enumerate((a, b, c)):
        spot = layout.VISIT["dadarc_dine"][i]
        x["act"] = dict(x["act"], kind="look", x=spot["x"], z=spot["z"], path=None, place=None, until=e.t + 1e6)
        x["needs"], x["needs_t"], x["money"], x["queue"] = dict(food=80.0, rest=90.0, company=60.0, purpose=80.0), e.t, 3000, []
    for x, y in ((a, b), (b, a)):
        e.feel(x, y, 9)
    assert social.bond(e.s, a["id"], b["id"])
    a["needs"]["food"], a["empty_since"], a["act"]["until"] = 0.0, e.t - 3000 * e.minute, e.t
    met = False
    for _ in range(1500):
        asyncio.run(live(e, 1))
        met = met or a["act"]["kind"] == "hospital" and "bedside" in b["act"]["label"] and a["act"]["place"] == b["act"]["place"] == k
        if met and "bedside" not in b["act"]["label"]:
            break
    assert met, (a["act"], b["act"])
    assert any("sat with me" in m["text"] for m in a["memories"]) and any("in hospital" in m["text"] for m in b["memories"])
    assert state.needs_at(a, e.t)["company"] > 60


def test_a_restaurant_keeps_its_hours():
    k = layout.TABLES[0]
    assert not layout.is_open(k, 6.5) and layout.is_open(k, 13) and not layout.is_open(k, 23.9)
    assert layout.is_open("phoenix", 12) and not layout.is_open("phoenix", 10) and layout.is_open("dadarc_station", 3)


def test_people_eat_out_and_shop_in_the_streets(make):
    e = make(5)
    a = next(iter(e.s["agents"].values()))
    k = "dadarc_dine"
    p, spot = layout.PLACES[k], layout.VISIT["dadarc_dine"][0]
    e.t += (13 - e.hour) % 24 * 60 * e.minute
    a["act"] = dict(a["act"], kind="look", x=spot["x"], z=spot["z"], path=None, place=None, until=e.t + .5)
    a["needs"], a["needs_t"], a["money"] = dict(food=40.0, rest=90.0, company=80.0, purpose=80.0), e.t, 6000
    assert k in e.food_places(a) and set(e.food_places(a)) <= {x for x in e.s["shops"] if layout.PLACES[x]["area"] == p["area"]} | set(e.s["things"])
    before, till = a["money"], e.s["shops"][k]["till"]
    e.host_party = lambda *q: None  # on New Year's Day somebody with money gives a party, and it may be this one
    e.start_eat(a, k, {})
    for _ in range(400):
        asyncio.run(live(e, 1))
        if a["act"].get("anim") == "eat":
            break
    assert a["act"]["place"] == k and p["name"] in a["act"]["label"], a["act"]
    price = e.s["shops"][k]["price"]
    assert a["money"] == before - price and e.s["shops"][k]["till"] >= till and state.needs_at(a, e.t)["food"] > 60


def test_who_has_money_thinks_of_dinner(make):
    """In the evening, not only when hungry."""
    import random
    e = make(5)
    a = next(iter(e.s["agents"].values()))
    spot = layout.VISIT["dadarc_dine"][0]
    a["act"] = dict(a["act"], kind="look", x=spot["x"], z=spot["z"], path=None)
    a["money"], a["debt"] = 6000, 0
    foods, needs = [k for k in layout.AT["dadarc"] if layout.SHOPS[k][0] in layout.FOOD], dict(food=62, rest=80, company=80, purpose=80)
    picks = Counter(q["target"] for i in range(600) if (q := routines.choose(random.Random(i), e.s, a, needs, 20.0, [], foods))["action"] == "eat")
    assert picks and set(picks) <= set(layout.TABLES)
    assert not [1 for i in range(200) if routines.choose(random.Random(i), e.s, a, needs, 16.5, [], foods)["action"] == "eat"]


def test_two_friends_come_to_the_same_table(make):
    e = make(7)
    a, b = list(e.s["agents"].values())[:2]
    k = "dadarc_dine"
    e.t += (13 - e.hour) % 24 * 60 * e.minute
    for i, x in enumerate((a, b)):
        spot = layout.VISIT[k][i]
        x["act"] = dict(x["act"], kind="look", x=spot["x"], z=spot["z"], path=None, place=None, until=e.t + 1e6)
        x["needs"], x["needs_t"], x["money"], x["queue"] = dict(food=45.0, rest=90.0, company=40.0, purpose=80.0), e.t, 6000, []
    steps = tasks.read(e.s, a, f"Have dinner with {b['name']}", e.pos(a)[:2])
    assert steps == [dict(steps[0], kind="eat", target="table", mate=b["id"])] and b["name"] in tasks.say(e.s, steps[0])
    assert e.comes_along(a, b, k)
    b["money"] = layout.SHOPS[k][1] - 1
    assert not e.comes_along(a, b, k), "nobody is asked to a table they cannot pay for"
    b["money"] = 6000
    e.start_eat(a, k, dict(mate=b["id"]))
    met = False
    for _ in range(300):
        asyncio.run(live(e, 1))
        met = met or all(x["act"].get("anim") == "eat" and x["act"]["place"] == k for x in (a, b))
        if met:
            break
    assert met and b["name"].split()[0] in a["act"]["label"] and a["name"].split()[0] in b["act"]["label"]
    assert state.needs_at(a, e.t)["company"] > 50


def test_plain_words_for_a_meal_and_for_shopping(make):
    e = make(5)
    a = next(iter(e.s["agents"].values()))
    read = lambda words: [(q["kind"], q["target"]) for q in tasks.read(e.s, a, words, e.pos(a)[:2]) or []]
    name = layout.PLACES["dadarc_dine"]["name"]
    assert read(f"Eat at {name}") == read(f"Have dinner at {name}") == [("eat", "dadarc_dine")]
    assert read("Go out for dinner") == read("Have lunch at a restaurant") == [("eat", "table")]
    assert read("Eat something") == [("eat", "")] and read("Go to the garden")[0][0] == "go" and "trade" not in layout.PLACES[read("Go to the garden")[0][1]]
    assert read("Go shopping for a saree") == [("buy", "saree")] and read("Go shopping")[0][0] == "buy"
    assert read("Open a restaurant called Morning Leaf")[0][0] == "build"


def test_who_stands_at_work_stays_for_the_next_shift(make):
    e = make(9)
    a = next(iter(e.s["agents"].values()))
    k = next(k for k, p in DOORS.items() if p["trade"] == "f" and p["area"] == "grantroad" or p["trade"] == "f")
    e.t += (14 - e.hour) % 24 * 60 * e.minute
    spot = layout.WORK[k][0]
    a["job"], a["money"] = "tailor", 5000
    a["act"] = dict(a["act"], kind="look", x=spot["x"], z=spot["z"], path=None, place=k)
    e.start_work(a, "", {})
    assert layout.act_at(a["act"]) == (spot["x"], spot["z"])


@pytest.mark.skipif(not shutil.which("node") or not (ROOT / "web/node_modules/rolldown").exists(), reason="node or the packages of the page are not installed")
def test_a_hospital_has_a_bed_and_an_office_its_desks():
    """The rooms that the browser makes there have what the people of the city need."""
    r = subprocess.run(["node", str(Path(__file__).with_name("care.mjs")), "doors"], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0 and "BAD" not in r.stdout, r.stdout + r.stderr[-800:]
