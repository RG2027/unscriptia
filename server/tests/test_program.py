"""Which rooms a floor of a hospital, an office, a hotel or a school has. The code of the page, run by node (program.mjs)."""
import shutil
import subprocess
from pathlib import Path

import pytest


def test_every_floor_has_rooms_of_its_own():
    node = shutil.which("node")
    if not node or not (Path(__file__).resolve().parents[2] / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([node, str(Path(__file__).with_name("program.mjs"))], capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
