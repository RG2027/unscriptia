"""Walking through the city on one's own feet. The code of the page, run by node (walk.mjs)."""
import importlib.util
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import layout

node = shutil.which("node")


@pytest.mark.skipif(not node or not (Path(__file__).parents[2] / "web/node_modules/rolldown").exists(), reason="needs node and npm ci in web/")
def test_the_viewer_walks_through_the_city():
    r = subprocess.run([node, str(Path(__file__).with_name("walk.mjs"))], input=json.dumps(dict(layout.for_browser(), minute=10, startHour=9.5)), capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout + r.stderr


@pytest.mark.skipif(not node or not (Path(__file__).parents[2] / "web/node_modules/rolldown").exists(), reason="needs node and npm ci in web/")
def test_the_viewer_plays_his_own_character():
    r = subprocess.run([node, str(Path(__file__).with_name("play.mjs"))], capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout + r.stderr


@pytest.mark.skipif(not node, reason="needs node")
def test_the_viewer_lives_a_life_of_his_own():
    r = subprocess.run([node, "--experimental-strip-types", str(Path(__file__).with_name("life.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stdout + r.stderr


def test_what_a_player_can_buy_and_work_at_is_what_the_city_has():
    """web/src/play/errands.json is made by tools/city/errands.py: after a new shop, price or trade it has to run again."""
    root = Path(__file__).parents[2]
    spec = importlib.util.spec_from_file_location("errands", root / "tools/city/errands.py")
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    assert (root / "web/src/play/errands.json").read_text(encoding="utf-8") == tool.text()
