"""How full streets, platforms and trains are, by place and hour: the code of the page, run by node (busy.mjs)."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import layout


def test_dadar_is_the_fullest_and_every_place_has_its_own_hours():
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("busy.mjs"))], input=json.dumps(dict(layout.for_browser(), minute=10, startHour=9.5)), capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
