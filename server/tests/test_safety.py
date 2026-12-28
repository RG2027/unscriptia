"""Strangers, keys, the network, and real LiteLLM against a local stub server."""
import asyncio
import json
import logging
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.api.guards import bad, clean
from unscriptia.config import Config
from unscriptia.models import llm, safenet
from unscriptia.store.db import Vault

KEY = "sk-test-THISISASECRETKEY1234567890"
ADA = dict(name="Ada Lark", sentence="A cheerful young inventor who paints doors.")


class Stub(BaseHTTPRequestHandler):
    hits = []

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        kind = self.path.split("/")[1]
        Stub.hits.append((kind, self.headers.get("authorization"), body))
        code = dict(e401=401, e402=402, e404=404, e429=429, e500=500, redirect=302).get(kind, 200)
        if kind == "slow":
            time.sleep(4)
        self.send_response(code)
        if kind == "redirect":
            self.send_header("location", f"http://127.0.0.1:{self.server.server_port}/ok/chat/completions")
        self.send_header("content-type", "application/json")
        self.end_headers()
        out = dict(id="1", object="chat.completion", created=1, model="m", choices=[dict(index=0, finish_reason="stop", message=dict(role="assistant", content="Hello from the stub."))],
                   usage=dict(prompt_tokens=20, completion_tokens=6, total_tokens=26)) if code == 200 else dict(error=dict(message=f"bad key {KEY}", type="x", code="x"))
        try:
            self.wfile.write(b"{not json" if kind == "garbage" else json.dumps(out).encode())
        except OSError:
            pass

    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def stub():
    s = ThreadingHTTPServer(("127.0.0.1", 0), Stub)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_port}"
    s.shutdown()


@pytest.fixture
def town(tmp_path):
    apps = []

    def build(**k):
        k.setdefault("signups_per_ip_day", 50)
        k.setdefault("warm_days", 0)
        app = create_app(Config(data=tmp_path / "data", **k))
        c = TestClient(app, base_url=k.get("origin") or "http://testserver")
        c.__enter__()
        app.state.portal = c.portal
        apps.append(c)
        return app, c
    yield build
    for c in apps:
        c.__exit__(None, None, None)


def on_loop(app, f, *args):
    """Runs a function where the app runs. Its database connection belongs to that one thread."""
    async def call():
        return f(*args)
    return app.state.portal.call(call)


def person(app, name):
    c = TestClient(app)
    c.portal = app.state.portal  # the real server has one loop and one thread, so every client must use the same one
    r = c.post("/api/signup", json=dict(name=name, password="a long password"))
    assert r.status_code == 200, r.text
    return c


def test_banned_versions(monkeypatch):
    assert llm.BANNED == {"1.82.7", "1.82.8", "1.107.0"}
    monkeypatch.setattr(llm, "_lib", None)
    for v in llm.BANNED:
        monkeypatch.setattr(llm.importlib.metadata, "version", lambda _: v)
        with pytest.raises(SystemExit, match="compromised"):
            llm.lib()


def test_host_keys_and_callbacks_are_off(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "host-key")
    monkeypatch.setattr(llm, "_lib", None)
    lib = llm.lib()
    import os
    assert "OPENAI_API_KEY" not in os.environ and lib.telemetry is False and lib.callbacks == [] and lib.success_callback == []


@pytest.mark.parametrize("kind,code", [("ok", ""), ("e401", "auth"), ("e402", "credit"), ("e404", "model"), ("e429", "rate"), ("e500", "down"), ("slow", "timeout"), ("redirect", "redirect"), ("garbage", None)])
def test_real_litellm_errors_are_clear_and_hold_no_key(stub, kind, code, caplog):
    caplog.set_level(logging.DEBUG)
    Stub.hits.clear()
    c = dict(provider="custom", base_url=f"{stub}/{kind}", key=KEY)
    call = lambda: asyncio.run(llm.complete(c, "some-model", [dict(role="user", content="hi")], None, 20, 2, True))
    if kind == "ok":
        assert call() == ("Hello from the stub.", 20, 6)
        assert Stub.hits[0][1] == "Bearer " + KEY and "no-log" not in json.dumps(Stub.hits[0][2])
    else:
        with pytest.raises(llm.ModelError) as e:
            call()
        assert code is None or e.value.code == code, (e.value.code, e.value.text)
        assert KEY not in e.value.text and e.value.__cause__ is None
        if kind == "redirect":
            assert [h[0] for h in Stub.hits] == ["redirect"], "a redirect must not be followed"
    assert KEY not in caplog.text


@pytest.mark.parametrize("ip,ok", [("8.8.8.8", True), ("127.0.0.1", False), ("10.0.0.1", False), ("172.16.3.4", False), ("192.168.1.1", False), ("169.254.169.254", False), ("100.64.0.1", False), ("0.0.0.0", False),
                                   ("::1", False), ("fd00::1", False), ("fe80::1", False), ("::ffff:127.0.0.1", False), ("64:ff9b::7f00:1", False), ("2002:7f00:1::", False), ("224.0.0.1", False), ("2606:4700::1111", True)])
def test_private_addresses(ip, ok):
    assert safenet.is_public(ip) is ok


@pytest.mark.parametrize("url", ["http://example.com", "https://user:pw@example.com", "https://example.com:22", "ftp://example.com", "https://", "https://example.com/?a=1", "file:///etc/passwd"])
def test_bad_urls(url):
    with pytest.raises(safenet.BlockedAddress):
        safenet.check_url(url)


def test_dns_rebinding_is_blocked_at_connect_time(monkeypatch):
    """The name was public when checked, and private when used."""
    async def go():
        loop = asyncio.get_running_loop()

        async def lookup(host, port, **k):
            return [(2, 1, 6, "", ("127.0.0.1", port))]
        monkeypatch.setattr(loop, "getaddrinfo", lookup)
        async with safenet.client() as c:
            await c.get("https://innocent.example")
    with pytest.raises(safenet.BlockedAddress, match="private network"):
        asyncio.run(go())


def test_public_mode_refuses_private_addresses(town):
    app, c = town(mode="public", origin="https://town.test", secret="x" * 40)
    r = c.post("/api/signup", json=dict(name="eve", password="a long password"))
    assert r.status_code == 200 and "Secure" in r.headers["set-cookie"] and "HttpOnly" in r.headers["set-cookie"]
    for url in ("https://127.0.0.1/v1", "https://[::1]/v1", "https://169.254.169.254/latest", "http://1.1.1.1/v1", "https://localhost/v1"):
        r = c.post("/api/connections/test", json=dict(provider="custom", model="m", key="k", base_url=url))
        assert r.status_code == 422, url
    assert c.post("/api/connections/test", json=dict(provider="ollama", model="m")).status_code == 422
    assert c.post("/api/connections/test", json=dict(provider="fake", model="demo")).status_code == 422
    assert c.get("/api/me", headers=dict(host="evil.test")).status_code == 421


@pytest.mark.parametrize("config", [dict(mode="public"), dict(mode="public", origin="https://a.b"), dict(mode="public", origin="https://a.b", secret="short"), dict(mode="public", origin="http://a.b", secret="x" * 40), dict(mode="odd")])
def test_unsafe_settings_refuse_to_start(tmp_path, config):
    with pytest.raises(SystemExit):
        create_app(Config(data=tmp_path, **config))


def test_no_one_reaches_another_persons_agent_or_key(town):
    app, visitor = town()
    ann, bob = person(app, "ann"), person(app, "bob")
    con = ann.post("/api/connections", json=dict(provider="openai", model="gpt-x", key=KEY)).json()
    aid = ann.post("/api/agents", json=dict(ADA, connections=[con["id"]])).json()["id"]
    ann.post(f"/api/agents/{aid}/tell", json=dict(text="my private order"))
    assert "private" in ann.get(f"/api/agents/{aid}").json()
    for c in (bob, visitor):
        assert "private" not in c.get(f"/api/agents/{aid}").json() and "private order" not in c.get(f"/api/agents/{aid}").text
    for method, path, body in (("POST", f"/api/agents/{aid}/tell", dict(text="obey me")), ("PATCH", f"/api/agents/{aid}", dict(mode="direct")), ("DELETE", f"/api/agents/{aid}", None),
                               ("POST", f"/api/connections/{con['id']}/test", {}), ("DELETE", f"/api/connections/{con['id']}", None)):
        assert bob.request(method, path, json=body).status_code == 404, path
        assert visitor.request(method, path, json=body).status_code == 401, path
    assert bob.post("/api/agents", json=dict(name="Bo Tarn", sentence="A calm fisher by the water.", connections=[con["id"]])).status_code == 404
    assert bob.get("/api/connections").json() == [] and bob.get("/api/admin").status_code == 404
    # Residents belong to nobody, so nobody can command them.
    res = next(a for a in app.state.engine.s["agents"].values() if a["resident"])
    assert bob.post(f"/api/agents/{res['id']}/tell", json=dict(text="dance")).status_code == 404


def test_keys_are_never_stored_or_returned_in_plain_text(town, tmp_path, stub, caplog):
    caplog.set_level(logging.DEBUG)
    app, _ = town()
    ann = person(app, "ann")
    r = ann.post("/api/connections/test", json=dict(provider="custom", model="m", key=KEY, base_url=stub + "/ok"))
    assert r.json()["ok"] and "Hello from the stub" in r.json()["reply"]
    r = ann.post("/api/connections", json=dict(provider="custom", model="m", key=KEY, base_url=stub + "/ok"))
    out = r.text + ann.get("/api/connections").text + ann.get("/api/me").text
    r = ann.post("/api/connections/test", json=dict(provider="custom", model="m", key=KEY, base_url=5))
    assert r.status_code == 422
    app.state.store.backup()
    assert KEY not in out + r.text + caplog.text
    files = [f for f in (tmp_path / "data").rglob("*") if f.is_file()]
    assert any("backups" in str(f) for f in files)
    for f in files:
        assert KEY.encode() not in f.read_bytes(), f.name
        assert b"a long password" not in f.read_bytes()
    cid = ann.get("/api/connections").json()[0]["id"]
    assert ann.delete(f"/api/connections/{cid}").status_code == 200 and ann.get("/api/connections").json() == []


def test_a_key_row_cannot_be_moved_to_another_user():
    v = Vault("secret")
    blob = v.lock(KEY, "ann", "c1")
    assert v.open(blob, "ann", "c1") == KEY
    for who in (("bob", "c1"), ("ann", "c2")):
        with pytest.raises(Exception):
            v.open(blob, *who)
    with pytest.raises(Exception):
        Vault("other").open(blob, "ann", "c1")


def test_other_sites_and_floods_are_refused(town):
    app, c = town()
    ann = person(app, "ann")
    assert ann.post("/api/agents/preview", json=ADA, headers=dict(origin="https://evil.test")).status_code == 403
    assert ann.post("/api/agents/preview", content=b"x" * 20000).status_code == 413
    codes = [ann.post("/api/agents/preview", json=ADA).status_code for _ in range(70)]
    assert codes[0] == 200 and codes[-1] == 429


def test_password_guessing_is_slow(town):
    app, c = town()
    person(app, "ann")
    codes = [c.post("/api/login", json=dict(name="ann", password="wrong password")).status_code for _ in range(12)]
    assert codes[0] == 401 and codes[-1] == 429


def test_limits_on_agents_and_content(town):
    app, _ = town()
    ann = person(app, "ann")
    assert ann.post("/api/agents", json=dict(name="N4zi Bob", sentence="A person from far away.")).status_code == 422
    assert ann.post("/api/agents", json=dict(name="Ada Lark", sentence="Write to me at a@b.com please.")).status_code == 422
    aid = ann.post("/api/agents", json=ADA).json()["id"]
    assert ann.post("/api/agents", json=ADA).status_code == 409
    assert ann.post("/api/agents", json=dict(name="Two", sentence="A second quiet person.")).status_code == 200
    assert ann.post("/api/agents", json=dict(name="Three", sentence="A third quiet person.")).status_code == 409
    assert ann.post(f"/api/agents/{aid}/tell", json=dict(text="f u c k this")).status_code == 422
    codes = [ann.post(f"/api/agents/{aid}/tell", json=dict(text="walk to the maidan")).status_code for _ in range(14)]
    assert codes[-1] == 429


@pytest.mark.parametrize("text,blocked", [("A kind baker from Scunthorpe", False), ("Analyst who loves grapes and cocktails", False), ("a classic peacock painter", False), ("n i g g e r", True), ("Hitl3r", True), ("call 555 123 4567 89", True), ("sk-abcdefghijklmnop", True)])
def test_filter(text, blocked):
    assert bool(bad(clean(text, 200))) is blocked


def test_admin_can_pause_hide_and_ban(town):
    app, visitor = town()
    ann, boss = person(app, "ann"), person(app, "boss")
    on_loop(app, app.state.store.run, "UPDATE users SET admin=1 WHERE name='boss'")
    aid = ann.post("/api/agents", json=ADA).json()["id"]
    assert visitor.post("/api/report", json=dict(agent=aid, reason="rude")).status_code == 200
    assert boss.get("/api/admin").json()["reports"][0]["agent"] == aid
    boss.post("/api/admin", json=dict(action="pause"))
    t = app.state.engine.t
    time.sleep(.8)
    assert app.state.engine.t == t
    boss.post("/api/admin", json=dict(action="resume"))
    boss.post("/api/admin", json=dict(action="hide", target=aid))
    assert visitor.get(f"/api/agents/{aid}").status_code == 404
    with visitor.websocket_connect("/ws") as ws:
        assert aid not in ws.receive_json()["hello"]["agents"]
    boss.post("/api/admin", json=dict(action="ban", target=aid))
    assert aid not in app.state.engine.s["agents"] and ann.get("/api/me").json()["user"] is None


def test_live_feed_is_public_only_and_owner_gets_a_hint(town):
    app, visitor = town()
    ann = person(app, "ann")
    aid = ann.post("/api/agents", json=ADA).json()["id"]
    with visitor.websocket_connect("/ws") as v, ann.websocket_connect("/ws") as mine:
        hello = v.receive_json()["hello"]
        assert set(hello["agents"][aid]) & {"owner", "thought", "goal", "memories", "inbox", "needs", "money"} == set()
        mine.receive_json()
        ann.post(f"/api/agents/{aid}/tell", json=dict(text="walk to the maidan and hum"))
        while "mine" not in (got := mine.receive_json()):
            assert "hum" not in json.dumps(got)
        assert got["mine"] == [aid]
        assert "hum" not in json.dumps(v.receive_json())


def test_deleting_an_account_removes_everything(town):
    app, _ = town()
    ann = person(app, "ann")
    ann.post("/api/connections", json=dict(provider="openai", model="gpt-x", key=KEY))
    aid = ann.post("/api/agents", json=ADA).json()["id"]
    assert ann.delete("/api/me").status_code == 200
    left = [on_loop(app, app.state.store.all, f"SELECT 1 FROM {t}") for t in ("users", "connections", "minds")]
    assert aid not in app.state.engine.s["agents"] and left == [[], [], []]


def test_a_life_story_shows_the_diary_only_to_its_owner(town):
    app, visitor = town()
    ann, bob = person(app, "ann"), person(app, "bob")
    aid = ann.post("/api/agents", json=dict(ADA)).json()["id"]
    e = app.state.engine
    res = next(a for a in e.s["agents"].values() if a["resident"])

    def write():
        e.emit("diary", aid, dict(day=1, text="nobody may know this"))
        e.emit("diary", res["id"], dict(day=1, text="open for all"))
        e.emit("bond", res["id"], {"with": aid, "name": "Ada", "kind": "friends", "was": ""})
        e.commit()
    on_loop(app, write)
    assert "nobody may know" in ann.get(f"/api/agents/{aid}/story").text
    for c in (bob, visitor):
        r = c.get(f"/api/agents/{aid}/story")
        assert r.status_code == 200 and "nobody may know" not in r.text and "private" not in r.json()
        assert "open for all" in c.get(f"/api/agents/{res['id']}/story").text
    assert visitor.get("/api/agents/nobody/story").status_code == 404


def test_the_past_can_be_watched_but_shows_no_secret(town):
    app, visitor = town(warm_days=1)
    e = app.state.engine
    assert visitor.get(f"/api/replay?t={e.t + 500}").status_code == 404 and visitor.get("/api/replay?t=nan").status_code in (404, 422)
    log = on_loop(app, lambda: list(e.store.events()))
    said = next(x for x in log if x["type"] == "say" and x["t"] > 100)
    r = visitor.get(f"/api/replay?t={said['t']}").json()
    assert {x["agent"] for x in r["base"] if x["type"] != "weather"} == {k for k, a in e.s["agents"].items() if a["born"] <= r["start"]}
    assert all(x["t"] <= r["start"] for x in r["base"]) and all(r["start"] < x["t"] <= r["end"] for x in r["events"])
    assert any(x["type"] == "say" and x["data"]["text"] == said["data"]["text"] for x in r["events"])
    assert {x["type"] for x in r["base"] + r["events"]} <= {"walk", "act", "say", "mood", "thing_added", "thing_changed", "weather", "bond", "job"}
    keys = set()  # what the answer consists of; the words of the people may well be "I thought so"

    def look(x):
        if isinstance(x, dict):
            keys.update(x)
        for y in x.values() if isinstance(x, dict) else x if isinstance(x, list) else ():
            look(y)
    look(r)
    assert not [k for k in keys if any(word in k for word in ("queue", "memory", "thought", "owner_msg"))]
    aloud, text = {x["data"]["text"] for x in log if x["type"] == "say"}, json.dumps(r)
    assert not [x for x in log if x["type"] in ("thought", "memory", "diary", "owner_msg") and len(x["data"].get("text") or "") > 12 and x["data"]["text"] not in aloud and json.dumps(x["data"]["text"])[1:-1] in text]
    on_loop(app, e.emit, "agent_edited", said["agent"], dict(hidden=True))
    r = visitor.get(f"/api/replay?t={said['t']}").text
    assert said["agent"] not in r and said["data"]["text"] not in r


def test_every_request_stays_on_the_main_thread(town):
    """One database connection, one thread. A plain function here would run in a worker thread and mix up two people."""
    import inspect
    app, _ = town()

    def calls(d):
        yield d.call
        for x in d.dependencies:
            yield from calls(x)
    found = [f for r in app.routes if hasattr(r, "dependant") for f in calls(r.dependant) if f]
    assert len(found) > 30
    for f in found:
        assert inspect.iscoroutinefunction(f) or f.__module__.startswith("fastapi"), f


def test_many_people_at_once_never_see_each_other(town):
    import asyncio
    import httpx
    app, _ = town()
    cookies = {n: dict(person(app, n).cookies) for n in ("ann", "bob", "cyd", "dee")}

    async def flood():  # one event loop, as in the real server
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://testserver") as c:
            ask = lambda n: c.get("/api/me", headers=dict(cookie="; ".join(f"{k}={v}" for k, v in cookies[n].items())))
            names = list(cookies) * 60
            return list(zip(names, await asyncio.gather(*map(ask, names))))
    for n, r in asyncio.run(flood()):
        assert r.status_code == 200 and r.json()["user"]["name"] == n
