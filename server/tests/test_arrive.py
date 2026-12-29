"""The first page while the city loads: the local train that says how far it is (web/src/arrive.ts, web/arrive.html, tools/page/arrive.py)."""
import json
import runpy
import shutil
import subprocess
from pathlib import Path

import pytest

from unscriptia.world import layout

ROOT = Path(__file__).resolve().parents[2]


def test_train_of_the_first_page():
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    names = [a["name"] for a in layout.AREAS if a.get("real")]
    west = names[14:29] + names[:14]  # as test_city.py has them: first Andheri to Virar, then Churchgate to Vile Parle
    r = subprocess.run([node, str(Path(__file__).with_name("arrive.mjs"))], input=json.dumps(dict(stops=west)), capture_output=True, text=True, timeout=90)
    assert r.returncode == 0, "\n".join(q for q in (r.stdout + r.stderr).splitlines() if not q.startswith("ok"))


def test_picture_is_the_one_that_the_tool_draws():
    """Whoever changes the drawing by hand would lose it with the next one."""
    pytest.importorskip("fontTools")
    pytest.importorskip("brotli")
    assert (ROOT / "web" / "arrive.html").read_text() == runpy.run_path(str(ROOT / "tools" / "page" / "arrive.py"))["draw"]()
