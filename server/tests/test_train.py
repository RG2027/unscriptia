"""The inside of a local train: places, crowd, stops and the ride itself. The code of the page, run by node (train.mjs)."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import layout

ROOT = Path(__file__).resolve().parents[2]


def test_a_coach_can_be_ridden_and_its_people_get_on_and_off():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("train.mjs"))], input=json.dumps(dict(layout.for_browser(), minute=10, startHour=9.5)), capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
