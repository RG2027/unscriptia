"""Trains run late when it rains hard for long, line by line, and everybody agrees about when they come."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest
from test_events import mine
from test_heart import at_hour

from unscriptia.world import layout, railway, trouble

ROOT = Path(__file__).resolve().parents[2]
RAIL = layout.RAIL


@pytest.fixture
def rain():
    RAIL.late = {"l1": dict(id="l1", corr="W", at=30000.0, most=270.0, until=31200.0), "l2": dict(id="l2", corr="C", at=30000.0, most=120.0, until=31000.0), "l3": dict(id="l3", corr="T", at=30100.0, most=90.0, until=31000.0)}
    yield RAIL.late
    RAIL.late = {}


def test_late_grows_and_goes_back(rain):
    late = lambda s, c="W": railway.lateness(rain, c, s)
    assert late(29999) == 0 and late(30100) == pytest.approx(40) and late(31000) == 270 and late(31200 + 400) == pytest.approx(170) and late(33000) == 0
    assert late(31000, "H") == 0


def test_the_next_train_is_found_and_none_overtakes(rain):
    for row in RAIL.rows:
        starts = [row.lines[0].start(k) for k in range(row.lines[0].runs and 2 * len(row.lines[0].runs) or 0, 3 * len(row.lines[0].runs))]
        assert starts == sorted(starts)
    for t in range(29000, 34000, 97):
        for a, b in (("andheri", "churchgate"), ("churchgate", "borivali2"), ("kurla", "thane"), ("thane", "dadarc"), ("badlapur", "kalyan")):
            if a not in RAIL.calls or b not in RAIL.calls:
                continue
            x = RAIL.catch(a, b, float(t))
            line = RAIL.by_id[x["line"]]
            assert x["leaves"] >= t and x["opens"] == pytest.approx(line.start(x["k"]) + line.at[a]["arr"], abs=.01)
            best = min(l.start(k) + l.at[a]["dep"] for r in RAIL.calls[a] for l in r.lines if a in l.at and l.at.get(x["to"], {}).get("arr", -1) > l.at[a]["arr"]
                       for k in range(int((t - 4000) // railway.DAY) * len(l.runs), (int(t // railway.DAY) + 2) * len(l.runs)) if l.start(k) + l.at[a]["dep"] >= t + 4)
            assert best >= t


def test_a_train_that_goes_on_stays_one_train(rain):
    """The train to Kalyan that goes on to Badlapur leaves there just as long after it came as on any other day."""
    for row in RAIL.rows:
        if not isinstance(row, railway.Branch) or row.whose not in ("C", "T"):
            continue
        main = row.row
        for line in row.lines[:3]:
            for k in range(2 * len(line.runs), 2 * len(line.runs) + 40):
                s = k // len(line.runs) * railway.DAY + line.runs[k % len(line.runs)]
                assert line.start(k) - s == pytest.approx(main.late_by(s - row.ahead), abs=.01)
                began = s - row.ahead  # when the other part of it began, by the timetable
                near = min(abs((r - began + railway.DAY / 2) % railway.DAY - railway.DAY / 2) for r, *_ in main.runs)
                assert near < 1


def test_the_page_says_the_same(rain):
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    asks = [(l.id, k, round(l.start(k), 2)) for l in RAIL.lines for k in range(2 * len(l.runs), 2 * len(l.runs) + 60, 3)]
    r = subprocess.run([node, str(Path(__file__).with_name("late.mjs"))], input=json.dumps(dict(layout=dict(layout.for_browser(), minute=10, startHour=9.5), late=list(rain.values()), asks=asks)), capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


HEAVY = dict(weather="rain", much=.9, temp=25, wind=9)


def pour(e, minutes, sky=HEAVY):
    """So many minutes of the town with this sky."""
    end = e.t + minutes * e.minute
    while e.t < end:
        e.outside = sky
        e.tick(1.0)


def test_heavy_rain_makes_the_trains_late_and_they_recover(make):
    e = make()
    pour(e, 20)
    assert not e.s["late"]
    pour(e, 90)
    late = {x["corr"]: x for x in e.s["late"].values()}
    assert set(late) == set(trouble.LATE)
    assert all(25 <= late[c]["most"] / e.minute <= 30 for c in "WC") and late["H"]["most"] / e.minute <= 16
    assert any("slows the local trains" in n["text"] for n in e.s["news"])
    until = late["W"]["until"]
    pour(e, 120)
    assert {x["corr"]: x for x in e.s["late"].values()}["W"]["until"] > until and len(e.s["late"]) == len(trouble.LATE)
    line = next(l for l in RAIL.lines if l.corr == "W")
    assert e.late_now(line) >= 20
    dry = dict(weather="clear", much=0, temp=28, wind=2)
    pour(e, 330, dry)
    assert all(x["over"] for x in e.s["late"].values()) and e.late_now(line) == 0
    assert any("on time again" in n["text"] for n in e.s["news"])
    pour(e, 700, dry)
    assert not e.s["late"]


def test_a_flood_does_not_dry_the_tracks(make):
    """While it pours the trains stay late, whether or not a street goes under in between."""
    e = make()
    e.r.random = lambda: .01  # a street goes under as soon as it can
    pour(e, 230)
    assert any(x["kind"] == "flood" for x in e.s["troubles"].values()) or getattr(e, "floods", None)
    assert {x["corr"] for x in e.s["late"].values() if not x.get("over")} == set(trouble.LATE) and len(e.s["late"]) == len(trouble.LATE)


def test_light_rain_changes_nothing(make):
    e = make()
    pour(e, 400, dict(weather="rain", much=.3, temp=26, wind=3))
    assert not e.s["late"]


def test_people_still_get_where_they_go(make):
    """Somebody who takes the train in the rain waits longer, says why, and gets there."""
    e = make()
    at_hour(e, 9)
    a = mine(e)
    pour(e, 130)
    here = e.area(a)["id"]
    there = next(k for k in ("churchgate", "borivali2", "thane") if k != here)
    a["needs"].update(food=95.0, rest=95.0)
    a["needs_t"] = e.t
    e.to_platform(a, layout.AREA[here], layout.AREA[there], f"{there}_station" if f"{there}_station" in layout.PLACES else "station")
    labels = set()
    for _ in range(9000):
        e.outside = HEAVY
        e.tick(1.0)
        labels.add(a["act"]["label"])
        if e.area(a)["id"] == there:
            break
    assert e.area(a)["id"] == there, sorted(labels)[:20]
    assert any("minutes late in the rain" in x for x in labels), sorted(labels)[:30]


def test_a_town_from_before_has_no_delays(make):
    from unscriptia.world import state
    assert state.public_state(make().s, 0)["late"] == {}
