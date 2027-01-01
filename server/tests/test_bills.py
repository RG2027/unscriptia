"""Rent and power: the rules are played by the page, and the bank pays the bills that somebody hands it."""
import subprocess
from pathlib import Path

import pytest
from test_purse import Town

from unscriptia.api import lives as L


def test_the_rules_of_the_page():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("bills.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "RIGHT" in r.stdout, r.stdout[-3000:] + r.stderr[-2000:]


def test_the_bank_pays_a_bill(make):
    town = Town(make().store)
    key, _ = town.opens("u1", "Asha", 5000)
    with pytest.raises(L.No, match="not as much"):
        town.go("u1", key, "bill", k="rent", n=1500)
    town.go("u1", key, "in", n=4000)
    was = town.worth("u1")
    assert town.go("u1", key, "bill", k="rent", n=1500)["sav"]["n"] == 2500 and town.worth("u1") == was - 1500
    assert town.bank.b["u1"]["book"][-1]["t"] == "Rent" and town.lives.on["u1"]["free"] >= 0
    town.go("u1", key, "bill", k="care", n=400)
    was -= 400
    assert town.bank.b["u1"]["book"][-1]["t"] == "Upkeep of a home"
    for bad in (dict(k="gift", n=10), dict(n=10), dict(k="rent", n=0), dict(k="rent", n=-5), dict(k="power", n=1.5), dict(k="power")):
        with pytest.raises(L.No):
            town.go("u1", key, "bill", **bad)
    assert town.worth("u1") == was - 1500
