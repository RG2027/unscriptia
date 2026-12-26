"""HTTP and WebSocket. Watching is open to everyone; everything else needs an account."""
import asyncio
import json
import logging
import os
import re
import secrets
import time
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from starlette.staticfiles import StaticFiles
from starlette.websockets import WebSocketDisconnect

from ..config import ROOT, VERSION, Config
from ..models import llm, safenet
from ..models.gateway import Gateway, today
from ..store.db import Store, check_password, hash_password
from ..world import characters, layout, social, state
from ..world.engine import Engine
from .guards import RateLimit, bad, clean

REPLAY = ("walk", "act", "say", "mood", "thing_added", "thing_changed", "weather", "bond", "job")

log = logging.getLogger("unscriptia")
SMALL, BIG, REF = (240, 1500, 120), (12, 4000, 500), (6, 2500, 400)  # calls per real day, tokens in, tokens out


def secret_for(c):
    if c.secret:
        if len(c.secret) < 32:
            raise SystemExit("UNSCRIPTIA_SECRET must have at least 32 characters.")
        return c.secret
    if not c.local:
        raise SystemExit("Public mode needs UNSCRIPTIA_SECRET (32 or more random characters).")
    c.data.mkdir(parents=True, exist_ok=True)
    f = c.data / "secret.key"
    if not f.exists():
        f.write_text(secrets.token_urlsafe(48))
        os.chmod(f, 0o600)
    return f.read_text().strip()


class Hub:
    """Sends each saved batch to every viewer. Private events go only to the agent's owner."""

    def __init__(self, engine):
        self.engine, self.viewers = engine, {}  # queue: (user id, ip)
        self.sent = 0
        engine.listeners.append(self.publish)

    def count(self, ip=None):
        return sum(1 for _, i in self.viewers.values() if ip is None or i == ip)

    def publish(self, batch):
        agents, public, private = self.engine.s["agents"], [], {}
        for ev in batch:
            a = agents.get(ev.get("agent"))
            if ev["type"] == "agent_edited" and "hidden" in ev["data"] and a:
                public.append(dict(seq=ev["seq"], t=ev["t"], agent=a["id"], type="agent_removed" if a["hidden"] else "agent_added",
                                   data={} if a["hidden"] else dict(agent=state.public_agent(a))))
                continue
            if a and a.get("hidden"):
                continue
            p = state.public_event(ev)
            if p:
                public.append(p)
            elif a and a["owner"]:
                private.setdefault(a["owner"], set()).add(a["id"])
        text = json.dumps(dict(e=public), separators=(",", ":"), ensure_ascii=False) if public else None
        for q, (user, _) in list(self.viewers.items()):
            if text:
                self.put(q, text)
            if user in private:  # only a hint: the owner's panel asks again through the guarded route
                self.put(q, json.dumps(dict(mine=sorted(private[user]))))

    def put(self, q, text):
        try:
            q.put_nowait(text)
        except asyncio.QueueFull:
            self.drop(q)  # too slow: the browser reconnects and gets a fresh state

    def drop(self, q):
        if self.viewers.pop(q, None) is not None:
            while not q.empty():
                q.get_nowait()
            q.put_nowait(None)

    def drop_user(self, user):
        for q in [q for q, (u, _) in self.viewers.items() if u == user]:
            self.drop(q)


class Account(BaseModel):
    name: str = Field(min_length=3, max_length=24, pattern=r"^[A-Za-z0-9_]+$")
    password: str = Field(min_length=10, max_length=128)


class Draft(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    sentence: str = Field(min_length=8, max_length=240)
    salt: int = Field(0, ge=0, le=999)


class NewAgent(Draft):
    dream: str = Field("", max_length=140)
    backstory: str = Field("", max_length=300)
    connections: list[str] = Field([], max_length=4)


class EditAgent(BaseModel):
    mode: str | None = Field(None, pattern="^(free|guided|direct)$")
    connections: list[str] | None = Field(None, max_length=4)
    ai_on: bool | None = None
    max_calls: int | None = Field(None, ge=0, le=5000)
    max_usd: float | None = Field(None, ge=0, le=50)


class Tell(BaseModel):
    text: str = Field(min_length=1, max_length=280)


class Connection(BaseModel):
    provider: str = Field(max_length=20)
    model: str = Field(min_length=1, max_length=120)
    small_model: str = Field("", max_length=120)
    label: str = Field("", max_length=40)
    key: str = Field("", max_length=600, repr=False)
    base_url: str = Field("", max_length=300)
    region: str = Field("", max_length=30)
    price_in: float | None = Field(None, ge=0, le=1000)
    price_out: float | None = Field(None, ge=0, le=1000)


class Limits(BaseModel):
    max_calls: int = Field(ge=0, le=5000)
    max_tokens: int = Field(ge=0, le=20_000_000)
    max_usd: float = Field(ge=0, le=50)


class Report(BaseModel):
    agent: str = Field(max_length=20)
    reason: str = Field(min_length=3, max_length=300)


class AdminAction(BaseModel):
    action: str = Field(pattern="^(pause|resume|hide|show|remove|ban|remove_thing|close_report)$")
    target: str = Field("", max_length=40)


def text_ok(value, limit):
    value = clean(value, limit)
    why = bad(value)
    if why:
        raise HTTPException(422, why)
    return value


def create_app(config=None):
    c = config or Config()
    if c.mode not in ("local", "public"):
        raise SystemExit("UNSCRIPTIA_MODE must be local or public.")
    if not c.local and not c.origin.startswith("https://"):
        raise SystemExit("Public mode needs UNSCRIPTIA_ORIGIN, for example https://town.example.com")
    store = Store(c.data, secret_for(c))
    gateway = Gateway(store, c)
    engine = Engine(store, gateway, c)
    hub, rate = Hub(engine), RateLimit()
    hashing = asyncio.Semaphore(2)
    cookie = "unscriptia" if c.local else "__Host-unscriptia"
    decoy = hash_password(secrets.token_hex(8))

    async def run_world():
        last, n = time.monotonic(), 0
        while True:
            await asyncio.sleep(.25)
            n += 1
            if n % 40 == 0:  # every ten seconds: the clock and how many people watch
                text = json.dumps(dict(v=hub.count(), now=round(engine.t, 2)))
                for q in list(hub.viewers):
                    hub.put(q, text)
            now = time.monotonic()
            dt, last = min(now - last, 5), now
            try:
                engine.tick(dt)
            except Exception:
                # Memory and disk may now differ. Stop, and let the restart reload what was saved.
                log.critical("the world could not be saved; stopping", exc_info=True)
                os._exit(70)

    async def keep_backups():
        while True:
            try:
                await asyncio.to_thread(store.backup)
            except Exception:
                log.exception("backup failed")
            await asyncio.sleep(6 * 3600)

    @asynccontextmanager
    async def life(app):
        engine.warm_up()
        jobs = [asyncio.create_task(run_world()), asyncio.create_task(keep_backups()), asyncio.create_task(asyncio.to_thread(llm.lib))]
        yield
        for j in jobs:
            j.cancel()
        try:
            await asyncio.wait_for(engine.settle(), 8)
        except asyncio.TimeoutError:
            pass
        engine.commit()
        engine.snapshot()
        store.set_meta("clock", engine.t)
        store.close()

    app = FastAPI(title="Unscriptia", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.engine, app.state.hub, app.state.store, app.state.gateway = engine, hub, store, gateway
    own_host = urlsplit(c.origin).netloc

    def same_site(headers):
        origin = headers.get("origin")
        return not origin or urlsplit(origin).netloc == (own_host or headers.get("host", ""))

    def ip_of(conn):
        ip = conn.client.host if conn.client else "?"
        return ":".join(ip.split(":")[:4]) if ":" in ip else ip  # one IPv6 home is one address

    @app.middleware("http")
    async def shield(request: Request, call_next):
        ip = ip_of(request)
        writes = request.method not in ("GET", "HEAD")
        if own_host and request.headers.get("host") != own_host and request.url.path != "/api/health":
            return JSONResponse(dict(detail="Unknown address."), 421)
        if writes and not same_site(request.headers):
            return JSONResponse(dict(detail="This request came from another site."), 403)
        if writes and int(request.headers.get("content-length") or (0 if request.method == "DELETE" else 99999)) > 16384:
            return JSONResponse(dict(detail="Too much text."), 413)
        if request.url.path.startswith("/api/") and not rate.allow(("w" if writes else "r") + ip, 60 if writes else 300, 60):
            return JSONResponse(dict(detail="Too many requests. Wait a minute."), 429)
        r = await call_next(request)
        ws = own_host and f" wss://{own_host}" or " ws:"
        r.headers.update({
            "Content-Security-Policy": f"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; "
                                       f"connect-src 'self'{ws}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
            "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Permissions-Policy": "camera=(), microphone=(), geolocation=()"})
        if request.url.path.startswith("/api/"):
            r.headers["Cache-Control"] = "no-store"
        if not c.local:
            r.headers["Strict-Transport-Security"] = "max-age=31536000"
        return r

    @app.exception_handler(Exception)
    async def broken(request, exc):
        log.error("error in %s: %s", request.url.path, type(exc).__name__)
        return JSONResponse(dict(detail="Something went wrong here."), 500)

    from fastapi.exceptions import RequestValidationError

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):  # the default answer repeats the input, which could hold a key
        e = exc.errors()[0]
        return JSONResponse(dict(detail=f"Check the field “{e['loc'][-1]}”: {e['msg']}."), 422)

    # --- who is asking ---
    # These must be async: a plain function would run in another thread, and the database connection belongs to one thread.
    async def maybe_user(request: Request):
        return store.session_user(request.cookies.get(cookie))

    async def user(u=Depends(maybe_user)):
        if not u:
            raise HTTPException(401, "Sign in first.")
        return u

    async def admin(u=Depends(user)):
        if not u["admin"]:
            raise HTTPException(404, "Not found.")
        return u

    async def owned(aid: str, u=Depends(user)):
        a = engine.s["agents"].get(aid)
        if not a or a["owner"] != u["id"]:
            raise HTTPException(404, "That is not your agent.")
        return a

    def sign_in(r, uid):
        r.set_cookie(cookie, store.new_session(uid), max_age=30 * 86400, httponly=True, samesite="lax", secure=not c.local, path="/")
        return r

    def limit(key, n, seconds, text="Too many tries. Wait a little."):
        if not rate.allow(key, n, seconds):
            raise HTTPException(429, text)

    # --- open to everyone ---
    @app.get("/api/health")
    async def health():
        return dict(ok=True, version=VERSION, seq=engine.s["seq"], viewers=hub.count(), agents=len(engine.s["agents"]))

    @app.get("/api/layout")
    async def get_layout():
        return dict(layout.for_browser(), minute=engine.minute, startHour=c.start_hour, local=c.local)

    def me(u):
        if not u:
            return dict(user=None)
        return dict(user=dict(name=u["name"], admin=bool(u["admin"]), limits={k: u[k] for k in ("max_calls", "max_tokens", "max_usd")}, used=store.used(today(), "user:" + u["id"]),
                              agents=[a["id"] for a in engine.s["agents"].values() if a["owner"] == u["id"]], room=c.agents_per_user))

    @app.get("/api/me")
    async def get_me(u=Depends(maybe_user)):
        return me(u)

    @app.get("/api/agents/{aid}")
    async def profile(aid: str, u=Depends(maybe_user)):
        a = engine.s["agents"].get(aid)
        mine = bool(a and u and a["owner"] == u["id"])
        if not a or (a["hidden"] and not mine and not (u and u["admin"])):
            raise HTTPException(404, "Nobody here has that name.")
        name = lambda i: engine.s["agents"].get(i, {}).get("name", "someone who left")
        out = dict(state.public_agent(a), mine=mine, history=[dict(h, data=state.public_event(dict(h, agent=aid))["data"]) for h in store.history(aid, False)
                                                             if h["type"] in state.PUBLIC_EVENTS and h["type"] != "agent_added"],
                   made=[x for x in engine.s["things"].values() if x["owner"] == aid], skillNames=[engine.s["skills"][k]["name"] for k in a["skills"] if k in engine.s["skills"]], bonds=social.bonds_of(engine.s, aid))
        if mine:
            m = store.mind(aid)
            out["private"] = dict(
                thought=a["thought"], goal=a["goal"], needs=state.needs_at(a, engine.t), money=a["money"], items=a["items"], mode=a["mode"], inbox=a["inbox"], waiting=bool(a["command"]),
                memories=[x["text"] for x in reversed(a["memories"])][:25], people=sorted((dict(o, id=i, name=name(i)) for i, o in a["opinions"].items()), key=lambda o: -abs(o["score"]))[:12],
                diary=a["diary"][-7:], plan=a["plan"], project=a["project"], promise=promise(aid),
                calls=a["calls"], cost=a["cost"], used=store.used(today(), "agent:" + aid), mind={k: m[k] for k in ("connections", "ai_on", "max_calls", "max_usd")},
                stopped=(gateway.stopped(u["id"], aid) if m["ai_on"] and m["connections"] else ""), error=engine.mem(aid).get("error", ""), hidden=a["hidden"])
        return out

    def promise(aid):
        d = engine.date_of(aid)
        other = d and engine.s["agents"].get(d["b"] if d["a"] == aid else d["a"])
        return dict(name=other["name"], place=layout.PLACES[d["place"]]["name"], at=d["at"]) if other else None

    @app.get("/api/replay")
    async def replay(t: float, request: Request):
        """About forty seconds of the past, for everyone to watch again. The browser plays it."""
        limit("replay" + ip_of(request), 30, 60)
        if not 0 <= t <= engine.t:
            raise HTTPException(404, "That moment has not happened.")
        start, end = max(0.0, t - 26), min(engine.t, t + 16)
        shown = {k for k, a in engine.s["agents"].items() if not a["hidden"]}
        base, events = store.window(start, end, shown, REPLAY)

        def visible(rows):
            """People and things that left or were hidden since then stay out of the past as well."""
            for e in rows:
                e, d = state.public_event(e), e["data"]
                if e["agent"] is not None and e["agent"] not in shown or e["type"] in ("say", "bond") and (d.get("to") or d.get("with")) not in shown | {None}:
                    continue
                if e["type"].startswith("thing") and (d["thing"]["id"] if "thing" in d else d["id"]) not in engine.s["things"]:
                    continue
                if d.get("with") not in shown:
                    e["data"].pop("with", None)
                yield e
        return dict(start=start, end=end, base=list(visible(base)), events=list(visible(events)))

    @app.get("/api/agents/{aid}/story")
    async def story(aid: str, request: Request, u=Depends(maybe_user)):
        """The life of one person, day by day. The diary is for the owner. The five residents have no owner, so theirs is open."""
        limit("story" + ip_of(request), 40, 60)
        a = engine.s["agents"].get(aid)
        mine = bool(a and u and a["owner"] == u["id"])
        if not a or (a["hidden"] and not mine and not (u and u["admin"])):
            raise HTTPException(404, "Nobody here has that name.")
        days, (events, said) = {}, store.story(aid)
        at = lambda n: days.setdefault(n, dict(day=n, events=[], quote=None, talks=0, diary=""))
        first = engine.day(a["born"])
        at(first)
        for e in events:
            if e["type"] != "attempt" or not e["data"]["ok"]:  # a success is already told by what it made
                at(engine.day(e["t"]))["events"].append(e)
        used, now = set(), None  # a line is quoted once in a life
        for e in said:
            d = at(engine.day(e["t"]))
            if d is not now:
                used |= {now["quote"]["text"]} if now and now["quote"] else set()
                now = d
            d["talks"] += 1
            other = engine.s["agents"].get(e["data"].get("to"))
            if e["data"]["text"] not in used and len(e["data"]["text"]) > len(d["quote"]["text"] if d["quote"] else ""):
                d["quote"] = dict(t=e["t"], text=e["data"]["text"], to=other["name"] if other and not other["hidden"] else "")
        if mine or a["resident"]:
            for d in a["diary"]:
                at(d["day"])["diary"] = d["text"]
        return dict(agent=state.public_agent(a), mine=mine, first=first, today=engine.day(), bonds=social.bonds_of(engine.s, aid),
                    made=[x for x in engine.s["things"].values() if x["owner"] == aid], days=[days[k] for k in sorted(days)][-120:])

    # --- accounts ---
    @app.post("/api/signup")
    async def signup(body: Account, request: Request):
        text_ok(body.name.replace("_", " "), 24)
        if store.one("SELECT 1 FROM users WHERE name=?", body.name):
            limit("name" + ip_of(request), 20, 3600)
            raise HTTPException(409, "That name is taken.")
        limit("signup" + ip_of(request), c.signups_per_ip_day, 86400, "Too many new accounts from this address today.")
        async with hashing:
            pw = await asyncio.to_thread(hash_password, body.password)
        if store.one("SELECT 1 FROM users WHERE name=?", body.name):
            raise HTTPException(409, "That name is taken.")
        uid = store.add_user(body.name, pw)
        return sign_in(JSONResponse(me(store.one("SELECT * FROM users WHERE id=?", uid))), uid)

    @app.post("/api/login")
    async def login(body: Account, request: Request):
        limit("login" + ip_of(request), 10, 300)
        limit("login-name" + body.name.lower(), 20, 900)
        u = store.one("SELECT * FROM users WHERE name=?", body.name)
        async with hashing:
            ok = await asyncio.to_thread(check_password, body.password, u["pw"] if u else decoy)
        if not u or not ok or u["banned"]:
            raise HTTPException(401, "The name or the password is wrong.")
        return sign_in(JSONResponse(me(u)), u["id"])

    @app.post("/api/logout")
    async def logout(request: Request, u=Depends(user)):
        store.end_session(request.cookies.get(cookie))
        hub.drop_user(u["id"])
        r = JSONResponse(dict(ok=True))
        r.delete_cookie(cookie, path="/", secure=not c.local, httponly=True)
        return r

    @app.delete("/api/me")
    async def delete_me(u=Depends(user)):
        for a in [a for a in engine.s["agents"].values() if a["owner"] == u["id"]]:
            engine.remove_agent(a["id"])
            store.run("DELETE FROM minds WHERE agent=?", a["id"])
        for table in ("connections", "sessions"):
            store.run(f"DELETE FROM {table} WHERE user=?", u["id"])
        store.run("DELETE FROM users WHERE id=?", u["id"])
        hub.drop_user(u["id"])
        return dict(ok=True)

    @app.patch("/api/me/limits")
    async def set_limits(body: Limits, u=Depends(user)):
        store.run("UPDATE users SET max_calls=?,max_tokens=?,max_usd=? WHERE id=?", body.max_calls, body.max_tokens, body.max_usd, u["id"])
        return me(store.one("SELECT * FROM users WHERE id=?", u["id"]))

    # --- AI connections ---
    def cost_per_day(conn):
        """An estimate for one agent for one real day, or None if the price is unknown."""
        if conn["provider"] in ("fake", "ollama"):
            return 0.0
        big, small = llm.price(conn, conn["model"]), llm.price(conn, conn["small_model"] or conn["model"])
        if not big or not small:
            return None
        return round(sum(n * (i * p[0] + o * p[1]) for (n, i, o), p in ((SMALL, small), (BIG, big), (REF, big))), 4)

    def connection_view(conn):
        p = llm.price(conn, conn["model"]) if conn["provider"] != "fake" else (0, 0)
        return dict(conn, per_day=cost_per_day(conn), price=[round(x * 1e6, 4) for x in p] if p else None)

    async def checked(body):
        x = body.model_dump()
        key = x.pop("key").strip()
        if x["provider"] not in llm.PROVIDERS and not (c.local and x["provider"] == "fake"):
            raise HTTPException(422, "Choose a provider from the list.")
        if x["provider"] == "ollama" and not c.local:
            raise HTTPException(422, "Ollama works only when Unscriptia runs on your own computer.")
        for m in (x["model"], x["small_model"]):
            if m and not llm.MODEL_NAME.match(m):
                raise HTTPException(422, "That model name has characters that are not allowed.")
        x["label"] = text_ok(x["label"] or f"{llm.PROVIDERS.get(x['provider'], ('Practice',))[0]} · {x['model']}"[:40], 40)
        if x["provider"] in ("custom", "azure"):
            try:
                private_ok = c.local and x["provider"] == "custom"
                x["base_url"] = safenet.check_url(x["base_url"], private_ok)
                u = urlsplit(x["base_url"])
                if x["provider"] == "azure" and not u.hostname.endswith(llm.AZURE_HOSTS):
                    raise safenet.BlockedAddress("Use your Azure address, such as https://name.openai.azure.com")
                await safenet.resolve(u.hostname, u.port or 443, private_ok)
            except safenet.BlockedAddress as e:
                raise HTTPException(422, str(e)) from None
        else:
            x["base_url"] = ""
        if x["provider"] == "bedrock":
            if not re.fullmatch(r"[a-z]{2}(-[a-z]+)+-\d", x["region"]) or key.count(":") != 1:
                raise HTTPException(422, "Bedrock needs a region such as us-east-1, and a key written as ACCESS_KEY_ID:SECRET.")
        else:
            x["region"] = ""
        if not key and x["provider"] not in ("custom", "ollama", "fake"):
            raise HTTPException(422, "Paste your key.")
        if re.search(r"\s", key) or not key.isascii():
            raise HTTPException(422, "That key has spaces or unusual characters. Paste it again.")
        return x, key

    async def try_out(conn, u):
        limit("test" + u["id"], 10, 600, "Too many tests. Wait a few minutes.")
        messages = [dict(role="system", content="You live in a small town. Answer in one short friendly sentence."), dict(role="user", content="Hello! Who are you?")]
        if conn["provider"] == "fake":
            return dict(ok=True, reply="Practice model ready. It is free, and it is not a real AI.", cost=0, ms=1)
        t0 = time.monotonic()
        try:
            text, call = await gateway.call(conn, conn["model"], messages, None, 400, u["id"], None)
        except llm.ModelError as e:
            return dict(ok=False, code=e.code, error=e.text)
        reply = clean(text.split("</think>")[-1], 200)
        if not reply:
            return dict(ok=False, code="empty", error="The model answered with nothing. Try another model.")
        return dict(ok=True, reply="(hidden by the content filter)" if bad(reply) else reply, cost=call["cost"], price_known=call["price_known"], ms=int((time.monotonic() - t0) * 1000))

    @app.get("/api/providers")
    async def providers():
        out = [dict(id=k, name=n, example=m, keys=s) for k, (n, _, m, s) in llm.PROVIDERS.items() if c.local or k != "ollama"]
        return out + ([dict(id="fake", name="Practice model (free, not a real AI)", example="demo", keys="")] if c.local else [])

    @app.get("/api/connections")
    async def list_connections(u=Depends(user)):
        return [connection_view(x) for x in store.connections(u["id"])]

    @app.post("/api/connections/test")
    async def test_connection(body: Connection, u=Depends(user)):
        """Tries a key without saving it."""
        x, key = await checked(body)
        r = await try_out(dict(x, id="test", key=key), u)
        return dict(r, per_day=cost_per_day(x), price=connection_view(x)["price"])

    @app.post("/api/connections")
    async def add_connection(body: Connection, u=Depends(user)):
        if len(store.connections(u["id"])) >= 8:
            raise HTTPException(409, "You already have 8 connections. Delete one first.")
        x, key = await checked(body)
        cid = store.add_connection(u["id"], x, key)
        return connection_view(next(i for i in store.connections(u["id"]) if i["id"] == cid))

    @app.post("/api/connections/{cid}/test")
    async def retest(cid: str, u=Depends(user)):
        conn = store.connection(cid, u["id"], with_key=True)
        if not conn:
            raise HTTPException(404, "That is not your connection.")
        r = await try_out(conn, u)
        if r["ok"]:
            store.run("UPDATE connections SET tested=? WHERE id=? AND user=?", time.time(), cid, u["id"])
            gateway.resting.pop(cid, None)
        return r

    @app.delete("/api/connections/{cid}")
    async def delete_connection(cid: str, u=Depends(user)):
        if not store.run("DELETE FROM connections WHERE id=? AND user=?", cid, u["id"]):
            raise HTTPException(404, "That is not your connection.")
        for m in store.all("SELECT agent,connections FROM minds WHERE user=?", u["id"]):
            left = [x for x in json.loads(m["connections"]) if x != cid]
            store.run("UPDATE minds SET connections=? WHERE agent=?", json.dumps(left), m["agent"])
        return dict(ok=True)

    def my_connections(ids, u):
        ids = list(dict.fromkeys(ids))
        if any(not store.connection(i, u["id"]) for i in ids):
            raise HTTPException(404, "That is not your connection.")
        return json.dumps(ids)

    # --- agents ---
    @app.post("/api/agents/preview")
    async def preview(body: Draft, u=Depends(user)):
        name, sentence = text_ok(body.name, 40), text_ok(body.sentence, 240)
        if len(name) < 2:
            raise HTTPException(422, "Write a name.")
        return dict(characters.make(name, sentence, body.salt), name=name, sentence=sentence)

    @app.post("/api/agents")
    async def new_agent(body: NewAgent, u=Depends(user)):
        name, sentence = text_ok(body.name, 40), text_ok(body.sentence, 240)
        edits = dict(dream=text_ok(body.dream, 140), backstory=text_ok(body.backstory, 300))
        if len(name) < 2:
            raise HTTPException(422, "Write a name.")
        ids = my_connections(body.connections, u)
        if sum(a["owner"] == u["id"] for a in engine.s["agents"].values()) >= c.agents_per_user:
            raise HTTPException(409, f"You can have {c.agents_per_user} agents.")
        if any(a["name"].lower() == name.lower() for a in engine.s["agents"].values()):
            raise HTTPException(409, "Someone in the city already has that name. Try another one.")
        limit("new" + u["id"], 6, 86400, "That is enough new agents for today.")
        aid = engine.add_agent(name, sentence, body.salt, u["id"], edits)
        if not aid:
            raise HTTPException(409, "Every home in the city is taken. Try again later.")
        store.run("INSERT INTO minds(agent,user,connections) VALUES(?,?,?)", aid, u["id"], ids)
        engine.commit()
        return dict(id=aid)

    @app.patch("/api/agents/{aid}")
    async def edit_agent(body: EditAgent, a=Depends(owned), u=Depends(user)):
        if body.connections is not None:
            store.run("UPDATE minds SET connections=? WHERE agent=? AND user=?", my_connections(body.connections, u), a["id"], u["id"])
        for k in ("ai_on", "max_calls", "max_usd"):
            v = getattr(body, k)
            if v is not None:
                store.run(f"UPDATE minds SET {k}=? WHERE agent=? AND user=?", v, a["id"], u["id"])
        if body.mode:
            engine.emit("agent_edited", a["id"], dict(mode=body.mode))
            engine.commit()
        return dict(ok=True)

    @app.delete("/api/agents/{aid}")
    async def delete_agent(a=Depends(owned)):
        engine.remove_agent(a["id"])
        store.run("DELETE FROM minds WHERE agent=?", a["id"])
        return dict(ok=True)

    @app.post("/api/agents/{aid}/tell")
    async def tell(body: Tell, a=Depends(owned), u=Depends(user)):
        limit("tell" + u["id"], 12, 60, "Give them a moment to think.")
        engine.tell(a["id"], text_ok(body.text, 280))
        return dict(ok=True)

    # --- keeping it decent ---
    @app.post("/api/report")
    async def report(body: Report, request: Request, u=Depends(maybe_user)):
        limit("report" + ip_of(request), 5, 3600)
        if body.agent not in engine.s["agents"]:
            raise HTTPException(404, "Nobody here has that name.")
        store.run("INSERT INTO reports(ts,reporter,agent,reason) VALUES(?,?,?,?)", time.time(), u["id"] if u else "visitor", body.agent, clean(body.reason, 300))
        return dict(ok=True)

    @app.get("/api/admin")
    async def admin_page(u=Depends(admin)):
        reports = store.all("SELECT * FROM reports WHERE state='open' ORDER BY id DESC LIMIT 50")
        for r in reports:
            a = engine.s["agents"].get(r["agent"])
            r.update(name=a["name"] if a else "gone", lines=[x["text"] for x in a["lines"][-5:]] if a else [])
        return dict(paused=engine.s["paused"], viewers=hub.count(), reports=reports, world=store.used(today(), "world"), users=store.one("SELECT count(*) n FROM users")["n"],
                    agents=[dict(id=a["id"], name=a["name"], hidden=a["hidden"], resident=a["resident"]) for a in engine.s["agents"].values()],
                    things=[dict(id=x["id"], name=x["name"], maker=x["maker"]) for x in engine.s["things"].values()])

    @app.post("/api/admin")
    async def admin_do(body: AdminAction, u=Depends(admin)):
        a, t = engine.s["agents"].get(body.target), body.target
        if body.action in ("pause", "resume"):
            engine.emit("paused", None, dict(paused=body.action == "pause"))
        elif body.action == "close_report":
            store.run("UPDATE reports SET state='closed' WHERE id=?", t)
        elif body.action == "remove_thing":
            engine.emit("thing_removed", None, dict(id=t))
        elif not a:
            raise HTTPException(404, "Nobody here has that name.")
        elif body.action in ("hide", "show"):
            engine.end_talk(t)
            engine.emit("agent_edited", t, dict(hidden=body.action == "hide"))
        elif body.action in ("remove", "ban"):
            who = a["owner"]
            gone = [x["id"] for x in engine.s["agents"].values() if who and x["owner"] == who] if body.action == "ban" else [t]
            if body.action == "ban":
                if not who or who == u["id"]:
                    raise HTTPException(409, "That agent has no owner to ban.")
                store.run("UPDATE users SET banned=1 WHERE id=?", who)
                store.run("DELETE FROM sessions WHERE user=?", who)
                hub.drop_user(who)
            for i in gone:
                engine.remove_agent(i)
                store.run("DELETE FROM minds WHERE agent=?", i)
        engine.commit()
        store.audit(u["id"], body.action, t)
        return dict(ok=True)

    # --- live ---
    @app.websocket("/ws")
    async def live(ws: WebSocket):
        ip = ip_of(ws)
        if not same_site(ws.headers) or (own_host and ws.headers.get("host") != own_host):
            return await ws.close(1008)
        if hub.count() >= c.max_viewers or hub.count(ip) >= c.viewers_per_ip or not rate.allow("ws" + ip, max(40, c.viewers_per_ip * 2), 60):
            await ws.accept()
            return await ws.close(4008, "The town is full right now.")
        await ws.accept()
        u = store.session_user(ws.cookies.get(cookie))
        q = asyncio.Queue(300)
        q.put_nowait(json.dumps(dict(hello=state.public_state(engine.s, engine.t), viewers=hub.count() + 1), separators=(",", ":"), ensure_ascii=False))
        hub.viewers[q] = (u["id"] if u else None, ip)

        async def send():
            while (text := await q.get()) is not None:
                await ws.send_text(text)
                hub.sent += len(text.encode())
            await ws.close(1013)

        async def listen():
            while True:
                await ws.receive_text()  # viewers have nothing to say here: only pings
                if not rate.allow("ping" + str(id(q)), 30, 60):
                    return
        jobs = [asyncio.create_task(send()), asyncio.create_task(listen())]
        try:
            await asyncio.wait(jobs, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for j in jobs:
                j.cancel()
            for j in jobs:
                try:
                    await j
                except (asyncio.CancelledError, WebSocketDisconnect, RuntimeError, Exception):
                    pass
            hub.viewers.pop(q, None)
            rate.hits.pop("ping" + str(id(q)), None)

    # --- the web page ---
    dist = ROOT / "web" / "dist"
    if (dist / "assets").exists():
        class Assets(StaticFiles):
            async def get_response(self, path, scope):
                r = await super().get_response(path, scope)
                r.headers["Cache-Control"] = "public, max-age=31536000, immutable"
                return r
        from starlette.middleware.gzip import GZipMiddleware
        app.add_middleware(GZipMiddleware, minimum_size=1000)
        app.mount("/assets", Assets(directory=dist / "assets"))

        @app.get("/{path:path}")
        async def page(path: str):
            if path.startswith("api/"):
                raise HTTPException(404, "Not found.")
            f = dist / path
            if path in ("icon.svg", "manifest.webmanifest") and f.is_file():
                return FileResponse(f)
            return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})
    return app
