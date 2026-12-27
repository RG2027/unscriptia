"""The places that one can go into: their plans, the ways in them, and how people live, shop and work there."""
import asyncio
import gzip
import json
import math
import shutil
import subprocess
from pathlib import Path

import pytest
from conftest import live

from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import Config
from unscriptia.world import layout, rules

ROOT = Path(__file__).resolve().parents[2]
PLACES = layout._INSIDE["places"]
HOMES = [k for k, p in PLACES.items() if p["kind"] == "home"]
MALLS = [k for k, p in PLACES.items() if p["kind"] == "mall"]


def plan(k):
    return json.loads(gzip.decompress((ROOT / "web" / "public" / "inside" / layout.CITY["inside"] / f"{k}.json").read_bytes()))


def corners(k):
    o = PLACES[k]["outline"]
    return list(zip(o[::2], o[1::2]))


def within(c, x, z):
    return sum((c[i][1] > z) != (c[i - 1][1] > z) and x < (c[i - 1][0] - c[i][0]) * (z - c[i][1]) / (c[i - 1][1] - c[i][1]) + c[i][0] for i in range(len(c))) % 2 == 1


def off(p, a, b):
    """How far a point is from a line between two points."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
    return math.dist(p, (a[0] + dx * t, a[1] + dz * t))


def cross(a, b, c, d):
    side = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return side(a, b, c) * side(a, b, d) < -1e-6 and side(c, d, a) * side(c, d, b) < -1e-6


def fine(way, step=.1):
    """Points along a way, close together."""
    for a, b in zip(way, way[1:]):
        n = max(1, int(math.dist(a, b) / step))
        yield from ((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1))


def spots(k):
    return [s for i in [k, *PLACES[k].get("shops", {})] for s in (*layout.VISIT[i], *layout.WORK[i])] + (layout.HOMES[PLACES[k]["home"]]["beds"] + [layout.HOMES[PLACES[k]["home"]]["stove"]] if PLACES[k]["kind"] == "home" else [])


@pytest.mark.parametrize("k", list(PLACES))
def test_a_plan_fits_its_house_and_every_spot_is_reached_on_foot(k):
    q, c = plan(k), corners(k)
    walls = [((w[0] + q["x"], w[1] + q["z"]), (w[2] + q["x"], w[3] + q["z"])) for w in q["walls"] if w[4] < 1 and w[6] != 5]
    front = layout.before(k)
    assert not within(c, front["x"], front["z"])
    for p in spots(k):
        at = p["x"], p["z"]
        assert within(c, *at) or min(off(at, *e) for e in zip(c, c[1:] + c[:1])) < .3, p
        way, _ = layout.path_between((front["x"], front["z"]), at)
        assert math.dist(way[-1], at) < .2 and layout.length(way) < math.dist(way[0], way[-1]) * 3 + 25, p
        assert not [w for w in walls for a, b in zip(way, way[1:]) if cross(a, b, *w)], (p, "through a wall")


@pytest.mark.parametrize("k", list(PLACES))
def test_nobody_walks_through_a_table(k):
    """On the real way of everybody who goes in there, to every spot. Only a bed or a bench may be crossed, by whoever goes to rest on it."""
    big = {"sofa", "cupboard", "kitchen", "fridge", "desk", "bench", "tv", "counter", "till", "shelf", "gondola", "rack", "kiosk", "planter", "palm", "stairs", "station", "ballpit", "slide", "jars", "sacks", "pots", "potstand", "tvwall", "appliance", "tanks", "tankstand", "cycle", "rolls", "drapes", "easels", "frames"}
    q, front, things = plan(k), layout.before(k), []
    for kind, x, z, turn, w, d, _ in q["items"]:
        if kind in big:
            things.append((kind, x + q["x"], z + q["z"], math.cos(turn), math.sin(turn), *((1.3, 1.3) if kind == "palm" else (d * 2.3, w) if kind == "stairs" else (w, d))))
    for p in spots(k):
        way = list(fine(layout.path_between((front["x"], front["z"]), (p["x"], p["z"]))[0]))
        for kind, x, z, c, n, w, d in things:
            assert sum(abs((a - x) * c - (b - z) * n) < w / 2 and abs((a - x) * n + (b - z) * c) < d / 2 for a, b in way) <= 5, (p, kind, x, z)


def test_a_home_is_only_for_those_who_live_there(make):
    e = make()
    for k in HOMES:
        h = layout.HOMES[PLACES[k]["home"]]
        assert h["inside"] == k and h["beds"] and not layout.meeting_place(k)
        assert k not in layout.around((h["x"], h["z"])) or layout.PLACES[k]["style"] == "home"
        assert any(a["home"] == PLACES[k]["home"] for a in e.s["agents"].values()), "somebody lives there from the first day"


def test_the_night_is_spent_in_bed_and_the_morning_begins_with_tea(make):
    e = make(seed=4)
    k = "home_goregaon"
    a = next(a for a in e.s["agents"].values() if a["home"] == PLACES[k]["home"])
    a["task"] = None
    e.start_sleep(a, "", {})
    seen = set()
    for _ in range(9000):
        asyncio.run(live(e, 1))
        act = a["act"]
        if act["kind"] == "sleep" and act.get("pose") == "lie":
            seen.add("bed")
            assert within(corners(k), act["x"], act["z"])
        if "tea" in act.get("label", "") and "bed" in seen:
            seen.add("tea")
            break
    assert seen == {"bed", "tea"}


def test_the_mall_keeps_its_hours(make):
    e = make()
    shop = next(iter(PLACES["phoenix"]["shops"]))
    for hour in range(24):
        q = type("Clock", (), dict(hour=hour, s=e.s, open_now=e.__class__.open_now))()
        assert q.open_now(shop) == (11 <= hour < 22), hour
    assert any("Phoenix" in text for _, text in rules.RULES)


def test_shops_have_their_own_goods_and_names():
    names = [s["name"] for k in MALLS for s in PLACES[k]["shops"].values()]
    assert len(names) == 93 and len(set(names)) == len(names)
    for k in MALLS:
        for i, s in PLACES[k]["shops"].items():
            assert layout.SHOPS[i][0] == s["item"] and layout.PLACES[i]["inside"] == k and layout.WORK[i] and layout.VISIT[i]


def test_only_who_is_in_the_mall_thinks_of_its_shops():
    m = PLACES["phoenix"]
    s = layout.VISIT["phoenix"][0]
    out = layout.around((m["door"][0], m["door"][1]))
    within = layout.around((s["x"], s["z"]))
    assert "phoenix" in out and not any(k in m["shops"] for k in out)
    assert sum(k in m["shops"] for k in within) >= 20
    assert layout.inside_of((s["x"], s["z"])) == "phoenix" and layout.inside_of((m["door"][0], m["door"][1])) is None


@pytest.fixture
def site(tmp_path):
    with TestClient(create_app(Config(data=tmp_path / "d", warm_days=0, admin_key="k" * 30, signups_per_ip_day=50))) as c:
        yield c


def test_the_plans_are_served_packed(site):
    v = layout.CITY["inside"]
    for k in PLACES:
        r = site.get(f"/inside/{v}/{k}.json")
        assert r.status_code == 200 and "immutable" in r.headers["cache-control"] and r.json()["name"] == PLACES[k]["name"]
    for bad in (f"/inside/{v}/none.json", f"/inside/{v}/..%2f..%2finsides.json", "/inside/other/phoenix.json"):
        assert site.get(bad).status_code == 404


def test_the_rooms_are_built_and_light():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("inside.mjs"))], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
