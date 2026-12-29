"""A house that is seen from above stays in its street. The code of the page, run by node (opened.mjs)."""
import shutil
import subprocess
from pathlib import Path

import pytest


def test_a_house_is_opened_where_it_stands():
    node = shutil.which("node")
    if not node or not (Path(__file__).resolve().parents[2] / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    r = subprocess.run([node, str(Path(__file__).with_name("opened.mjs"))], capture_output=True, text=True, timeout=100)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
