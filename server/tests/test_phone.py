"""The phone of those who play: who reaches whom, what one can say, and money that goes over any distance but never comes out of nothing."""
import json
import random
import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from test_players import body
from test_purse import DAY, Town
from test_safety import on_loop, person, town as server  # noqa: F401

from unscriptia.api import lives as L, phone as P

ROOT = Path(__file__).resolve().parents[2]


class Street(Town):
    def __init__(self, store):
        super().__init__(store)
        self.players = SimpleNamespace(on={})
        self.phone = P.Phone(self.e, self.lives, self.bank, self.players)

    def ring(self, user, key, do, **more):
        return self.phone.do(user, key, dict(more, do=do))

    def friends(self, a, b):
        """Two who have swapped numbers."""
        self.ring(a[0], a[1], "swap", to=b[2])
        self.ring(b[0], b[1], "yes")

    def said(self, user, what):
        return [q["phone"][what] for u, q in self.heard if u == user and what in q.get("phone", {})]


@pytest.fixture
def town(make):
    return Street(make().store)


def two(town, money=5000):
    a, b = ("u1", *town.opens("u1", "Asha", money)), ("u2", *town.opens("u2", "Bharat", money))
    town.go("u1", a[1], "in", n=3000)
    return a, b


def test_a_number_is_only_swapped_side_by_side_and_by_both(town):
    a, b = two(town)
    town.close = False
    with pytest.raises(L.No, match="Stand beside"):
        town.ring("u1", a[1], "swap", to=b[2])
    town.close = True
    town.ring("u1", a[1], "swap", to=b[2])
    assert town.said("u2", "ask") == [dict(id=a[2], name="Asha")] and not town.phone.show("u1")["contacts"]
    with pytest.raises(L.No, match="not in your phone"):
        town.ring("u1", a[1], "call", to=b[2], say="come")
    assert town.ring("u2", b[1], "yes")["contacts"] == [dict(id=a[2], name="Asha", on=True)]
    assert [c["id"] for c in town.phone.show("u1")["contacts"]] == [b[2]]
    with pytest.raises(L.No, match="already"):
        town.ring("u1", a[1], "swap", to=b[2])
    with pytest.raises(L.No, match="over"):
        town.ring("u2", b[1], "yes")
    for bad in (None, 5, [], a[2], "0" * 10):
        with pytest.raises(L.No):
            town.ring("u1", a[1], "swap", to=bad)


def test_whoever_does_not_want_it_is_left_alone(town):
    a, b = two(town)
    town.ring("u1", a[1], "swap", to=b[2])
    town.t += 100
    with pytest.raises(L.No, match="over"):
        town.ring("u2", b[1], "yes")
    town.friends(a, b)
    town.ring("u2", b[1], "block", who=a[2])
    assert not town.phone.show("u1")["contacts"] and not town.phone.show("u2")["contacts"]
    with pytest.raises(L.No, match="gives no number"):
        town.ring("u1", a[1], "swap", to=b[2])
    for do in ("pay", "call"):
        with pytest.raises(L.No, match="not in your phone"):
            town.ring("u1", a[1], do, to=b[2], n=10, say="come")
    town.friends(b, a)  # he who did not want it may change his mind
    assert len(town.phone.show("u1")["contacts"]) == 1


def test_a_call_is_a_few_ready_words(town):
    a, b = two(town)
    town.friends(a, b)
    town.players.on = {1: SimpleNamespace(id=a[2], row=1, x=5.4, z=6.6, street=None), 2: SimpleNamespace(id=b[2], row=1, x=100, z=200, street=(90, 190))}
    town.ring("u1", a[1], "call", to=b[2], say="come")
    assert town.said("u2", "call") == [dict(id=a[2], name="Asha", say="come", x=5, z=7)]
    for say in ("buy this", None, "", ["come"], "x" * 999):
        with pytest.raises(L.No):
            town.ring("u1", a[1], "call", to=b[2], say=say)
    with pytest.raises(L.No, match="moment"):
        town.ring("u1", a[1], "call", to=b[2], say="where")
    town.ring("u2", b[1], "answer", say="coming")
    assert town.said("u1", "answer") == [dict(id=b[2], name="Bharat", say="coming")]
    with pytest.raises(L.No, match="line"):
        town.ring("u2", b[1], "answer", say="coming")
    town.t += P.PAUSE
    town.ring("u1", a[1], "call", to=b[2], say="where")
    with pytest.raises(L.No):
        town.ring("u2", b[1], "answer", say="come to www.example.com")
    town.t += P.PAUSE + 1
    town.ring("u1", a[1], "call", to=b[2], say="where")
    town.ring("u2", b[1], "answer", say="here")
    assert town.said("u1", "answer")[-1] == dict(id=b[2], name="Bharat", say="here", x=90, z=190)
    town.t += P.PAUSE
    town.ring("u1", a[1], "call", to=b[2], say="bye")
    town.t += P.RINGS + 1
    with pytest.raises(L.No, match="line"):
        town.ring("u2", b[1], "answer", say="welcome")
    town.lives.on["u2"]["plays"] = False
    with pytest.raises(L.No, match="not in the city"):
        town.ring("u1", a[1], "call", to=b[2], say="come")


def test_money_by_phone(town):
    a, b = two(town)
    town.friends(a, b)
    all_ = town.worth("u1") + town.worth("u2")
    town.ring("u1", a[1], "pay", to=b[2], n=1200)
    assert town.bank.b["u1"]["sav"]["n"] == 1800 and town.bank.b["u2"]["sav"]["n"] == 1200
    assert town.worth("u1") + town.worth("u2") == all_ and town.phone.show("u2")["log"][0] == dict(d=1, k="paid", who="Asha", n=1200, t="")
    assert town.said("u2", "say")[-1] == "₹1,200 from Asha."
    for n in (0, -5, 1.5, 1e12, "5", None, float("nan"), True):
        with pytest.raises(L.No):
            town.ring("u1", a[1], "pay", to=b[2], n=n)
    with pytest.raises(L.No, match="not as much"):
        town.ring("u1", a[1], "pay", to=b[2], n=1801)
    c = ("u3", *town.join("u3", "Chitra"))  # without an account it lands in the pocket
    town.friends(a, c)
    had = town.lives.have(town.lives.on["u3"])
    town.ring("u1", a[1], "pay", to=c[2], n=100)
    assert town.lives.have(town.lives.on["u3"]) == had + 100
    with pytest.raises(L.No, match="savings account"):
        town.ring("u3", c[1], "pay", to=a[2], n=10)


def test_only_earned_money_and_not_without_end(town):
    a, b = ("u1", *town.opens("u1", "Asha")), ("u2", *town.opens("u2", "Bharat"))
    town.friends(a, b)
    town.go("u1", a[1], "in", n=3000)
    with pytest.raises(L.No, match="earned yourself"):
        town.ring("u1", a[1], "pay", to=b[2], n=10)
    town.earn("u1", a[1], 250000)
    town.go("u1", a[1], "in", n=250000)
    town.ring("u1", a[1], "pay", to=b[2], n=90000)
    with pytest.raises(L.No, match="10,000 is left"):
        town.ring("u1", a[1], "pay", to=b[2], n=10001)
    town.e.t += DAY
    town.ring("u1", a[1], "pay", to=b[2], n=100000)
    assert town.phone.show("u1")["left"] == 0


def test_whoever_is_away_gets_his_money_too_and_it_outlives_the_server(town):
    a, b = two(town)
    town.friends(a, b)
    town.lives.on.pop("u2")
    had = town.worth("u2")
    town.ring("u1", a[1], "pay", to=b[2], n=700)
    assert town.worth("u2") == had + 700
    v = L.Lives(town.lives.store)
    again = P.Phone(town.e, v, type(town.bank)(town.e, v, DAY), town.players)
    assert [c["id"] for c in again.show("u2")["contacts"]] == [a[2]] and again.bank.b["u2"]["sav"]["n"] == town.bank.b["u2"]["sav"]["n"] and again.show("u2")["log"][0]["n"] == 700


def test_a_login_that_is_gone_is_in_no_phone(town):
    a, b = two(town)
    town.friends(a, b)
    town.lives.forget("u2")
    town.phone.forget("u2", b[2])
    assert not town.phone.show("u1")["contacts"] and not town.lives.store.one("SELECT * FROM phones WHERE user='u2'")
    assert json.loads(town.lives.store.one("SELECT data FROM phones WHERE user='u1'")["data"])["c"] == []


def test_nobody_gets_rich_by_phone(town):
    """Four people do whatever comes to their mind, and never a rupee is made or lost."""
    dice = random.Random(4)
    who = [(u, *town.opens(u, n, 20000)) for u, n in (("u1", "Asha"), ("u2", "Bharat"), ("u3", "Chitra"), ("u4", "Dev"))]
    for a in who:
        for b in who:
            if a[0] < b[0]:
                town.friends(a, b)
    all_ = sum(town.worth(w[0]) for w in who)
    done = 0
    for _ in range(1500):
        a, b = dice.sample(who, 2)
        try:
            if dice.random() < .3:
                town.go(a[0], a[1], dice.choice(("in", "out")), n=dice.randint(1, 4000))
            else:
                town.ring(a[0], a[1], "pay", to=b[2], n=dice.randint(1, 3000))
                done += 1
        except L.No:
            pass
    assert sum(town.worth(w[0]) for w in who) == all_ and done > 100


def test_the_words_are_those_of_the_page():
    js = (ROOT / "web/src/play/phone.ts").read_text()
    for name, words in (("SAYS", P.SAYS), ("ANSWERS", P.ANSWERS)):
        block = re.search(rf"export const {name}: [^=]*= {{(.*?)}}", js).group(1)
        assert tuple(re.findall(r"(\w+): '", block)) == words
    fits = re.search(r"export const FITS: [^=]*= {(.*?)}\n", js).group(1)
    assert set(re.findall(r"(\w+): \[", fits)) == set(P.SAYS) and set(re.findall(r"'(\w+)'", fits)) == set(P.ANSWERS)


def test_over_the_wire(server):  # noqa: F811
    app, _ = server()
    c, d = person(app, "asha_k"), person(app, "ravi_k")
    for q, name in ((c, "Asha"), (d, "Ravi")):
        assert q.put("/api/play/self", json=body(name)).status_code == 200
    got, his = c.post("/api/play/start", json={}).json(), d.post("/api/play/start", json={}).json()
    assert got["phone"] == dict(contacts=[], log=[], left=P.DAY)
    say = lambda q, key, **more: q.post("/api/play/phone", json=dict(key=key, **more))
    assert say(c, got["key"], do="look").json()["phone"]["left"] == P.DAY
    for q in (dict(do="fly"), dict(do="call", to="x"), dict(do="pay", to=[1], n=5), dict(do="swap", to=his["id"]), {}):
        assert say(c, got["key"], **q).status_code == 400
    app.state.lives.near = lambda a, b: True
    assert say(c, got["key"], do="swap", to=his["id"]).status_code == 200
    assert [q["name"] for q in say(d, his["key"], do="yes").json()["phone"]["contacts"]] == ["Asha"]
    assert say(c, "x" * 16, do="look").status_code == 409  # another device
    assert d.delete("/api/me").status_code == 200
    assert say(c, got["key"], do="look").json()["phone"]["contacts"] == []
