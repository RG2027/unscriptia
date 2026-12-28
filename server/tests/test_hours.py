"""Opening hours for whoever visits, and the flag of India as the Flag Code has it."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import layout

ROOT = Path(__file__).resolve().parents[2]


def ask(rooms):
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(ROOT / "server/tests/hours.mjs")], input=json.dumps(rooms), capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-1500:]
    return json.loads(r.stdout)


shop = lambda k: dict(kind="hall", hall=dict(what="shop", trade=k))
house = lambda what, **more: dict(kind="hall", hall=dict(what=what, **more))


def test_a_closed_door_says_when_it_opens():
    asked = [[shop("f"), 3, 2], [shop("f"), 12, 2], [shop("f"), 22, 2], [shop("n"), 17, 6], [shop("b"), .5, 1], [shop("b"), 1.5, 1], [dict(kind="mall"), 23, 3], [dict(kind="mall"), 9, 3], [house("civic", civic="museum"), 19, 0], [house("civic", civic="court"), 12, 6]]
    got = [(x["open"], x["says"]) for x in ask(asked)["rooms"]]
    assert got == [(False, "opens at 10:30"), (True, ""), (False, "opens tomorrow at 10:30"), (False, "opens on Monday at 10:00"), (True, ""), (False, "opens at 12:00"), (False, "opens tomorrow at 11:00"), (False, "opens at 11:00"),
                   (False, "opens on Tuesday at 10:00"), (False, "opens on Monday at 9:30")]


def test_who_helps_people_never_closes():
    always = [house("hospital"), house("hotel"), house("home"), house("civic", civic="police"), house("civic", civic="fire"), shop("i"), shop("z"), dict(kind="home")]
    assert all(x["open"] for x in ask([[r, h, d] for r in always for h in (0, 3, 12, 23.9) for d in (0, 3)])["rooms"])


CITY = dict(J="court", C="cinema", M="market", U="museum")


def test_visitors_and_agents_have_the_same_hours():
    """A shop that is closed for the people of the city is closed for the viewer too."""
    places = [p for p in layout.PLACES.values() if p.get("trade") and p["trade"] not in "HOPLF"]  # nobody can look into the acting schools yet
    for p, x in zip(places, ask([[house("civic", civic=CITY[p["trade"]]) if p["trade"] in CITY else shop(p["trade"]), 12, 2] for p in places])["rooms"]):
        assert p["hours"] == pytest.approx(x["hours"][:2]), p["name"]
    mall = ask([[dict(kind="mall"), h / 2, 3] for h in range(48)])["rooms"]
    assert [x["open"] for x in mall] == [layout.is_open("phoenix", h / 2) for h in range(48)]


def test_the_flag_is_two_high_and_three_wide():
    f = ask([])["flag"]
    x, y = f["p"][::3], f["p"][1::3]
    assert (max(x) - min(x)) / (max(y) - min(y)) == pytest.approx(1.5) and max(y) == 8.5 and f["kinds"] == [16]
    assert max(f["u"][::2]) == pytest.approx(1.5) and set(f["u"][1::2]) == {0, 1}
    paint = (ROOT / "web/src/scene/real/flag.ts").read_text(encoding="utf8")
    assert "* 24." in paint and "vec2(.75, .5)" in paint, "24 spokes, in the very middle"
