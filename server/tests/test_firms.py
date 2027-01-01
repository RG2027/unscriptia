"""Several businesses in one hand, what they take day by day, and shifts in the business of somebody else."""
import json
import subprocess
from pathlib import Path

import pytest

from test_players import World, at, town  # noqa: F401
from unscriptia.api import lives as L
from unscriptia.api.players import Players

ROOT = Path(__file__).resolve().parents[2]


def test_the_page():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("houses.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "RIGHT" in r.stdout, r.stdout[-3000:] + r.stderr[-2000:]


def test_the_numbers_of_the_page():
    js = "import('%s/web/src/play/firm.ts').then(async m=>{const l=await import('%s/web/src/play/life.ts');console.log(JSON.stringify([m.FIRMS,m.JOBS,m.MORE,[0,14,15,39,40].map(n=>m.wageAt(2,n)),l.SHIFT]))})" % ((ROOT.as_posix(),) * 2)
    firms, jobs, more, pay, shift = json.loads(subprocess.run(["node", "--experimental-strip-types", "-e", js], capture_output=True, text=True).stdout.strip().splitlines()[-1])
    assert (firms, tuple(jobs), more) == (L.FIRMS, L.JOBS, L.MORE) and pay == [320, 320, 400, 400, 480] and shift >= L.SHIFT


def five(town, user="u1", name="Asha"):
    key, pid = town.join(user, name)
    town.earn(user, key, 60000)
    for i in range(5):
        town.lives.do(user, key, at(x=i * 50, name=f"Stall {i}"))
    return key, pid


def test_five_businesses_and_not_one_more(town):  # noqa: F811
    v = town.lives
    key, pid = five(town)
    r = v.on["u1"]
    got = v.state(r)
    assert [f["name"] for f in got["firms"]] == [f"Stall {i}" for i in range(5)] and got["firm"] == got["firms"][0] and r["firm"] == got["firms"][0]["id"]
    with pytest.raises(L.No, match="5 businesses"):
        v.do("u1", key, at(x=900))
    third = got["firms"][2]["id"]
    v.do("u1", key, dict(do="hire", n=1, firm=third))
    assert [f["staff"] for f in v.firms.values()] == [0, 0, 1, 0, 0]
    v.tick(60)
    assert [round(f["till"]) for f in v.firms.values()] == [0, 0, 56, 0, 0]
    with pytest.raises(L.No, match="not your business"):
        v.do("u1", key, dict(do="sell", firm="nothing"))
    first = got["firms"][0]["id"]
    v.do("u1", key, dict(do="sell", firm=first))
    assert first not in v.firms and r["firm"] == got["firms"][1]["id"] and len(v.of(r)) == 4
    v.flush()
    again = L.Lives(v.store)  # after a new start of the server everything is where it was
    assert sorted(again.of(again.row("u1"))) == sorted(v.of(r)) and again.firms.keys() == v.firms.keys()
    v.anew("u1", key)
    assert not v.firms and not v.of(r) and r["firm"] is None and not v.store.all("SELECT * FROM firms")


def test_a_store_from_before(town):  # noqa: F811
    """What was written when one person had one business goes on."""
    v = town.lives
    key, pid = town.join("u1", "Asha")
    town.earn("u1", key, 9000)
    v.do("u1", key, at())
    i = v.on["u1"]["firm"]
    for k in ("days", "who", "crew", "jobs"):
        v.firms[i].pop(k, None)
    v.store.run("UPDATE firms SET data=? WHERE id=?", json.dumps({k: q for k, q in v.firms[i].items() if k != "dirty"}), i)
    w = L.Lives(v.store, lambda: 12.0, lambda: town.t)
    got = w.start("u1")
    assert got["firms"][0]["days"] == [] and got["firms"][0]["jobs"] and got["firms"][0]["crew"] == [] and w.boards()[0]["who"] == ""
    w.dress("u1", dict(name="Asha K", look=dict(form="woman"), gait={}))
    town.t += 60
    assert w.boards()[0]["who"] == "Asha K"


def test_days(town):  # noqa: F811
    v, day = town.lives, [10]
    v.day = lambda: day[0]
    key, _ = town.join("u1", "Asha")
    town.earn("u1", key, 9000)
    v.do("u1", key, at())
    f = next(iter(v.firms.values()))
    town.hands = 1
    for i in range(9):
        v.tick(60)
        day[0] += 1
    assert [d for d, _ in f["days"]] == list(range(12, 19)) and all(n == pytest.approx(63) for _, n in f["days"])
    v.tick(1e7)
    assert sum(n for _, n in f["days"]) <= f["took"] + .1 and f["till"] == L.LEVELS[0][3]


def test_work_for_somebody_else(town):  # noqa: F811
    v = town.lives
    (a, ai), (b, bi) = town.join("u1", "Asha"), town.join("u2", "Ravi")
    town.earn("u1", a, 9000)
    i = v.do("u1", a, at())["firm"]["id"]
    f = v.firms[i]
    with pytest.raises(L.No, match="own employee"):
        v.do("u1", a, dict(do="work", firm=i))
    for wrong in (None, 5, "x", ["a"]):
        with pytest.raises(L.No, match="not there"):
            v.do("u2", b, dict(do="work", firm=wrong))
    had, owner = v.have(v.on["u2"]), v.have(v.on["u1"])
    town.t += 50
    got = v.do("u2", b, dict(do="work", firm=i))
    assert v.have(v.on["u2"]) == had + 220 and f["till"] == 55 and got["jobs"] == {i: 1} and v.have(v.on["u1"]) == owner
    with pytest.raises(L.No, match="One shift after"):
        v.do("u2", b, dict(do="work", firm=i))
    for _ in range(15):
        town.t += 45
        v.do("u2", b, dict(do="work", firm=i))
    assert f["crew"] == {bi: [16, "Ravi"]} and v.on["u2"]["news"][-1]["n"] == 275
    assert v.show(v.on["u1"], i)["crew"] == [[16, "Ravi"]]
    v.stop("u1")  # the owner is away: his till still gets its part, and nothing is taken from him
    till = f["till"]
    town.t += 45
    v.do("u2", b, dict(do="work", firm=i))
    assert f["till"] == pytest.approx(till + 275 * L.MORE)
    f["till"] = L.LEVELS[0][3]
    town.t += 45
    v.do("u2", b, dict(do="work", firm=i))
    assert f["till"] == L.LEVELS[0][3]
    town.t += 45
    town.h = 23.6  # he began before it closed
    v.do("u2", b, dict(do="work", firm=i))
    town.t += 45
    town.h = 3
    with pytest.raises(L.No, match="opens again"):
        v.do("u2", b, dict(do="work", firm=i))
    town.h = 12
    v.stands = lambda pid, f: False
    with pytest.raises(L.No, match="counter"):
        v.do("u2", b, dict(do="work", firm=i))
    v.stands = lambda pid, f: True
    a = v.start("u1")["key"]
    assert not v.do("u1", a, dict(do="jobs", on=False, firm=i))["firms"][0]["jobs"]
    with pytest.raises(L.No, match="nobody now"):
        v.do("u2", b, dict(do="work", firm=i))
    v.flush()
    assert v.have(v.on["u2"]) == L.Lives(v.store).have(L.Lives(v.store).row("u2"))
    b = v.start("u2")
    assert b["jobs"] == {i: 19}


def test_partners_with_several(town):  # noqa: F811
    v = town.lives
    (a, ai), (b, bi) = five(town), town.join("u2", "Ravi")
    mine = v.of(v.on["u1"])
    for i in mine:
        v.do("u1", a, dict(do="ask", to=bi, firm=i))
        v.do("u2", b, dict(do="join"))
    with pytest.raises(L.No, match="already"):
        v.do("u1", a, dict(do="ask", to=bi, firm=mine[0]))
    assert v.of(v.on["u2"]) == mine
    v.do("u2", b, dict(do="leave", firm=mine[1]))
    assert len(v.of(v.on["u2"])) == 4 and len(v.firms[mine[1]]["mates"]) == 1
    v.forget("u1")
    assert [f["mates"][0]["id"] for f in v.firms.values()] == [bi] * 4 and len(v.of(v.on["u2"])) == 4


def test_everybody_sees_all_of_them(town):  # noqa: F811
    class Hub:
        def put(self, q, text):
            pass

    v = town.lives
    p = Players(Hub(), v)
    key, pid = five(town)
    p.enters("q", "u1", key)
    card = json.loads(p.on["q"].card)
    assert card["firm"]["name"] == "Stall 0" and [f["name"] for f in card["firms"]] == [f"Stall {i}" for i in range(1, 5)]
    p.moves("q", [100, 5, 0, 0, "job serve", ""])
    assert [p.serves(f) for f in v.firms.values()] == [0, 0, 1, 0, 0] and p.stands(pid, v.firms[v.of(v.on["u1"])[2]]) and not p.stands(pid, v.firms[v.of(v.on["u1"])[0]])
