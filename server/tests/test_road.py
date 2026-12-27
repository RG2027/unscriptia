"""Vehicles from inside: seats, doors, stops, the bus that somebody of the city takes, a flight, the metro and the ferries. The code of the page, run by node (road.mjs, flight.mjs, metro.mjs, ferry.mjs)."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize("what", ["road.mjs", "flight.mjs", "metro.mjs", "ferry.mjs"])
def test_it_can_be_ridden_and_everybody_has_a_place(what):
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name(what))], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
