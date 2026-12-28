"""Petrol pumps, water towers, tanks, chimneys, masts and high wires, as the browser builds them on the finished map."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.skipif(not shutil.which("node") or not (ROOT / "web/node_modules/rolldown").exists(), reason="node or the packages of the page are not installed")
def test_what_stands_beside_the_houses_is_whole_and_in_nobodys_way():
    r = subprocess.run(["node", str(Path(__file__).with_name("works.mjs"))], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0 and "BAD" not in r.stdout, r.stdout + r.stderr[-800:]
