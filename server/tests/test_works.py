"""Factories and gyms from inside; courts, pools and playgrounds; petrol pumps, water towers, tanks, chimneys, masts and high wires, as the browser builds them on the finished map."""
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.skipif(not shutil.which("node") or not (ROOT / "web/node_modules/rolldown").exists(), reason="node or the packages of the page are not installed")
def test_what_stands_beside_the_houses_is_whole_and_in_nobodys_way():
    r = subprocess.run(["node", str(Path(__file__).with_name("works.mjs"))], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0 and "BAD" not in r.stdout, r.stdout + r.stderr[-800:]


@pytest.mark.skipif(not shutil.which("node") or not (ROOT / "web/node_modules/rolldown").exists(), reason="node or the packages of the page are not installed")
@pytest.mark.parametrize("sort", ["works", "club"])
def test_one_can_walk_to_every_machine_of_every_factory_and_gym(sort):
    r = subprocess.run(["node", str(Path(__file__).with_name("care.mjs")), sort], capture_output=True, text=True, timeout=300, env={**os.environ, "SORT": sort})
    assert r.returncode == 0 and "BAD" not in r.stdout, r.stdout + r.stderr[-800:]


@pytest.mark.skipif(not shutil.which("node") or not (ROOT / "web/node_modules/rolldown").exists(), reason="node or the packages of the page are not installed")
def test_every_court_and_pool_has_its_ground_for_itself():
    r = subprocess.run(["node", str(Path(__file__).with_name("courts.mjs"))], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0 and "BAD" not in r.stdout, r.stdout + r.stderr[-800:]
