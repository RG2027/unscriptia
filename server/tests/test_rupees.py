"""Rupees in place of coins: the prices of Mumbai, and how a city that counted in coins goes over without anybody losing anything."""
import asyncio
import copy
import gzip
import json
import re
import shutil
import sqlite3
import subprocess
from pathlib import Path

import pytest
from conftest import live
from test_world import coins as wealth, replay

from unscriptia.config import Config
from unscriptia.store.db import Store
from unscriptia.world import kit, layout, life, prices, rules, state

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def old(make, tmp_path):
    """A city of 48 people after seven days with coins, as the server kept it: (what was, the engine that wakes up with it)."""
    d = json.loads(gzip.decompress((Path(__file__).with_name("coins.json.gz")).read_bytes()))
    s = Store(Config(data=tmp_path).data, "test-secret")
    s.set_meta("map", layout.MAP)
    s.set_meta("born", "real")
    s.append([dict(e, ts=e["ts"]) for e in d["events"]])
    s.save_snapshot(copy.deepcopy(d["state"]))
    s.close()
    return d, make(2)


def test_everybody_keeps_what_it_was_worth(old):
    d, e = old
    was, n = d["state"], prices.COIN
    assert was.get("rupees") is None and e.s["rupees"] and len(was["agents"]) == 48
    for k, a in was["agents"].items():
        b = e.s["agents"][k]
        assert b["money"] == a["money"] * n and b["debt"] == a["debt"] * n, a["name"]
        assert (b["loan"] or {}).get("left", 0) == (a["loan"] or {}).get("left", 0) * n and (b["flat"] or {}).get("price", 0) == (a["flat"] or {}).get("price", 0) * n
        assert (b["project"] or {}).get("coins", 0) == (a["project"] or {}).get("coins", 0) * n and all(b[q] == a[q] for q in ("name", "sentence", "job", "home", "items", "certs", "car", "family", "born", "opinions", "traits"))
        wish, now = a["inner"].get("wish"), b["inner"].get("wish")
        assert not wish or (now["cost"], now["saved"]) == (wish["cost"] * n, wish["saved"] * n)
    for k, x in was["shops"].items():
        assert e.s["shops"][k]["till"] == x["till"] * n and e.s["shops"][k]["stock"] == x["stock"]
    assert {k: x["till"] for k, x in e.s["shops"].items() if k not in was["shops"]} == {k: t for k, (_, _, _, t) in layout.SHOPS.items() if k not in was["shops"]}, "a shop that is new gets as much as it always had"
    assert {k: x["price"] for k, x in e.s["land"].items()} == {k: x["price"] * n for k, x in was["land"].items()} and set(e.s["things"]) == set(was["things"])
    assert any(a["loan"] for a in was["agents"].values()) and any(a["flat"] for a in was["agents"].values()) and was["land"] and was["things"] and any(a["debt"] for a in was["agents"].values())


def test_the_city_as_it_was_stays_in_a_copy(old):
    d, e = old
    kept = list((e.store.folder / "backups").glob("before-rupees-*.sqlite3"))
    assert len(kept) == 1
    for _ in range(9):
        e.store.backup(keep=1)
    assert kept[0].exists(), "it is never thrown away"
    db = sqlite3.connect(kept[0])
    was = json.loads(db.execute("SELECT state FROM snapshots ORDER BY seq DESC LIMIT 1").fetchone()[0])
    assert {k: a["money"] for k, a in was["agents"].items()} == {k: a["money"] for k, a in d["state"]["agents"].items()} and not db.execute("SELECT 1 FROM events WHERE type='rupees'").fetchone()
    db.close()


def test_what_one_lives_on_costs_no_more_than_before(old):
    """A hundred rupees for a coin: food, fares, the room and everything that people save for cost no more of them than they did."""
    d, e = old
    for k, x in d["state"]["shops"].items():
        assert x["item"] not in layout.FOOD and "ticket" not in x["item"] or e.s["shops"][k]["price"] <= x["price"] * prices.COIN, (k, x, e.s["shops"][k])
    assert rules.RENT <= 5 * prices.COIN and rules.UPKEEP <= prices.COIN and life.flat_price("virar") <= 80 * prices.COIN and life.WEDDING <= 30 * prices.COIN and kit.KIT["stall"][1] <= 20 * prices.COIN and life.COURSES["cooking"][3] <= 4 * prices.COIN


def test_it_happens_once_and_the_log_adds_up(old, make, tmp_path):
    d, e = old
    first = copy.deepcopy(e.s)
    e.store.close()
    again = make(2)
    assert again.s["rupees"] == first["rupees"] and wealth(again.s) == wealth(first) and sum(x["type"] == "rupees" for x in again.store.events()) == 1
    asyncio.run(live(again, 2000))
    assert wealth(again.s) == wealth(first), "the city goes on, and no rupee comes from nowhere"
    again.commit()
    s = state.upgrade(copy.deepcopy(d["state"]))
    for ev in again.store.events(s["seq"]):
        state.apply(s, ev)
    assert s == again.s, "the log tells it all"


def test_words_and_the_log_speak_of_rupees(old):
    d, e = old
    said = json.dumps([[a[k] for k in ("memories", "diary", "goal", "plan", "thought")] for a in e.s["agents"].values()], ensure_ascii=False)
    assert re.search(r"\d coins", json.dumps(d["state"]["agents"])) and not re.search(r"\d coins?\b", said) and "₹" in said
    pay = next(x for x in reversed(d["events"]) if x["type"] == "money" and x["agent"] in e.s["agents"] and x["data"]["from"] == x["agent"])
    line = next(x for x in e.store.log(pay["agent"], money=True, limit=200) if x["seq"] == pay["seq"])
    assert line["data"]["amount"] == pay["data"]["amount"] * prices.COIN, "a payment of last week, in the money of today"
    a = e.s["agents"][pay["agent"]]
    e.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": 7, "why": "a test"})
    e.commit()
    assert e.store.log(a["id"], money=True)[0]["data"]["amount"] == 7
    assert prices.told("I saw a guitar. 24 coins. One day. 1 coin, 3 more coins, and arcade coins") == "I saw a guitar. ₹2,400. One day. ₹100, ₹300 more, and arcade coins"


def test_a_new_city_begins_with_rupees(make):
    e = make()
    assert e.s["rupees"] == 0 and e.store.coins == 0 and {a["money"] for a in e.s["agents"].values()} == {life.START} and not [x for x in e.store.events() if x["type"] == "rupees"]
    asyncio.run(live(e, 900))
    e.commit()
    assert replay(e.store) == e.s


def test_what_things_cost():
    at = {i: {p for j, p, *_ in layout.SHOPS.values() if j == i} for i in ("vada pav", "cutting chai", "thali", "film ticket", "platform tea")}
    assert at["vada pav"] <= set(range(14, 29)) and at["platform tea"] == {10} and max(at["cutting chai"]) <= 15 and at["film ticket"] <= set(range(150, 310)) and min(at["thali"]) >= 90
    assert all(p > 0 for i, p, *_ in layout.SHOPS.values() if i) and not {i for i, *_ in layout.SHOPS.values() if i} - set(prices.REAL), "every thing in a shop has a price of its own"
    fare = layout.RAIL.fare
    assert [fare("churchgate", k) for k in ("dadar2", "bandra2", "andheri", "borivali2", "virar")] == [5, 10, 10, 10, 15], "as on the real second class"
    assert fare("andheri", "ghatkopar") == 30 and prices.pillion(1500) == 15 and prices.pillion(900) == 15
    assert rules.FINES["ticket"] == 500 and 544 <= 3 * life.WAGE and life.SKILLED > life.WAGE, "three shifts bring more than the legal minimum for a day"
    assert [prices.rs(n) for n in (0, 999, 1000, 99999, 120000, 12345678, -500)] == ["₹0", "₹999", "₹1,000", "₹99,999", "₹1,20,000", "₹1,23,45,678", "-₹500"]


@pytest.mark.skipif(not shutil.which("node"), reason="node is not installed")
def test_the_page_writes_rupees_the_same_way():
    src = (ROOT / "web/src/rupees.ts").read_text(encoding="utf-8").replace("(n: number)", "(n)")
    many = [0, 7, 999, 1000, 99999, 120000, 12345678, -500]
    r = subprocess.run(["node", "--input-type=module", "-e", src + f"\nconsole.log(JSON.stringify({many}.map(rs)))"], capture_output=True, text=True, timeout=30)
    assert json.loads(r.stdout) == [prices.rs(n) for n in many], r.stderr
