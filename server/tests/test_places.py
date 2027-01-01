"""The real cinemas, markets, police stations, museums and hotels that people of the city use."""
from collections import Counter

import pytest
from test_heart import at_hour
from test_shades import feels, ready
from test_city import run

from unscriptia.world import layout, places


def test_every_kind_stands_in_many_parts_of_the_city():
    kinds = Counter(layout.VENUES.values())
    assert set(kinds) == {"cinema", "market", "police", "museum", "hotel"} and min(kinds[k] for k in ("cinema", "market", "police", "hotel")) >= 25 and kinds["museum"] >= 5
    for k, kind in layout.VENUES.items():
        p = layout.PLACES[k]
        assert k == f"{kind}_{p['area']}" and len(p["name"]) > 2 and p["name"] == p["name"].strip()
        assert (k in layout.SHOPS) == (kind in ("cinema", "market", "hotel")) and any(w[0] == k for q in layout.ALSO.values() for w in q), "somebody works there"
    names = Counter(layout.PLACES[k]["name"] for k in layout.VENUES)
    assert max(names.values()) == 1, names.most_common(3)
    assert sum(k in layout.VENUES for k in layout.POLICE.values()) == kinds["police"], "the lock-up is in the real station"


def someone(make, kind, hour, money=9000):
    """A person of a part of the city that has such a house, at its station."""
    e, (a, b, *_) = ready(make, hour)
    k = next(k for k, v in layout.VENUES.items() if v == kind and f"hotel_{layout.PLACES[k]['area']}" in layout.VENUES and any(h["area"] == layout.PLACES[k]["area"] for h in layout.HOMES))
    area = layout.PLACES[k]["area"]
    for p in (a, b):
        t = layout.AREA[area]["tickets"][0]
        p["home"], p["money"], p["ai"], p["homeless"], p["queue"] = next(i for i, h in enumerate(layout.HOMES) if h["area"] == area and not h.get("inside")), money, False, False, []
        p["act"].update(kind="look", x=t["x"], z=t["z"], place=None, until=e.t + 1)
    return e, a, b, k


def test_a_ticket_at_a_real_cinema_leads_to_a_film(make):
    e, a, _, k = someone(make, "cinema", 18)
    e.start_buy(a, k, {})
    run(e, a, lambda: a["act"]["kind"] == "film")
    assert a["act"]["place"] == k and a["money"] < 9000 and layout.PLACES[k]["name"] in a["act"]["label"]


def test_the_basket_from_the_market_becomes_dinner_at_home(make):
    e, a, _, k = someone(make, "market", 17)
    e.r.random = lambda: .05
    a["needs"]["food"] = 70.0
    assert e.by_place(a)
    run(e, a, lambda: any(i in places.BASKET for i in a["items"]))
    at_hour(e, 19)
    a["needs"]["food"], a["needs_t"], a["queue"] = 50.0, e.t, []
    assert e.by_place(a) and "going home to cook" in a["act"]["label"]
    run(e, a, lambda: a["act"]["kind"] == "look" and a["act"]["label"].startswith("eating"))
    assert not any(i in places.BASKET for i in a["items"]) and e.needs(a)["food"] > 80


def test_a_couple_dines_at_the_hotel_and_poor_people_do_not_wander_in(make):
    e, a, b, _ = someone(make, "hotel", 20)
    hotel = e.venue(a, "hotel")
    a["family"], b["family"] = dict(partner=b["id"], since=0, kids=[]), dict(partner=a["id"], since=0, kids=[])
    a["needs"]["food"] = b["needs"]["food"] = 50.0
    for p, q in zip((a, b), layout.VISIT[hotel]):
        p["act"].update(x=q["x"], z=q["z"])
    assert hotel in e.food_places(a)
    e.by_place(a)
    assert e.mem(a["id"])["dinner"] == e.day() and feels(e, a, "love") > 5 and layout.PLACES[hotel]["name"] in a["act"]["label"]
    a["money"] = places.RICH - 1
    assert hotel not in e.food_places(a)


@pytest.mark.parametrize("luck", [.1, .9])
def test_a_lost_thing_is_asked_for_at_the_police_station(make, luck):
    e, a, _, k = someone(make, "police", 12)
    e.r.random = lambda: luck
    e.mem(a["id"])["lose_at"] = e.t - 1
    assert not e.lost_something(a) and feels(e, a, "worry") > 5
    e.mem(a["id"])["lost"] = ("an umbrella", e.t - 1)
    assert e.lost_something(a)
    run(e, a, lambda: any("umbrella" in m["text"] and "police" not in m["text"] for m in a["memories"][-3:]))
    assert (feels(e, a, "relief") > 5) == (luck < .5)


def test_an_event_in_the_open_is_not_held_in_a_house():
    from unscriptia.world import feasts
    spots = [g for v in layout.GROUNDS.values() for g in v]
    assert spots and not any("trade" in layout.PLACES[feasts.place_of(g)] for g in spots), "whoever is there would be hidden behind the wall of a shop"
    assert not any(layout.meeting_place(k) for k, v in layout.VENUES.items() if v in ("police", "hotel", "market")) and any(layout.meeting_place(k) for k, v in layout.VENUES.items() if v == "cinema")
