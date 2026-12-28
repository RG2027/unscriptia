"""The AI of the house: off without a key and a limit, never dearer than the limit, and the rules decide when it is silent."""
import asyncio
import json
import types

import pytest
from test_heart import at_hour
from test_shades import ready

from unscriptia.config import Config
from unscriptia.models import council
from unscriptia.world import weigh

KEY = "sk-or-v1-notarealkey"


def answer(choose, why="It is the right thing.", cost=0.0):
    return 200, dict(choices=[dict(message=dict(content=json.dumps(dict(choose=choose, why=why))))], usage=dict(total_tokens=300, cost=cost))


def house(e, post=None, **more):
    calls = []

    async def fake(body):
        calls.append(body)
        return post(body) if post else answer(next(iter(json.loads(body["messages"][1]["content"].split("OPTIONS\n")[1].split("\nFACTS")[0]))))
    settings = types.SimpleNamespace(**dict(decide_key=KEY, decide_usd=.1, decide_free=["a/one:free", "b/two:free"], decide_paid="c/cheap", decide_price=(.1, .5), decide_calls=300) | more)
    c = council.Council(e.store, settings, fake)
    return c, calls


def ask(c):
    return asyncio.run(c.ask("Yes or no?", dict(yes="yes", no="no"), dict(name="Asha")))


@pytest.mark.parametrize("more", [dict(decide_key=""), dict(decide_usd=None), dict(decide_free=[], decide_paid=""), dict(decide_free=[], decide_usd=0.0)])
def test_nothing_is_asked_without_a_key_and_a_limit(make, more):
    c, calls = house(make(), **more)
    assert not c.on and ask(c) is None and not calls


def test_the_settings_are_off_by_themselves(monkeypatch):
    for k in ("KEY", "USD", "FREE", "PAID", "PRICE", "CALLS"):
        monkeypatch.delenv("UNSCRIPTIA_DECIDE_" + k, raising=False)
    c = Config()
    assert c.decide_key == "" and c.decide_usd is None and c.decide_free and c.decide_paid and KEY not in repr(Config(decide_key=KEY))
    for bad in ("", "none", "-1", "nan", "inf", "5000"):
        monkeypatch.setenv("UNSCRIPTIA_DECIDE_USD", bad)
        assert Config().decide_usd is None, bad
    monkeypatch.setenv("UNSCRIPTIA_DECIDE_USD", "$0.10")
    assert Config().decide_usd == .1


def test_free_ones_first_then_the_cheap_one(make):
    c, calls = house(make(), lambda b: (429, {}) if b["model"].endswith(":free") else answer("no", cost=.0002))
    got = ask(c)
    assert got["choose"] == "no" and got["model"] == "c/cheap" and [b["model"] for b in calls] == ["a/one:free", "b/two:free", "c/cheap"]
    assert calls[0]["provider"]["max_price"] == dict(prompt=0, completion=0) and calls[2]["provider"]["max_price"] == dict(prompt=.1, completion=.5)
    assert c.status()["usd"] == .0002 and c.status()["calls"] == 3
    ask(c)
    assert [b["model"] for b in calls[3:]] == ["c/cheap"], "who said no is left alone for an hour"


def test_the_limit_of_the_day_holds_even_if_nobody_says_what_it_cost(make):
    c, calls = house(make(), lambda b: ("ReadTimeout", {}), decide_free=[], decide_usd=.002)
    for _ in range(30):
        c.rest, c.times = {}, []
        assert ask(c) is None
    assert 1 <= len(calls) <= 4 and c.status()["usd"] <= .002
    c, calls = house(make(), decide_free=[], decide_usd=0.0)
    assert ask(c) is None and not calls


def test_free_only_with_a_limit_of_zero(make):
    c, calls = house(make(), decide_usd=0.0)
    assert ask(c)["model"] == "a/one:free" and len(calls) == 1 and c.status()["usd"] == 0


@pytest.mark.parametrize("text", ["", "yes", '{"choose": "maybe"}', "[1]", '{"choose": ["yes"]}', "{broken"])
def test_nonsense_is_no_answer(text):
    assert council.read(text, dict(yes="", no="")) is None


def test_a_reason_with_a_link_or_worse_is_not_shown():
    for why in ("see http://x.example", "I will kill him", "call 9876543210", "<b>x</b>"):
        assert council.read(json.dumps(dict(choose="yes", why=why)), dict(yes="")) == ("yes", "")
    assert council.read('Sure: {"choose": "yes", "why": "He has the skill for it."}', dict(yes="")) == ("yes", "He has the skill for it.")


def test_the_key_goes_nowhere(make, caplog):
    e, (a, *_) = ready(make)
    c, calls = house(e, lambda b: (401, {}))
    ask(c)
    e.council = c
    assert KEY not in json.dumps(calls) + json.dumps(c.status()) + caplog.text + json.dumps(e.s, default=str)
    assert "Authorization" not in json.dumps(calls)


def test_nobody_asks_about_an_agent_that_belongs_to_somebody(make):
    e, (a, b, *_) = ready(make)
    e.council, calls = house(e)

    async def go():
        a["owner"] = "somebody"
        assert not e.think_over("save", a, "?", dict(x="x"), {}, print)
        a["owner"] = None
        b["owner"] = "somebody"
        assert not e.think_over("save", a, "?", dict(x="x"), {}, print, others=(b,))
        b["owner"], a["ai"] = None, True
        assert not e.think_over("save", a, "?", dict(x="x"), {}, print)
    asyncio.run(go())
    assert not calls


def test_the_judge_thinks_and_says_why(make):
    e, (a, *_) = ready(make)
    e.council, calls = house(e, lambda b: answer("no", "The papers do not say what they should."))
    e.r.random = lambda: .5
    c = e.file_case(a, "wages", "the boss", .95, 21, shop="hall") or None
    from unscriptia.world import courts
    c = next(iter(courts.docket(e.s)))
    e.emit("case", None, dict(case=dict(c, put_off=courts.LATE, at=e.t - 1)))
    c = courts.docket(e.s)[0] if isinstance(courts.docket(e.s), list) else next(iter(courts.docket(e.s)))

    async def go():
        e.hearings()
        await e.settle()
        e.t = c["at"] + courts.SITTING * e.minute + 1
        e.there = lambda *_: True
        e.hearings()
        await e.settle()
    asyncio.run(go())
    over = e.s["cases"][c["id"]]["over"]
    assert over and not over["won"] and any("The papers do not say what they should" in n["text"] for n in e.s["news"])
    assert any(r["type"] == "weighed" for r in e.batch) or e.store.one("SELECT count(*) AS n FROM events WHERE type='weighed'")["n"]


def test_a_silent_house_changes_nothing(make):
    e, (a, b, *_) = ready(make)
    e.council, calls = house(e, lambda b: ("ConnectError", {}))

    async def go():
        a["ill"] = dict(what="fever", since=e.t, until=e.t + 9999, seen=False)
        e.ask_doctor(a)
        await e.settle()
        assert e.thought(("doctor", a["id"])) == (None, "")
        a["ill"], a["project"] = None, None
        e.r.random = lambda: .1
        e.dream_up(a)
        await e.settle()
        assert a["project"], "the rules decide then"
    asyncio.run(go())


def test_every_kind_has_words():
    text = open(weigh.__file__, encoding="utf-8").read()
    assert len(weigh.KINDS) == 12 and set(weigh.CURE) == set(weigh.SIGNS) and all(v in ("rest", "medicine", "exercise") for v in weigh.CURE.values())
    assert "suicid" not in text.lower()


def test_a_big_question_makes_the_other_one_wait(make):
    e, (a, b, *_) = ready(make)
    e.council, calls = house(e, lambda x: answer("yes", "I have known it for weeks."))
    at_hour(e, 18)

    async def go():
        assert e.ask_marry(a, b, dict(id="o1", **{"from": b["id"]}))
        await e.settle()
        assert not e.ask_marry(a, b, dict(id="o1", **{"from": b["id"]})) and e.thought(("marry", "o1")) == ("yes", "I have known it for weeks.")
    asyncio.run(go())
