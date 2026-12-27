"""The address book of the city: web/public/city/<version>/find.json. The words of the search itself are tested in find.mjs and visits.mjs."""
import gzip
import json
import math
import re

import pytest

from unscriptia.config import ROOT


@pytest.fixture(scope="module")
def book():
    v = json.loads((ROOT / "server/unscriptia/world/suburbs.json").read_text(encoding="utf8"))["city"]["v"]
    f = ROOT / "web/public/city" / v / "find.json"
    return f.stat().st_size, json.loads(gzip.decompress(f.read_bytes()))


def spot(lat, lon):
    return -1000 - (lat - 18.88) * 110690, -2494.4 - (lon - 72.85) * 111320 * math.cos(math.radians(19.28))


def near(book, words, lat, lon, reach=60):
    x, z = spot(lat, lon)
    return [i for i in book[1]["items"] if re.search(words, i[0], re.I) and math.hypot(i[2] - x, i[3] - z) < reach]


def test_it_is_whole_and_light(book):
    size, d = book
    assert size < 3_000_000 and len(d["items"]) > 90_000 and len(d["roads"]) > 5000
    assert all(0 <= i[1] < len(d["kinds"]) and 0 <= i[4] < len(d["areas"]) and -1 <= i[6] < len(d["roads"]) and i[5] in (0, 1, 2) for i in d["items"])


@pytest.mark.parametrize("words,lat,lon", [("jari ?mari mata mandir", 19.09176, 72.88248), ("hari masjid", 19.0929, 72.8827), ("maxus mall", 19.0937, 72.8830), ("siddhi ?vinayak", 19.01688, 72.83040), ("kanheri caves", 19.20647, 72.90614), ("vasai fort", 19.32900, 72.81446)])
def test_places_that_people_look_for_stand_at_their_spot(book, words, lat, lon):
    assert near(book, words, lat, lon, 160)


def test_roads_are_known_by_the_name_that_people_use(book):
    also = {r[0]: r[4] for r in book[1]["roads"] if len(r) > 4}
    assert "Andheri Kurla Road" in also["Mathuradas Vasanji Road"] and "SV Road" in also["Swami Vivekanand Road"]
    assert len(also) > 300


def test_neighbourhoods_of_the_addresses_are_there(book):
    d = book[1]
    names = {i[0].lower().replace(" ", "") for i in d["items"] if d["kinds"][i[1]] == "area"}
    assert {"jarimari", "kajupada"} <= names and names & {"safedpul", "safedpool"} and len(names) > 1000


def test_no_private_person_and_no_advertising(book):
    for i in book[1]["items"]:
        assert not re.match(r"(dr|mr|mrs|adv|smt)\b\.? \w+ \w+$", i[0], re.I) or re.search(r"road|marg|chowk|nagar|garden|udyan|hall|school|hospital|memorial|ambedkar|maidan|clinic|stadium|bridge|circle|statue|college|market|park|ground|vidyalaya|natya|smarak|bhavan|library", i[0], re.I), i[0]
        assert not re.search(r"near me|https?:|www\.|\d{10}", i[0], re.I), i[0]


def test_every_area_has_a_place_on_the_map(book):
    assert not [a[0] for a in book[1]["areas"] if a[1:3] == [0, 0]]
