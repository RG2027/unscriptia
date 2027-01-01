"""The characters that people play themselves: one for a login, kept by the server, seen by the others, and money that nobody can invent."""
import json
import random
import re
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from test_safety import on_loop, person, town as server  # noqa: F401
from unscriptia.api import lives as L
from unscriptia.api.players import Players

ROOT = Path(__file__).resolve().parents[2]
LOOK = dict(form="woman", height=1.02, skin="#b5794c", hair="bun", top="saree", topColor="#c8432f", glasses=True)


def body(name="Asha"):
    return dict(name=name, look=dict(LOOK), gait=dict(speed=1.3))


class World:
    """Lives with a clock of their own, and players beside each other."""

    def __init__(self, store):
        self.t, self.h, self.close, self.heard, self.hands = 1000.0, 12.0, True, [], 0
        self.lives = L.Lives(store, lambda: self.h, lambda: self.t)
        self.lives.tell = lambda user, what: self.heard.append((user, what))
        self.lives.near = lambda a, b: self.close
        self.lives.serves = lambda f: self.hands

    def join(self, user, name):
        self.lives.dress(user, body(name))
        got = self.lives.start(user)
        return got["key"], got["id"]

    def life(self, user, **more):
        """As an honest browser: what the server has booked is in it."""
        r = self.lives.on[user]
        return dict(dict(money=self.lives.have(r), debt=0, got=r["seq"]), **more)

    def earn(self, user, key, n):
        self.t += n / L.LOW + 1
        assert self.lives.save(user, key, self.life(user, money=self.lives.have(self.lives.on[user]) + n))


@pytest.fixture
def town(make):
    return World(make().store)


def test_one_character_for_each_login(town):
    v = town.lives
    with pytest.raises(L.No):
        v.start("u1")
    v.dress("u1", body())
    first = v.start("u1")
    v.dress("u1", body("Meera"))
    assert v.row("u1")["id"] == first["id"] and v.row("u1")["self"]["name"] == "Meera"
    assert v.store.one("SELECT COUNT(*) n FROM players")["n"] == 1
    again = L.Lives(v.store)
    assert again.row("u1")["self"]["name"] == "Meera" and again.row("u1")["id"] == first["id"]


@pytest.mark.parametrize("name", ["", "x", "12", "f u c k", "call 98765 43210 98", "see www.example.com", "<b>", "a@b.com", "!!!!", None, 5])
def test_names_stay_clean(town, name):
    with pytest.raises(L.No):
        town.lives.dress("u1", body(name))


def test_only_known_parts_of_a_body_are_kept(town):
    me = town.lives.dress("u1", dict(name="  Ravi   K. ", look=dict(LOOK, url="http://x", hat="<script>", beard=dict(a=1), height=float("inf"), nose=1e9), gait=dict(speed="fast", lean=.1, x=1), admin=True))
    assert me == dict(name="Ravi K.", look={k: v for k, v in LOOK.items() if k != "height"}, gait=dict(lean=.1))
    for raw in (None, [], dict(name="Ravi"), dict(name="Ravi", look=5)):
        with pytest.raises(L.No):
            town.lives.dress("u1", raw)
    assert town.lives.dress("u1", body("रवि कुमार"))["name"] == "रवि कुमार" and town.lives.dress("u1", body("José"))["name"] == "José"


def test_the_last_device_plays(town):
    v, (key, _) = town.lives, town.join("u1", "Asha")
    new = v.start("u1")["key"]
    with pytest.raises(L.No, match="elsewhere"):
        v.save("u1", key, town.life("u1"))
    assert v.save("u1", new, town.life("u1"))
    v.flush()
    later = L.Lives(v.store)  # after a restart the browser goes on with the key that it has
    assert later.save("u1", new, dict(money=4000 + 300 * L.LOW, debt=0, got=0)), "and with what he has earned in the meantime"
    with pytest.raises(L.No):
        later.save("u1", key, dict(money=4000, debt=0, got=0))
    assert not later.save("u1", new, dict(money=9 ** 9, debt=0, got=0))


def test_a_life_comes_back_as_it_was_left(town):
    v, (key, _) = town.lives, town.join("u1", "Asha")
    town.t += 60
    assert v.save("u1", key, town.life("u1", money=4300, food=55.5, trades=dict(cook=1), firm=dict(level=4)))
    v.stop("u1")
    v.flush()
    assert "u1" not in v.on
    back = L.Lives(v.store).start("u1")["life"]
    assert back["food"] == 55.5 and back["money"] == 4300 and back["trades"] == dict(cook=1) and "firm" not in back


def test_money_out_of_nowhere_is_refused(town):
    v, (key, _) = town.lives, town.join("u1", "Asha")
    assert not v.save("u1", key, town.life("u1", money=10 ** 6))
    town.t += 60
    assert not v.save("u1", key, town.life("u1", money=4000 + 60 * L.LOW + L.BURST + 1))
    assert v.save("u1", key, town.life("u1", money=4000 + 1400))
    town.t += 86400 * 9  # somebody who was away for long has not earned all that time
    assert not v.save("u1", key, town.life("u1", money=10 ** 6))
    for bad in (None, [], dict(), dict(money="5", debt=0), dict(money=float("nan"), debt=0), dict(money=-5, debt=0), dict(money=True, debt=0)):
        try:
            assert not v.save("u1", key, bad)
        except L.No:
            pass
    assert not v.save("u1", key, town.life("u1", got=7))
    assert not v.save("u1", key, town.life("u1", got=-1))
    with pytest.raises(L.No):
        v.save("u1", key, town.life("u1", lines=["x" * 200] * 200))
    assert v.have(v.on["u1"]) == 5400


def test_many_small_lies_bring_no_more_than_one(town):
    v, (key, _) = town.lives, town.join("u1", "Asha")
    got = 0
    for _ in range(4000):  # a program that hands over a life ten times a second, a little richer each time, by every sum that could pass
        town.t += .1
        for n in (2000, 200, 20, 2):
            got += n * v.save("u1", key, town.life("u1", money=4000 + got + n))
    assert got <= 400 * L.LOW + L.BURST, got
    v.start("u1")  # to begin again on another device gives nothing new
    key = v.on["u1"]["key"]
    assert not v.save("u1", key, town.life("u1", money=4000 + got + 1000))


def test_nobody_is_a_director_at_once(town):
    v, (key, _) = town.lives, town.join("u1", "Asha")
    town.t += 60
    grand = dict(certs=["accounts", "business", "law"], study=dict(accounts=4, business=4, law=6), degrees=["law"], trades={"office helper": 10, "junior officer": 25, "manager": 60})
    assert not v.save("u1", key, town.life("u1", **grand)), "that takes more than an hour"
    assert not v.save("u1", key, town.life("u1", certs=["medicine"])), "a doctor who was never taught"
    assert not v.save("u1", key, town.life("u1", degrees=["medicine"]))
    life = dict(certs=[], study={}, degrees=[], trades={})
    for c, n in (("accounts", 4), ("business", 4), ("law", 6)):  # the honest way: every lesson and every shift takes its time
        for i in range(n):
            town.t += 30
            life["study"][c] = i + 1
            life["certs"] = life["certs"] + [c] * (i + 1 == n)
            assert v.save("u1", key, town.life("u1", **life))
    for trade, pay, n in (("office helper", 340, 10), ("junior officer", 560, 25), ("manager", 900, 60), ("director", 1400, 30)):
        life["degrees"] = ["law"] * (trade == "director")
        for i in range(n):
            town.t += 45
            life["trades"][trade] = i + 1
            assert v.save("u1", key, town.life("u1", money=v.have(v.on["u1"]) + pay + 100 * (i >= 40) + 100 * (trade == "director"), **life)), (trade, i)
    for bad in (dict(trades=[1]), dict(trades={"manager": "x"}), dict(certs="law"), dict(certs=[[1]]), dict(study=None), dict(degrees={"a": 1})):
        v.save("u1", key, town.life("u1", **bad))  # nonsense stops nobody else


def test_debts_cannot_hide_money(town):
    v, (key, _) = town.lives, town.join("u1", "Asha")
    town.t += 60
    assert v.save("u1", key, town.life("u1", money=0, debt=100))
    assert not v.save("u1", key, town.life("u1", money=9000, debt=0))


def test_money_goes_from_hand_to_hand(town):
    v, (a, ai), (b, bi) = town.lives, town.join("u1", "Asha"), town.join("u2", "Ravi")
    with pytest.raises(L.No, match="earned yourself"):  # or a new life would be a gift of four thousand
        v.give("u1", a, bi, 100)
    town.earn("u1", a, 1000)
    for n in (0, -5, 1.5, "7", None, 1e12, True):
        with pytest.raises(L.No):
            v.give("u1", a, bi, n)
    for who in (ai, "nobody", None, 5):
        with pytest.raises(L.No):
            v.give("u1", a, who, 10)
    town.close = False
    with pytest.raises(L.No, match="beside"):
        v.give("u1", a, bi, 100)
    town.close = True
    out = v.give("u1", a, bi, 600)
    assert out["news"][-1]["n"] == -600 and town.heard[-1][0] == "u2" and town.heard[-1][1]["news"][-1]["n"] == 600
    assert v.have(v.on["u1"]) == 4400 and v.have(v.on["u2"]) == 4600
    with pytest.raises(L.No):
        v.give("u1", a, bi, 401)
    v.give("u2", b, ai, 600)  # what was given may be passed on
    assert v.have(v.on["u1"]) == 5000
    again = L.Lives(v.store)
    assert again.have(again.row("u1")) + again.have(again.row("u2")) == 9000, "on the disk at once, both sides"


def test_a_browser_may_hear_of_money_late_or_twice(town):
    v, (a, _), (b, bi) = town.lives, town.join("u1", "Asha"), town.join("u2", "Ravi")
    town.earn("u1", a, 1000)
    v.give("u1", a, bi, 300)
    v.give("u1", a, bi, 200)
    r = v.on["u2"]
    assert v.save("u2", b, dict(money=4000, debt=0, got=0)) and v.have(r) == 4500, "he has not heard of it yet"
    assert v.save("u2", b, dict(money=4300, debt=0, got=1)) and v.have(r) == 4500 and len(r["news"]) == 1
    assert v.save("u2", b, dict(money=4500, debt=0, got=2)) and v.have(r) == 4500 and not r["news"]
    assert not v.save("u2", b, dict(money=4000, debt=0, got=1)), "what was heard stays heard"


def test_a_new_life_brings_nothing_along(town):
    v, (a, _), (b, bi) = town.lives, town.join("u1", "Asha"), town.join("u2", "Ravi")
    town.earn("u1", a, 6000)
    v.do("u1", a, dict(do="open", kind="chai", name="Asha Chai", x=5, z=5, face=0, area="Dadar"))
    v.anew("u1", a)
    r = v.on["u1"]
    assert v.have(r) == L.START and r["free"] == 0 and r["firm"] is None and not v.firms and not r["news"]
    with pytest.raises(L.No):
        v.give("u1", a, bi, 1)
    assert v.save("u1", a, dict(money=4000, debt=0, got=r["seq"]))


def at(x=5, z=5, **more):
    return dict(dict(do="open", kind="chai", name="Asha Chai", x=x, z=z, face=0, area="Dadar"), **more)


def test_a_business_of_two(town):
    v, (a, ai), (b, bi), (c, ci) = town.lives, town.join("u1", "Asha"), town.join("u2", "Ravi"), town.join("u3", "Zoya")
    for bad in (at(name="porn"), at(name=""), at(kind="weapons"), at(x="5"), at(z=float("inf"))):
        with pytest.raises(L.No):
            v.do("u1", a, bad)
    town.earn("u1", a, 3000)
    town.earn("u2", b, 20000)
    firm = v.do("u1", a, at())["firm"]
    assert firm["boss"] and firm["name"] == "Asha Chai" and v.have(v.on["u1"]) == 1000
    with pytest.raises(L.No, match="this spot"):
        v.do("u2", b, at(x=7))
    with pytest.raises(L.No, match="That offer is over"):
        v.do("u2", b, dict(do="join"))
    v.do("u1", a, dict(do="ask", to=bi))
    assert town.heard[-1] == ("u2", dict(ask=dict(firm="Asha Chai", kind="chai", who="Asha")))
    got = v.do("u2", b, dict(do="join"))["firm"]
    assert not got["boss"] and [m["name"] for m in got["mates"]] == ["Asha", "Ravi"] and all(m["on"] for m in got["mates"])
    for d in (dict(do="sell"), dict(do="move", x=90, z=90, face=0), dict(do="drop", who=ai), dict(do="ask", to=ci)):
        with pytest.raises(L.No):
            v.do("u2", b, d)
    v.do("u2", b, dict(do="grow"))
    assert v.have(v.on["u2"]) == 9000 and v.firms[v.on["u1"]["firm"]]["level"] == 1
    v.do("u1", a, dict(do="hire", n=40))
    f = v.firms[v.on["u1"]["firm"]]
    assert f["staff"] == 2
    for _ in range(60):
        v.tick(10)
    assert f["till"] == pytest.approx(10 * (220 * .7 - 14)) and f["took"] == f["till"]
    had, till = [v.have(v.on[u]) for u in ("u1", "u2")], int(f["till"])
    v.do("u2", b, dict(do="empty"))
    assert [v.have(v.on[u]) - h for u, h in zip(("u1", "u2"), had)] == [till // 2] * 2 and f["till"] < 2
    with pytest.raises(L.No):
        v.do("u1", a, dict(do="empty"))
    had = [v.have(v.on[u]) for u in ("u1", "u2")]
    v.do("u1", a, dict(do="sell"))  # a half of 6000 and of 15000, each by what was put in
    assert [v.have(v.on[u]) - h for u, h in zip(("u1", "u2"), had)] == pytest.approx([3000, 7500], abs=1) and not v.firms and v.on["u2"]["firm"] is None
    assert not v.store.all("SELECT * FROM firms")


def test_partners_come_and_go(town):
    v, (a, ai), (b, bi) = town.lives, town.join("u1", "Asha"), town.join("u2", "Ravi")
    town.earn("u1", a, 9000)
    town.earn("u2", b, 20000)
    for how in ("leave", "drop"):
        if not v.on["u1"]["firm"]:
            v.do("u1", a, at())
        v.do("u1", a, dict(do="ask", to=bi))
        v.do("u2", b, dict(do="join"))
        had = v.have(v.on["u2"])
        if how == "leave":
            v.do("u2", b, dict(do="grow"))
            v.do("u2", b, dict(do="leave"))
            assert v.have(v.on["u2"]) == had - 15000 + 7500
        else:
            v.do("u1", a, dict(do="drop", who=bi))
            assert v.have(v.on["u2"]) == had
        assert v.on["u2"]["firm"] is None and len(v.firms[v.on["u1"]["firm"]]["mates"]) == 1
    v.do("u1", a, dict(do="ask", to=bi))
    town.t += 200
    with pytest.raises(L.No, match="over"):
        v.do("u2", b, dict(do="join"))
    v.do("u1", a, dict(do="ask", to=bi))
    v.do("u2", b, dict(do="refuse"))
    with pytest.raises(L.No, match="over"):
        v.do("u2", b, dict(do="join"))
    v.do("u1", a, dict(do="ask", to=bi))
    v.do("u2", b, dict(do="join"))
    v.anew("u1", a)  # the one who opened it begins again: the other goes on
    f = v.firms[v.on["u2"]["firm"]]
    assert [m["id"] for m in f["mates"]] == [bi] and v.show(v.on["u2"])["boss"]


def test_it_earns_only_while_an_owner_plays_and_somebody_sells(town):
    v, (a, _) = town.lives, town.join("u1", "Asha")
    town.earn("u1", a, 9000)
    v.do("u1", a, at())
    f = v.firms[v.on["u1"]["firm"]]
    v.tick(600)
    assert f["till"] == 0
    town.hands = 1
    v.tick(60)
    assert f["till"] == pytest.approx(90 * .7)
    town.h = 3
    v.tick(600)
    assert f["till"] == pytest.approx(63)
    town.h = 8
    v.tick(1e6)
    assert f["till"] == L.LEVELS[0][3]
    v.do("u1", a, dict(do="empty"))
    v.stop("u1")
    v.flush()
    v.tick(600)
    assert f["till"] == 0


def test_nobody_gains_by_trading_with_himself(town):
    """A thousand steps by chance: all the money there is comes from work, takings and new lives."""
    v, r = town.lives, random.Random(3)
    keys = {u: town.join(u, n) for u, n in (("u1", "Asha"), ("u2", "Ravi"), ("u3", "Zoya"))}
    total = lambda: sum(v.have(v.on[u]) for u in keys) + sum(f["till"] + 2 * L.worth(f) for f in v.firms.values())
    for _ in range(1000):
        u = r.choice(list(keys))
        key, before = keys[u][0], total()
        work = r.randrange(0, 20000) if r.random() < .2 else 0
        if work:
            town.earn(u, key, work)
        town.hands = 1
        took = sum(f["took"] for f in v.firms.values())
        v.tick(10)
        took = sum(f["took"] for f in v.firms.values()) - took
        try:
            k = r.random()
            if k < .3:
                v.give(u, key, r.choice(list(keys.values()))[1], r.randrange(1, 9000))
            else:
                v.do(u, key, r.choice([at(x=r.randrange(900)), dict(do="ask", to=r.choice(list(keys.values()))[1]), dict(do="join"), dict(do="grow"), dict(do="empty"), dict(do="hire", n=1), dict(do="leave"), dict(do="drop", who=r.choice(list(keys.values()))[1]), dict(do="sell")] if r.random() < .9 else [dict(do="leave"), dict(do="sell")]))
        except L.No:
            pass
        assert total() <= before + work + took + 1e-6
        assert all(v.have(v.on[u]) >= 0 for u in keys)
    fresh = L.Lives(v.store)
    v.flush()
    assert {u: v.have(v.on[u]) for u in keys} == {u: fresh.have(fresh.row(u)) for u in keys}


def test_the_numbers_are_those_of_the_page():
    """The page shows what things cost and how they go: both sides have to count alike."""
    js = ("import('%s/web/src/play/firm.ts').then(async m=>{const l=await import('%s/web/src/play/life.ts'),o=await import('%s/web/src/play/offers.ts'),s=await import('%s/web/src/play/school.ts');const d=JSON.parse(require('fs').readFileSync('%s/web/src/play/errands.json'));"
          "const h=await import('%s/web/src/play/houses.ts'),w=await import('%s/web/src/play/wheel.ts');const posts=[...d.jobs.map(([t,c,n])=>({trade:t,course:c,needed:!!n})),...Object.values(o.POSTS).flat()].map(j=>[j.trade,j.course,o.pays(d,{trades:{[j.trade]:99},certs:[j.course],degrees:Object.keys(s.DEGREES)},j)]),best=Math.max(...posts.map(p=>p[2]));"
          "console.log(JSON.stringify({trades:m.TRADES,levels:m.LEVELS,wage:m.WAGE,mates:m.MATES,start:l.START,best,shift:l.SHIFT,parcel:m.handed({pay:m.fee(900)},false),posts,ranks:h.RANKS.map(r=>[r.trade,r.pay,r.after,r.course]),extra:s.EXTRA,lesson:l.LESSON,"
          "ways:[100,200,350,600,900,2200].flatMap(n=>[m.handed({pay:m.fee(n)},false)/(n/w.MAKES.car.top+6),w.fareFor(Math.max(350,n))/(Math.max(350,n)/w.MAKES.auto.top+6)])}))})") % ((ROOT.as_posix(),) * 7)
    out = subprocess.run(["node", "--experimental-strip-types", "-e", js], capture_output=True, text=True)
    d = json.loads(out.stdout.strip().splitlines()[-1])
    assert {k: (t["cost"], t["go"], tuple(map(tuple, t["best"]))) for k, t in d["trades"].items()} == {k: (a, b, tuple(c)) for k, (a, b, c) in L.TRADES.items()}
    assert tuple((q["cost"], q["rate"], q["staff"], q["till"]) for q in d["levels"]) == L.LEVELS
    assert (d["wage"], d["mates"], d["start"]) == (L.WAGE, L.MATES, L.START)
    assert tuple(map(tuple, d["ranks"])) == L.RANKS and d["extra"] == L.EXTRA and d["lesson"] > L.LESSON and d["shift"] > L.SHIFT
    for trade, course, pay in d["posts"]:  # whoever does nothing but work, and never stops
        assert pay / d["shift"] < L.fastest(dict(certs=[course], trades={trade: 99})), (trade, pay)
    steps = {t: 99 for t, *_ in L.RANKS}
    for i, (_, pay, _, _) in enumerate(L.RANKS):
        assert (pay + 200) / d["shift"] < L.fastest(dict(certs=[r[3] for r in L.RANKS[:i + 1]], trades=steps)) <= L.RATE
    assert max(d["ways"]) * 1.25 < L.LOW, "parcels by car and passengers without a pause, all in the rain"
    assert d["best"] / d["shift"] * 1.4 < L.RATE and d["best"] + d["parcel"] < L.BURST, "an honest player is never refused"


# --- who sees whom ---
class Line:
    """Connections that only write down what they hear."""

    def __init__(self):
        self.out = {}

    def put(self, q, text):
        self.out.setdefault(q, []).append(json.loads(text))

    def take(self, q):
        return self.out.pop(q, [])


@pytest.fixture
def street(town):
    p = Players(Line(), town.lives)
    for q, u, n in (("a", "u1", "Asha"), ("b", "u2", "Ravi"), ("c", "u3", "Zoya")):
        key, _ = town.join(u, n)
        p.hear(q, u, json.dumps(dict(play=key)))
    return p


def go(p, q, x, z, place="", what="", *seat):
    assert p.hear(q, None, json.dumps(dict(p=[x, z, 0, 1.5, what, place, *seat])))


def test_players_see_who_is_near_and_nobody_else(street):
    p, line = street, street.hub
    go(p, "a", 10, 10), go(p, "b", 30, 10), go(p, "c", 5000, 10)
    p.hear("looker", None, '{"at":[20,20]}')
    p.beat()
    a, b, c, e = (line.take(q) for q in ("a", "b", "c", "looker"))
    ravi = p.on["b"].id
    assert [w[0] for w in a[0]["w"]] == [ravi] and a[0]["c"][ravi]["name"] == "Ravi" and a[0]["c"][ravi]["look"] == LOOK
    assert dict(near=1) in a and dict(near=1) in b and dict(near=0) in c and not any("w" in m for m in c)
    assert len(e[0]["w"]) == 2 == len(e[0]["c"])
    p.beat()
    assert not line.out, "nobody moved: nothing is sent"
    go(p, "b", 31, 10)
    p.beat()
    a = line.take("a")
    assert a == [dict(w=[[ravi, 31, 10, 0, 1.5, "", ""]])], "the looks are sent only once"
    line.out.clear()
    go(p, "b", 9000, 9000)
    p.beat()
    assert line.take("a")[0] == dict(w=[], x=[ravi])
    line.out.clear()
    p.hear("a", "u1", '{"stop":1}')
    p.beat()
    assert line.take("looker")[0]["x"] == [town_id(p, "u1")] and not p.lives.on.get("u1", dict(plays=False))["plays"]
    p.hear("looker", None, '{"at":null}')
    assert "looker" not in p.at


def town_id(p, user):
    return p.lives.row(user)["id"]


def test_fine_cars_are_seen_only_under_their_owners(street):
    p = street
    p.owns = lambda user, k: (user, k) == ("u2", "vayu")
    for q, said, seen in (("a", "drive e", "drive a"), ("a", "drive l g", "drive a g"), ("a", "drive c g", "drive c g"), ("b", "drive e g", "drive e g"), ("b", "drive h", "drive h"), ("b", "drive i", "drive a"), ("b", "drive z", "drive z")):
        go(p, q, 10, 10, what=said)
        assert p.on[q].what == seen, (q, said)


def test_a_crowd_has_an_end(town):
    p = Players(Line(), town.lives)
    for i in range(60):
        key, _ = town.join(f"u{i}", "Ravi")
        p.hear(i, f"u{i}", json.dumps(dict(play=key)))
        go(p, i, i, 0)
    p.beat()
    seen = next(m for m in p.hub.take(0) if "w" in m)["w"]
    assert len(seen) == 24 and max(w[1] for w in seen) == 24


def test_what_cannot_be_read_ends_the_connection_or_is_left_out(street):
    p = street
    for bad in ("x", "5", "[]", '"p"'):
        assert not p.hear("a", "u1", bad)
    for v in ([1, 2], "no", [1, 2, 3, 4, "x", ""] + [9] * 5, [1e9, 0, 0, 0, "", ""], [None] * 6, [1, 2, 3, 4, "", "", "x"]):
        assert p.hear("a", "u1", json.dumps(dict(p=v)))
        assert p.on["a"].row is None
    go(p, "a", 1, 1, "javascript:alert(1)", "<img>")
    assert json.loads(p.on["a"].row)[5:] == ["", ""]
    go(p, "a", 1, 1, "train:0:w-slow:81", "sit", .4, 2, 0, 1)
    assert json.loads(p.on["a"].row)[5:] == ["sit", "train:0:w-slow:81", .4, 2, 0, 1]
    p.hear("new", "u1", '{"play":"wrong"}')
    p.hear("new", None, '{"play":"x"}')
    assert p.hub.take("new") == [dict(off=1)] * 2 and "new" not in p.on


def test_another_device_takes_over(street):
    p = street
    key = p.lives.start("u1")["key"]
    p.hear("phone", "u1", json.dumps(dict(play=key)))
    assert dict(off=1) in p.hub.take("a") and "a" not in p.on and p.lives.on["u1"]["plays"]
    p.gone("a")
    assert p.lives.on["u1"]["plays"], "the old connection ends, the new one plays on"
    p.gone("phone")
    assert not p.lives.on.get("u1", dict(plays=False))["plays"]


def test_only_those_who_stand_together_trade(street):
    p, v = street, street.lives
    a, b = town_id(p, "u1"), town_id(p, "u2")
    assert not p.near(a, b)
    go(p, "a", 0, 0), go(p, "b", 10, 0)
    assert p.near(a, b)
    go(p, "b", 30, 0)
    assert not p.near(a, b)
    go(p, "a", 0, 0, "train:1:w:3"), go(p, "b", 30, 0, "train:1:w:3")
    assert p.near(a, b)
    go(p, "a", 5, 5, "", "job serve"), go(p, "b", 5, 6, "", "job serve"), go(p, "c", 90, 5, "", "job serve")
    assert p.serves(dict(x=5, z=5, mates=[dict(id=a), dict(id=b), dict(id=town_id(p, "u3"))])) == 2


def test_the_whole_way_over_the_line(server):  # noqa: F811
    app, c = server()
    assert c.post("/api/play/start").status_code == 401 and c.get("/api/me").json() == dict(user=None)
    c = person(app, "asha_k")
    assert c.get("/api/me").json()["self"] is None and c.post("/api/play/start").status_code == 400
    assert c.put("/api/play/self", json=body("sexy")).status_code == 400
    assert c.put("/api/play/self", json=body()).json()["self"]["name"] == "Asha"
    me = c.post("/api/play/start").json()
    assert c.post("/api/play/save", json=dict(key=me["key"], life=dict(money=4100, debt=0, got=0))).json() == dict(news=[], firm=None, firms=[])
    assert c.post("/api/play/save", json=dict(key=me["key"], life=dict(money=10 ** 9, debt=0, got=0))).json()["life"]["money"] == 4100
    d = person(app, "ravi_k")
    d.put("/api/play/self", json=body("Ravi"))
    him = d.post("/api/play/start").json()
    with c.websocket_connect("/ws") as one, d.websocket_connect("/ws") as two:
        assert one.receive_json()["players"] == 0 and two.receive_json()["hello"]
        one.send_text(json.dumps(dict(play=me["key"]))), two.send_text(json.dumps(dict(play=him["key"])))
        one.send_text(json.dumps(dict(p=[0, 0, 0, 0, "", ""]))), two.send_text(json.dumps(dict(p=[3, 0, 0, 0, "", ""])))
        while "w" not in (m := one.receive_json()):
            pass
        assert m["c"][him["id"]]["name"] == "Ravi"
        here = c.get("/api/players").json()["players"]
        assert {p["name"] for p in here} == {"Asha", "Ravi"} and set(here[0]) == {"id", "name", "x", "z", "place"}
        assert c.post("/api/play/give", json=dict(key=me["key"], to=him["id"], n=100, life=dict(money=4100, debt=0, got=0))).json()["news"][0]["n"] == -100
        while "me" not in (m := two.receive_json()):
            pass
        assert m["me"]["news"][0]["n"] == 100 and m["me"]["news"][0]["text"] == "Money from Asha."
        assert c.post("/api/play/firm", json=dict(key=me["key"], do="empty")).json()["detail"] == "You have no business."
        assert TestClient(app).get("/api/play/firms").status_code == 401 and c.get("/api/play/firms").json() == dict(firms=[])
        f = c.post("/api/play/firm", json=dict(key=me["key"], life=dict(money=6400, debt=0, got=1), do="open", kind="chai", name="Asha Chai", x=3, z=3, face=0, area="Dadar")).json()["firms"][0]
        app.state.lives.list = (0, [])
        assert d.get("/api/play/firms").json()["firms"] == [dict(id=f["id"], kind="chai", name="Asha Chai", level=0, x=3, z=3, face=0, area="Dadar", jobs=True, who="Asha", mates=[me["id"]])]
    assert c.get("/api/players?id=" + him["id"]).json() in (dict(players=[], name="Ravi"), dict(players=[dict(id=him["id"], name="Ravi", x=3, z=0, place="")]))
    assert d.delete("/api/me").json() == dict(ok=True)
    assert on_loop(app, app.state.store.all, "SELECT self FROM players") == [dict(self=json.dumps(body(), separators=(",", ":")))]
    assert c.post("/api/play/save", content=b"[1]", headers={"Content-Type": "application/json"}).status_code == 422
    assert c.post("/api/play/save", json=dict(key=me["key"], life=dict(x="y" * 20000))).status_code == 413


def test_nobody_else_hears_what_belongs_to_a_login(server):  # noqa: F811
    app, _ = server()
    c = person(app, "asha_k")
    on_loop(app, app.state.store.run, "UPDATE users SET admin=1 WHERE name='asha_k'")
    c.put("/api/play/self", json=body())
    me = c.post("/api/play/start").json()
    text = c.get("/api/players?id=" + me["id"]).text + c.get("/api/players").text
    assert "asha_k" not in text and me["key"] not in text and "money" not in text
    assert [u["plays"] for u in c.get("/api/admin").json()["users"]] == ["Asha"], "who runs the city can tell whose character it is"
    assert not re.search("asha_k|" + me["key"], app.state.players.lives.on[next(iter(app.state.lives.on))] and json.dumps(app.state.lives.boards()))


def test_others_on_the_page():
    r = subprocess.run(["node", "--experimental-strip-types", str(Path(__file__).with_name("mates.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stdout[-3000:] + r.stderr[-2000:]
