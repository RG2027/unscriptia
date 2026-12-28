"""The log of an agent: every coin with its other end, the work, the goods and the thought behind it, and the table for Excel."""
import csv
import io
import json
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import Config
from unscriptia.models import llm
from unscriptia.world import layout

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def site(tmp_path):
    with TestClient(create_app(Config(data=tmp_path / "d", warm_days=0, signups_per_ip_day=50, agents_per_user=4))) as c:
        yield c


def on(c, f):
    async def go():
        return f()
    return c.portal.call(go)


def arrive(c, *names):
    """Somebody with their own agents in the city."""
    assert c.post("/api/signup", json=dict(name="ann", password="a long password")).status_code == 200
    cid = c.post("/api/connections", json=dict(provider="fake", model="demo")).json()["id"]
    return [c.post("/api/agents", json=dict(name=n, sentence="A tailor who hums.", connections=[cid])).json()["id"] for n in names]


def whole(c, aid, **q):
    out, before = [], None
    while True:
        x = c.get(f"/api/agents/{aid}/log", params=dict(q, **({"before": before} if before else {}))).json()
        out += x["log"]
        before = x["more"]
        if not before:
            return out


def words(*logs):
    node = shutil.which("node")
    if not node or not (ROOT / "web" / "node_modules" / "rolldown").exists():
        pytest.skip("node or the packages of the page are not installed")
    r = subprocess.run([node, str(ROOT / "server/tests/logwords.mjs")], input=json.dumps(logs), capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-1500:]
    return json.loads(r.stdout)


def test_every_coin_is_in_the_log_with_its_other_end(site):
    c, e = site, site.app.state.engine
    arrive(c)
    uid = e.store.one("SELECT id FROM users")["id"]
    before = {k: x["money"] for k, x in e.s["agents"].items()}
    since = e.s["seq"]
    def month():
        for _ in range(6000):
            e.tick(1.0)
        e.tick = lambda dt: None  # from here on the city stands still, or it would earn more coins while we count them

    on(c, month)
    assert e.s["seq"] == e.store.one("SELECT MAX(seq) n FROM events")["n"]
    n, whys, wages = 0, set(), 0
    for aid, a in list(e.s["agents"].items())[:24]:
        a["owner"] = uid  # as if they were ours
        paid = [x for x in whole(c, aid, only="money", size=50) if x["type"] == "money" and x["seq"] > since]
        assert paid == [x for x in whole(c, aid, size=400) if x["type"] == "money" and x["seq"] > since], "the same coins, whichever list one looks at"
        assert before[aid] + sum(-x["data"]["amount"] if x["data"]["out"] else x["data"]["amount"] for x in paid) == a["money"], "nothing came or went without a line"
        for x in (x["data"] for x in paid):
            assert x["who"] and x["who"] != "someone" and x["why"], x
            assert x["why"] != "wages" or x["work"], x
            whys.add(x["why"].split()[0])
            wages += x["why"] == "wages"
        n += len(paid)
        a["owner"] = None
    assert n > 50 and wages > 15 and len(whys) > 4, (n, wages, whys)


def test_a_payment_says_who_for_what_and_what_was_thought(site):
    c, e = site, site.app.state.engine
    aid, bid = arrive(c, "Asha Rane", "Balu More")
    a, b = e.s["agents"][aid], e.s["agents"][bid]

    def play():
        a["money"] = b["money"] = 50
        a["queue"], b["queue"] = [], []
        e.emit("mind", aid, dict(thought="The rent is due. I will sew all morning.", goal="keep my room", next="work"))
        e.emit("act", aid, dict(kind="work", x=a["act"]["x"], z=a["act"]["z"], face=0, pose="stand", anim="write", until=e.t + 9, label="sewing a shirt", place="market", queue=[]))
        e.emit("money", aid, {"from": "market", "to": aid, "amount": 7, "why": "wages"})
        e.emit("money", aid, {"from": aid, "to": "dadarc_station", "amount": 2, "why": "a train ticket to Thane"})
        e.emit("ticket", aid, {"to": "thane", "from": "dadarc", "name": "Thane", "fare": 2})
        e.emit("money", bid, {"from": bid, "to": aid, "amount": 5, "why": "a gift"})  # Balu acts, and Asha has five coins more
        e.emit("debt", aid, dict(amount=3, why="a ticket on credit"))
        e.emit("ticket", aid, {"to": "thane", "from": "dadarc", "name": "Thane", "fare": 0})
        e.commit()
    on(c, play)
    log = c.get(f"/api/agents/{aid}/log?only=money").json()
    owe, gift, ticket, wage = log["log"][:4]
    assert wage["data"] == dict(amount=7, why="wages", out=False, who=layout.PLACES["market"]["name"], work="sewing a shirt", at=layout.PLACES["market"]["name"], did="sewing a shirt", thought="The rent is due. I will sew all morning.", goal="keep my room", then=wage["data"]["then"])
    assert ticket["data"]["out"] and "Dadar" in ticket["data"]["who"] and gift["data"]["who"] == "Balu More" and not gift["data"]["out"] and owe["data"]["to"] == "Thane"
    said, = words([log["log"], a["money"]])
    heads = [x["head"] for x in said["lines"] if x]
    assert heads[0] == "Owes 3 coins more: a ticket on credit to Thane" and heads[1] == "Got 5 coins from Balu More: a gift"
    assert heads[2] == f"Paid 2 coins to {ticket['data']['who']}: a train ticket to Thane" and heads[3] == f"Got 7 coins from {wage['data']['who']}: wages for sewing a shirt at {wage['data']['who']}"
    assert [x["left"] for x in said["lines"][1:4]] == [60, 55, 57]
    every, = words([c.get(f"/api/agents/{aid}/log").json()["log"], a["money"]])
    assert sum("ticket to Thane" in x["head"] for x in every["lines"] if x) == 1, "one ticket, one line"
    # the other one's log has the gift too, and never the thought of somebody else
    theirs = c.get(f"/api/agents/{bid}/log?only=money").json()["log"]
    assert theirs[0]["data"]["out"] and theirs[0]["data"]["who"] == "Asha Rane" and "sew all morning" not in json.dumps(theirs)


def test_an_old_thought_is_not_put_behind_a_new_payment(site):
    c, e = site, site.app.state.engine
    aid, = arrive(c, "Asha Rane")

    def play():
        e.emit("mind", aid, dict(thought="Long ago.", goal="", next=""))
        e.t += 200 * e.minute
        e.emit("money", aid, {"from": aid, "to": "hall", "amount": 1, "why": "city tax"})
        e.commit()
    on(c, play)
    x = c.get(f"/api/agents/{aid}/log?only=money").json()["log"][0]["data"]
    assert x["who"] == "the city" and "thought" not in x


def test_only_what_is_new_is_asked_for(site):
    c, e = site, site.app.state.engine
    aid, = arrive(c, "Asha Rane")
    on(c, lambda: [e.tick(1.0) for _ in range(60)] and None)
    log = c.get(f"/api/agents/{aid}/log").json()["log"]
    assert [x for x in c.get(f"/api/agents/{aid}/log?after={log[0]['seq']}").json()["log"] if x["seq"] <= log[0]["seq"]] == []  # what happened in between is new
    assert c.get(f"/api/agents/{aid}/log?after={log[0]['seq'] + 10**6}").json()["log"] == []
    assert [x["seq"] for x in c.get(f"/api/agents/{aid}/log?after={log[2]['seq']}").json()["log"] if x["seq"] <= log[0]["seq"]] == [x["seq"] for x in log[:2]]  # the town goes on meanwhile
    assert len(c.get(f"/api/agents/{aid}/log?size=100000").json()["log"]) <= 400
    c.post("/api/logout")
    assert c.get(f"/api/agents/{aid}/log?only=money&size=400").status_code == 401


def test_the_table_keeps_hindi_and_never_runs_what_people_wrote():
    row = lambda seq, type_, **d: dict(seq=seq, t=seq * 60, ts=1798422433 + seq, type=type_, data=d)
    evil = ['=HYPERLINK("http://x.test","win")', "+1+1", "-2+3", "@SUM(A1)", "\t=1+1", " =1+1", "＝1+1"]
    log = [row(9, "money", amount=4, out=True, who="=cmd|x", why="bought tea", at="राम का ठेला", thought="मला चहा हवा आहे, \"आत्ता\"", goal="-5 kilos", then=480, did="walking"),
           row(8, "money", amount=9, out=False, who="Asha", why="a gift", did=""), *(row(7 - i, "diary", text=x, plan="") for i, x in enumerate(evil))]
    got, = words([log, 21])
    raw = got["file"]
    assert raw.startswith("\ufeff") and raw.count("\r\n") == 1 + len(log)
    rows = list(csv.reader(io.StringIO(raw[1:], newline="")))
    head, body = rows[0], [dict(zip(rows[0], x)) for x in rows[1:]]
    assert len(set(map(len, rows))) == 1 and [x["What happened"] for x in body[:7]] == ["'" + x for x in reversed(evil)]
    assert not any(x and x[0] in "=+-@" for r in rows for x in r), "nothing in the table is a formula"
    gift, tea = body[-2:]
    assert (gift["Coins in"], gift["Coins out"], gift["Coins after"], gift["From or to"]) == ("9", "", "25", "Asha")
    assert (tea["Coins in"], tea["Coins out"], tea["Coins after"], tea["From or to"], tea["What for"]) == ("", "4", "21", "'=cmd|x", "bought tea at राम का ठेला")
    assert tea["Thought at that time"] == "मला चहा हवा आहे, \"आत्ता\"" and tea["Wanted at that time"] == "'-5 kilos" and "Was doing" in head


def test_each_provider_offers_models_and_any_other_can_be_typed(site):
    c = site
    seen = {p["id"]: p for p in c.get("/api/providers").json()}
    for k in ("openai", "anthropic", "gemini", "openrouter", "groq", "mistral", "deepseek", "bedrock"):
        ids = [m["id"] for m in seen[k]["models"]]
        assert len(ids) >= 2 and len(set(ids)) == len(ids) and seen[k]["example"] == ids[0] and all(llm.MODEL_NAME.match(m) for m in ids) and all(m["note"] for m in seen[k]["models"]), k
    assert seen["azure"]["models"] == seen["custom"]["models"] == [], "there the names are one's own"
    assert set(llm.MODELS) <= set(llm.PROVIDERS)
    for (p, m), (i, o) in llm.PRICES.items():
        assert m in [x for x, _ in llm.MODELS[p]] and llm.price(dict(provider=p), m) == pytest.approx((i / 1e6, o / 1e6))
    arrive(c)
    mine = c.post("/api/connections", json=dict(provider="fake", model="a-model-of-my-own:v2")).json()
    assert mine["model"] == "a-model-of-my-own:v2"
