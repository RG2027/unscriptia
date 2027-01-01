"""Elections in the eight wards, promises and their price, and the lists of the city."""
from test_heart import at_hour, town

from unscriptia.world import body, layout, wards


def together(e, people, area="dadar2"):
    """All of them live in one ward."""
    homes = [i for i, h in enumerate(layout.HOMES) if wards.WARD[h["area"]] == wards.WARD[area]]
    for a, h in zip(people, homes):
        a["home"], a["ai"], a["owner"] = h, False, None
    return wards.WARD[area]


def test_every_part_of_the_city_belongs_to_a_ward():
    assert set(wards.WARD) == set(layout.AREA) and sum(len(x[1].split()) for x in wards.WARDS.values()) == len(layout.AREA)


def test_an_election_from_the_promise_to_the_seat(make):
    e, people = town(make, 9)
    w = together(e, people)
    at_hour(e, 6)
    e.stand_up(w, wards.WARDS[w][0])
    race = e.s["race"][w]
    assert 2 <= len(race["runs"]) <= 3 and all(q["promise"] in wards.PROMISES for q in race["runs"])
    assert e.day(race["at"]) - e.day() == 2 and abs((race["at"] - e.t) / 600 % 24 - 12) < .1, "two days later, at six in the evening"
    star, *others = race["runs"]
    for a in people:
        a["opinions"][star["who"]] = dict(score=9, note="", met=4, t=e.t)
        if a["id"] != star["who"] and a["id"] not in [q["who"] for q in others]:
            e.do_vote(a, dict(ward=w), [])
            e.do_vote(a, dict(ward=w), [])  # nobody votes twice
    n = len(race["votes"])
    e.count_votes()
    assert w in e.s["race"], "not before the schools close"
    e.t = race["at"] + 1
    e.count_votes()
    seat = e.s["wards"][w]
    assert w not in e.s["race"] and seat["who"] == star["who"] and sum(q["n"] for q in seat["tally"]) == n >= 5
    assert any("new councillor" in x["text"] for x in e.s["news"])


def test_a_promise_is_kept_while_there_is_money_and_missed_when_not(make):
    e, people = town(make, 6)
    w = together(e, people)
    a, b = people[:2]
    e.emit("race", None, dict(ward=w, at=e.t, runs=[dict(who=a["id"], name=a["name"], promise="health")]))
    e.emit("vote", b["id"], {"ward": w, "for": a["id"]})
    e.s["shops"]["hall"]["till"] = 30000
    e.count_votes()
    e.t += 14400
    e.serve(w)
    assert wards.kept(e.s, b, "health") and not wards.kept(e.s, b, "rent")
    place = layout.CLINIC[e.area(b)["id"]]
    e.emit("ill", b["id"], dict(ill=dict(what="cold", since=e.t, until=e.t + body.DAY, seen=False)))
    had = b["money"]
    e.do_examined(b, dict(spot=layout.VISIT[place][0], place=place), [])
    assert b["money"] == had, "the doctor is free in this ward"
    before = b["opinions"].get(a["id"], {}).get("score", 0)
    e.s["shops"]["hall"]["till"] = 2000
    e.serve(w)
    assert not wards.kept(e.s, b, "health") and b["opinions"][a["id"]]["score"] < before and any("promise" in x["text"] for x in e.s["news"])


def test_the_board_says_who_leads(make):
    e, (a, b, *_) = town(make)
    a["money"], b["money"], b["loan"] = 50000, 40000, None
    x = e.board()
    assert x["leaders"]["richest"][0]["id"] == a["id"] and len(x["wards"]) == 8 and 0 <= x["days"] < wards.ROUND
    assert all(len(v) <= 10 for v in x["leaders"].values())
    a["loan"] = dict(kind="car", what="a car", total=40000, left=30000, missed=0, t=0, thing=None)
    assert e.board()["leaders"]["richest"][0]["id"] == b["id"], "debts count"


def test_a_round_of_the_city(make):
    e = make()
    wealth = lambda: sum(a["money"] for a in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values())
    all_ = wealth()
    for _ in range(int(11 * 14400)):
        e.tick(1.0)
        if e.s["wards"] and not e.s["race"]:
            break
    assert e.s["wards"] and wealth() == all_
    assert all(1 <= sum(q["n"] for q in w["tally"]) <= w["of"] for w in e.s["wards"].values())
