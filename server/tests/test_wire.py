"""News of the real Mumbai, with a made-up list. No test asks a real service."""
import asyncio
import json

import pytest

from test_courts import ready as courts_ready
from unscriptia.config import Config
from unscriptia.world import layout, wire

DAY = "20261228T040000Z"


def listed(*titles):
    return dict(articles=[dict(url=f"https://news.example/{i}", title=t, seendate=DAY, domain="news.example", language="English", sourcecountry="India") for i, t in enumerate(titles)])


@pytest.mark.parametrize("title,kind,area,line", [
    ("Mumbai: Western Railway local trains delayed after signal failure near Bandra", "local", "bandra2", "W"),
    ("Mumbai rains : Waterlogging at Andheri subway , traffic diverted", "flood", "andheri", "W"),
    ("Power outage in parts of Thane for three hours", "power", "thane", "C"),
    ("Water supply to be affected in Chembur today", "taps", "chembur", "H"),
    ("Fire breaks out at market in Dadar, no one inside", "fire", None, None),
    ("Harbour line services disrupted due to technical snag", "local", None, "H"),
])
def test_a_headline_gives_a_kind_and_a_place_and_nothing_else(title, kind, area, line):
    q, = wire.happenings(listed(title))
    assert q["kind"] == kind and (area is None or q["area"] == area) and (line is None or q["line"] == line)
    assert set(q) == {"key", "kind", "area", "line", "n"}, "no words, names or links are kept"


@pytest.mark.parametrize("title", [
    "Two dead as fire breaks out in Kurla building", "Man arrested for power theft in Thane", "Minister inspects flooded Andheri subway", "Local train hits woman near Virar, injured",
    "10 years since the Dadar station fire broke out", "Best cafes to visit in Bandra", "Power cut in Pune for two days", "Stock market on fire", "Congress slams BMC over waterlogging at Sion", ""])
def test_whatever_hurts_somebody_or_is_politics_stays_out(title):
    assert wire.happenings(listed(title)) == []


def test_the_same_thing_told_often_counts_once_and_nonsense_is_an_error():
    out = wire.happenings(listed("Power cut in Mulund", "Mulund power outage continues", "Waterlogging at Sion"))
    assert [q["n"] for q in out] == [2, 1] and out[0]["kind"] == "power"
    assert wire.happenings({}) == [] and wire.happenings(dict(articles=[])) == []
    for bad in ([], "x", dict(error="y"), 5):
        with pytest.raises(Exception):
            wire.happenings(bad)


def test_it_happens_in_the_city_once_and_only_by_day(make):
    e, _ = courts_ready(make, seed=5)
    e.t += ((3 - e.hour) % 24) * 600
    e.wire = wire.happenings(listed("Power outage in Thane", "Western Railway local trains delayed"))
    assert not e.from_outside(), "at night nobody would see it"
    e.t += 7 * 600
    assert e.from_outside() and e.from_outside() and not e.from_outside()
    kinds = {x["kind"]: x for x in e.s["troubles"].values()}
    assert set(kinds) == {"power", "local"} and kinds["power"]["area"] == "thane" and layout.AREA[kinds["local"]["area"]]["corr"] == "W"
    assert all("real Mumbai" in x["text"] for x in kinds.values()) and len(e.s["press"]["real"]) == 2
    assert all(x["real"] for x in e.newsroom()["now"])
    e.t = max(x["until"] for x in kinds.values()) + 10
    for x in list(e.s["troubles"]):
        e.emit("trouble_over", None, dict(id=x))
    e.t += ((12 - e.hour) % 24) * 600
    assert not e.from_outside(), "once is enough"


def test_only_a_public_address_asks_and_an_owner_can_switch_it_off(tmp_path):
    c = Config(data=tmp_path)
    c.origin = ""
    assert wire.source(c, "abc") is None
    c.origin = "https://city.example"
    s = wire.source(c, "abc")
    assert s.url.startswith(wire.LIST) and "maxrecords=100" in s.url and s.every >= 3 * 3600 and "@" not in s.agent
    c.real_news = 0
    assert wire.source(c, "abc") is None
    s.ask = lambda: (200, {}, json.dumps(listed("Power cut in Mulund")).encode())
    assert asyncio.run(s.look()) and s.value[0]["area"] == "mulund" and not asyncio.run(s.look()), "not again before three hours"


def test_a_restart_does_not_ask_again_before_it_is_time(tmp_path):
    c, now, asked = Config(data=tmp_path), [1e9], []
    c.origin = "https://city.example"

    def start(note=None, answer=(429, {}, b"")):
        s = wire.source(c, "abc", clock=lambda: now[0])
        s.ask = lambda: asked.append(now[0]) or answer
        s.recall(note)
        asyncio.run(s.look())
        return s
    first = start()
    assert first.why == "429" and len(asked) == 1
    again = start(first.note())
    assert len(asked) == 1 and again.why == "429" and again.fails == 1, "a release in between changes nothing"
    now[0] += 3700
    good = start(again.note(), (200, {}, json.dumps(listed("Power cut in Mulund")).encode()))
    assert len(asked) == 2 and good.value[0]["area"] == "mulund" and not good.why
    assert start(good.note()).value == good.value and len(asked) == 2
    for nonsense in (None, "", "[]", "{}", '{"url": 1}', good.note().replace("mumbai", "pune")):
        n = len(asked)
        start(nonsense)
        assert len(asked) == n + 1
