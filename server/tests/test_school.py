"""Interviews and degrees: everything of them is played by the page."""
import subprocess
from pathlib import Path


def test_the_page():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("school.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "RIGHT" in r.stdout, r.stdout[-3000:] + r.stderr[-2000:]
