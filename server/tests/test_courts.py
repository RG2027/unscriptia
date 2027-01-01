"""Courts: from the wrong to the judgment, at the court that hears such a case in the real city."""
import json

import pytest
from test_heart import at_hour, town

from unscriptia.world import courts, layout, life, state

WEEKDAY = 11


def ready(make, **more):
    e, people = town(make, 8, **more)
    at_hour(e, WEEKDAY)
    for p in people:
        p["needs"], p["needs_t"], p["money"], p["ill"], p["ai"] = dict(food=90.0, rest=90.0, company=60.0, purpose=60.0), e.t, 6000, None, False
        p["homeless"], p["unpaid"], p["record"], p["debt"] = False, 0, [], 0
    return e, people


def one(e):
    return next(iter(courts.docket(e.s)))


def sit(e, c, *who):
    """Everybody is in the court room, and the hour has come."""
    e.t = c["at"] + courts.SITTING * e.minute
    for p in who:
        p["act"] = dict(p["act"], kind="court", place=c["court"], until=e.t + 60)


def test_every_part_of_the_city_has_every_court():
    for area in layout.AREA:
        for kind in set(courts.HEARS.values()):
            assert (kind, area) in courts.SERVES, (kind, area)
    names = {layout.PLACES[k]["name"] for k in courts.COURTS}
    assert len(names) == 28 and {"Bombay High Court", "Girgaon Court", "Vile Parle Court", "Shindewadi Court, Dadar", "Railway Court, CSMT", "Railway Court, Mumbai Central"} <= names


def test_the_right_court_hears_it():
    at = lambda kind, area: layout.PLACES[courts.SERVES[courts.HEARS[kind], area]]["name"]
    assert at("theft", "andheri") == "Andheri Court" and at("violence", "andheri") == "City Civil and Sessions Court, Dindoshi" and at("violence", "sion") == "City Civil and Sessions Court, Fort"
    assert at("room", "ghatkopar") == "Court of Small Causes, Dhobi Talao" and at("room", "borivali2") == "Court of Small Causes, Bandra"
    assert at("family", "colaba" if "colaba" in layout.AREA else "churchgate") == "Family Court, Bandra" and at("wages", "thane") == "Labour Court, Thane"
    assert at("ticket", "virar") == "Railway Court, Mumbai Central" and at("ticket", "kurla") == "Railway Court, CSMT" and at("theft", "virar") == "Vasai Court" and at("appeal", "panvel") == "Bombay High Court"


def test_there_is_a_way_from_the_station_to_every_court():
    for k in courts.COURTS:
        p = layout.PLACES[k]
        stop, spot = layout.PLACES[p["area"] + "_station"], layout.VISIT[k][0]
        path, _ = layout.path_between((stop["x"], stop["z"]), (spot["x"], spot["z"]), 0, 1.3)
        far = layout.length(path)
        assert 100 < far < 8000, (p["name"], far)
        assert max(layout.apart(p1, p2) for p1, p2 in zip(path, path[1:])) < 420, p["name"]
        assert layout.apart((spot["x"], spot["z"]), (p["x"], p["z"])) < 60, p["name"]


def test_unpaid_wages_from_the_street_to_the_judgment(make):
    """The whole way, step by step, as it happens in the city."""
    e, (a, *_) = ready(make)
    a["unpaid"], a["traits"] = 4, ["stubborn", "honest", "blunt"]
    shop = layout.JOBS[a["job"]][3]
    e.s["shops"][shop]["till"] = 20000
    e.r.random = lambda: .2
    assert e.wants_justice(a)
    q = next(x for x in [*a["queue"], *(y for x in a["queue"] for y in x.get("queue", ()))] if x["do"] == "file")
    before = a["money"]
    e.do_file(a, q, [])
    c = one(e)
    assert c["a"] == a["id"] and c["kind"] == "wages" and "labour" in c["court"] and a["money"] == before - courts.FEE and c["law"][1].startswith("Advocate") and c["judge"][1].startswith("Judge")
    assert e.day(c["at"]) % 7 in (1, 2, 3, 4, 5) and 10 <= (e.config.start_hour + c["at"] / e.minute / 60) % 24 <= 16, "on a weekday, while the court is open"
    # On the day: they set out in time and wait in the court room.
    e.t = c["at"] - 28 * e.minute
    p = layout.VISIT[c["court"]][0]
    a["act"] = dict(kind="look", x=p["x"] + 30, z=p["z"], face=0, pose="stand", anim=None, t0=e.t, until=e.t, label="", place=None)
    a["needs_t"], a["needs"] = e.t, dict(food=90.0, rest=90.0, company=60.0, purpose=60.0)
    assert e.by_hearing(a) and "Labour Court" in a["act"]["label"]
    for _ in range(int(60 * e.minute) + 120):
        e.tick(1.0)
        if a["act"]["kind"] == "court":
            break
    assert a["act"]["kind"] == "court" and a["act"]["place"] == c["court"]
    money, till = a["money"], e.s["shops"][shop]["till"]
    c = e.s["cases"][c["id"]]
    c["put_off"], c["proof"] = 1, .99
    e.t = c["at"] + courts.SITTING * e.minute
    e.hearings()
    c = e.s["cases"][c["id"]]
    assert c["over"]["won"] and "pays ₹1,200" in c["over"]["text"] and a["money"] == money + 1200 and e.s["shops"][shop]["till"] == till - 1200 and a["unpaid"] == 0
    assert any("decided the case" in m["text"] for m in a["memories"]) and any("decided: the boss pays" in n["text"] for n in e.s["news"])
    assert e.in_court()["done"][0]["over"]["won"] and not e.in_court()["waits"]


def test_who_steals_answers_for_it_and_may_be_found_not_guilty(make):
    e, (a, *_) = ready(make)
    e.do_fined(a, dict(what="theft", then=[]), [])
    c = one(e)
    assert c["a"] is None and c["b"] == a["id"] and c["one"] == "The city" and c["claim"] == 1500 and "worry" in a["heart"]["v"]
    c["put_off"], c["proof"] = 1, 0.0
    e.r.random = lambda: .5
    sit(e, c, a)
    money = a["money"]
    e.hearings()
    c = e.s["cases"][c["id"]]
    assert "not guilty" in c["over"]["text"] and a["money"] == money + 1500 and a["record"][-1]["cleared"]


def test_another_date_and_then_no_more(make):
    e, (a, *_) = ready(make)
    assert e.file_case(a, "room", "the landlord", .5, 0) and not e.file_case(a, "room", "the landlord", .5, 0)
    first = one(e)["at"]
    for n in (1, 2):
        c = one(e)
        e.t = c["at"] + courts.SITTING * e.minute  # nobody is there
        e.hearings()
        assert one(e)["put_off"] == n and one(e)["at"] > first
    c = one(e)
    e.t = c["at"] + courts.SITTING * e.minute
    e.hearings()
    assert not courts.docket(e.s) and "landlord is right" in e.s["cases"][c["id"]]["over"]["text"]


def test_every_trouble_can_be_heard_both_ways(make):
    for n, (kind, other, about, proof, claim) in enumerate(courts.TROUBLE):
        for won in (True, False):
            e, (a, *_) = ready(make)
            e.mem(a["id"])["trouble"] = courts.TROUBLE[n]
            assert e.wants_justice(a)
            assert e.file_case(a, kind, other, proof, claim, about=about) and one(e)["about"] == about
            money = a["money"]
            e.decide_case(one(e), won, "x")
            assert (a["money"] == money + claim) == won


def test_a_room_comes_back_with_half_of_the_debt(make):
    e, (a, *_) = ready(make)
    e.emit("room", a["id"], dict(homeless=True))
    e.emit("debt", a["id"], dict(amount=2000, why="rent"))
    e.file_case(a, "room", "the landlord", .99, 0)
    c = one(e)
    c["put_off"] = 1
    e.r.random = lambda: .5
    sit(e, c, a)
    e.hearings()
    assert not a["homeless"] and a["debt"] == 1000


def test_a_divorce_goes_to_the_family_court_and_money_is_never_made(make):
    e, (a, b, *_) = ready(make)
    for p, q in ((a, b), (b, a)):
        e.emit("family", p["id"], dict(family=dict(partner=q["id"], since=e.t, kids=[])))
    b["money"] = 600
    e.part(a, b)
    c = one(e)
    assert c["kind"] == "family" and c["b"] == b["id"]
    c["put_off"], c["proof"] = 1, .99
    e.r.random = lambda: .5
    sit(e, c, a, b)
    both = a["money"] + b["money"]
    e.hearings()
    assert a["money"] + b["money"] == both and b["money"] == 2100 and "divorced" in e.s["cases"][c["id"]]["over"]["text"]


def test_the_high_court_is_the_last_word(make):
    e, (a, *_) = ready(make)
    a["traits"], a["money"] = ["stubborn"], 9000
    e.file_case(a, "bank", "the bank", .5, 10)
    c = one(e)
    e.r.random = lambda: .3
    e.decide_case(c, False, "there was not enough proof")
    up = one(e)
    assert up["court"] == "court_highcourt" and up["higher"] and up["judge"][0] is None
    e.decide_case(up, False, "there was not enough proof")
    assert not courts.docket(e.s)


def test_a_lawyer_of_the_city_takes_the_case_and_a_good_one_becomes_a_judge(make):
    e, (a, b, *_) = ready(make)
    b["job"], b["certs"], b["owner"], b["job_t"] = "lawyer", ["law"], None, e.t - 20 * courts.DAY
    e.file_case(a, "wages", "the boss", .9, 21, shop="hall")
    c = one(e)
    assert c["law"][0] == b["id"] and b["money"] == 6000 + courts.FEE and e.role(b, c) == "lawyer"
    e.decide_case(c, True, "the proof was clear")
    assert b["wins"] == 1
    b["wins"] = courts.WINS
    e.bar_council()
    assert b["job"] == "judge" and any("is a judge from today" in n["text"] for n in e.s["news"])
    e.start_job(a, "judge", {})
    assert a["job"] != "judge"
    assert e.file_case(a, "room", "the landlord", .5, 0) and one(e)["judge"][0] == b["id"] and one(e)["judge"][1] == f"Judge {b['name']}"


def test_somebody_begins_to_read_law(make):
    e, _ = ready(make)
    for a in e.s["agents"].values():
        a["money"], a["job_t"], a["study"] = 6000, e.t - 9 * courts.DAY, None
    e.bar_council()
    a = next(a for a in e.s["agents"].values() if a["study"])
    assert a["study"]["course"] == "law" and not a["owner"]
    a["certs"].append("law")
    a["study"] = None
    e.bar_council()
    assert a["job"] == "lawyer"


def test_no_real_judge_and_no_harm_to_what_people_own(make):
    text = open(courts.__file__, encoding="utf-8").read()
    assert "lose_flat" not in text and "thing_removed" not in text and "agent_removed" not in text
    e, (a, b, *_) = ready(make)
    a["owner"], a["money"], b["money"] = "u_x", 9000, 0
    e.file_case(a, "family", b["name"], .9, 0, against=b["id"])
    e.decide_case(one(e), True, "the proof was clear")
    assert a["money"] == 9000 - courts.FEE, "nobody's own agent pays more than a lawyer"
    assert any("decided" in m["text"] for m in a["inbox"])


def test_old_cases_are_forgotten_and_the_world_can_be_saved(make):
    e, people = ready(make)
    for n in range(courts.KEPT + 5):
        a = people[n % 6]
        e.file_case(a, "room", "the landlord", .5, 0)
        e.decide_case(one(e), False, "x") if n % 2 else e.decide_case(one(e), True, "x")
        for c in courts.docket(e.s):
            e.decide_case(c, False, "x")
        e.t += 1
    e.hearings()
    assert len(e.s["cases"]) == courts.KEPT and json.dumps(e.s["cases"])
    assert life.COURSES["law"] and state.public_agent(people[0])


@pytest.mark.parametrize("seed", [3])
def test_a_city_with_courts_for_some_days(make, seed):
    e, people = ready(make, seed=seed)
    for p in people[:5]:
        e.do_fined(p, dict(what="theft", then=[]), [])
    for _ in range(3 * 14400):  # six days: the court is closed at the weekend
        e.tick(2.0)
    done = courts.docket(e.s, False)
    assert done and all(c["over"]["text"] for c in done)
    assert sum(c["put_off"] for c in e.s["cases"].values()) < 2.2 * len(e.s["cases"]), "most people come to their hearing"


def test_who_comes_too_late_does_not_sit_in_court_for_days(make):
    e, (a, *_) = ready(make)
    e.file_case(a, "room", "the landlord", .6, 800)
    c = one(e)
    e.emit("case", None, dict(case=dict(c, put_off=1, at=e.t + 5 * courts.DAY)))
    e.do_wait_court(a, dict(case=c["id"], spot=0, role="party"), [])
    assert a["act"]["kind"] != "court" and a["act"]["until"] - e.t < 60
