"""Day trips over the harbour: the timetable, the ticket, the boat, the other side, and the way back."""
import json
import math
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from test_events import mine
from unscriptia.world import ferry, layout, state

ROOT = Path(__file__).resolve().parents[2]
NODE = """
import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import os from 'node:os'
const web = path.resolve(process.argv[2]), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'un-'))
await build({ input: web + '/src/scene/ferry.ts', output: { file: dir + '/a.mjs', format: 'esm' }, logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/a.mjs').href); T.today.md = () => 1230
const l = { minute: 10, startHour: 8 }, out = JSON.parse(process.argv[3]).map(([r, k, t]) => { const b = T.boatOf(l, r + ' ' + k, t); return b && [b.stands, b.leg, b.left, b.x, b.z] }); fs.rmSync(dir, { recursive: true }); console.log(JSON.stringify(out))
"""


def node(*args, **more):
    exe = shutil.which("node")
    if not exe or not (ROOT / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([exe, *args], capture_output=True, text=True, timeout=100, **more)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
    return r.stdout


def test_the_server_has_the_timetable_of_the_page():
    node(str(ROOT / "tools" / "city" / "ferries.mjs"), "--check")


def test_whoever_gets_in_finds_the_boat_that_one_sees(tmp_path):
    day = lambda t: int((8 * 60 + t / 10 - 240) // 1440) + 1
    asks, want = [], []
    for r in ferry.ROUTES.values():
        for back in (False, True):
            for t in range(14400, 14400 * 9, 977):
                b = ferry.boat(r, t, 10, 8, day, back)
                assert b and t + 5 < b["leaves"] and b["opens"] < b["leaves"] < b["arrives"]
                asks += [[r["id"], b["k"], b["opens"] + 1], [r["id"], b["k"], b["leaves"] - 1], [r["id"], b["k"], b["arrives"] + 1 if not back else b["arrives"] - 1]]
                want.append((r, back))
    f = tmp_path / "a.mjs"
    f.write_text(NODE, encoding="utf-8")
    got = json.loads(node(str(f), str(ROOT / "web"), json.dumps(asks)))
    for i, (r, back) in enumerate(want):
        opens, leaves, arrives = got[3 * i:3 * i + 3]
        for q in (opens, leaves):
            s = r["stages"][int(back)]
            assert q and q[0] and q[1] == int(back) and math.dist(q[3:], (s["x"], s["z"])) < 6, (r["id"], back, q)
        assert arrives and (arrives[2] < 1.2 if back else arrives[0] and arrives[1] == 1), (r["id"], back, arrives)


def at_gate(e, a, hour, weekday=0):
    e.t += ((hour - e.hour) % 24) * 60 * e.minute
    while e.day() % 7 != weekday:
        e.t += 1440 * e.minute
    e.real_day = lambda: (12, 30)
    v = layout.VISIT["gateway"][0]
    a["act"] = dict(kind="look", x=v["x"], z=v["z"], face=0, pose="stand", until=e.t, t0=e.t, label="", place="gateway")
    a["queue"], a["needs_t"] = [], e.t
    a["needs"].update(food=95.0, rest=95.0)


def live(e, a, stop=lambda a: False, most=40):
    """Step after step until the plan is empty: the labels, and where each step ended."""
    seen = []
    for _ in range(most):
        seen.append((a["act"]["label"], a["act"]["kind"], a["act"].get("ride")))
        a["needs"].update(rest=95.0)
        a["needs"]["food"] = max(40.0, a["needs"]["food"])
        if not a["queue"] or stop(a):
            return seen
        e.t = a["act"]["until"] + .01
        q = a["queue"]
        getattr(e, "do_" + q[0]["do"])(a, q[0], q[1:])
    raise AssertionError(seen)


@pytest.mark.parametrize("way,hour", [("elephanta", 9.2), ("mandwa", 9.6)])
def test_a_trip_there_and_back(make, way, hour):
    e = make()
    a = mine(e, money=20000)
    at_gate(e, a, hour)
    r, before = ferry.ROUTES[way], a["money"]
    paid = []
    emit = e.emit
    e.emit = lambda kind, who, d=None, *rest: (paid.append((d["why"], d["amount"])) if kind == "money" and who == a["id"] else None, emit(kind, who, d, *rest))[1]
    e.boat_trip(a, way)
    began = e.t
    seen = live(e, a)
    words = [s[0] for s in seen]
    boats = [s[2]["ferry"] for s in seen if s[1] == "ride"]
    assert len(boats) == 2 and boats[0][0] == boats[1][0] == way and boats[0][1] < boats[1][1], "there and back, not with the boat that brought them"
    for what in ("buying a ticket", "waiting for the boat to " + r["ends"][1], r["sees"], r["eats"], "waiting for the boat to Gateway", "back from the sea"):
        assert any(what in w for w in words), (what, words)
    tickets = [q for q in paid if q[0].startswith("the boat")]
    assert len(tickets) == (1 if r["both"] else 2) and all(q[1] == e.boat_fare(r) for q in tickets), paid
    assert a["money"] == before - sum(q[1] for q in paid)
    assert min(math.dist(e.pos(a)[:2], (v["x"], v["z"])) for v in layout.VISIT["gateway"]) < 1 and not ferry.over(*e.pos(a)[:2])
    assert 5 < (e.t - began) / 60 / e.minute < 14, "a day, and home the same night"


def test_on_the_other_side_nobody_walks_over_the_water(make):
    e = make()
    a, o = mine(e, money=20000), mine(e, "Kiran Test", owner="u2")
    at_gate(e, a, 9.2)
    e.boat_trip(a, "mandwa")
    live(e, a, lambda a: a["act"]["label"].startswith("eating"))
    assert ferry.over(*e.pos(a)[:2]) == "mandwa" and not e.approachable(a) and not e.faint(a)
    goal = layout.VISIT["promenade"][0]
    e.walk(a, goal["x"], goal["z"], "going to Marine Drive", [dict(do="act", kind="look", label="at the sea wall", seconds=20, spot=goal)])
    assert "to the boat back to Gateway" in a["act"]["label"] and "going to Marine Drive" in a["act"]["next"], a["act"]
    seen = live(e, a)
    assert seen[-1][0] == "at the sea wall" and sum(s[1] == "ride" for s in seen) >= 1 and math.dist(e.pos(a)[:2], (goal["x"], goal["z"])) < 1
    assert o


class Sure(random.Random):
    def random(self):
        return 0.0


def test_no_boat_on_the_day_of_rest_nor_in_the_monsoon(make):
    e = make()
    a = mine(e, money=20000)
    at_gate(e, a, 9.2, weekday=1)
    assert not e.sails(ferry.ROUTES["elephanta"]) and e.sails(ferry.ROUTES["mandwa"])
    e.real_day = lambda: (7, 1)
    assert not e.sails(ferry.ROUTES["mandwa"])
    e.own_luck = lambda *_: Sure()
    assert not e.by_ferry(a), "nothing sails, so nobody sets off"
    e.do_boat_ticket(a, dict(way="mandwa"), [])
    assert a["money"] == 20000 and not a["queue"]


def test_who_sets_off(make):
    e = make()
    a = mine(e, money=20000)
    at_gate(e, a, 8.5)
    a["money"] = 1400
    e.own_luck = lambda *_: Sure()
    assert not e.by_ferry(a), "too dear"
    a["money"] = 20000
    assert e.by_ferry(a) and a["queue"][0]["do"] == "boat_ticket" and not e.by_ferry(a), "once a day"
    assert ferry.named("the caves of Elephanta") == "elephanta" and ferry.named("Alibaug") == "mandwa" and ferry.named("Bandra") is None
    a["queue"] = []
    e.start_walk(a, "Elephanta", {})
    assert a["queue"][0] == dict(a["queue"][0], do="boat_ticket", way="elephanta")
    assert state


def test_no_two_parts_of_the_engine_use_one_name():
    """The engine is put together from many parts: a second method with the same name would silently take the place of the first."""
    from unscriptia.world.engine import Engine
    seen, twice = {}, []
    for part in Engine.__mro__[:-1]:
        for name in vars(part):
            if not name.startswith("__"):
                if name in seen:
                    twice.append((name, seen[name], part.__name__))
                seen[name] = part.__name__
    assert not twice
