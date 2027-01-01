"""Rickshaws and black and yellow taxis: the meter, the stands, the line and the drivers who say no."""
import math
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from test_events import mine
from unscriptia.world import hire, layout, streets

ROOT = Path(__file__).resolve().parents[2]


def test_the_stands_on_the_page():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([node, str(Path(__file__).with_name("ranks.mjs"))], capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]


def test_the_meter_has_the_rates_of_the_city():
    assert hire.rupees("rickshaw", 800, 12) == hire.rupees("rickshaw", 1500, 12) == 27 and hire.rupees("taxi", 1500, 12) == 33
    assert hire.rupees("rickshaw", 5500, 12) == round(27 + 4 * 18.22) == 100 and hire.rupees("taxi", 5500, 12) == round(33 + 4 * 21.90)
    assert hire.rupees("taxi", 5500, 2) == round((33 + 4 * 21.90) * 1.25) and hire.rupees("taxi", 5500, 5) == hire.rupees("taxi", 5500, 12)
    assert hire.rupees("rickshaw", 1000, 12) == 27, "rupees on the meter are rupees in the pocket"
    page = (ROOT / "web" / "src" / "scene" / "road.ts").read_text(encoding="utf-8")
    auto, taxi = re.search(r"RATES = \{ auto: \[([\d.]+), ([\d.]+)\], taxi: \[([\d.]+), ([\d.]+)\]", page).groups()[:2], re.search(r"taxi: \[([\d.]+), ([\d.]+)\]", page).groups()
    assert tuple(map(float, auto)) == hire.RATES["rickshaw"] and tuple(map(float, taxi)) == hire.RATES["taxi"], "the same meter on the page and in the city"


def test_the_stands_that_people_use_lie_at_a_street():
    assert len(hire.RANKS) > 70 and len(hire.served()) >= 25
    assert {r["taxi"] for r in hire.served()} == {True, False}
    for r in hire.served():
        d, _, at = layout.STREETS[r["area"]].nearest((r["x"], r["z"]), streets.CAR)
        assert d < .2 and hire.stand("taxi" if r["taxi"] else "rickshaw", *at) == r or r["share"], r
    for r in hire.RANKS:
        assert r["taxi"] or layout.cab(r["x"], r["z"]) == "rickshaw", "no rickshaw in the old city"


def at_rank(e, a, taxi=False, off=60):
    """Somebody stands some way from a stand of his kind, and a far place of the same part of the city."""
    for r in hire.served():
        if r["taxi"] != taxi or r["share"] or (layout.cab(r["x"], r["z"]) == "taxi") != taxi:
            continue
        area = layout.area_at(r["x"], r["z"])
        lane = layout.STREETS[area["id"]]
        start = next((lane.nearest((r["x"] + dx, r["z"] + dz), .95)[2] for dx, dz in ((off, 0), (-off, 0), (0, off), (0, -off)) if lane.nearest((r["x"] + dx, r["z"] + dz), .95) and lane.nearest((r["x"] + dx, r["z"] + dz), .95)[0] < 12), None)
        far = max(((p["x"], p["z"]) for p in layout.PLACES.values() if p["area"] == area["id"] and "floor" not in p and math.dist((p["x"], p["z"]), (r["x"], r["z"])) < 2600), key=lambda q: math.dist(q, (r["x"], r["z"])), default=None)
        if start and far and 800 < math.dist(start, far) and hire.stand("taxi" if taxi else "rickshaw", *start) == r:
            a["act"].update(kind="idle", x=start[0], z=start[1])
            return r, far
    raise AssertionError("no such stand")


@pytest.mark.parametrize("taxi", [False, True])
def test_one_walks_to_the_stand_waits_and_pays_what_the_meter_says(make, taxi):
    e = make()
    a = mine(e)
    a["money"] = 8000
    r, far = at_rank(e, a, taxi)
    e.t += ((18.5 - e.hour) % 24) * 60 * e.minute
    e.waved_off = lambda *_: False
    seen, paid = [], []
    emit = e.emit
    e.emit = lambda kind, who, d=None, *rest: (paid.append(d) if kind == "money" and who == a["id"] and "meter" in d.get("why", "") else None, emit(kind, who, d, *rest))[1]
    e.walk(a, *far, "going far", [], None)
    for _ in range(8):
        act = a["act"]
        seen.append(act["label"])
        if act.get("by"):
            break
        e.t = act["until"] + .1
        queue = a["queue"]
        assert queue and queue[0]["do"] == "walk", seen
        e.do_walk(a, queue[0], queue[1:])
    assert any("walking to the" in x and "stand" in x.lower() for x in seen) and any(x.startswith("in the line at the") for x in seen) and a["act"]["by"] == "auto", seen
    metres, kind = layout.length(a["act"]["path"]), "taxi" if taxi else "rickshaw"
    assert len(paid) == 1 and paid[0]["amount"] == hire.rupees(kind, metres, 18.5) and paid[0]["why"] == hire.receipt(kind, metres, 18.5), "paid once, what the meter says"
    assert a["money"] == 8000 - paid[0]["amount"]


def test_a_driver_says_no_once_and_only_to_a_short_way_in_the_rush(make):
    e = make()
    a = mine(e)
    e.r.random = lambda: .01
    e.t += ((9 - e.hour) % 24) * 60 * e.minute
    assert e.waved_off(a, "rickshaw", 900) and not e.waved_off(a, "rickshaw", 900) and not e.waved_off(a, "rickshaw", 3000) and not e.waved_off(a, "taxi", 900)
    e.t += 5 * 60 * e.minute
    assert not e.waved_off(a, "rickshaw", 900), "not at two in the afternoon"


def test_who_takes_a_taxi_in_the_suburbs(make):
    e = make()
    a = mine(e)
    poor, rich = [e.cab_for(dict(id=f"a{k}", money=m), -30000, 0) for k in range(8) for m in (2000,)], [e.cab_for(dict(id=f"a{k}", money=9000), -30000, 0) for k in range(8)]
    assert set(poor) == {"rickshaw"} and rich.count("taxi") == 2 and e.cab_for(a, -9000, 0) == "taxi"
