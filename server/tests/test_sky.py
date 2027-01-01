"""The weather that is felt: the rules are played by the page, and the takings of a business are worked out here too, by the same numbers."""
import json
import subprocess
from pathlib import Path

from test_players import World

from unscriptia.api import lives as L

JS = str(Path(__file__).with_name("sky.mjs"))


def node(*more):
    r = subprocess.run(["node", "--experimental-strip-types", JS, *more], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
    return r.stdout.strip().splitlines()[-1]


def test_the_rules_of_the_page():
    assert node().endswith("RIGHT")


def test_both_sides_count_alike():
    d = json.loads(node("numbers"))
    assert d["wet"] == L.WET and d["heat"] == L.HEAT and d["hot"] == L.HOT and set(d["wet"]) == set(L.TRADES)
    for kind, level, air, n in d["sells"]:
        assert abs(L.weathers(kind, level, air) - n) < 1e-9, (kind, level, air)


def test_rain_is_felt_in_the_till(make, tmp_path):
    def takes(kind, air):
        (folder := tmp_path / f"{kind}{air[0]}{air[2]}").mkdir()
        town = World(make(folder=folder).store)
        v = town.lives
        v.air = lambda: air
        key, _ = town.join("u1", "Asha")
        town.earn("u1", key, 20000)
        v.do("u1", key, dict(do="open", kind=kind, name="Stall", x=10, z=10, face=0, area="Dadar"))
        i = v.of(v.on["u1"])[0]
        v.firms[i]["staff"] = 1
        v.tick(60)
        return v.firms[i]["till"]

    dry, wet, hot = ("clear", 0, 27), ("rain", 1, 25), ("clear", 0, 38)
    assert takes("chai", wet) > takes("chai", dry) > takes("chai", hot) > 0
    assert 0 < takes("books", wet) < takes("books", dry)
    assert takes("fruit", hot) > takes("fruit", dry)
