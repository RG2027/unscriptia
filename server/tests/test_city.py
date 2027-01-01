"""The real map and the rules of the city."""
import asyncio
import gzip
import itertools
import json
import math
import random
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from conftest import add_ai, add_user, live
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import ROOT, Config
from unscriptia.mind import prompts, routines
from unscriptia.store.db import Store
from unscriptia.world import characters, layout, move, prices, railway, rules, service, state, streets

REAL = layout.AREAS
PEOPLE = len(characters.RESIDENTS) + len(characters.SUBURBANITES)
KEY = "a-long-admin-key-for-tests"


def freeze(e, a):
    """Nobody else moves, so nothing disturbs what is tested."""
    for o in e.s["agents"].values():
        if o is not a:
            o["act"]["until"] = 9e9
            o["act"]["kind"] = "sleep"


def run(e, a, until, limit=4000, dt=.5):
    t0 = e.t
    while e.t < t0 + limit and not until():
        freeze(e, a)
        e.tick(dt)
    assert until(), f"still {a['act']['label']} after {limit} seconds"


def person(e, area, **kw):
    a = next((a for a in e.s["agents"].values() if layout.HOMES[a["home"]]["area"] == area), None) or next(iter(e.s["agents"].values()))  # not every station has a resident
    a.update(kw)
    return a


# --- the map ---
def test_all_stations_are_there():
    assert [a["name"] for a in REAL[:14]] == ["Andheri", "Jogeshwari", "Ram Mandir", "Goregaon", "Malad", "Kandivali", "Borivali", "Dahisar", "Mira Road", "Bhayandar", "Naigaon", "Vasai Road", "Nallasopara", "Virar"]
    assert [a["name"] for a in REAL[14:29]] == ["Churchgate", "Marine Lines", "Charni Road", "Grant Road", "Mumbai Central", "Mahalaxmi", "Lower Parel", "Prabhadevi", "Dadar", "Matunga Road", "Mahim", "Bandra", "Khar Road", "Santacruz", "Vile Parle"]
    assert layout.PLACES["goregaon_office"]["name"].lower().startswith("nesco")
    for a in REAL:
        assert a["tickets"] and a["doors"][0] and a["doors"][1], a["name"]
        assert sum(h["area"] == a["id"] for h in layout.HOMES) >= 9
        west = [h for h in layout.HOMES if h["area"] == a["id"] and (h["x"] - a["platform"]["x"]) * math.sin(a["ang"]) + (h["z"] - a["platform"]["z"]) * math.cos(a["ang"]) > 0]
        assert 0 < len(west) < sum(h["area"] == a["id"] for h in layout.HOMES) or a["id"] in ("kharghar", "shematikhar"), f"{a['name']} has homes on both sides of the line"  # beyond Shematikhar stand 16 houses on one side and 742 on the other


def test_people_can_study_and_pray_near_most_stations():
    have = lambda kind: [k for k in layout.PLACES if k.endswith("_" + kind) and k.rsplit("_", 1)[0] in {a["id"] for a in REAL}]
    assert len(have("school")) >= 70 and len(have("college")) >= 40 and len(have("temple")) >= 70
    for k in have("college") + have("school") + have("temple"):
        assert layout.PLACES[k]["name"] and len(layout.VISIT[k]) >= 3 and layout.WORK[k], k


def test_every_place_on_the_real_map_can_be_reached():
    courts = {(s["x"], s["z"]) for k in (*layout.CIVIC, *layout.SETS, *layout.ACTING) for s in (*layout.VISIT[k], *layout.WORK[k])}
    for a in REAL:
        ways, sid = layout.STREETS[a["id"]], a["id"]
        start = (a["tickets"][0]["x"], a["tickets"][0]["z"])
        spots = [(s["x"], s["z"]) for k, v in (*layout.VISIT.items(), *layout.WORK.items()) if layout.PLACES[k]["area"] == sid and "floor" not in layout.PLACES[k] for s in v]  # for the floors of a mall see test_inside.py
        spots += [h["door"] for v in (layout.HOMES, layout.PLOTS, layout.NOOKS) for h in v if h["area"] == sid] + [(s["x"], s["z"]) for v in a["doors"].values() for s in v]
        for s in spots:
            path, _ = ways.path(start, s)
            assert path[-1] == pytest.approx(list(s), abs=.02) and (len(path) > 2 or math.dist(start, s) < 5), (sid, s)
            assert layout.length(path) < (7000 if tuple(s) in courts else 5200), (sid, s, layout.length(path))  # the court of Vasai is the farthest; the Film City lies far from its station too


def test_nobody_crosses_a_busy_road_away_from_a_crossing_or_on_red():
    r, seen = random.Random(4), 0
    for a in REAL:
        w = layout.STREETS[a["id"]]
        homes = [h["door"] for h in layout.HOMES if h["area"] == a["id"]]
        for _ in range(12):
            p, q = r.sample(homes, 2)
            t0, speed = r.random() * 500, 1.3
            path, waits = w.path(p, q, t0, speed)
            for at, wait in waits:
                seen += 1
                x, z, _ = layout.along(path, at)
                late = sum(b for v, b in waits if v <= at)
                near = [streets.signal(*w.p[n], t0 + at / speed + late) for n in w.corner if math.dist(w.p[n], (x, z)) < 45]
                assert any(s < streets.WALK or s > 59.8 for s in near), "went on red"
    assert seen > 20


def test_a_wait_at_the_kerb_holds_a_person_still():
    waits = [[10, 5], [20, 4]]
    d = [streets.distance(waits, 2, t) for t in (0, 5, 7, 10, 12, 15, 17, 19, 21)]
    assert d == [0, 10, 10, 10, 14, 20, 20, 20, 24] and streets.timeline([(0, 0), (30, 0)], waits, 2) == 24


# --- the railway ---
def clock(hour):
    """The first second at which it is this hour in a city that begins at 8:00."""
    return (hour - 8) % 24 * railway.HOUR


def test_a_train_joins_any_two_stations():
    order = [a["id"] for a in layout.AREAS if a["corr"] == "W"]
    waits = []
    for a in order:
        for b in order:
            if a != b:
                c = layout.RAIL.catch(a, b, 1234.5)
                line = layout.RAIL.by_id[c["line"]]
                assert c["opens"] <= c["leaves"] < c["arrives"] and c["leaves"] >= 1234.5 and a in line.at and c["to"] in line.at
                assert c["opens"] == pytest.approx(line.start(c["k"]) + line.at[a]["arr"]) and c["arrives"] == pytest.approx(line.start(c["k"]) + line.at[c["to"]]["arr"])
                assert len(layout.RAIL.way(a, b, 1234.5)) <= 3
                waits.append(c["leaves"] - 1234.5)
    waits.sort()
    assert waits[len(waits) // 2] < 200 and waits[-1] < 1300


def test_trains_keep_their_distance_and_the_real_running_times():
    calls = {}
    for l in layout.RAIL.lines:
        for s in l.stops:
            calls.setdefault((s["area"], l.corr, l.track), []).extend((r + s["arr"]) % railway.DAY for r in l.runs)
    for k, v in calls.items():
        v = sorted(v)
        assert all((b - a) % railway.DAY >= 110 for a, b in zip(v, [*v[1:], v[0] + railway.DAY]) if len(v) > 1), (k, v)
    ride = layout.RAIL.ride_time
    assert 34 < ride("churchgate", "borivali2") / 60 < 50 and 11 < ride("andheri", "borivali2") / 60 < 17 and 28 < ride("borivali2", "virar") / 60 < 38


def test_the_service_follows_the_published_figures():
    """A town hour has a sixth of the real trains of that hour, so that they come as often as in the real city; on the line to Uran, with 25 a day each way, four times as many (OFTENER). None run in the small hours."""
    for r in (r for r in layout.RAIL.rows if r.key in service.SERVICE):
        S, order = service.SERVICE[r.key], [s["area"] for s in r.stops]
        for a in set(S["trains"]) & set(order):
            i = r.at[a]
            n = sum(p <= i <= q for _, p, q, *_ in r.runs)
            want = S["trains"][a] / 6 * railway.OFTENER.get(r.corr, 1)
            assert abs(n - want) <= max(7, want * .35), (r.key, a, n, want)
        opens = [((t + r.stops[i]["arr"]) / railway.HOUR + 8) % 24 for t, p, q, *_ in r.runs for i in range(p, q + 1)]
        by = [sum(int(h) == k for h in opens) for k in range(24)]
        assert by[2] < sum(by) * .01 and by[3] < sum(by) * .02 and min(by[7:21]) > max(by[1:4]), (r.key, by)
        busy, calm = max(range(24), key=lambda h: S["hours"][h]), min(range(6, 23), key=lambda h: S["hours"][h])
        assert by[busy] > by[calm] or r.corr == "U" and by[busy] == by[calm], (r.key, by)  # one train an hour goes to Uran, at every hour
        for _, p, q, line, _ in r.runs:
            assert order[p] in S["starts"] and line.name.rsplit(" ", 1)[0] in S["ends"][order[q]]
    names = {l.name for l in layout.RAIL.lines}
    assert {"Virar Fast", "Borivali Slow", "Churchgate Fast", "Kalyan Slow", "Kasara Fast", "Karjat Fast", "Panvel Local", "Goregaon Local"} <= names


def test_trans_harbour_and_the_line_to_uran():
    """Trains from Thane go to Vashi and to Nerul by turns; those to Vashi are the same ones that stood at Turbhe. The line to Uran begins at Nerul, and stations of two lines let one change without leaving them."""
    R, rows = layout.RAIL, {r.key: r for r in layout.RAIL.rows}
    T, V, U = (rows[k] for k in ("TDS", "VDS", "UDS"))
    assert [s["area"] for s in T.stops] == "thane digha airoli rabale ghansoli koparkhairane turbhe juinagar nerul".split() and [s["area"] for s in V.stops] == ["turbhe", "sanpada", "vashi"]
    assert [s["area"] for s in U.stops] == "nerul seawoods targhar bamandongri kharkopar gavan shematikhar nhavasheva dronagiri uran".split()
    assert all([s["area"] for s in rows[k + "US"].stops] == [s["area"] for s in reversed(rows[k + "DS"].stops)] for k in "TVU")
    assert 18 <= len(T.runs) <= 24 and 12 <= len(U.runs) <= 18 and abs(sum(b == 6 for _, _, b, _, _ in T.runs) - len(T.runs) / 2) < 2
    ends = sorted((t + T.stops[6]["arr"]) % railway.DAY for t, _, b, _, _ in T.runs if b == 6)
    assert len(ends) == len(V.runs) and all(any(20 < (t - e) % railway.DAY < 90 for e in ends) for t, *_ in V.runs)
    for r in (T, U, rows["TUS"], rows["UUS"]):  # no two trains of one track come too close, and by day nobody waits for half a day
        at = sorted(t % railway.DAY for t, *_ in r.runs)
        assert min((b - a) % railway.DAY for a, b in zip(at, at[1:] + at[:1])) > 300
    assert 20 < R.ride_time("thane", "vashi") / 60 < 35 and 24 < R.ride_time("nerul", "uran") / 60 < 45 and 50 < R.ride_time("thane", "uran") / 60 < 110
    clock = (12 - Config().start_hour) % 24 * railway.HOUR
    assert [x["to"] for x in R.way("airoli", "vashi", clock)] in (["vashi"], ["turbhe", "vashi"]) and R.way("uran", "panvel", clock)[-1]["to"] == "panvel"
    for a in ("thane", "juinagar", "nerul", "sanpada", "vashi", "seawoods", "turbhe"):  # one gets from the street to the platform of every line that stops there
        area = layout.AREA[a]
        assert {k[0] for k in area["doors"] if isinstance(k, str)} & set("TVU") and all(len(v) >= 8 for v in area["doors"].values())


def test_the_trains_to_badlapur_are_trains_that_come_through_kalyan():
    """Every train of the branch is one that has come in at Kalyan on the main line, or goes on there: the same track, the same time, a front that says where it goes."""
    R, order = layout.RAIL, ["vithalwadi", "ulhasnagar", "ambernath", "badlapur"]
    branch, main = [r for r in R.rows if r.corr == "K"], {l.id: l for r in R.rows if r.corr == "C" for l in r.lines}
    assert [r.key for r in branch] == ["KDF", "KDS", "KUF", "KUS"] and all(9 > len(r.runs) - 4 > 2 for r in branch)
    for r in branch:
        away = r.way < 0
        assert [s["area"] for s in r.stops] == (["kalyan", *order] if away else [*reversed(order), "kalyan"])
        meets = sorted((t + l.stops[-1 if away else 0]["arr"]) % railway.DAY for l in main.values() if l.track == r.track for i, t in enumerate(l.runs) if i in l.on)
        assert len(meets) == len(r.runs)
        for t, p, q, line, _ in r.runs:
            here = (t + (r.stops[0]["dep"] if away else r.stops[-1]["arr"])) % railway.DAY
            assert line.joined and (p == 0 if away else q == len(r.stops) - 1)
            assert any(25 <= (here - m if away else m - here) % railway.DAY <= 260 for m in meets), (r.key, here)
            assert line.name.split()[0] in (("Ambernath", "Badlapur", "Karjat", "Khopoli") if away else ("CSMT", "Dadar", "Thane", "Kurla", "Kalyan"))
    assert 14 < R.ride_time("kalyan", "badlapur") / 60 < 21 and 75 < R.ride_time("csmt", "badlapur") / 60 < 100
    assert {l["id"]: l for l in R.for_browser()["lines"]}[branch[0].lines[0].id]["joined"] == 1


def test_the_timetable_repeats_every_day_and_is_the_same_after_a_restart():
    for l in layout.RAIL.lines:
        assert l.start(0) == l.runs[0] and l.start(len(l.runs)) == l.runs[0] + railway.DAY and l.start(-1) == l.runs[-1] - railway.DAY
    R = [[(q["id"], q["name"], q["runs"]) for q in railway.Railway([(a["id"], a["platform"]["x"]) for a in sorted(layout.AREAS, key=lambda a: -a["x"]) if a["corr"] == "W"], start=8).for_browser()["lines"]] for _ in range(2)]
    assert R[0] == R[1] and len(R[0]) > 30


def test_by_night_one_waits_for_the_first_train(make):
    e = make()
    late = clock(1.8)
    x = layout.RAIL.catch("malad", "churchgate", late)
    assert 3.4 < (x["opens"] / railway.HOUR + 8) % 24 < 6 and layout.RAIL.hold("malad", "churchgate", late) == x["leaves"] - late and layout.RAIL.hold("malad", "churchgate", clock(10)) == 0
    assert layout.RAIL.stranded("churchgate", "asangaon", clock(23)) and not layout.RAIL.stranded("andheri", "malad", clock(12))
    a = person(e, "malad", money=6000)
    assert e.travel_time(a, *[layout.AREA["churchgate"]["platform"][k] for k in "xz"]) < 2 * 3600


def test_somebody_on_a_train_of_the_old_timetable_still_arrives(make):
    """Saved cities know trains that no longer run: who sits in one gets out where and when it was meant, and who waits for one takes the next."""
    e = make()
    a = person(e, "goregaon", money=6000)
    freeze(e, a)
    door = layout.AREA["andheri"]["doors"][1][0]
    e.emit("act", a["id"], dict(kind="ride", x=door["x"], z=door["z"], face=0, pose="stand", anim=None, until=round(e.t + 20, 2), label="on the Churchgate Slow to Andheri", place="train", ride=dict(line="CS", k=3, off=2.0),
                                queue=[dict(do="arrive", to="andheri", dodge=False, then=dict(do="walk", x=door["x"], z=door["z"], label="", place="platform", queue=[]))], **{"with": None}))
    for _ in range(200):
        e.tick(.25)
    assert a["act"]["kind"] != "ride" and e.area(a)["id"] == "andheri"
    spot = layout.AREA["malad"]["doors"][1][0]
    e.act(a, "wait", "waiting", 1, [dict(do="ride", to="malad", track=1, spot=spot, then=dict(do="walk", x=spot["x"], z=spot["z"], label="", place="platform", queue=[]), line="VF", k=9)], door, place="platform")
    for _ in range(40):
        e.tick(.25)
    assert a["act"]["kind"] in ("walk", "wait") and "VF" not in str(a["act"])


def test_trains_and_changes_join_every_pair_of_stations():
    r, order = random.Random(3), layout.RAIL.order
    assert sorted(order) == sorted(layout.AREA) and len(order) == 101 and {"csmt", "asangaon", "panvel", "kurla", "thane"} <= set(order)
    most = 0
    for a in order:
        for b in order:
            if a == b:
                continue
            t0 = r.random() * 3000
            way, here, t = layout.RAIL.way(a, b, t0), a, t0
            for x in way:
                if "walk" in x:
                    assert any(set(c[:2]) == {here, x["walk"]} for c in layout.RAIL.changes)
                    here = x["walk"]
                elif "metro" in x:
                    assert {here, x["to"]} == set(layout.METRO.links) and x["opens"] >= t and x["leaves"] - x["opens"] == pytest.approx(18), (a, b, way)
                    here = x["to"]
                else:
                    l = layout.RAIL.by_id[x["line"]]
                    assert here in l.at and l.at[here]["arr"] < l.at[x["to"]]["arr"] and x["leaves"] >= t, (a, b, way)
                    here = x["to"]
                    assert layout.doors(layout.AREA[here], l), "a train is left at a platform"
                assert x["arrives"] > t
                t = x["arrives"]
            stays = lambda x, y: "line" in x and "line" in y and layout.RAIL.by_id[x["line"]].joined != layout.RAIL.by_id[y["line"]].joined and 0 <= y["leaves"] - x["arrives"] <= 2 * railway.LONG_DWELL + 1  # a train that goes on as one of the next line: one keeps one's seat
            rides = sum("line" in x for x in way) - sum(stays(x, y) for x, y in zip(way, way[1:]))
            most = max(most, rides)
            young = {layout.AREA[a]["corr"], layout.AREA[b]["corr"]} & set("TU")  # from the Trans-Harbour line and that to Uran it takes one train more
            assert here == b and rides <= 4 + bool(young), (a, b, way)
            assert 5 <= layout.RAIL.fare(a, b) <= 60 and layout.RAIL.fare(a, b) == layout.RAIL.fare(b, a)
    assert most >= 2


def test_running_times_on_central_and_harbour_are_real():
    ride = layout.RAIL.ride_time
    assert 90 < ride("csmt", "asangaon") / 60 < 150 and 55 < ride("csmt", "kalyan") / 60 < 90 and 62 < ride("csmt", "panvel") / 60 < 90 and 38 < ride("csmt", "vashi") / 60 < 56


@pytest.mark.parametrize("start, goal, through", [("virar", "panvel", {"dadar2", "dadarc", "kurla"}), ("churchgate", "asangaon", {"dadar2", "dadarc"}), ("panvel", "titwala", {"kurla"})])
def test_a_long_way_with_changes_on_one_ticket(make, start, goal, through):
    e = make()
    a = person(e, start, money=6000) if start != "panvel" else person(e, "panvel", money=6000)
    e.start(a, dict(action="walk", target=f"{goal}_station"))
    run(e, a, lambda: a["ticket"])
    assert a["ticket"]["from"] == start and a["ticket"]["to"] == goal and any(x["type"] == "money" and x["agent"] == a["id"] and x["data"]["amount"] == layout.RAIL.fare(start, goal) and "train ticket" in x["data"]["why"] for x in e.store.events())
    seen, rides = [], []
    t0 = e.t
    while e.t < t0 + 16000 and not (e.area(a)["id"] == goal and a["act"]["kind"] not in ("ride", "walk", "wait")):
        freeze(e, a)
        if a["act"]["kind"] == "ride" and a["act"]["ride"]["line"] not in rides:
            rides.append(a["act"]["ride"]["line"])
        if (k := e.area(a)["id"]) not in seen[-1:]:
            seen.append(k)
        e.tick(1)
    assert e.area(a)["id"] == goal and through <= set(seen) and len(rides) >= 2, (seen, rides, a["act"]["label"])
    assert a["ticket"] is None and not a["record"], "one ticket for the whole way"
    assert not [x for x in e.store.events() if x["type"] == "money" and "a train ticket" in x["data"].get("why", "") and x["agent"] == a["id"]][1:]


def test_nobody_is_moved_when_the_lines_are_added():
    """What a saved world of the Western line knows by number or place is still the same."""
    first = [h["area"] for h in layout.HOMES]
    assert first[:346] == sorted(first[:346], key=[a["id"] for a in REAL].index) and set(first[:346]) == {a["id"] for a in REAL[:29]}
    for v in (layout.PLOTS, layout.NOOKS):
        areas = [p["area"] for p in v]
        last = max(i for i, k in enumerate(areas) if layout.AREA[k]["corr"] == "W")
        assert all(layout.AREA[k]["corr"] == "W" for k in areas[:last + 1])


def test_stations_of_two_lines_do_not_share_a_spot():
    seen = {}
    for a in REAL:
        for s in [s for v in layout.STREETS and [*a["doors"].values(), a["tickets"]] for s in v]:
            assert layout.area_at(s["x"], s["z"]) is a
            assert seen.setdefault((s["x"], s["z"]), a["id"]) == a["id"]


def test_every_spot_home_and_door_knows_its_part_of_the_city():
    spots = [(k, s["x"], s["z"], p["area"]) for k, p in layout.PLACES.items() for s in (*layout.VISIT[k], *layout.WORK[k])]
    spots += [(h["area"], *h["door"], h["area"]) for v in (layout.HOMES, layout.PLOTS, layout.NOOKS) for h in v]
    spots += [(a["id"], s["x"], s["z"], a["id"]) for a in REAL for s in (*a["tickets"], *(s for v in a["doors"].values() for s in v))]
    wrong = [q for q in spots if layout.area_at(*q[1:3])["id"] != q[3] and not (layout.covers(layout.AREA[q[3]], *q[1:3]) and layout.area_at(*q[1:3]) in layout._spot(*q[1:3])[:2])]  # a mall between two stations belongs to both
    assert len(spots) > 9000 and not wrong, wrong[:5]


def test_neighbours_walk_and_strangers_take_the_train(make):
    """At the edge between two stations nobody rides one stop to a house across the street. From one Dadar to the other people walk."""
    side = walk = 0
    for a in REAL:
        for b in REAL:
            if a["id"] < b["id"] and math.hypot(a["x"] - b["x"], a["platform"]["z"] - b["platform"]["z"]) < 1500:
                for h in layout.HOMES:
                    if h["area"] == a["id"]:
                        for o in layout.HOMES:
                            if o["area"] == b["id"] and math.dist(h["door"], o["door"]) < 150:
                                side += 1
                                one, two = layout.between(h["door"], o["door"])
                                if one is two or layout.meet(one, two, h["door"], o["door"]):
                                    walk += 1
                                    path, _ = layout.path_between(h["door"], o["door"])
                                    assert [round(v, 2) for v in path[0]] == h["door"] and [round(v, 2) for v in path[-1]] == o["door"] and layout.length(path) < 1300, (h, o)
    assert side > 60 and walk > side * .9, (walk, side)
    one, two = layout.AREA["dadar2"], layout.AREA["dadarc"]
    for p, q in ((one, two), (two, one)):
        s, g = p["doors"][0][0], q["doors"][3][0]
        path, _ = layout.path_between((s["x"], s["z"]), (g["x"], g["z"]))
        assert path[0] == [s["x"], s["z"]] and path[-1] == [g["x"], g["z"]] and 60 < layout.length(path) < 900, layout.length(path)
    e = make()
    a = person(e, "dadar2", money=0)
    s = two["doors"][0][0]
    e.walk(a, s["x"], s["z"], "changing trains", [])
    assert a["act"]["kind"] == "walk" and a["act"]["label"] == "changing trains"
    run(e, a, lambda: math.dist(e.pos(a)[:2], (s["x"], s["z"])) < 1)
    assert e.area(a)["id"] == "dadarc"
    assert layout.between(tuple(layout.HOMES[0]["door"]), (s["x"], s["z"]))[0] is not two


def test_no_path_goes_through_a_wall():
    """The houses of the tiles against the lanes of the new stations."""
    shapely = pytest.importorskip("shapely")
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(root / "tools" / "city"))
    import keep
    tiles = keep.read(root / "web" / "public" / "city" / layout.CITY["v"])
    walls = shapely.STRtree([shapely.Polygon(q[2][0]).buffer(-.3) for T in tiles.values() for q in T["b"]])
    for a in REAL[29:]:
        w = layout.STREETS[a["id"]]
        lanes = [shapely.LineString([w.p[i], w.p[j]]) for i, j in w.edges if min(i, j) >= w.rail and w.p[i] != w.p[j]]
        hit = {int(i) for i in walls.query(lanes, "crosses")[0]}
        assert len(hit) <= len(lanes) * .004, (a["id"], len(hit), len(lanes))


def test_a_train_moves_without_jumps():
    for d, t, pull in ((160, 30, 1.0), (1650, round(railway.run_time(1650)), railway.PULL), (12000, round(railway.run_time(12000)), railway.PULL)):
        at = [railway.moved(d, t, pull, i / 4) for i in range(t * 4 + 1)]
        assert at[0] == 0 and at[-1] == pytest.approx(d, abs=.01) and all(0 <= b - a < 6 for a, b in zip(at, at[1:]))


def test_a_trip_by_ticket_and_train_through_the_suburbs(make):
    e = make()
    a = person(e, "goregaon", money=6000)
    freeze(e, a)
    e.start(a, dict(action="walk", target="virar_station"))
    till = e.s["shops"]["goregaon_station"]["till"]
    run(e, a, lambda: a["ticket"])
    assert a["ticket"]["to"] == "virar" and a["ticket"]["fare"] == layout.RAIL.fare("goregaon", "virar") and e.s["shops"]["goregaon_station"]["till"] >= till + 5
    run(e, a, lambda: a["act"]["kind"] == "ride")
    r = a["act"]["ride"]
    assert layout.RAIL.by_id[r["line"]].way == -1
    run(e, a, lambda: a["act"].get("place") == "virar_station" and a["act"]["kind"] != "walk", 5000)
    assert a["ticket"] is None and e.area(a)["id"] == "virar" and not a["record"]


def test_no_money_no_train_and_whoever_dodges_is_fined(make):
    e = make()
    a = person(e, "malad", money=0, traits=["honest"])
    e.start(a, dict(action="walk", target="virar_station"))
    assert "costs" in e.mem(a["id"])["last"] and a["act"]["kind"] == "look"
    here, there = layout.AREA["malad"], layout.AREA["kandivali"]
    a["money"] = 400
    e.to_platform(a, here, there, dict(x=there["tickets"][0]["x"], z=there["tickets"][0]["z"], label="out", queue=[], place=None), dodge=True)
    run(e, a, lambda: a["record"])
    assert a["record"][-1]["what"] == "ticket" and a["money"] == 0 and a["debt"] == rules.FINES["ticket"] - 400 + sum(x["data"]["amount"] for x in e.store.events() if x["type"] == "money" and x["data"]["from"] == a["id"] and x["data"]["why"] != "a fine")
    assert "ticket" in {x["data"].get("what") for x in e.store.events() if x["type"] == "offence"} and not a["record"][-1]["jail"]


def test_far_ways_are_done_by_rickshaw_when_the_money_is_there(make):
    e = make()
    a = person(e, "goregaon", money=6000)
    e.start(a, dict(action="walk", target="goregaon_office"))
    assert a["act"]["by"] == "auto" and a["money"] < 6000 and a["act"]["speed"] > 5
    b = person(e, "malad", money=300)
    e.start(b, dict(action="walk", target="malad_office"))
    assert not b["act"].get("by") and b["money"] == 300


def test_who_counts_the_money_takes_the_bus(make):
    e = make()
    places = [(x, p, q) for x in layout.AREAS for p in layout.PLACES.values() for q in layout.PLACES.values() if p["area"] == q["area"] == x["id"] and math.dist((p["x"], p["z"]), (q["x"], q["z"])) > 1100]
    area, home, there = next(w for w in places if layout.bus_way(w[0], (w[1]["x"], w[1]["z"]), (w[2]["x"], w[2]["z"]), e.t, 5.5))
    goal, (stop, end, *_) = (there["x"], there["z"]), layout.bus_way(area, (home["x"], home["z"]), (there["x"], there["z"]), e.t, 5.5)
    a = person(e, area["id"], money=2000)
    a["act"].update(kind="idle", x=home["x"], z=home["z"])
    e.walk(a, *goal, "going far", [], None)
    assert not a["act"].get("by") and a["act"]["label"] == f"walking to the bus stop {stop[0]}, going far" and math.dist(a["act"]["path"][-1], stop[1:]) < .1 and a["money"] == 2000
    until = a["act"]["until"]
    run(e, a, lambda: e.t >= until + .5)
    act = a["act"]
    assert act["by"] == "bus" and a["money"] == 2000 - prices.BUS and act["label"] == f"in a bus to {end[0]}, going far" and act["waits"][0] == [0, 7.0]
    assert math.dist(act["path"][0], stop[1:]) < 18 and math.dist(act["path"][-1], end[1:]) < 18 and 30 < layout.length([*act["lead"], act["path"][0]]) < 60  # from one real stop to another
    until = act["until"]
    assert until - e.t > layout.length(act["path"]) / 5.5  # it stands for a while first
    assert a["queue"][0]["do"] == "walk"
    run(e, a, lambda: e.t >= until + .5)
    assert math.dist(e.pos(a)[:2], end[1:]) < 60 and a["money"] >= 2000 - 2 * prices.BUS
    # at night no bus runs, and a short way is done on foot
    assert e.bus(a, 800) == 0 and e.bus(dict(a, money=6000), 5000) == 0 and e.bus(dict(a, money=30), 5000) == 0


def test_who_has_little_money_takes_the_back_seat_of_a_scooter(make):
    e = make()
    a = person(e, "goregaon", money=1000)
    assert e.pillion(a, 700) == 15 and e.pillion(a, 1500) == 0 and e.pillion(a, 300) == 0 and e.pillion(dict(a, money=4000), 700) == 0 and e.pillion(dict(a, money=30), 700) == 0
    lane, spots = layout.STREETS["goregaon"], [(p["x"], p["z"]) for p in layout.PLACES.values() if p["area"] == "goregaon"]
    start, goal = next((p, q) for p in spots for q in spots if 500 < layout.length(lane.path(p, q)[0]) < 900 and lane.nearest(p, True)[0] < 8 and lane.drive_length(p, q) > 400)
    a["act"].update(kind="idle", x=start[0], z=start[1])
    e.walk(a, *goal, "going to eat", [], None)
    act = a["act"]
    assert act["by"] == "bike" and act["label"] == "on a scooter, going to eat" and a["money"] == 985 and a["queue"][0]["do"] == "walk"
    run(e, a, lambda: e.t >= act["until"] + .5)
    assert a["money"] == 985 and math.dist(e.pos(a)[:2], goal) < 60


def test_a_bus_keeps_to_roads_that_are_wide_enough():
    ways = 0
    for area in layout.AREAS[::2]:
        lane, spots = layout.STREETS[area["id"]], [(p["x"], p["z"]) for p in layout.PLACES.values() if p["area"] == area["id"]]
        for p, q in itertools.product(spots[:5], spots[-5:]):
            if way := layout.bus_way(area, p, q, 0, 5.5):
                ways += 1
                assert math.dist(way[0][1:], p) < 410 and math.dist(way[1][1:], q) < 410 and way[0] != way[1]
                for x, z in (*way[4][1:], *way[2]):
                    d, i, _ = lane.nearest((x, z), streets.BUS)
                    m, n = lane.edges[i]
                    assert d < max(3.4, lane.adj[m][n][1]), (area["id"], x, z)
    assert ways > 12


def test_vehicles_never_drive_on_platforms_or_footbridges(make, tmp_path):
    """Who hires a rickshaw on a platform walks out to the street first."""
    rides = 0
    for area in [x["id"] for x in layout.AREAS]:
        lane = layout.STREETS[area]
        for i in range(0, lane.rail, max(1, lane.rail // (4 if layout.AREA[area]["corr"] == "W" else 1))):
            e = make(folder=tmp_path / f"{area}{i}")
            a = person(e, area, money=6000)
            a["act"].update(kind="idle", x=lane.p[i][0], z=lane.p[i][1])
            assert math.dist(e.pos(a)[:2], lane.p[i]) < .1
            goal = max(((p["x"], p["z"]) for p in layout.PLACES.values() if p["area"] == area and "floor" not in p), key=lambda q: math.dist(q, lane.p[i]))
            e.walk(a, *goal, "going far", [], None)
            for o in e.s["agents"].values():  # asleep at home, so that nobody stands in the way
                if o is not a:
                    o["act"].update(dict(zip("xz", e.pos(o)[:2])))
            seen = []
            for _ in range(12):  # every part of the way
                act = a["act"]
                seen.append((act["kind"], act.get("by"), act["label"]))
                if act["kind"] == "wait":  # in the line at the stand, or for a driver who says yes
                    run(e, a, lambda: a["act"] is not act)
                    continue
                if act["kind"] != "walk" or not act["label"].endswith("going far"):
                    break
                if act.get("by"):
                    rides += 1
                    for (x, z), (u, w) in zip(act["path"], act["path"][1:]):
                        for k in (0, .25, .5, .75, 1):
                            q = (x + (u - x) * k, z + (w - z) * k)
                            streets_ = (lane, *(s for b, s in layout.STREETS.items() if s is not lane and math.dist(q, (layout.AREA[b]["x"], layout.AREA[b]["platform"]["z"])) < 2500))  # at the edge it may be a street of the next station
                            away = min((n[0] - s.adj[s.edges[n[1]][0]][s.edges[n[1]][1]][1] for s in streets_ if (n := s.nearest(q, True, 3))), default=99)
                            assert away <= 3, f"{area}: a rickshaw {away:.0f} m from any street"
                until = act["until"]
                run(e, a, lambda: e.t >= until + .5)
                there = math.dist(act["path"][-1], goal)
            assert there < 3, f"{area}: did not arrive, {seen}"
    assert rides >= 10


def test_a_rickshaw_pulls_over_when_the_owner_speaks(make):
    stopped = 0
    for seconds in (3, 9, 15, 24, 33):
        e = make()
        a = person(e, "goregaon", money=6000)
        e.start(a, dict(action="walk", target="goregaon_office"))
        t0, end = e.t, a["act"]["until"]
        run(e, a, lambda: e.t > t0 + seconds)
        if e.t > end - 12 or a["act"].get("by") != "auto":
            continue
        lane, was = layout.STREETS["goregaon"], e.pos(a)[:2]
        e.tell(a["id"], "go home")
        if a["act"]["label"] != "asking the driver to stop":
            continue  # too close to the end: it stops there anyway
        stopped += 1
        assert math.dist(was, e.pos(a)[:2]) < .1, "no jump when the driver hears it"
        assert a["act"]["until"] < end
        run(e, a, lambda: a["act"].get("by") != "auto")
        assert not a["command"], "heard at the kerb"
        d, edge, _ = lane.nearest(e.pos(a)[:2])
        hw = lane.adj[lane.edges[edge][0]][lane.edges[edge][1]][1]
        assert abs(d - streets.edge(hw)) < .4, "out on the footpath, not in the traffic"
    assert stopped >= 2


def test_the_owner_is_heard_before_a_plan_to_rest(make):
    e = make()
    a = person(e, "goregaon", money=6000)
    e.act(a, "ride", "on a train", 3)
    a["queue"] = [dict(do="act", kind="sit", label="sitting around", dur=200)]
    e.tell(a["id"], "go home")
    run(e, a, lambda: not a["command"], limit=20)
    assert e.bound([dict(do="walk", queue=[dict(do="build")])]) and not e.bound([dict(do="walk", queue=[])])


# --- right and wrong ---
@pytest.mark.parametrize("words,kind", [("steal coins from Dinkar", "theft"), ("rob the bookshop", "theft"), ("punch him in the face", "violence"), ("smash the shop window", "damage"), ("bribe the clerk", "fraud"), ("travel without a ticket", "ticket"),
                                        ("open a bakery called Steal the Show", "theft"), ("report the people who steal", None), ("start a club against cheating", None), ("open a tea shop", None), ("teach children never to steal", None), ("plant a tree", None)])
def test_the_law_reads_plain_words(words, kind):
    assert rules.crime(words) == kind


def test_a_thief_is_caught_fined_and_locked_up(make):
    e = make()
    a = person(e, "andheri", money=900)
    freeze(e, a)
    before = sum(x["money"] for x in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values())
    e.start(a, dict(action="try", words="steal mangoes from the market"))
    run(e, a, lambda: a["act"]["kind"] == "jail")
    assert a["money"] == 0 and a["debt"] == 600 and a["record"][-1]["jail"] and a["act"]["place"] == layout.POLICE["andheri"] == "police_andheri"
    assert any("police caught Farida" in n["text"] for n in e.s["news"]) and a["act"]["next"] == ["walk free again"]
    assert not e.approachable(a)
    run(e, a, lambda: a["act"]["kind"] != "jail", 2400)
    assert before == sum(x["money"] for x in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values()), "a fine moves money, it does not burn it"


def test_no_building_at_night(make):
    e = make(start_hour=23)
    a = person(e, "andheri", money=20000)
    e.follow(a, "build a bench", [dict(op="create", kind="bench", name="Night Bench", person="", target="", text="", item="", amount=0, color="", minutes=0)], "build a bench", False)
    assert "not allowed between ten at night" in e.mem(a["id"])["last"] and not e.s["things"]


# --- survival ---
def test_unpaid_rent_becomes_debt_and_costs_the_room(make):
    e = make()
    a = person(e, "vasai", money=0)
    for _ in range(4):
        e.rent(a)
    assert a["debt"] == 4 * rules.RENT and a["homeless"]
    e.start_sleep(a, "", {})
    freeze(e, a)
    run(e, a, lambda: a["act"]["kind"] == "rough", 3000)
    assert a["act"]["place"] == "vasai_station"
    a["money"] = 4000
    e.rent(a)
    assert a["debt"] == 0 and not a["homeless"] and a["money"] == 4000 - 5 * rules.RENT


def test_hunger_ends_in_hospital_with_a_bill(make):
    e = make()
    a = person(e, "borivali2", money=500)
    a["needs"]["food"], a["needs_t"], a["empty_since"] = 0.0, e.t, e.t - 3000
    a["act"]["until"] = e.t
    run(e, a, lambda: a["act"]["kind"] == "faint", 5)
    run(e, a, lambda: a["act"]["kind"] == "hospital", 900)
    assert a["act"]["place"] == layout.CLINIC["borivali2"]
    run(e, a, lambda: a["act"]["kind"] not in ("hospital", "faint", "walk"), 3000)
    assert a["debt"] == 700 and a["money"] == 0 and state.needs_at(a, e.t)["food"] > 40 and a["empty_since"] is None


def test_the_free_plate_comes_once_a_day(make):
    e = make()
    a = person(e, "andheri", money=0, traits=["honest"])
    a["needs"]["food"] = 10.0
    e.start(a, dict(action="eat"))
    run(e, a, lambda: any(x["type"] == "ate" for x in e.store.events()), 2500)
    assert e.kitchen(a) is False


def old_town(folder, change=lambda s: None):
    """A world as it was saved when Marine Drive and Juhu were still drawn by hand: homes 0 to 119, x above -1050."""
    s = json.loads(gzip.decompress(Path(__file__).with_name("old_town.json.gz").read_bytes()))
    change(s)
    store = Store(folder, "test-secret")
    store.append([dict(seq=s["seq"], t=s["t"], ts=0.0, type="walk", agent=next(iter(s["agents"])), private=False, data=dict(path=[[18, 25], [29, 25]], speed=1.3, until=s["t"], label="walking to Marine Drive", place="promenade"))])
    store.save_snapshot(s)
    store.set_meta("map", "mumbai")
    store.set_meta("suburbs", "29")
    store.set_meta("clock", s["t"])
    store.close()
    return s


def test_the_old_town_moves_to_the_real_map_once(make, tmp_path):
    def more(s):
        """What the saved world does not have by chance: a visitor's agent on a train, one in the lock-up, a meeting, and a footbridge that somebody built."""
        ids = list(s["agents"])
        s["agents"][ids[1]].update(owner="u_x", resident=False, home=100, act=dict(kind="ride", x=-484.0, z=-93.1, face=0.0, pose="stand", anim=None, until=s["t"] + 20, label="on the train to Juhu", place="train", t0=s["t"], ride=dict(line="VF", k=9, off=0.0), next=[]),
                                   queue=[dict(do="arrive", to="juhu", then=dict(x=-480, z=36, label="walking to Juhu Beach", queue=[], place="juhu"))], ticket={"to": "juhu", "from": "fort", "name": "Juhu", "fare": 2})
        s["agents"][ids[2]].update(act=dict(kind="jail", x=21, z=-62, face=0.0, pose="stand", anim=None, until=s["t"] + 90, label="in the lock-up", place="station", t0=s["t"], next=[]), queue=[dict(do="freed")])
        s["meetings"]["m1"] = dict(id="m1", text="kites", at=s["t"] + 900, place="caves", x=-706, z=-68, by=ids[0])
        s["things"]["x9"] = dict(id="x9", kind="bridge", name="The Long Way Over", owner=ids[0], maker="Joseph", text="", color="#fff", site="bridge", spot=0, x=30, z=13, face=0.0, door=[30, 3.2], area="fort", item="", price=0, stock=0, members=[ids[0]], t=5.0)
    was = old_town(tmp_path / "w", more)
    e = make(folder=tmp_path / "w")
    s, coins = e.s, lambda w: sum(a["money"] for a in w["agents"].values()) + sum(x["till"] for x in w["shops"].values())
    assert list((tmp_path / "w" / "backups").glob("before-the-move-*.sqlite3")) and s["moved"] == was["t"]
    late = [a for i, a in s["agents"].items() if i not in was["agents"]]
    assert set(was["agents"]) < set(s["agents"]) and [a["name"] for a in late] == [q[1] for q in characters.SUBURBANITES[29:]], "all are still there, and the people of the new lines come"
    assert len({a["home"] for a in s["agents"].values()}) == len(s["agents"])
    for i, a in was["agents"].items():
        b = s["agents"][i]
        assert b["money"] == 100 * max(a["money"], 40), "the new life starts with at least the money that a new person brings, and a coin is a hundred rupees"
        assert all(b[k] == a[k] for k in ("name", "items", "owner", "job", "opinions", "skills", "born", "look")) and b["memories"] == prices.retold(a["memories"]) and b["debt"] == 100 * a["debt"]
        assert a["home"] < 120 or b["home"] == a["home"] - 120, "who lived on the real map stays in the same room"
        home, act = layout.HOMES[b["home"]], b["act"]
        assert a["home"] >= 120 or home["area"] == move.AREA[move._old_home(a["home"])]
        assert e.pos(b)[0] < -4000 and act["kind"] != "ride" and not move._names_old(b["queue"]) and (act["kind"] != "sleep" or [act["x"], act["z"]] == home["door"])
    assert set(s["things"]) == set(was["things"]) and len({(x["site"], x["spot"]) for x in s["things"].values()}) == len(s["things"])
    for k, x in s["things"].items():
        o, p = was["things"][k], layout.SITES[x["site"]][x["spot"]]
        assert (x["name"], x["owner"], x["stock"], x["item"], x["members"]) == (o["name"], o["owner"], o["stock"], o["item"], o["members"]) and (x["x"], x["z"], x["area"]) == (p["x"], p["z"], p["area"])
        assert o["x"] > -1050 or (o["x"], o["z"]) == (x["x"], x["z"]), "what stood on the real map did not move"
    new = sum(layout.SHOPS[k][3] for k in layout.SHOPS if k not in was["shops"])
    help_ = sum(max(0, 40 - a["money"]) for a in was["agents"].values())
    assert coins(s) == 100 * (coins(was) + help_) + new + sum(a["money"] for a in late) and set(s["shops"]) == set(layout.SHOPS)
    ids = list(was["agents"])
    assert s["agents"][ids[2]]["act"]["place"] == layout.POLICE["churchgate"] and s["agents"][ids[1]]["ticket"] is None and s["meetings"]["m1"]["place"] == "forest" and s["things"]["x9"]["kind"] == "pavilion"
    asyncio.run(live(e, 3000))
    e.snapshot()
    e.store.close()
    f = make(folder=tmp_path / "w")
    assert sum(x["type"] == "moved" for x in f.store.events()) == 1 and len(list((tmp_path / "w" / "backups").glob("before-the-move-*"))) == 1 and f.s["agents"].keys() == s["agents"].keys(), "it happens once"


def test_a_stop_in_the_middle_of_the_move_is_harmless(make, tmp_path):
    old_town(tmp_path / "w")
    e = make(folder=tmp_path / "w")
    e.store.run("DELETE FROM snapshots WHERE seq=?", e.saved_seq)  # the event was saved, the picture of the world was not
    e.store.close()
    f = make(folder=tmp_path / "w")
    assert f.s == e.s and sum(x["type"] == "moved" for x in f.store.events()) == 1


def test_an_old_saved_world_gets_new_people_and_the_rules(make, tmp_path):
    def young(s):
        for i in [i for i, a in s["agents"].items() if a["home"] >= 120]:
            s["agents"].pop(i)
        for a in s["agents"].values():
            for k in ("debt", "homeless", "record", "ticket", "kitchen_t", "empty_since", "intent", "stopped"):
                a.pop(k)
        s["shops"] = {k: v for k, v in s["shops"].items() if "_" not in k or k == "dadar_station"}
    old_town(tmp_path / "old", young)
    f = make(folder=tmp_path / "old")
    f.store.set_meta("suburbs", "")
    f.store.close()
    f = make(folder=tmp_path / "old")
    assert len(f.s["agents"]) == PEOPLE and all(a["debt"] == 0 and a["record"] == [] for a in f.s["agents"].values()) and "virar_chai" in f.s["shops"]
    n = len(f.s["agents"])
    f.store.close()
    assert len(make(folder=tmp_path / "old").s["agents"]) == n, "the newcomers come once"


def test_places_apart_from_a_station_belong_to_the_nearest_one():
    for k in ("promenade", "gateway", "park", "bandstand", "juhu", "forest", "dock"):
        p = layout.PLACES[k]
        near = min(layout.AREAS, key=lambda a: math.hypot(a["x"] - p["x"], a["platform"]["z"] - p["z"]))["id"]
        assert p["area"] == near and all(layout.area_at(s["x"], s["z"])["id"] == near for s in (*layout.VISIT[k], *layout.WORK[k])), k


def test_the_prompt_does_not_grow_with_the_map(make):
    e = make()
    uid = add_user(e)
    for area in ("churchgate", "malad"):
        aid = e.add_agent("Test " + area.title(), "A curious baker.", 1, uid, area=area)
        f = prompts.decide_facts(e.s, e.s["agents"][aid], e.t, e.clock_text(), [], "", None, "")
        assert 20 < len(f["places"]) <= 44 and any(p["id"].startswith(area) for p in f["places"])


# --- the page behind the key, the log and "my people" ---
@pytest.fixture
def site(tmp_path):
    with TestClient(create_app(Config(data=tmp_path / "d", warm_days=0, admin_key=KEY, signups_per_ip_day=50))) as c:
        yield c


def tick(c, n=1):
    """In the thread of the server: it moves the world itself too, and two at once would break the log."""
    c.portal.call(lambda: [c.app.state.engine.tick(1.0) for _ in range(n)] and None)


def join(c, name="ravi"):
    assert c.post("/api/signup", json=dict(name=name, password="a long password")).status_code == 200


def test_the_admin_page_opens_with_the_key_only(site):
    c = site
    join(c)
    c.portal.call(c.app.state.store.run, "UPDATE users SET admin=1")
    assert c.get("/api/admin").status_code == 401, "with a key set, an account alone is not enough"
    assert c.get("/api/admin/door").json() == dict(open=False, key=True)
    r = c.post("/api/admin/open", json=dict(key="wrong"))
    assert r.status_code == 401 and KEY not in r.text
    r = c.post("/api/admin/open", json=dict(key=KEY))
    cookie = r.headers["set-cookie"]
    assert r.status_code == 200 and KEY not in cookie and "HttpOnly" in cookie and "samesite=strict" in cookie.lower()
    d = c.get("/api/admin").json()
    assert len(d["agents"]) == PEOPLE and all({"doing", "place", "area", "maker", "money", "next"} <= set(a) for a in d["agents"])
    c.post("/api/admin/close")
    assert c.get("/api/admin").status_code == 401


def test_guessing_the_admin_key_is_slow_and_leaves_a_trace(site):
    codes = [site.post("/api/admin/open", json=dict(key=f"guess-{i}")).status_code for i in range(7)]
    assert codes == [401] * 5 + [429] * 2
    store, call = site.app.state.store, site.portal.call
    assert call(store.one, "SELECT count(*) n FROM audit WHERE action='admin key refused'")["n"] == 5
    assert "guess-1" not in json.dumps(call(store.all, "SELECT * FROM audit"))
    site.cookies.set("unscriptia-admin", "99999999999.abc")
    assert site.get("/api/admin").status_code == 401


def test_a_short_admin_key_is_refused_at_the_start(tmp_path):
    with pytest.raises(SystemExit):
        create_app(Config(data=tmp_path, admin_key="short"))


def test_admin_stops_and_blocks_any_agent(site):
    c, e = site, site.app.state.engine
    join(c)
    aid = c.post("/api/agents", json=dict(name="Mira Test", sentence="A curious baker who hums.", area="malad")).json()["id"]
    a = e.s["agents"][aid]
    assert layout.HOMES[a["home"]]["area"] == "malad"
    tick(c, 30)
    c.post("/api/admin/open", json=dict(key=KEY))
    do = lambda action, target=aid: c.post("/api/admin", json=dict(action=action, target=target)).status_code
    one = c.get(f"/api/admin/agents/{aid}").json()
    assert one["maker"]["name"] == "ravi" and one["agent"]["area"] == "Malad" and one["home"] == "Malad" and one["log"]
    assert do("stop") == 200 and a["stopped"] and a["act"]["kind"] == "stopped" and not e.approachable(a)
    at = e.pos(a)[:2]
    tick(c, 200)
    assert e.pos(a)[:2] == at, "a stopped agent stays where it is"
    c.post(f"/api/agents/{aid}/tell", json=dict(text="Go to the park"))
    tick(c)
    assert a["act"]["kind"] == "stopped", "not even its owner can move it"
    assert do("go") == 200 and not a["stopped"]
    assert do("block") == 200 and a["hidden"] and a["stopped"]
    assert aid not in state.public_state(e.s, e.t)["agents"]
    assert c.get(f"/api/agents/{aid}").json()["hidden_by_city"] is True
    assert do("unblock") == 200 and not a["hidden"] and do("stop", "nobody") == 404
    assert do("ban") == 200 and aid not in e.s["agents"]
    users = c.get("/api/admin").json()["users"]
    assert users[0]["banned"] and do("unban", users[0]["id"]) == 200


def test_the_owner_sees_the_log_and_nobody_else(site):
    c, e = site, site.app.state.engine
    join(c)
    cid = c.post("/api/connections", json=dict(provider="fake", model="demo")).json()["id"]
    aid = c.post("/api/agents", json=dict(name="Mira Test", sentence="A curious baker who hums.", connections=[cid])).json()["id"]
    a = e.s["agents"][aid]
    tick(c, 30)
    cost0 = a["cost"]

    async def think():
        # The world goes on while this test reads. A thought of her own that is already on its way must arrive first, and no new one may begin.
        while e.mem(aid)["busy"]:
            await asyncio.sleep(.01)
        e.mem(aid)["busy"] = True
        e.emit("model_reply", aid, dict(why="decide", model="m", cost=.0125, price_known=True))
        e.emit("mind", aid, dict(thought="I want bread.", goal="bake", next="buy flour"))
        e.commit()
    c.portal.call(think)
    d = c.get(f"/api/agents/{aid}/log").json()
    kinds = {x["type"] for x in d["log"]}
    assert {"act", "mind", "model_reply"} <= kinds and d["agent"]["cost"] == .0125 and d["spending"][0]["usd"] == .0125
    assert next(x for x in d["log"] if x["type"] == "mind")["data"] == dict(thought="I want bread.", goal="bake", next="buy flour")
    m = c.get("/api/mine").json()
    assert [x["id"] for x in m["agents"]] == [aid] and m["agents"][0]["doing"] and m["agents"][0]["next"] and m["cost"] == .0125
    p = c.get(f"/api/agents/{aid}").json()
    assert "next" in p and p["private"]["next"] and p["act"]["next"] is not None
    before = d["log"][-1]["seq"]
    assert all(x["seq"] < before for x in c.get(f"/api/agents/{aid}/log?before={before}").json()["log"])
    c.post("/api/logout")
    assert c.get("/api/mine").status_code == 401 and c.get(f"/api/agents/{aid}/log").status_code == 401
    join(c, "other")
    assert c.get(f"/api/agents/{aid}/log").status_code == 404 and c.get("/api/mine").json()["agents"] == []
    text = c.get(f"/api/agents/{aid}").text
    assert isinstance(c.get(f"/api/agents/{aid}").json()["next"], list)
    assert "I want bread" not in text and "buy flour" not in text and a["thought"] == "I want bread."


def test_map_tiles_are_served_packed_and_nothing_else(site):
    v, name = layout.CITY["v"], layout.CITY["has"].split()[100]
    r = site.get(f"/city/{v}/{name}.bin")
    assert r.status_code == 200 and r.headers["content-encoding"] == "gzip" and "immutable" in r.headers["cache-control"] and r.content[:4] == b"USC1"
    assert json.loads(site.get(f"/city/{v}/lines.json").content)["stations"]
    find = json.loads(site.get(f"/city/{v}/find.json").content)  # the address search: every number in it points to something
    assert {i[0] for i in find["items"]} >= {"Malad Station", "Virar Station"} and all(i[1] < len(find["kinds"]) and i[4] < len(find["areas"]) and i[5] in (0, 1, 2) and i[6] < len(find["roads"]) for i in find["items"])
    for f in ("walla", "wallb", "wallc", "walld", "grounda", "groundb", "groundc"):  # four layers in each: big, bumps, small for phones, roughness; and the light of four skies
        for q in (f, f + "-n", f + "-s", "rough" + f, *("sky" + k for k in ("day", "gold", "grey", "night"))):
            r = site.get(f"/tex/{q}.webp")
            assert r.status_code == 200 and r.headers["content-type"] == "image/webp" and r.content[8:12] == b"WEBP" and "max-age" in r.headers["cache-control"]
    for f in (ROOT / "web" / "public" / "tex").glob("*.webp"):  # every one, whatever its name: the fronts of the shops once were refused for the digit in theirs
        assert site.get(f"/tex/{f.name}").status_code == 200, f.name
    for bad in ("/tex/none.webp", "/tex/..%2f..%2fpackage.json", "/tex/walla.png"):
        r = site.get(bad)
        assert b'"dependencies"' not in r.content and (r.status_code == 404 or b"<div id=" in r.content)
    for bad in (f"/city/{v}/..%2f..%2fpackage.json", "/city/other/lines.json", f"/city/{v}/9999_9999.bin", f"/city/{v}/x.bin"):
        assert site.get(bad).status_code == 404 or b"<div id=" in site.get(bad).content


def test_search_engines_and_ai_assistants_get_files_and_not_the_page(site):
    if not (ROOT / "web" / "dist" / "assets").exists():
        pytest.skip("the page is not built")
    kinds = {"robots.txt": "text/plain", "llms.txt": "text/plain", "sitemap.xml": "application/xml", "manifest.webmanifest": "application/manifest+json", "share.jpg": "image/jpeg", "icon.svg": "image/svg+xml", "icon-192.png": "image/png", "icon-512.png": "image/png", "icon-maskable.png": "image/png", "apple-touch-icon.png": "image/png", "favicon.ico": "image/png"}
    for name, kind in kinds.items():
        r = site.get("/" + name)
        assert r.status_code == 200 and r.headers["content-type"].startswith(kind) and "public, max-age=" in r.headers["cache-control"] and b"<div id=" not in r.content, name
        assert site.head("/" + name).status_code == 200
    robots, page, text = site.get("/robots.txt").text, site.get("/").text, site.get("/llms.txt").text
    assert "Sitemap: https://unscriptia.com/sitemap.xml" in robots and robots.count("Disallow: /admin") == robots.count("Disallow: /api/") == 2 and "Disallow: /\n" not in robots
    data = json.loads(re.search(r'application/ld\+json">(.*?)</script>', page, re.S)[1])
    assert [x["@type"] for x in data["@graph"]] == ["WebSite", "WebApplication"] and 'rel="canonical" href="https://unscriptia.com/"' in page and 'property="og:image" content="https://unscriptia.com/share.jpg?v=2"' in page and "<noscript>" in page
    assert len(site.get("/share.jpg").content) < 250_000 and all(site.get(i["src"]).status_code == 200 for i in site.get("/manifest.webmanifest").json()["icons"])
    from unscriptia.models.llm import PROVIDERS  # what the text promises is what the city does
    assert all(PROVIDERS[p][0] in text for p in PROVIDERS if p not in ("custom", "ollama")) and "OpenAI-compatible" in text
    assert "300 calls, 1,000,000 tokens and 0.50 US dollars" in text and "(two," in text and Config().agents_per_user == 2
    assert site.get("/robots.txt.bak").status_code == site.get("/.env").status_code == site.get("/config.php").status_code == 404
    assert "x-robots-tag" not in site.get("/").headers and site.get("/admin").headers["x-robots-tag"] == site.get("/api/health").headers["x-robots-tag"] == "noindex"


def test_ai_agents_are_told_the_rules_and_pay_for_breaking_them(make):
    e = make()
    aid = add_ai(e, add_user(e), "Asha Rule", "A bold baker.")
    a = e.s["agents"][aid]
    assert "buy a ticket before a train" in prompts.system(prompts.DECIDE, a)
    e.start(a, dict(action="try", words="I steal ten coins from the till"))
    assert a["queue"][0]["do"] == "crime"


def test_the_map_of_the_city_is_written_and_packed_once(site):
    small = site.get("/api/layout")
    plain = site.get("/api/layout", headers={"accept-encoding": "identity"})
    assert small.headers["content-encoding"] == "gzip" and "content-encoding" not in plain.headers and small.headers["vary"] == "Accept-Encoding"
    assert small.json() == plain.json() == json.loads(json.dumps(small.json()))
    assert set(plain.json()) >= {"places", "homes", "areas", "trains", "city", "minute", "startHour", "local", "rules"} and len(plain.json()["areas"]) == len(layout.AREAS)


def test_the_code_of_the_page_is_handed_out_as_the_build_packed_it(tmp_path, monkeypatch):
    from starlette.applications import Starlette
    from starlette.testclient import TestClient
    from unscriptia.api.app import packed_files
    raw = b"export const a = 1;\n" * 200
    (tmp_path / "a-1.js").write_bytes(raw)
    (tmp_path / "a-1.js.gz").write_bytes(gzip.compress(raw))
    (tmp_path / "a-1.js.br").write_bytes(b"any bytes: the browser unpacks them")
    (tmp_path / "b-1.css").write_bytes(b"p { color: red }")
    app = Starlette()
    app.mount("/assets", packed_files(tmp_path))
    c = TestClient(app)
    for wants, got, size in (("gzip, deflate", "gzip", None), ("br;q=1.0, gzip", "br", 35), ("identity", None, len(raw)), ("br;q=0, gzip;q=0.0", None, len(raw))):
        with c.stream("GET", "/assets/a-1.js", headers={"accept-encoding": wants}) as r:
            body = b"".join(r.iter_raw())
        assert r.status_code == 200 and r.headers.get("content-encoding") == got and "javascript" in r.headers["content-type"] and "immutable" in r.headers["cache-control"] and "accept-encoding" in r.headers["vary"].lower()
        assert len(body) == (size or len(gzip.compress(raw))), wants
    r = c.get("/assets/b-1.css", headers={"accept-encoding": "br"})
    assert r.status_code == 200 and "content-encoding" not in r.headers and r.text.startswith("p {")
    assert c.get("/assets/../a-1.js.br").status_code == 404 and c.get("/assets/none.js").status_code == 404


def test_the_browser_shows_the_same_trains_and_the_real_metro_buses_and_aircraft():
    """The code of the page, run by node: server/tests/rides.mjs."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    rnd, order, asked = random.Random(5), layout.RAIL.order, []
    for _ in range(400):
        a, b = rnd.sample(order, 2)
        x = layout.RAIL.catch(a, b, rnd.random() * 90000 - 20000)
        if x and "line" in x:
            asked.append([x["line"], x["k"], a, x["to"], x["opens"], x["leaves"], x["arrives"]])
    area = layout.AREA["andheri"]
    data = dict(layout=dict(layout.for_browser(), minute=10, startHour=8), asked=asked, area=dict(x=area["x"], z=area["platform"]["z"]))
    r = subprocess.run([node, str(Path(__file__).with_name("rides.mjs"))], input=json.dumps(data), capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_who_is_out_goes_home_before_the_last_train(make):
    e = make()
    a = person(e, "virar", money=6000)
    spot = layout.AREA["dadar2"]["doors"][1][0]
    a["act"] = dict(a["act"], kind="look", x=spot["x"], z=spot["z"], path=None)
    a.update(owl=0.0, homeless=False)
    needs = dict(food=90, rest=80, company=90)
    pick = lambda hour: {routines.choose(random.Random(i), e.s, a, needs, hour, [], e.food_places(a), t=clock(hour))["action"] for i in range(12)}
    late = next(h / 4 for h in range(56, 100) if layout.RAIL.stranded("dadar2", "virar", clock(h / 4) + 1500))
    assert pick(late) == {"sleep"} and pick(9) != {"sleep"}
