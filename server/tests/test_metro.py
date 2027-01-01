"""The people of the city take metro line 1 (server/unscriptia/world/metro.py), and the page draws them in the same train (web/src/scene/tube.ts)."""
import json
import math
import os
import shutil
import subprocess
from pathlib import Path

import pytest
from test_city import person, run

from unscriptia.world import layout, railway

ROOT = Path(__file__).resolve().parents[2]
METRO = layout.METRO


def test_the_short_way_from_andheri_to_ghatkopar():
    way = layout.RAIL.way("andheri", "ghatkopar", 1000.0)
    assert len(way) == 1 and way[0]["metro"][0] == -1 and way[0]["to"] == "ghatkopar"
    assert layout.RAIL.ride_time("andheri", "ghatkopar") < 1000, "a quarter of an hour, and not by way of Dadar"
    far = layout.RAIL.way("borivali2", "thane", 1000.0)
    assert ["metro" in x for x in far] == [False, True, False] and layout.RAIL.fare("andheri", "ghatkopar") == 30
    assert not [x for x in layout.RAIL.way("dadar2", "churchgate", 1000.0) if "metro" in x]


def test_its_trains_run_when_the_real_ones_do():
    for a, b in (("andheri", "ghatkopar"), ("ghatkopar", "andheri")):
        noon, x = (12 - 8) * railway.HOUR, None
        for i in range(60):
            x = METRO.board(a, b, noon + i * 7)
            assert x["leaves"] >= noon + i * 7 + 4 and x["leaves"] - x["opens"] == 18 and x["leaves"] - noon - i * 7 < 430
        assert 750 < x["arrives"] - x["leaves"] < 850
        night = METRO.board(a, b, (2 - 8) % 24 * railway.HOUR)
        assert 5.4 < (night["leaves"] / railway.HOUR + 8) % 24 < 6.7, "the first one comes after half past five"
        for s in METRO.stops:
            for side in ("1", "-1"):
                assert len(s[side]["marks"]) == 8 and {m[2] for m in s[side]["marks"]} == {1, 2}


def trip(e, a, start, goal):
    """Somebody goes from one part of the city to another. All that they do on the way."""
    p, q = layout.AREA[start]["platform"], layout.AREA[goal]["platform"]
    spot = layout.VISIT[f"{start}_station"][0]
    a["act"] = dict(a["act"], kind="look", x=spot["x"], z=spot["z"], path=None, ride=None, by=None, place=None, until=e.t)
    a["needs"], a["needs_t"], a["money"], a["command"], a["ticket"] = dict(food=95.0, rest=95.0, company=90.0, purpose=90.0), e.t, 6000, "", None
    done, emit = [], e.emit
    e.emit = lambda kind, who=None, data=None, *r, **w: (done.append(dict(data, kind=kind if kind == "walk" else data["kind"], t0=e.t)) if kind in ("walk", "act") and who == a["id"] else None, emit(kind, who, data, *r, **w))[1]
    e.walk(a, q["x"], q["z"], "going there", [dict(do="act", kind="look", label="there at last", seconds=50)])
    run(e, a, lambda: a["act"]["label"] == "there at last", 6000)
    e.emit = emit
    assert math.dist(e.pos(a)[:2], (q["x"], q["z"])) < 60 and p is not q
    return done


@pytest.mark.parametrize("start,goal", [("andheri", "ghatkopar"), ("ghatkopar", "andheri"), ("andheri", "thane")])
def test_somebody_takes_it(make, tmp_path, start, goal):
    e = make(5)
    a = person(e, start)
    if layout.HOMES[a["home"]]["area"] != start:
        a = next(iter(e.s["agents"].values()))
    e.t += (12 - e.hour) % 24 * 60 * e.minute
    done = trip(e, a, start, goal)
    words = [x["label"] for x in done]
    ride = next(x for x in done if x.get("ride") and x["ride"].get("metro"))
    climbs = [x for x in done if x.get("ride") and x["ride"].get("steps")]
    assert ride["kind"] == "ride" and ride["label"] == "on the metro to " + layout.AREA["andheri" if start == "ghatkopar" else "ghatkopar"]["platform"]["name"], words
    assert len(climbs) == 2 and climbs[0]["ride"]["steps"][-1][2] > 12 and climbs[1]["ride"]["steps"][-1][2] < .2
    assert a["ticket"] is None and a["money"] < 6000
    # every step begins where the last one ended
    for x, y in zip(done, done[1:]):
        if y["kind"] != "walk" and x["kind"] != "walk" and x.get("up") and y.get("up"):
            at = y["ride"]["a"] if y.get("ride") and y["ride"].get("a") else y["ride"]["steps"][0][:2] if y.get("ride") else (y["x"], y["z"])
            assert math.dist((x["x"], x["z"]), at) < .1, (x["label"], y["label"])
    node = shutil.which("node")
    if not node or not (ROOT / "web/node_modules/rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    acts = [x for x in done if x.get("ride") and (x["ride"].get("metro") or x["ride"].get("steps"))]
    told = dict(acts=acts, starts={str(w): METRO.starts[w] for w in (1, -1)}, hour=8, at=[s["at"] for s in METRO.stops])
    (tmp_path / "ride.json").write_text(json.dumps(told))
    r = subprocess.run([node, str(Path(__file__).with_name("metro.mjs"))], capture_output=True, text=True, timeout=120, env=dict(os.environ, RIDE=str(tmp_path / "ride.json")))
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
