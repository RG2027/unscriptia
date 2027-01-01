"""The flower market at Dadar and the line before Siddhivinayak: the hours, the way of the line, and somebody of the city who stands in it."""
import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest

from test_events import mine
from unscriptia.world import darshan

ROOT = Path(__file__).resolve().parents[2]


def node(*args, **more):
    exe = shutil.which("node")
    if not exe or not (ROOT / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([exe, *map(str, args)], capture_output=True, text=True, timeout=100, **more)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
    return r.stdout


def test_the_server_has_the_line_of_the_page():
    node(ROOT / "tools" / "city" / "darshan.mjs", "--check")


def test_flowers_and_line_on_the_page():
    asks = [[d, h / 7, n] for d in range(7) for h in range(0, 171, 5) for n in (0, 40, 300)]
    mine_ = [[darshan.served(d, h), darshan.length(d, h), darshan.when(d, darshan.served(d, h) + n)] for d, h, n in asks]
    print(node(ROOT / "server" / "tests" / "bloom.mjs", input=json.dumps(dict(asks=asks, mine=mine_))))


def tuesday(e, a, hour, weekday=2, at=None):
    e.t += ((hour - e.hour) % 24) * 60 * e.minute
    while e.day() % 7 != weekday:
        e.t += 1440 * e.minute
    x, z = at or darshan.WAY[-1]
    a["act"] = dict(kind="look", x=x, z=z, face=0, pose="stand", until=e.t, t0=e.t, label="", place=None)
    a["queue"], a["needs_t"], a["money"] = [], e.t, max(a["money"], 6000)
    a["needs"].update(food=95.0, rest=95.0)


def live(e, a, most=20):
    seen = []
    for _ in range(most):
        seen.append((a["act"]["label"], round(a["act"]["until"] - e.t, 1), (a["act"]["x"], a["act"]["z"]), a["act"].get("ride")))
        if not a["queue"]:
            return seen
        e.t = a["act"]["until"] + .01
        q = a["queue"]
        getattr(e, "do_" + q[0]["do"])(a, q[0], q[1:])
    raise AssertionError(seen)


def test_the_whole_line_from_its_end_to_the_door(make):
    e = make()
    a = mine(e)
    tuesday(e, a, 9)
    before = a["money"]
    e.do_line(a, {}, [])
    assert a["money"] == before - darshan.OFFERING and "end of the line" in a["act"]["label"]
    seen = live(e, a)
    labels = [s[0] for s in seen]
    assert "standing in the Tuesday line at Siddhivinayak" in labels and "with folded hands before Ganpati at Siddhivinayak" in labels, labels
    line = next(s for s in seen if "Tuesday line" in s[0])
    assert 60 < line[1] / e.minute < 200, line  # an hour to three of the city
    assert math.dist(line[2], darshan.WAY[0]) < 1
    assert math.dist(seen[-1][2], darshan.TEMPLE["out"][-1]) < 1


def test_short_on_other_days_and_closed_at_night(make):
    e = make()
    a = mine(e)
    tuesday(e, a, 9, weekday=4)
    e.do_line(a, {}, [])
    line = next(s for s in live(e, a) if "standing in the line" in s[0])
    assert line[1] < 40 * e.minute
    tuesday(e, a, 23, weekday=4)
    assert not e.before_door(a)
    e.do_line(a, {}, [])
    assert "too long" in e.mem(a["id"])["last"]


def test_two_never_hold_the_same_ticket_and_nobody_calls_them_away(make):
    e = make()
    a, b = mine(e), mine(e, name="Tara Test", owner="u2")
    tuesday(e, a, 10)
    b["act"], b["queue"] = dict(a["act"]), []
    e.do_stand_line(a, {}, [])
    e.do_stand_line(b, {}, [])
    assert a["act"]["ride"]["queue"] != b["act"]["ride"]["queue"]
    assert not e.approachable(a) and not e.approachable(b)


def test_it_comes_to_mind_on_a_tuesday_and_by_name(make):
    e = make()
    a = mine(e)
    went, e.own_luck = 0, lambda *_: e.r
    for i in range(300):
        tuesday(e, a, 9)
        e.mem(a["id"]).pop("darshan", None)
        went += e.by_darshan(a)
    assert 10 < went < 90, went
    tuesday(e, a, 9)
    e.start_walk(a, "Siddhivinayak temple", {})
    assert "Siddhivinayak" in a["act"]["label"] or any(q["do"] == "line" for q in a["queue"]), (a["act"], a["queue"])


def test_the_night_after_a_tuesday_still_belongs_to_it():
    assert darshan.hours(2)[-1][1] == 24.5 and darshan.served(2, 24.5) == darshan.served(2, 30)
    assert darshan.when(2, darshan.served(2, 24.5) + 1) is None
    assert darshan.served(2, 5.2) == darshan.served(2, 4.75) and darshan.length(2, 9) > 4 * darshan.length(4, 9)
