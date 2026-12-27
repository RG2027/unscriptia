"""The matches in the stadiums are the same ones in the browser and on the server."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import matches

ROOT = Path(__file__).parents[2]


@pytest.fixture(scope="module")
def page():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    return json.loads(subprocess.run([node, str(Path(__file__).with_name("matches.mjs"))], capture_output=True, text=True, timeout=120, check=True).stdout)


def test_the_server_knows_the_score_that_is_on_the_board(page):
    mine = {(m["stadium"], round(m["at"])): m for m in matches.between(-14400, 14400 * 7, 10, 8)}
    assert len(page["list"]) > 40
    for g in page["list"]:
        m = mine[g["stadium"], round(g["at"])]
        assert (m["home"], m["away"]) == (g["home"], g["away"]) and abs(m["until"] - g["until"]) < .01
        for t, a, b in g["scores"]:
            assert matches.score(m, t) == (a, b), (g, m)
        if m["sport"] == "cricket":
            assert matches.story(m, m["until"]) in (g["small"], "It was a tie"), g


def test_plan_and_seats_fit_the_page(page):
    for sid, s in matches.STADIUMS.items():
        assert {k: s[k] for k in ("hours", "every", "off")} == page["plan"][sid]
    for sid, rows in page["seats"]:
        assert len(rows) >= 30 and all(y and 1 < y < 9 for y in rows), sid


def test_a_story_is_told_at_every_moment():
    for m in matches.between(0, 14400 * 2, 10, 8):
        for k in range(21):
            text = matches.story(m, m["at"] + (m["until"] - m["at"]) * k / 20)
            assert text and "None" not in text and len(text) < 90
