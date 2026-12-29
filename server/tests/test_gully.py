"""Cricket in the lanes and on the maidans. The code of the page, run by node (gully.mjs)."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import layout

ROOT = Path(__file__).resolve().parents[2]


def test_children_play_in_the_lane_and_matches_on_the_maidans():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("gully.mjs"))], input=json.dumps(dict(layout.for_browser(), minute=10, startHour=9.5)), capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
