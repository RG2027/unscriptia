"""The vehicles that players drive themselves: the rules of the page, and what the server lets through of them."""
import json
import subprocess
from pathlib import Path

from unscriptia.api.lives import Lives
from unscriptia.api.players import Players, place_of
from unscriptia.store.db import Store

ME = dict(name="Arjun", look=dict(form="man", top="shirt"), gait=dict(speed=1))


class Hub:
    def __init__(self):
        self.said = []

    def put(self, q, text):
        self.said.append((q, json.loads(text)))


def test_the_page():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("wheel.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and "RIGHT" in r.stdout, r.stdout[-3000:] + r.stderr[-2000:]


def test_the_word_for_a_car():
    assert place_of("car:0:@ab12") == "car:0:@ab12" and place_of("scooter:0:@ab12") and place_of("auto:0:@ab12")
    assert place_of("tank:0:@ab12") == "" and place_of("car:0:<b>") == ""


def test_others_see_him_drive_and_his_vehicle_is_kept(tmp_path):
    hub, now = Hub(), [1000.0]
    lives = Lives(Store(tmp_path, "test-secret"), clock=lambda: now[0])
    players = Players(hub, lives)
    for u in ("arjun", "asha"):
        lives.dress(u, dict(ME, name=u.title()))
        players.enters("q" + u, u, lives.start(u)["key"])
    key, pid = lives.on["arjun"]["key"], lives.on["arjun"]["id"]
    players.moves("qasha", [0, 0, 0, 0, "", ""])
    players.moves("qarjun", [20, 5, .1, 1.5, "drive b g", f"car:0:@{pid}", -.36, .06, 0, .88])
    players.beat()
    row = next(m["w"][0] for q, m in hub.said if q == "qasha" and m.get("w"))
    assert row[0] == pid and row[5] == "drive b g" and row[6] == f"car:0:@{pid}"
    # the hire, the fuel and the fine are money that goes out: the server takes the life as it is, with the vehicle in it
    ride = dict(kind="scooter", tone="#c23a2c", fuel=1.2, x=1, z=2, turn=0, until=4000, km=.4, said="r")
    now[0] += 60
    assert lives.save("arjun", key, dict(money=3750, debt=0, got=0, ride=ride))
    lives.flush()
    assert json.loads(lives.store.one("SELECT life FROM players WHERE user='arjun'")["life"])["ride"] == ride
    # an hour at the wheel of a rickshaw brings no more than any other work may
    now[0] += 60
    assert lives.save("arjun", key, dict(money=3750 + 1200, debt=0, got=0, ride=ride))
    assert not lives.save("arjun", key, dict(money=3750 + 90000, debt=0, got=0, ride=ride))
