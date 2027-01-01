"""Players and the people of the city: talk, gifts, trade, work and walks together, and that nobody can be tricked out of anything."""
import json
import math
import subprocess
from pathlib import Path

import pytest
from conftest import add_ai, add_user
from test_players import body
from test_safety import on_loop, person, town as server  # noqa: F401
from test_world import coins

from unscriptia.api import lives as L, ties as T
from unscriptia.api.players import Players
from unscriptia.world import layout


class Hub:
    def __init__(self):
        self.sent = []

    def put(self, q, text):
        self.sent.append((q, text))


class City:
    def __init__(self, e):
        self.e, self.hub = e, Hub()
        self.lives = L.Lives(e.store, lambda: e.hour, lambda: e.t + 1e6)
        self.players = Players(self.hub, self.lives)
        self.ties = T.Ties(e, self.lives, self.players, 1)
        self.keys = {}

    def join(self, user, name, at, place=""):
        self.lives.dress(user, body(name))
        got = self.lives.start(user)
        self.keys[user] = got["key"]
        self.players.enters(user, user, got["key"])
        self.stand(user, at, place)
        return got

    def stand(self, user, at, place=""):
        self.players.moves(user, [at[0], at[1], 0, 0, "", place])

    def rich(self, user, n=20000):
        r = self.lives.on[user]
        r["life"]["money"], r["free"] = n, n

    def run(self, seconds, dt=.5):
        for i in range(int(seconds / dt)):
            self.e.tick(dt)
            if i % int(10 / dt) == 0:
                self.ties.tick()
                self.lives.tick(10)

    def do(self, what, user, *a):
        return getattr(self.ties, what)(user, self.keys[user], *a)


@pytest.fixture
def city(make):
    return City(make(3))


def someone(c, kind="look", **more):
    """One of the people, in the street, with time and a full stomach."""
    a = next(a for a in c.e.s["agents"].values() if a["resident"] and a["id"] not in c.e.talks)
    spot = layout.VISIT[next(k for k in layout.STROLL if layout.PLACES[k]["area"] == c.e.area(a)["id"])][0]
    a["needs"].update(food=90.0, rest=90.0, company=40.0)
    c.e.act(a, kind, "looking around", 600, (), dict(x=spot["x"], z=spot["z"], face=0.0, pose="stand"))
    return a


def test_every_question_has_a_true_answer(city):
    a = someone(city)
    x, z, _ = city.e.pos(a)
    city.join("u1", "Arjun", (x + 1, z))
    for say in T.SAYS:
        out = city.do("talk", "u1", a["id"], say)
        assert 3 < len(out["say"]) < 260 and "{" not in out["say"], (say, out)
        assert a["lines"][-1]["text"] == out["say"] and not a["lines"][-1]["ai"]
    assert out["ties"] == {a["id"]: 1}, "however much is said in a day, one is better known only once"
    assert sum("Arjun" in m["text"] for m in a["memories"]) == 1
    eat = city.do("talk", "u1", a["id"], "eat")
    assert eat["goal"]["name"] in eat["say"] and math.dist((eat["goal"]["x"], eat["goal"]["z"]), (x, z)) < 3000
    with pytest.raises(L.No):
        city.do("talk", "u1", a["id"], "give me your money")
    city.stand("u1", (x + 40, z))
    with pytest.raises(L.No, match="closer"):
        city.do("talk", "u1", a["id"], "hello")


def test_whoever_is_on_the_way_gets_there(city):
    a, e = someone(city), city.e
    x, z, _ = e.pos(a)
    goal = next(s for k in layout.STROLL if layout.PLACES[k]["area"] == e.area(a)["id"] for s in layout.VISIT[k] if 60 < math.dist((s["x"], s["z"]), (x, z)) < 350)
    e.walk(a, goal["x"], goal["z"], "walking to work", [dict(do="act", kind="work", label="working hard", seconds=100)])
    label = a["act"]["label"]
    city.run(3)
    x, z, _ = e.pos(a)
    city.join("u1", "Arjun", (x, z + 1))
    assert a["act"]["kind"] == "walk"
    city.do("talk", "u1", a["id"], "hello")
    assert a["act"]["kind"] == "talk" and a["queue"][0]["do"] == "walk"
    city.run(18)
    assert a["act"]["kind"] == "walk" and label.split(",")[-1].strip() in a["act"]["label"]
    for _ in range(40):  # a player who blocks the way all the time
        x, z, _ = e.pos(a)
        city.stand("u1", (x, z))
        try:
            city.do("talk", "u1", a["id"], "how")
        except L.No:
            pass
        city.run(5)
        if a["act"]["label"] == "working hard":
            break
    assert a["act"]["label"] == "working hard" or a["act"]["kind"] == "walk"
    assert e.mem(a["id"])["kept"][1] <= T.WAITS


def test_a_gift_is_money_that_was_earned(city):
    a = someone(city)
    x, z, _ = city.e.pos(a)
    city.join("u1", "Arjun", (x + 1, z))
    had = a["money"]
    with pytest.raises(L.No, match="earned"):
        city.do("give", "u1", a["id"], 100)
    city.rich("u1")
    out = city.do("give", "u1", a["id"], 600)
    assert a["money"] == had + 600 and city.lives.have(city.lives.on["u1"]) == 19400 and out["news"][-1]["n"] == -600 and out["ties"][a["id"]] == 2
    for n in (0, -5, 1.5, 1e9, "5", None, True, float("nan")):
        with pytest.raises(L.No):
            city.do("give", "u1", a["id"], n)
    with pytest.raises(L.No, match="one day"):
        city.do("give", "u1", a["id"], 4500)
    assert a["money"] == had + 600


def shop_of(c, a, price=90, stock=5):
    x, z, _ = c.e.pos(a)
    t = dict(id="x1", kind="stall", name="Asha's Dosa", owner=a["id"], maker=a["name"], text="", color="#a33a4e", site="plot", spot=1, x=x + 2, z=z, face=0.0, door=[x + 2, z + 2], area=c.e.area(a)["id"], item="dosa", price=price, stock=stock, members=[a["id"]], t=0.0)
    c.e.emit("thing_added", a["id"], dict(thing=t))
    return c.e.s["things"]["x1"]


def test_buying_and_helping_at_somebodys_stall(city):
    a = someone(city)
    t, had = shop_of(city, a), a["money"]
    city.join("u1", "Arjun", (t["x"], t["z"] + 2))
    out = city.do("buy", "u1", "x1")
    assert a["money"] == had + 90 and t["stock"] == 4 and out["got"] == dict(item="dosa", food=layout.FOOD["dosa"]) and out["news"][-1]["n"] == -90
    out = city.do("help", "u1", "x1")
    assert t["stock"] == 8 and a["money"] == had + 90 and out["ties"][a["id"]] == 3 and len(out["news"]) == 1, "the city pays the shift, and not the owner"
    with pytest.raises(L.No, match="after the other"):
        city.do("help", "u1", "x1")
    t["stock"] = 0
    with pytest.raises(L.No, match="sold out"):
        city.do("buy", "u1", "x1")
    t.update(stock=3, price=5000)
    with pytest.raises(L.No, match="dear"):
        city.do("buy", "u1", "x1")
    city.stand("u1", (t["x"] + 50, t["z"]))
    with pytest.raises(L.No, match="closer"):
        city.do("buy", "u1", "x1")


def open_firm(c, user, x, z, kind="chai"):
    c.rich(user, 50000)
    return c.lives.do(user, c.keys[user], dict(do="open", kind=kind, name="Arjun's Chai", x=x, z=z, face=0.0, area=""))["firm"]["id"]


def test_somebody_works_at_a_players_stall(city):
    a = someone(city)
    x, z, _ = city.e.pos(a)
    city.join("u1", "Arjun", (x + 1, z))
    with pytest.raises(L.No, match="no business"):
        city.do("hire", "u1", a["id"])
    i, had = open_firm(city, "u1", x + 4, z), a["money"]
    out = city.do("hire", "u1", a["id"])
    assert a["money"] == had + T.HIRED and out["news"][-1]["n"] == -T.HIRED
    with pytest.raises(L.No):
        city.do("hire", "u1", a["id"])
    city.run(40)
    assert a["act"]["kind"] == "work" and "Arjun's Chai" in a["act"]["label"] and city.lives.helps(i) == T.MORE
    city.e.config.start_hour  # noon or not, somebody is at the counter
    till = city.lives.firms[i]["till"]
    city.run(60)
    assert city.lives.firms[i]["till"] > till or not 6 <= city.e.hour < 23.5
    city.run(T.SHIFT)
    assert city.lives.helps(i) == 0 and "Arjun's Chai" not in a["act"]["label"]


def test_friends_go_along_and_go_home_again(city):
    a, e = someone(city), city.e
    x, z, _ = e.pos(a)
    got = city.join("u1", "Arjun", (x + 1, z))
    with pytest.raises(L.No, match="well enough"):
        city.do("along", "u1", a["id"])
    city.ties.known["u1"] = {a["id"]: dict(n=3)}
    assert city.do("along", "u1", a["id"])["say"]
    assert a["act"]["kind"] == "along" and a["act"]["with"] == got["id"]
    before = e.s["seq"]
    for k in range(20):  # ninety metres: nothing is written down for that
        city.stand("u1", (x + 4.5 * k, z))
        city.ties.tick()
    assert e.s["seq"] == before
    city.stand("u1", (x + 300, z))
    city.ties.tick()
    assert math.dist((a["act"]["x"], a["act"]["z"]), (x + 300, z)) < 1 and a["act"]["kind"] == "along"
    assert city.do("talk", "u1", a["id"], "how")["say"], "one talks on the way"
    city.players.leaves("u1")
    assert a["act"]["kind"] == "look" and not a["queue"]
    city.run(60)
    assert a["act"]["kind"] != "along"


def test_a_walk_ends_by_itself_and_when_he_is_hungry(city):
    a, e = someone(city), city.e
    x, z, _ = e.pos(a)
    city.join("u1", "Arjun", (x + 1, z))
    city.ties.known["u1"] = {a["id"]: dict(n=5)}
    city.do("along", "u1", a["id"])
    a["needs"]["food"] = 5
    city.ties.tick()
    assert a["act"]["kind"] == "look"
    a["needs"]["food"], a["act"]["until"] = 90, e.t + 99
    city.stand("u1", e.pos(a)[:2])
    city.do("along", "u1", a["id"])
    e.t += T.TOGETHER + 1
    a["needs_t"] = e.t
    city.run(1)
    assert a["act"]["kind"] != "along"


def test_the_people_of_another_owner_are_safe(city):
    e = city.e
    owner = add_user(e, "meera")
    b = e.s["agents"][add_ai(e, owner, "Zoya", "A quiet writer")]
    x, z, _ = e.pos(b)
    e.act(b, "look", "looking around", 600)
    b["needs"].update(food=90.0, rest=90.0)
    city.join("u1", "Arjun", (x + 1, z))
    i = open_firm(city, "u1", x + 4, z)
    city.ties.known["u1"] = {b["id"]: dict(n=10)}
    had, calls = b["money"], b["calls"]
    assert city.do("talk", "u1", b["id"], "hello")["say"]
    for what in ("along", "hire", "call"):
        with pytest.raises(L.No):
            city.do(what, "u1", b["id"])
    city.do("give", "u1", b["id"], 100)
    for _ in range(30):
        city.sold = {}
        city.ties.customers()
    assert b["money"] == had + 100 and b["calls"] == calls and not any(q["do"] == "buys" for a in e.s["agents"].values() if a["owner"] for q in a["queue"])
    assert city.lives.firms[i]
    city.join(owner, "Meera", (x + 1, z))  # his owner may do all of it, and need not be a friend first
    assert city.do("along", owner, b["id"])["say"] and b["act"]["kind"] == "along"


def test_ones_own_people_come_when_they_are_called(city):
    e = city.e
    owner = add_user(e, "meera")
    b = e.s["agents"][e.add_agent("Zoya", "A quiet writer", 0, owner)]
    e.act(b, "look", "looking around", 30)
    x, z, _ = e.pos(b)
    goal = min((s for k in layout.STROLL if layout.PLACES[k]["area"] == e.area(b)["id"] for s in layout.VISIT[k] if 60 < math.dist((s["x"], s["z"]), (x, z))), key=lambda s: math.dist((s["x"], s["z"]), (x, z)))
    got = city.join(owner, "Meera", (goal["x"], goal["z"]))
    assert "on the way" in city.do("call", owner, b["id"])["text"]
    for _ in range(90):
        city.run(10)
        if b["act"]["kind"] == "along":
            break
    assert b["act"]["kind"] == "along" and b["act"]["with"] == got["id"] and "Meera" in b["lines"][-1]["text"]


def test_hungry_people_buy_at_a_players_stall(city):
    a, e = someone(city), city.e
    x, z, _ = e.pos(a)
    city.join("u1", "Arjun", (x + 8, z + 1))
    i = open_firm(city, "u1", x + 8, z)
    city.lives.do("u1", city.keys["u1"], dict(do="hire", n=1))
    a["needs"]["food"], a["money"] = 40.0, 900
    hour = e.config.start_hour
    e.config.start_hour = (12 - (e.hour - hour)) % 24
    city.ties.customers()
    b = next(b for b in e.s["agents"].values() if any(q["do"] == "buys" for q in b["queue"]))
    had, food, till = b["money"], e.needs(b)["food"], city.lives.firms[i]["till"]
    while any(q["do"] == "buys" for q in b["queue"]):
        e.tick(.5)
    assert b["money"] == had - 12 and e.needs(b)["food"] > food and city.lives.firms[i]["till"] == till + 12


def test_what_one_knows_of_others_is_kept_and_forgotten(city):
    a = someone(city)
    x, z, _ = city.e.pos(a)
    city.join("u1", "Arjun", (x + 1, z))
    city.do("talk", "u1", a["id"], "hello")
    city.ties.keep()
    again = T.Ties(city.e, city.lives, city.players)
    assert again.all("u1") == {a["id"]: 1} and city.lives.start("u1")["ties"] == {a["id"]: 1}
    assert city.lives.anew("u1", city.lives.on["u1"]["key"])["ties"] == {} and not city.e.store.all("SELECT * FROM ties")


def test_money_only_ever_comes_to_the_people(city):
    """Whatever a player tries: all pockets and tills of the city together never have less than before."""
    a = someone(city)
    t = shop_of(city, a)
    city.join("u1", "Arjun", (t["x"], t["z"] + 1))
    city.rich("u1", 90000)
    before = coins(city.e.s)
    for what, rest in (("give", (a["id"], 500)), ("buy", ("x1",)), ("help", ("x1",)), ("talk", (a["id"], "eat")), ("give", (a["id"], 50))):
        now = coins(city.e.s)
        city.do(what, "u1", *rest)
        assert coins(city.e.s) >= now
    assert coins(city.e.s) == before + 640


def test_over_the_wire(server):
    app, _ = server()
    c = person(app, "asha_k")
    c.put("/api/play/self", json=body())
    got = c.post("/api/play/start").json()
    e, aid = app.state.engine, next(iter(app.state.engine.s["agents"]))
    assert got["ties"] == {}
    life = dict(money=4000, debt=0, got=0)
    for bad in (dict(do="rob", who=aid), dict(do=["talk"]), dict(), dict(do="talk", who=dict(a=1), say="hello"), dict(do="talk", who="nobody", say="hello"), dict(do="give", who=aid, n=10 ** 9), dict(do="buy", who=None), dict(do="call", who=aid)):
        assert c.post("/api/play/folk", json=dict(bad, key=got["key"], life=life)).status_code in (400, 422), bad
    assert c.post("/api/play/folk", json=dict(do="talk", who=aid, say="hello", key="another key", life=life)).status_code == 409

    def beside():
        a = e.s["agents"][aid]
        e.act(a, "look", "looking around", 300)
        x, z, _ = e.pos(a)
        q = object()
        app.state.players.enters(q, next(iter(app.state.lives.on)), got["key"])
        app.state.players.moves(q, [x + 1, z, 0, 0, "", ""])
    on_loop(app, beside)
    r = c.post("/api/play/folk", json=dict(do="talk", who=aid, say="hello", key=got["key"], life=life))
    assert r.status_code == 200 and r.json()["say"] and r.json()["ties"] == {aid: 1}
    codes = [c.post("/api/play/folk", json=dict(do="talk", who=aid, say="bye", key=got["key"])).status_code for _ in range(40)]
    assert 429 in codes
    assert json.dumps(r.json())


def test_folk_on_the_page():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("folk.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
