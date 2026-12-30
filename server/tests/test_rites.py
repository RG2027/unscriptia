"""Ganeshotsav and Diwali: on their real dates, in the round of the town, and what the page draws of them."""
import datetime as dt
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import feasts, state


def test_the_farewell_and_the_lamps_on_the_page():
    node = shutil.which("node")
    if not node or not (Path(__file__).resolve().parents[2] / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([node, str(Path(__file__).with_name("rites.mjs"))], capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]


def test_the_great_festivals_keep_their_real_dates(make):
    e = make()
    on = lambda *d: (setattr(e, "real_date", lambda: dt.date(*d)), {e.feast_of(day) for day in range(7, 60)})[1]
    assert on(2027, 9, 4) == {("ganpati", None)} and on(2027, 9, 5) == {("ganpati", "visarjan")} == on(2027, 9, 14), "the arrival, one and a half days, and Anant Chaturdashi"
    assert on(2027, 9, 7) == {("ganpati", "days")} and ("ganpati", "days") not in on(2027, 9, 15)
    assert on(2027, 10, 29) == {("diwali", "pujan")} and on(2027, 10, 31) == {("diwali", None)} and on(2027, 12, 25) == {("christmas", None)}
    for fest, first, last, parts in feasts.GREAT:
        assert first < last and fest in feasts.SECOND and all(first + dt.timedelta(days=k) <= last for k in parts)


def test_the_round_of_the_town(make):
    e = make()
    e.real_date = lambda: dt.date(2027, 3, 3)
    year = [e.feast_of(day) for day in range(48, 96)]
    assert year.count(("ganpati", None)) == year.count(("ganpati", "visarjan")) == year.count(("diwali", None)) == year.count(("diwali", "pujan")) == 1
    assert year[year.index(("ganpati", None)) + 1] == ("ganpati", "visarjan") and sum(f is not None for f, _ in year) == len(feasts.ROUND) + len(feasts.SECOND)


def test_the_day_of_the_farewell(make):
    e = make()
    e.real_date = lambda: dt.date(2027, 9, 14)
    e.t += ((4.1 - e.hour) % 24) * 60 * e.minute
    e.s["festival"] = None
    e.calendar()
    f = e.s["festival"]
    assert f["id"] == "ganpati" and f["stage"] == "visarjan" and state.public_event(dict(seq=1, t=e.t, type="festival", data=f))["data"]["stage"] == "visarjan"
    sea = [m for m in e.s["meetings"].values() if "visarjan" in m["name"]]
    assert {m["where"] for m in sea} == {"Girgaon Chowpatty", "Juhu Beach"} and all(11.9 < (e.config.start_hour + m["at"] / e.minute / 60) % 24 < 12.1 and m["until"] <= f["until"] for m in sea)
    assert any("walks to the sea" in n["text"] for n in e.s["news"]) and any(x["kind"] == "feast" for x in e.s["press"]["stories"].values())
    e.t = f["until"] + 1
    e.real_date = lambda: dt.date(2027, 9, 20)
    e.day = lambda t=None: 44
    e.calendar()
    assert e.s["festival"] is None
