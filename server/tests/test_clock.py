"""The name of the day beside the time on the page is the day by which the city lives."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def test_the_day_on_the_page_is_the_day_of_the_city(make):
    node = shutil.which("node")
    if not node or not (Path(__file__).resolve().parents[2] / "web" / "node_modules").exists():
        pytest.skip("needs node and the packages of the page")
    e = make()
    times = [round(e.minute * m, 3) for m in range(0, 1440 * 16, 97)]
    r = subprocess.run([node, str(Path(__file__).with_name("clock.mjs")), str(e.config.start_hour), str(e.minute), *map(str, times)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-2000:]
    seen = set()
    for t, c in zip(times, json.loads(r.stdout), strict=True):
        assert c["shops"] == NAMES[e.day(t) % 7]  # shops, courts and offices
        if c["time"] >= "04:00":  # before four the night still belongs to the day before
            assert c["name"] == c["shops"] and c["day"] == e.day(t)
        else:
            assert c["day"] == e.day(t) + 1
        seen.add(c["name"])
    assert seen == set(NAMES)
