"""What players own: the same price for everybody, nothing sold that was not bought, and no rupee out of nothing."""
import json
import random
import subprocess
from pathlib import Path

import pytest
from test_players import LOOK, body
from test_purse import DAY, Town
from test_safety import person, town as server  # noqa: F401

from unscriptia.api import bank as B, goods as G, lives as L

ROOT = Path(__file__).resolve().parents[2]


class Shop(Town):
    def __init__(self, store):
        super().__init__(store)
        self.goods = G.Goods(self.e, self.lives, self.bank)

    def deal(self, user, key, do, **more):
        if do == "buy":
            more.setdefault("n", G.price(more["k"], more.get("x", 0), more.get("z", 0)))
        return self.goods.do(user, key, dict(more, do=do))

    def all(self, user):
        return self.worth(user) + self.goods.worth(user)


@pytest.fixture
def town(make):
    return Shop(make().store)


def test_prices_are_those_of_the_page():
    js = """const g=await import('%s/web/src/play/goods.ts'),w=await import('%s/web/src/play/wheel.ts');
    const spots=%s;console.log(JSON.stringify({v:g.VEHICLES,w:g.WEAR,s:g.SHARE,m:g.MOST,worn:g.WORN,h:spots.map(p=>g.price('home',p[0],p[1])),t:Object.fromEntries(Object.entries(g.DRIVES).map(([k,d])=>[k,w.TONES[d.kind].slice(d.from,d.from+4).length])),all:w.TONES}))"""
    dice = random.Random(3)
    spots = [(round(dice.uniform(-65000, -4000), 1), round(dice.uniform(-50000, 3000), 1)) for _ in range(400)] + [(-7000, 0), (-27400, -2000), (-64000, 1900)]
    out = json.loads(subprocess.run(["node", "--experimental-strip-types", "--input-type=module", "-e", js % (ROOT.as_posix(), ROOT.as_posix(), json.dumps(spots))], capture_output=True, text=True, timeout=30).stdout)
    assert out["v"] == G.VEHICLES and out["w"] == G.WEAR and out["s"] == G.SHARE and out["m"] == G.MOST and out["t"] == G.TONES
    assert {tuple(v): k for k, v in out["worn"].items()} == G.WORN
    assert out["h"] == [G.price("home", *p) for p in spots]
    south, middle, edge = out["h"][-3:]
    assert south > 2 * middle > 4 * edge > 300000 and max(len(v) for v in out["all"].values()) <= 12


def test_bought_and_sold(town):
    key, _ = town.opens("u1", "Asha", 60000)
    had = town.all("u1")
    own = town.deal("u1", key, "buy", k="scooter", tone=2)
    assert own[0]["tone"] == 2 and own[0]["back"] == 10800 and town.all("u1") == had - 18000 * .4
    with pytest.raises(L.No, match="Not enough"):
        town.deal("u1", key, "buy", k="vayu")
    with pytest.raises(L.No, match="Look again"):
        town.deal("u1", key, "buy", k="auto", n=45)
    town.go("u1", key, "in", n=42000)
    with pytest.raises(L.No, match="Not enough"):
        town.deal("u1", key, "buy", k="suit")
    town.deal("u1", key, "buy", k="suit", by="bank")
    assert town.bank.b["u1"]["sav"]["n"] == 36000
    with pytest.raises(L.No, match="already"):
        town.deal("u1", key, "buy", k="suit", by="bank")
    pocket, free = town.lives.have(town.lives.on["u1"]), town.lives.on["u1"]["free"]
    assert [q["k"] for q in town.deal("u1", key, "sell", i=1)] == ["suit"] and town.lives.have(town.lives.on["u1"]) == pocket + 10800 and town.lives.on["u1"]["free"] == free
    for bad in (dict(i=1), dict(i=99), dict(i="2"), dict(i=None), dict(i=True), {}):
        with pytest.raises(L.No, match="not yours"):
            town.deal("u1", key, "sell", **bad)
    for k in ("bus", None, 5, ["car"], "__class__"):
        with pytest.raises(L.No, match="Nobody sells"):
            town.goods.do("u1", key, dict(do="buy", k=k, n=1))


def test_homes(town):
    key, _ = town.opens("u1", "Asha", 3000000)
    for bad in (dict(x="a", z=1), dict(z=1), dict(x=float("nan"), z=0), dict(x=1e9, z=0)):
        with pytest.raises(L.No):
            town.goods.do("u1", key, dict(do="buy", k="home", n=1, **bad))
    a = town.deal("u1", key, "buy", k="home", x=-27400, z=-2000, at="Andheri" * 30)[0]
    assert len(a["at"]) == 60 and a["back"] == int(a["n"] * .9)
    with pytest.raises(L.No, match="already"):
        town.deal("u1", key, "buy", k="home", x=-27401, z=-2000)
    town.deal("u1", key, "buy", k="home", x=-28400, z=-2000)
    town.deal("u1", key, "buy", k="home", x=-29400, z=-2000)
    with pytest.raises(L.No, match="3 homes are enough"):
        town.deal("u1", key, "buy", k="home", x=-30400, z=-2000)


def test_nobody_wears_what_he_does_not_have(town):
    key, _ = town.opens("u1", "Asha", 60000)
    for part, value in G.WORN:
        with pytest.raises(L.No, match="buy"):
            town.lives.dress("u1", dict(body(), look=dict(LOOK, **{part: value})))
    with pytest.raises(L.No, match="buy"):
        town.lives.dress("new", dict(body(), look=dict(LOOK, glasses="shades")))
    town.deal("u1", key, "buy", k="shades")
    assert town.lives.dress("u1", dict(body(), look=dict(LOOK, glasses="shades")))["look"]["glasses"] == "shades"
    with pytest.raises(L.No, match="wearing"):
        town.deal("u1", key, "sell", i=1)
    town.lives.dress("u1", body())
    assert town.deal("u1", key, "sell", i=1) == []


def test_it_outlives_the_server_and_ends_with_a_life(town):
    key, _ = town.opens("u1", "Asha", 90000)
    town.deal("u1", key, "buy", k="scooter")
    town.deal("u1", key, "buy", k="shades")
    v = L.Lives(town.lives.store)
    again = G.Goods(town.e, v, B.Bank(town.e, v, DAY))
    assert [q["k"] for q in again.show("u1")] == ["scooter", "shades"]
    town.lives.anew("u1", key)
    assert [q["k"] for q in town.goods.show("u1")] == ["shades"] and town.goods.g["u1"]["left"][0]["k"] == "scooter" and not town.bank.b["u1"]["sav"]
    town.lives.forget("u1")
    assert not town.goods.show("u1") and not town.lives.store.one("SELECT * FROM goods") and not town.lives.store.one("SELECT * FROM bank")


def test_trading_makes_nobody_rich(town):
    key, _ = town.opens("u1", "Asha", 500000)
    dice, last = random.Random(8), town.all("u1")
    for _ in range(600):
        try:
            if dice.random() < .5:
                town.deal("u1", key, "buy", k=dice.choice([*G.VEHICLES, *G.WEAR, "home"]), x=dice.uniform(-60000, -5000), z=0, by=dice.choice(["bank", "cash"]))
            elif own := town.goods.show("u1"):
                town.deal("u1", key, "sell", i=dice.choice(own)["i"])
            else:
                town.go("u1", key, "in", n=dice.randint(1, 50000))
        except L.No:
            pass
        now = town.all("u1")
        assert now <= last
        last = now
    assert last >= 0


def test_a_page_that_never_says_what_it_has_heard(town):
    """However many bookings wait for a browser, none of them is forgotten, neither what was paid nor what came in."""
    town.opens("u1", "Asha", 900000)
    row = town.lives.on["u1"]
    had = town.lives.have(row)
    town.lives.book(row, -400000, "A home.")
    for _ in range(300):
        town.lives.book(row, -900, "Sunglasses.")
        town.lives.book(row, 360, "Sold them.", own=True)
    assert len(row["news"]) <= 200 and town.lives.have(row) == had - 400000 - 300 * 540


def test_over_the_wire(server):  # noqa: F811
    app, _ = server()
    c = person(app, "asha_k")
    c.put("/api/play/self", json=body())
    got = c.post("/api/play/start", json={}).json()
    assert got["goods"] == []
    r = c.post("/api/play/goods", json=dict(key=got["key"], do="buy", k="shades", n=900))
    assert r.status_code == 200 and r.json()["goods"][0]["k"] == "shades" and r.json()["news"][-1]["n"] == -900
    assert c.put("/api/play/self", json=dict(body(), look=dict(LOOK, glasses="shades"))).status_code == 200
    assert c.put("/api/play/self", json=dict(body(), look=dict(LOOK, top="suit"))).status_code == 400
    assert c.post("/api/play/goods", json=dict(key=got["key"], do="sell", i=1)).status_code == 400
