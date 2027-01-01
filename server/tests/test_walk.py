"""Walking through the city on one's own feet. The code of the page, run by node (walk.mjs)."""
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
