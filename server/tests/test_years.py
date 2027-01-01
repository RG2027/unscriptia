"""The body over the years, as the page counts it: server/tests/body.mjs."""
import subprocess
from pathlib import Path


def test_the_rules_of_the_body():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("body.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip().endswith("RIGHT"), r.stdout[-2000:] + r.stderr[-2000:]
