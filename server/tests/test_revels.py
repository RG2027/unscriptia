"""Holi, Navratri, Eid and Christmas: on their real dates, in the round of the town, and what the page draws of them in the streets."""
import datetime as dt
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import feasts, state


def test_the_festivals_in_the_streets():
    node = shutil.which("node")
    if not node or not (Path(__file__).resolve().parents[2] / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([node, str(Path(__file__).with_name("revels.mjs"))], capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]


def test_their_real_dates(make):
    e = make()
    on = lambda *d: (setattr(e, "real_date", lambda: dt.date(*d)), {e.feast_of(day) for day in range(7, 60)})[1]
    assert on(2027, 3, 21) == {("holi", "dahan")} and on(2027, 3, 22) == {("holi", None)}
    assert on(2027, 3, 10) == {("eid", None)} and on(2027, 5, 17) == {("eid", "bakri")}
    assert [on(2027, 9, 29 + k) if k < 2 else on(2027, 10, k - 1) for k in range(1, 10)] == [{("navratri", f"n{k}")} for k in range(1, 10)] and ("navratri", "n9") not in on(2027, 10, 9)
    assert on(2026, 12, 24) == {("christmas", "eve")} and on(2026, 12, 25) == {("christmas", None)}
    for fest, first, last, parts in feasts.DATED:
        assert first <= last and fest in feasts.NAMES and all(first + dt.timedelta(days=k) <= last for k in parts)


def test_two_days_of_the_town(make):
    e = make()
    e.real_date = lambda: dt.date(2027, 7, 7)
    year = [e.feast_of(day) for day in range(48, 96)]
    assert year[year.index(("holi", "dahan")) + 1] == ("holi", None) and year[year.index(("christmas", "eve")) + 1] == ("christmas", None)
    assert {f for f, _ in year if f} == set(feasts.ROUND) and sum(f is not None for f, _ in year) == len(feasts.ROUND) + len(feasts.SECOND)


@pytest.mark.parametrize("day, fest, part, name, hour, minutes", [((2027, 3, 21), "holi", "dahan", "Holika Dahan", 19, 240), ((2026, 12, 24), "christmas", "eve", "Christmas Eve", 20, 270), ((2027, 10, 1), "navratri", "n2", "Navratri", 19, 180), ((2027, 10, 7), "navratri", "n8", "Navratri", 19, 300), ((2027, 5, 17), "eid", "bakri", "Bakri Eid", 11, 420)])
def test_what_the_city_says_and_when_it_begins(make, day, fest, part, name, hour, minutes):
    e = make()
    e.real_date = lambda: dt.date(*day)
    e.t += ((4.1 - e.hour) % 24) * 60 * e.minute
    e.s["festival"] = None
    e.calendar()
    f = e.s["festival"]
    assert (f["id"], f["stage"], f["name"]) == (fest, part, name) and state.public_event(dict(seq=1, t=e.t, type="festival", data=f))["data"]["stage"] == part
    m = [m for m in e.s["meetings"].values() if m["kind"] == "festival"]
    assert m and all(m_["name"].startswith(name) and abs((e.config.start_hour + m_["at"] / e.minute / 60) % 24 - hour) < .1 and abs(m_["until"] - m_["at"] - minutes * e.minute) < 1 for m_ in m)
    said = " ".join(n["text"] for n in e.s["news"])
    assert {"dahan": "Holi fires", "eve": "Christmas Eve", "n2": "Night 2 of Navratri", "n8": "Night 8 of Navratri", "bakri": "Today is Bakri Eid"}[part] in said
