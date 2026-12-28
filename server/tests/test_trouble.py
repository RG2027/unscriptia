"""What goes wrong in the city, and what people do about it."""
import math
import shutil
import subprocess
from pathlib import Path

import pytest
from test_courts import ready as courts_ready
from test_heart import at_hour
from test_places import someone
from test_shades import feels, ready

from unscriptia.mind import routines
from unscriptia.world import layout, trouble


def test_the_places_and_words_are_there_for_every_kind():
    assert set(trouble.WATER) <= set(layout.AREA) and len(trouble.WATER) >= 10
    assert set(trouble.HEADS) == set(trouble.OVER) == set(trouble.WORRY) == {"flood", *trouble.KINDS} and set(trouble.HEADS) <= set(routines.TALK)
    text = open(trouble.__file__, encoding="utf-8").read().lower()
    assert not any(w in text for w in ("health\"", "hospitalised", "suicid", '"money"')), "trouble costs time, not health and not coins"


def test_water_stands_only_after_an_hour_of_real_rain(make):
    e, _ = ready(make)
    e.r.random = lambda: .05
    e.s["weather"], e.s["air"] = "clear", None
    for _ in range(30):
        e.trouble_at = 0
        e.troubles()
    assert not any(x["kind"] == "flood" for x in e.s["troubles"].values())
    e.s["weather"], e.s["air"] = "rain", dict(much=.8, temp=26, wind=5)
    seen = []
    for _ in range(12):
        e.trouble_at = 0
        e.troubles()
        seen.append(any(x["kind"] == "flood" for x in e.s["troubles"].values()))
    assert not any(seen[:3]) and seen[-1]
    x = next(x for x in e.s["troubles"].values() if x["kind"] == "flood")
    assert x["name"] == trouble.WATER[x["area"]] and any("carry their shoes" in n["text"] for n in e.s["news"])


def test_no_rickshaw_drives_into_the_water(make):
    e, a, _, k = someone(make, "cinema", 12)
    area = e.area(a)
    assert e.rickshaw(a, area, 900) > 0
    e.goes_wrong("flood", area["id"], "the subway", 60)
    assert e.rickshaw(a, area, 900) == 0 and e.pillion(a, 600) == 0 and e.bus(a, 1500) == 0 and feels(e, a, "worry") > 5


def test_a_power_cut_shuts_shops_and_brings_people_outside(make):
    e, a, _, k = someone(make, "market", 12)
    here = e.area(a)["id"]
    shop = next(s for s in layout.AT[here] if "trade" in layout.PLACES[s] and layout.PLACES[s]["trade"] not in "HPJL" and e.open_now(s))
    station = f"police_{here}" if f"police_{here}" in layout.VENUES else None
    x = e.goes_wrong("power", here, "x", 60)
    assert not e.open_now(shop) and (station is None or e.open_now(station))
    e.r.random = lambda: .1
    company = e.needs(a)["company"] if hasattr(e, "needs") else 0
    assert e.by_trouble(a) and a["queue"][0]["do"] == "helped"
    e.do_helped(a, a["queue"][0], [])
    assert e.needs(a)["company"] >= company
    e.t = x["until"] + 1
    e.trouble_at = 0
    e.r.random = lambda: .99
    e.troubles()
    assert not e.s["troubles"] and e.open_now(shop) and any("power is back" in n["text"] for n in e.s["news"])


def test_people_let_one_packed_train_go_and_take_the_next(make):
    e, a, _, k = someone(make, "cinema", 12)
    e.goes_wrong("local", e.area(a)["id"], "Western line", 60)
    e.r.random = lambda: .1
    step = dict(do="board", to="dadar2", track=1, spot=None, then={})
    assert e.packed(a, step) and a["act"]["kind"] == "wait" and a["queue"] == [step] and "why_late" in e.mem(a["id"])
    assert not e.packed(a, step), "only once"


@pytest.mark.parametrize("seed", [3])
def test_some_days_with_trouble_end_well(make, seed):
    e, people = courts_ready(make, seed=seed)
    kinds, emit = [], e.emit
    e.emit = lambda kind, who, data, *q, **w: (kinds.append(data["trouble"]["kind"]) if kind == "trouble" else None, emit(kind, who, data, *q, **w))[1]
    for _ in range(3 * 14400):
        e.tick(2.0)
    assert 2 <= len(kinds) <= 16 and len(e.s["troubles"]) <= 5
    assert all(x["until"] > e.t - 20 * e.minute for x in e.s["troubles"].values())


def test_an_old_world_gets_the_list_and_the_page_sees_it(make):
    from unscriptia.world import state
    e, a, _, _ = someone(make, "cinema", 12)
    e.goes_wrong("taps", e.area(a)["id"], "Dadar", 60)
    assert list(state.public_state(e.s, e.t)["troubles"].values())[0]["kind"] == "taps"
    s = {k: v for k, v in e.s.items() if k != "troubles"}
    state.upgrade(s)
    assert s["troubles"] == {}
    at_hour(e, 9)


def test_water_stands_where_it_really_does(make):
    """At the subways and crossings that Mumbai knows from every monsoon, not on the platforms."""
    e, _ = ready(make)
    assert set(trouble.LOW) == set(trouble.WATER)
    for area, (x, z) in trouble.LOW.items():
        w = e.goes_wrong("flood", area, trouble.WATER[area], 90)
        assert (w["x"], w["z"]) == (x, z) and 100 < math.dist((x, z), (layout.AREA[area]["platform"]["x"], layout.AREA[area]["platform"]["z"])) < 1600
    p = layout.AREA["dadarc"]["platform"]
    assert e.goes_wrong("local", "dadarc", "Central line", 60)["x"] == round(p["x"], 1)


def test_nothing_drives_through_deep_water():
    node = shutil.which("node")
    if not node or not (Path(__file__).parents[2] / "web/node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([node, str(Path(__file__).with_name("woes.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.stdout.strip() == "all good", r.stderr
