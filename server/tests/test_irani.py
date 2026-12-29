"""The old Irani cafes: hours, places and rooms. The code of the page, run by node (irani.mjs)."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def test_the_old_cafes_keep_their_hours_and_their_marble():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(Path(__file__).with_name("irani.mjs"))], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))
