"""The sheets that come up from below on a phone: how a finger moves them, and that the page and its style agree on what a phone is."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def test_a_finger_moves_the_sheets_of_a_phone():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(ROOT / "server/tests/slide.mjs")], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-1500:]
