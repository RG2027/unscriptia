"""The places that one can go into: their plans, the ways in them, and how people live, shop and work there."""
import asyncio
import gzip
import json
import math
import re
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


def start(k):
    """Where whoever comes to this place begins to walk in it: before the door, or upstairs where the moving stairs end."""
    p = PLACES[k]["lifts"][0] if PLACES[k].get("floor") else layout.before(k)
    return p["x"], p["z"]


def moved(k):
    """How far the plane of this floor lies from the ground of the city."""
    return PLACES[k]["x"] - layout.flat((PLACES[k]["x"], 0))[0]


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
    q, c, up = plan(k), corners(k), moved(k)
    walls = [((w[0] + q["x"] + up, w[1] + q["z"]), (w[2] + q["x"] + up, w[3] + q["z"])) for w in q["walls"] if w[4] < 1 and w[6] != 5]
    grid = {}  # which walls are near a point
    for w in walls:
        for x, z in fine(w, 4):
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    grid.setdefault((int(x // 5) + i, int(z // 5) + j), set()).add(w)
    front = start(k)
    assert within(c, *front) == ("floor" in PLACES[k])
    for p in spots(k):
        at = p["x"], p["z"]
        assert within(c, *at) or min(off(at, *e) for e in zip(c, c[1:] + c[:1])) < .3, p
        way, _ = layout.path_between(front, at)
        assert layout.floor(at[0]) == PLACES[k].get("floor", 0) and math.dist(way[-1], at) < .2 and layout.length(way) < math.dist(way[0], way[-1]) * 3 + 25, p
        assert not [w for a, b in zip(way, way[1:]) for w in set().union(*(grid.get((int(x // 5), int(z // 5)), ()) for x, z in fine((a, b), 4))) if cross(a, b, *w)], (p, "through a wall")


@pytest.mark.parametrize("k", list(PLACES))
def test_nobody_walks_through_a_table(k):
    """On the real way of everybody who goes in there, to every spot. Only a bed or a bench may be crossed, by whoever goes to rest on it."""
    big = {"sofa", "cupboard", "kitchen", "fridge", "desk", "bench", "tv", "counter", "till", "shelf", "gondola", "rack", "kiosk", "planter", "palm", "stairs", "station", "ballpit", "slide", "jars", "sacks", "pots", "potstand", "tvwall", "car", "pillar", "lane", "queue", "divider", "roundsofa", "popcorn", "screen", "appliance", "tanks", "tankstand", "cycle", "rolls", "drapes", "easels", "frames"}
    q, front, things, up = plan(k), start(k), [], moved(k)
    for kind, x, z, turn, w, d, _ in q["items"]:
        if kind in big:
            things.append((kind, x + q["x"] + up, z + q["z"], math.cos(turn), math.sin(turn), *((1.3, 1.3) if kind == "palm" else (1.7, 4.0) if kind == "car" else (1.6, 1.6) if kind == "roundsofa" else (.9, .6) if kind == "popcorn" else (d * 2.3, w) if kind == "stairs" else (w, d))))
    for p in spots(k):
        way = list(fine(layout.path_between(front, (p["x"], p["z"]))[0]))
        near = {(int(x // 8) + i, int(z // 8) + j) for x, z in way for i in (-1, 0, 1) for j in (-1, 0, 1)}
        for kind, x, z, c, n, w, d in things:
            if max(w, d) < 16 and (int(x // 8), int(z // 8)) not in near:
                continue  # nowhere near this way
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
        q = type("Clock", (), dict(hour=hour, s=e.s, open_now=e.__class__.open_now, closed_by=e.closed_by))()
        assert q.open_now(shop) == (11 <= hour < 22), hour
    assert any("Phoenix" in text for _, text in rules.RULES)


def test_shops_have_their_own_goods_and_names():
    for m in layout.MALLS:  # some have a branch in several malls, but never two in one
        names = [s["name"] for k in MALLS if layout.building(k) == m for s in PLACES[k]["shops"].values()]
        assert len(names) >= (300 if m == "phoenix" else 6) and len(set(names)) == len(names)
    for k in MALLS:
        for i, s in PLACES[k]["shops"].items():
            assert layout.SHOPS[i][0] == s["item"] and layout.PLACES[i]["inside"] == k and layout.WORK[i] and layout.VISIT[i]


def test_the_floors_of_a_mall_hang_together_by_moving_stairs():
    """From every floor to every other one: one gets on where one stands on that floor, and off above or below the same point."""
    floors = {p.get("floor", 0): k for k, p in PLACES.items() if layout.building(k) == "phoenix"}
    assert sorted(floors) == [-1, 0, 1, 2, 3] and layout.MALLS[0] == "phoenix"
    spot = lambda k: (layout.VISIT[k][-1]["x"], layout.VISIT[k][-1]["z"])
    for f, k in floors.items():
        assert layout.inside_of(spot(k)) == k and layout.floor(spot(k)[0]) == f and layout.area_at(*spot(k))["id"] == "vidyavihar"
        for g, o in floors.items():
            step = layout.stairs(spot(k), spot(o))
            if f == g:
                assert step is None
                continue
            on, off_, up = step
            assert up == g - f and layout.floor(on["x"]) == f and layout.floor(off_["x"]) == g
            assert layout.flat((on["x"], on["z"])) == layout.flat((off_["x"], off_["z"]))
        out = layout.stairs(spot(k), (-10000.0, -2494.0))
        assert out is None if not f else out[2] == -f, "whoever goes away comes down to the street first"
    assert layout.apart(spot("phoenix_f3"), spot("phoenix_f1")) < 700 < math.dist(spot("phoenix_f3"), spot("phoenix_f1"))


def test_somebody_goes_up_to_the_film_and_home_again(make):
    e = make(seed=2)
    a = next(iter(e.s["agents"].values()))
    e.s["agents"][a["id"]]["money"] = 40000
    door, seen = layout.before("phoenix"), []
    e.act(a, "look", "at the mall", 1, spot=door, place="phoenix")
    film = next(i for i, s in PLACES["phoenix_f3"]["shops"].items() if s["sort"] == "lobby")
    for goal in (layout.VISIT[film][0], layout.VISIT["phoenix_p"][0], layout.VISIT["phoenix_f1"][0], door):
        e.walk(a, goal["x"], goal["z"], "on the way", [dict(do="act", kind="look", label="there", seconds=1, spot=goal, place="phoenix")])
        for _ in range(40):
            act = a["act"]
            if act.get("path"):
                assert len({layout.floor(p[0]) for p in act["path"]}) == 1, "nobody walks through a ceiling"
                assert layout.length(act["path"]) < 900
            seen.append(act["label"])
            if act["label"] == "there":
                break
            e.t = act["until"]
            e.advance(a)
        assert math.dist(e.pos(a)[:2], (goal["x"], goal["z"])) < .5
    assert any("moving stairs up" in s for s in seen) and any("moving stairs down" in s for s in seen)


def rooms():
    return json.loads(gzip.decompress((ROOT / "web" / "public" / "inside" / layout.CITY["inside"] / "rooms.json").read_bytes()))


def test_every_other_mall_stands_open_to_viewers_and_the_near_ones_to_the_people_too():
    all_ = {r["id"]: r for r in rooms()}
    assert len(all_) > 40 and {"infinitimalad", "inorbitmalad", "rcity", "viviana", "seawoodsnexus", "palladium", "skycity"} <= set(all_)
    known = set(layout.MALLS) - {"phoenix"}
    assert "infinitimalad" in known and len(known) > 8 and known <= set(all_)
    for k, r in all_.items():
        assert sum(f["floor"] > 0 for f in r["floors"]) >= 1 and all(f["id"].startswith(k + "_") for f in r["floors"])
        assert all(f["id"] not in PLACES for f in r["floors"]), "the server has no work with the upper floors"
        if k in known:
            assert "outline" not in r and 6 <= len(PLACES[k]["shops"]) <= 10
            continue
        c = list(zip(r["outline"][::2], r["outline"][1::2]))
        assert k not in PLACES and r["name"] and r["town"] and r["doors"]
        for x, z, ox, oz in r["doors"]:
            assert min(off((x, z), *e) for e in zip(c, c[1:] + c[:1])) < .3 and not within(c, ox, oz) and 5 < math.dist((x, z), (ox, oz)) < 8


def test_the_people_find_a_mall_by_its_name():
    from unscriptia.world import tasks
    dadar, malad = ((layout.PLACES[k]["x"], layout.PLACES[k]["z"]) for k in ("dadar2_station", "malad_station"))
    assert tasks.place_in("go to infiniti mall", dadar) == "infinitimalad" == tasks.place_in("visit infiniti", dadar)
    assert tasks.place_in("the mall in malad", dadar) == "infinitimalad" == tasks.place_in("go to a mall", malad)
    assert tasks.place_in("phoenix mall", malad) == "phoenix" == tasks.place_in("go to phoenix marketcity", malad)
    assert tasks.place_in("raghuleela mall", dadar) == "raghuleelavashi" and tasks.place_in("malad", dadar) == "malad_station"


def test_only_who_is_in_the_mall_thinks_of_its_shops():
    m = PLACES["phoenix"]
    s = layout.VISIT["phoenix"][0]
    out = layout.around((m["door"][0], m["door"][1]))
    within = layout.around((s["x"], s["z"]))
    assert "phoenix" in out and not any(k in m["shops"] for k in out)
    assert sum(k in m["shops"] for k in within) >= 20
    assert not any("floor" in layout.PLACES[k] for k in out)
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


def test_every_house_of_worship_has_its_rooms():
    """A tenth of the map: the browser makes the rooms of each temple, mosque, church and gurudwara from its outline."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("worship.mjs")), "10"], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_people_dress_for_a_house_of_worship():
    """Caps, turbans, kerchiefs and scarves are cloth of their own and not coloured hair, and nobody walks in with shoes on."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("attire.mjs"))], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_people_carry_themselves_like_people():
    """Joints that stay in reach, nothing that jumps, a sad walk and a proud one."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("manner.mjs"))], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_every_home_can_be_entered_and_lived_in():
    """A sample of the houses of the map: one walks from the front door into every room, and each home has a place to cook, to wash and to sleep."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("homes.mjs")), "240", "5"], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_the_stadiums_and_their_matches():
    """Seats, fixtures, scores, and everybody on the field, as the browser works them out."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("stadiums.mjs"))], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_the_rooms_behind_the_name_boards_of_the_shops():
    """Shops, restaurants, banks and clinics: each room lies in its house and in no other room, holds what fits its trade, can be walked through, and is ready at once."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("shops.mjs")), "40"], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_the_floors_of_hospitals_and_offices():
    """Wards, theatres, desks and meeting rooms: who comes in at the door reaches everybody, nobody stands in the furniture, the sick lie in beds, and a floor is ready at once."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("care.mjs")), "20"], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_nearly_every_house_can_be_gone_into():
    """Asked of the doors just as the page asks them: ninety-nine of a hundred houses open, and as many of the shops with a board."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("ways.mjs")), "24"], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_people_go_in_and_out_at_the_doors_of_the_street():
    """The doors that passers-by use lie at the street, nobody walks through a house to get there, and each kind of house has its hours."""
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("enter.mjs"))], capture_output=True, text=True, timeout=200)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_every_trade_has_its_front_on_the_street():
    """The letters of the shops, their names and hours, and the pictures of their fronts belong together."""
    scene = ROOT / "web" / "src" / "scene"
    front = re.search(r"LETTERS = '([a-z]+)'", (scene / "real" / "fronts.ts").read_text(encoding="utf-8")).group(1)
    table = (scene / "units.ts").read_text(encoding="utf-8").split("TRADE:", 1)[1].split("\n}\n", 1)[0]
    trades = set(re.findall(r"\b([a-z]): \['", table))
    used = set(re.sub(r"\d+,", "", "".join(re.findall(r'":\s*"([^"]*)"', (scene / "tradedata.ts").read_text(encoding="utf-8")))))
    assert len(front) == len(set(front)) == len(trades) and set(front) == trades
    assert used - {".", "?"} <= trades and len(used & trades) > 20
    assert (ROOT / "web" / "public" / "tex" / "fronts2.webp").stat().st_size < 400_000
