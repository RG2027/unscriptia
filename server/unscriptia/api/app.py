"""HTTP and WebSocket. Watching is open to everyone; everything else needs an account."""
import asyncio
import bisect
import functools
import gzip
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field
from starlette.staticfiles import StaticFiles
from starlette.websockets import WebSocketDisconnect

from ..config import ROOT, VERSION, Config
from ..flights import Flights
from ..models import llm, safenet
from ..models.council import Council
from ..models.gateway import Gateway, today
from ..store.bucket import Files
from ..store.db import Store, check_password, hash_password
from ..world import bank, body, characters, courts, feasts, feelings, growth, habits, heart, layout, life, outside, rules, social, state, tasks, wire
from ..world.engine import Engine
from ..world.prices import rs
from .bank import Bank
from .fame import Fame
from .economy import Economy
from .family import Family
from .goods import Goods
from .guards import RateLimit, bad, clean
from .lives import Lives, No
from .contests import Contests
from .law import Law
from .missions import Missions
from .phone import Phone
from .shares import Shares
from .players import Players
from .ties import Ties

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
    area: str = Field("", max_length=20)


class EditAgent(BaseModel):
    mode: str | None = Field(None, pattern="^(free|guided|direct)$")
    connections: list[str] | None = Field(None, max_length=4)
    ai_on: bool | None = None
    max_calls: int | None = Field(None, ge=0, le=5000)
    max_usd: float | None = Field(None, ge=0, le=50)


class Tell(BaseModel):
    text: str = Field(min_length=1, max_length=280)


class Send(BaseModel):
    event: str = Field(min_length=2, max_length=20)
    play: bool = False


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
    action: str = Field(pattern="^(pause|resume|hide|show|stop|go|block|unblock|remove|ban|unban|remove_thing|close_report)$")
    target: str = Field("", max_length=40)


class AdminKey(BaseModel):
    key: str = Field(min_length=1, max_length=200, repr=False)


def text_ok(value, limit):
    value = clean(value, limit)
    why = bad(value)
    if why:
        raise HTTPException(422, why)
    return value


def packed_files(folder):
    """The code of the page. The build has packed each file already (web/vite.config.ts): the server only hands it out."""
    class Assets(StaticFiles):
        async def get_response(self, path, scope):
            wants = dict(scope["headers"]).get(b"accept-encoding", b"").decode("latin-1")
            for word, end in (("br", ".br"), ("gzip", ".gz")):
                if re.search(rf"\b{word}\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))", wants) and re.fullmatch(r"[\w.-]+\.(js|css)", path) and (folder / (path + end)).is_file():
                    r = await super().get_response(path + end, scope)
                    r.headers["Content-Encoding"], r.headers["Content-Type"] = word, "text/css; charset=utf-8" if path.endswith("css") else "text/javascript; charset=utf-8"
                    break
            else:
                r = await super().get_response(path, scope)
            r.headers["Cache-Control"], r.headers["Vary"] = "public, max-age=31536000, immutable", "Accept-Encoding"
            return r
    return Assets(directory=folder)


def create_app(config=None):
    c = config or Config()
    if c.mode not in ("local", "public"):
        raise SystemExit("UNSCRIPTIA_MODE must be local or public.")
    if not c.local and not c.origin.startswith("https://"):
        raise SystemExit("Public mode needs UNSCRIPTIA_ORIGIN, for example https://town.example.com")
    if c.admin_key and len(c.admin_key) < 16:
        raise SystemExit("UNSCRIPTIA_ADMIN_KEY must have at least 16 characters.")
    secret = secret_for(c)
    store = Store(c.data, secret)
    gateway = Gateway(store, c)
    council = Council(store, c)
    engine = Engine(store, gateway, c)
    engine.council = council
    source, listed = outside.sky(c, VERSION), wire.source(c, VERSION)
    hub, rate = Hub(engine), RateLimit()
    planes = Flights(c, hub, engine)
    lives = Lives(store, lambda: engine.hour, day=lambda: engine.day(), air=lambda: (engine.s["weather"], (a := engine.s["air"] or {}).get("much", 1), a.get("temp", 27)))
    players = Players(hub, lives)
    ties = Ties(engine, lives, players)
    bank = Bank(engine, lives, c.town_day_hours * 3600)
    phone = Phone(engine, lives, bank, players)
    goods = Goods(engine, lives, bank, players)
    missions = Missions(engine, lives, players, ties)
    law = Law(lives, players)
    contests = Contests(engine, lives, players, bank, goods)
    ties.gone.append(contests.left)
    shares = Shares(engine, lives, goods)
    contests.shares = shares.worth
    fame = Fame(engine, lives, contests)
    family = Family(engine, lives, players, bank, goods, shares)
    economy = Economy(engine, lives, bank, family.estate)
    hashing = asyncio.Semaphore(2)
    cookie = "unscriptia" if c.local else "__Host-unscriptia"
    admin_cookie = cookie + "-admin"
    decoy = hash_password(secrets.token_hex(8))

    async def run_world():
        last, n = time.monotonic(), 0
        while True:
            await asyncio.sleep(.25)
            n += 1
            if n % 2 == 0:
                players.beat()
            if n % 8 == 0:
                law.tick()
                contests.tick()
            if n % 40 == 0:  # every ten seconds: the clock, how many people watch and how many play
                lives.tick(0 if engine.s["paused"] else 10)
                ties.tick()
                shares.tick()
                fame.tick()
                economy.tick()
                if not engine.s["paused"]:
                    bank.tick(10)
                    family.tick(10)
                if n % 120 == 0:
                    lives.flush()
                    ties.keep()
                    bank.keep()
                    family.keep()
                    economy.keep()
                text = json.dumps(dict(v=hub.count(), p=len(players.on), now=round(engine.t, 2)))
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

    async def watch_the_sky():
        """The real weather of Mumbai, asked once for everybody."""
        while source:
            await source.look()
            engine.outside = outside.weather_now(source)
            await asyncio.sleep(30)

    async def watch_the_news():
        """What happens in the real Mumbai today, asked once for everybody and only every three hours."""
        await asyncio.sleep(20)
        if listed:
            listed.recall(store.meta("wire"))
        while listed:
            before = listed.next
            await listed.look()
            if listed.next != before:
                store.set_meta("wire", listed.note())
            engine.wire, engine.wire_why = listed.value, listed.why
            await asyncio.sleep(60)

    web = next((d for d in (ROOT / "web" / "public", ROOT / "web" / "dist") if (d / "city").exists()), ROOT / "web" / "dist")
    files = Files(web, layout.CITY["v"], c.origin, lambda: map_of_city.cache_clear())  # the heavy files in a bucket of R2, when the owner has one

    @asynccontextmanager
    async def awake(app):
        engine.warm_up()
        jobs = [asyncio.create_task(run_world()), asyncio.create_task(keep_backups()), asyncio.create_task(watch_the_sky()), asyncio.create_task(watch_the_news()), asyncio.create_task(planes.run()), asyncio.create_task(files.run()), asyncio.create_task(asyncio.to_thread(llm.lib))]
        yield
        for j in jobs:
            j.cancel()
        try:
            await asyncio.wait_for(engine.settle(), 8)
        except asyncio.TimeoutError:
            pass
        engine.commit()
        engine.snapshot()
        lives.flush()
        ties.keep()
        bank.keep()
        store.set_meta("clock", engine.t)
        store.close()

    app = FastAPI(title="Unscriptia", lifespan=awake, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.engine, app.state.hub, app.state.store, app.state.gateway, app.state.files, app.state.lives, app.state.players, app.state.ties = engine, hub, store, gateway, files, lives, players, ties
    app.state.bank = bank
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
                                       f"connect-src 'self'{ws}{' ' + files.host if files.host else ''}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
            "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Permissions-Policy": "camera=(), microphone=(), geolocation=()"})
        if request.url.path.startswith("/api/"):
            r.headers["Cache-Control"], r.headers["X-Robots-Tag"] = "no-store", "noindex"
        if "worker-" in request.url.path:  # a worker lives by the rules it came with, so a browser has to ask whether they are still the same
            r.headers["Cache-Control"] = "no-cache"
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

    def pass_for(until):
        """What the admin cookie holds: a time and a seal. It never holds the key, and a new key makes every old cookie worthless."""
        return f"{until}." + hmac.new(secret.encode(), b"admin|" + hashlib.sha256(c.admin_key.encode()).digest() + str(until).encode(), hashlib.sha256).hexdigest()

    def has_pass(conn):
        until = (conn.cookies.get(admin_cookie) or "").split(".")[0]
        return bool(c.admin_key and until.isdigit() and int(until) > time.time() and hmac.compare_digest(conn.cookies[admin_cookie].encode(), pass_for(int(until)).encode()))

    async def admin(request: Request, u=Depends(maybe_user)):
        """With a key in the settings, only the key opens this. Without one, an account that was made admin on the server does."""
        if has_pass(request):
            return dict(id="key", admin=1)
        if c.admin_key or not u or not u["admin"]:
            raise HTTPException(401 if c.admin_key else 404, "Enter the admin key." if c.admin_key else "Not found.")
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

    # The map of the city never changes while the server runs: it is written and packed once, not for every visitor, and once more when the heavy files are in the bucket (store/bucket.py).
    @functools.cache
    def map_of_city():
        raw = json.dumps(dict(layout.for_browser(), **(dict(files=files.at) if files.at else {}), minute=engine.minute, startHour=c.start_hour, local=c.local, rules=rules.RULES), ensure_ascii=False, separators=(",", ":")).encode()
        return raw, gzip.compress(raw, 9, mtime=0)

    @app.get("/api/layout")
    async def get_layout(request: Request):
        raw, small = map_of_city()
        packs = "gzip" in request.headers.get("accept-encoding", "")
        return Response(small if packs else raw, media_type="application/json", headers={"Vary": "Accept-Encoding", **({"Content-Encoding": "gzip"} if packs else {})})

    def me(u):
        if not u:
            return dict(user=None)
        return dict(user=dict(name=u["name"], admin=bool(u["admin"]), limits={k: u[k] for k in ("max_calls", "max_tokens", "max_usd")}, used=store.used(today(), "user:" + u["id"]),
                              agents=[a["id"] for a in engine.s["agents"].values() if a["owner"] == u["id"]], room=c.agents_per_user),
                    self=(r := lives.row(u["id"])) and r["self"], at=lives.last(r))

    board = dict(t=-99.0, data=None)

    @app.get("/api/board")
    async def city_board():
        """Leaders, councillors and elections. Worked out once in twenty seconds, however many ask."""
        if abs(engine.t - board["t"]) > 20:
            board.update(t=engine.t, data=dict(engine.board(), courts=engine.in_court(), press=engine.newsroom(), films=engine.posters()))
        return board["data"]

    @app.get("/api/paper")
    async def the_paper(day: int | None = None):
        """The morning paper with all its pages, today's or one of the last days. It was put together when it was printed."""
        return engine.the_paper(day)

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
        out["record"] = a["record"]
        out["life"] = life_of(a)
        if a["owner"] and not mine:
            out["life"]["loan"] = None  # what somebody owes the bank is their own business
        out["next"] = plans(a, mine)
        if c := engine.case_of(a):
            out["case"] = dict(title=courts.title(c), what=c["about"], court=layout.PLACES[c["court"]]["name"], at=c["at"], role=engine.role(a, c))
        if mine or not a["owner"]:
            out["heart"] = dict(feels=[dict(name=f, much=round(x), why=why) for f, x, why in feelings.levels(a, engine.t)[:5]], carries=[k["text"] for k in reversed(a["heart"]["keep"])], boss=a["boss"] if a["shift"] is not None and a["job"] not in heart.OWN else None, chief=heart.chief(a), begins=heart.begins(a))
            out["inner"] = growth.view(a, engine.s)
            out["body"] = dict(fit=round(a["fit"]), stress=round(body.stress(a, engine.t)), short=a["short"], ill=body.ill_words(a, engine.t), seen=bool(a["ill"] and a["ill"]["seen"]), habits=[habits.HABITS[h][8] for h in a["habits"]])
        out["hidden_by_city"] = bool(a["hidden"] and a["stopped"])
        if mine:
            m = store.mind(aid)
            out["private"] = dict(
                health=round(a["health"]), hurts=a["hurts"][-5:], safe=a["safe"], study=a["study"], tasks=tasks_of(a),
                debt=a["debt"], homeless=a["homeless"], ticket=a["ticket"], spending=store.spending(aid), next=plans(a),
                thought=a["thought"], goal=a["goal"], needs=state.needs_at(a, engine.t), money=a["money"], items=a["items"], mode=a["mode"], inbox=a["inbox"], waiting=bool(a["command"]),
                memories=[x["text"] for x in reversed(a["memories"])][:25], people=sorted((dict(o, id=i, name=name(i)) for i, o in a["opinions"].items()), key=lambda o: -abs(o["score"]))[:12],
                diary=a["diary"][-7:], plan=a["plan"], project=a["project"], promise=promise(aid),
                calls=a["calls"], cost=a["cost"], used=store.used(today(), "agent:" + aid), mind={k: m[k] for k in ("connections", "ai_on", "max_calls", "max_usd")},
                stopped=(gateway.stopped(u["id"], aid) if m["ai_on"] and m["connections"] else ""), error=engine.mem(aid).get("error", ""), hidden=a["hidden"])
        return out

    def life_of(a):
        """Family, home, land and diplomas in plain words. Everybody may see them."""
        mate, area = engine.partner(a), lambda i: layout.AREA[i]["name"]
        return dict(car=a["car"], loan=dict(what=bank.theirs(a["loan"]["what"]), left=a["loan"]["left"], total=a["loan"]["total"], rate=bank.rate(a["loan"]), missed=a["loan"]["missed"]) if a["loan"] else None,
                    partner=dict(id=mate["id"], name=mate["name"]) if mate else None, kids=[dict(name=k["name"], age=min(17, 3 + int((engine.t - k["born"]) / 1440 / engine.minute))) for k in (a["family"] or {}).get("kids", [])],
                    flat=area(layout.HOMES[a["home"]]["area"]) if a["flat"] else "", land=[area(layout.PLOTS[int(i)]["area"]) for i, x in engine.s["land"].items() if x["owner"] == a["id"]],
                    certs=[life.COURSES[c][0] for c in a["certs"] if c in life.COURSES], studying=f"{life.COURSES[a['study']['course']][0]}, lesson {a['study']['done'] + 1} of {life.COURSES[a['study']['course']][2]}" if a["study"] else "")

    def tasks_of(a):
        """What the owner asked for, the newest first, and how far it is."""
        now = state.step_of(a)[0]
        out = []
        for k in reversed(a["tasks"][-6:]):
            step = k["steps"][min(k["at"], len(k["steps"]) - 1)]
            got = f"{rs(step.get('got', 0))} of {rs(step['amount'])}" if step["kind"] == "earn" else f"{step.get('got', 0)} of {step['amount']}" if step["kind"] == "work" else f"{rs(min(a['money'], engine.price_of(a, step)))} of {rs(engine.price_of(a, step))}" if k["state"] == "open" and engine.price_of(a, step) > 0 else ""
            out.append(dict(id=k["id"], text=k["text"], state=k["state"], now=k is now, steps=[tasks.say(engine.s, x) for x in k["steps"]], at=k["at"], got=got, why=k["why"] or (engine.mem(a["id"]).get("task_why", "") if k is now else ""), t=k["t"], over=k.get("over")))
        return out

    def plans(a, private=True):
        """What comes next: the steps that are decided, then what the agent itself means to do, then what its needs will ask for."""
        out = list(a["act"].get("next") or [])
        if private and a["intent"] and a["ai"]:
            out.append(a["intent"])
        if private and (d := promise(a["id"])):
            out.append(f"meet {d['name']} at {d['place']}")
        if a["stopped"]:
            return []
        if len(out) < 2 and a["act"]["kind"] not in ("sleep", "rough", "jail", "hospital"):
            needs, hour = state.needs_at(a, engine.t), engine.hour
            if needs["food"] < 45:
                out.append("find something to eat" if a["money"] >= 20 else "earn a little money for food")
            elif a["debt"]:
                out.append(f"earn money to pay back {rs(a['debt'])}" if private else "earn money")
            elif needs["rest"] < 25 or hour >= 21.5 or hour < 5:
                out.append("go home to sleep")
            elif a["money"] < 500:
                out.append("work, because the money is almost gone" if private else "earn money")
            elif private and (k := state.step_of(a)[1]):
                out.append(tasks.say(engine.s, k))
            elif a["project"]:
                out.append(f"save money for {a['project']['name']}")
            elif not out:
                out.append("look around and decide")
        elif not out:
            out.append("get up and start the day" if a["act"]["kind"] in ("sleep", "rough") else "walk free again")
        doing = a["act"]["label"].lower()
        return [x for x in dict.fromkeys(out) if x.lower() not in doing][:3]  # what already happens is not what comes next

    def card(a):
        """One agent at a glance, for its owner and for the people who run the city."""
        m = store.mind(a["id"]) or dict(connections=[], ai_on=0)
        area = engine.area(a)
        place = layout.PLACES.get(a["act"].get("place"), {}).get("name") or {"home": "at home", "train": "on the train", "metro": "on the metro", "platform": "on the platform"}.get(a["act"].get("place"), "on the street")
        needs = {k: round(v) for k, v in state.needs_at(a, engine.t).items()}
        why = "stopped by the people who run the city" if a["stopped"] else gateway.stopped(a["owner"], a["id"]) if a["owner"] and m["ai_on"] and m["connections"] else ""
        return dict(id=a["id"], name=a["name"], job=a["job"], mood=a["mood"], look=a["look"], doing=a["act"]["label"], kind=a["act"]["kind"], since=a["act"]["t0"], next=plans(a), thought=a["thought"], goal=a["goal"],
                    health=round(a["health"]), task=tasks.say(engine.s, k) if (k := state.step_of(a)[1]) else "",
                    place=place, area=area["name"], money=a["money"], debt=a["debt"], homeless=a["homeless"], needs=needs, offences=len(a["record"]), ai=a["ai"], brain=bool(m["ai_on"] and m["connections"]), stopped=a["stopped"], hidden=a["hidden"],
                    why=why, calls=a["calls"], cost=round(a["cost"], 6), today=round(store.used(today(), "agent:" + a["id"])["usd"], 6), born=a["born"])

    @app.get("/api/mine")
    async def mine(u=Depends(user)):
        """Everything the corner tab shows: my own agents and what each of them is doing now."""
        cards = [card(a) for a in engine.s["agents"].values() if a["owner"] == u["id"]]
        gone = [dict(g, id=g["id"]) for g in reversed(engine.s["gone"].values()) if g["owner"] == u["id"]][:6]
        return dict(now=engine.t, room=c.agents_per_user, agents=cards, gone=gone, cost=round(sum(x["cost"] for x in cards), 6))

    @app.delete("/api/gone/{aid}")
    async def forget(aid: str, u=Depends(user)):
        """The owner has read why somebody died and puts the page away. The private words go for good."""
        g = engine.s["gone"].get(aid)
        if not g or g["owner"] != u["id"]:
            raise HTTPException(404, "Nobody here has that name.")
        engine.emit("forgotten", None, dict(id=aid))
        engine.commit()
        store.erase_private(aid)
        engine.snapshot()
        return dict(ok=True)

    def called(k, by=""):
        """How a till, a person or a thing is called in the log."""
        if k == "hall":
            return "the city"
        x = engine.s["agents"].get(k) or engine.s["gone"].get(k) or engine.s["things"].get(k) or layout.PLACES.get(k)
        return (x or {}).get("name") or by

    def back(past, e, minutes):
        """What came before an event, the latest first, as far as so many minutes of the city back."""
        for i in range(bisect.bisect_left(past, e["seq"], key=lambda x: x["seq"]) - 1, -1, -1):
            if e["t"] - past[i]["t"] > minutes * engine.minute:
                return
            yield past[i]

    def payment(a, e, past):
        """One payment in full: who the other one was, and for which work or at which stall. All of it was written down when it happened; where nothing was, nothing is said."""
        d = e["data"]
        side = d["to"] if d["from"] == a["id"] else d["from"]
        out = dict(amount=d["amount"], why=d["why"], out=d["from"] == a["id"], who=called(side, "someone"))
        if d["why"].startswith("bought ") and (side == "hall" or side in engine.s["agents"] or side in engine.s["gone"]):  # at a stall that somebody built
            out["at"] = called(store.right_after(e["agent"], e["seq"], "item", "from"))
        if d["why"] == "wages":
            act = next((x for x in back(past if e["agent"] == a["id"] else store.around(e["agent"], max(0, e["seq"] - 4000), e["seq"]), e, 240) if x["type"] == "act" and x["kind"] == "work"), None)
            if act:
                out.update(work=act["label"], at=called(act["place"]) if act["place"] else "")
        return out

    def meant(e, past):
        """What was on somebody's mind when money changed hands, and what they were doing."""
        mind = next((x for x in back(past, e, 180) if x["type"] == "mind" and (x["thought"] or x["goal"])), None)
        did = next((x["label"] for x in back(past, e, 180) if x["type"] != "mind" and x["label"]), "")
        return dict(did=did, **(dict(thought=mind["thought"] or "", goal=mind["goal"] or "", then=mind["t"]) if mind else {}))

    def log_of(a, before, private, after=0, only="", size=60):
        out, rows = [], store.log(a["id"], before, size, after, only == "money")
        paid = [e["seq"] for e in rows if e["type"] in ("money", "debt")]
        past = store.around(a["id"], store.seq_at(next(e["t"] for e in reversed(rows) if e["seq"] == paid[-1]) - 240 * engine.minute), paid[0]) if paid else []
        for e in rows:
            d, k = e["data"], e["type"]
            if d.get("erased"):
                continue
            keep = {"walk": ("label", "next", "by"), "act": ("label", "next", "kind"), "mind": ("thought", "goal", "next"), "model_reply": ("cost", "why", "model", "price_known"),
                    "thing_added": ("thing",), "task": ("task",), "land": ("owner",), "diary": ("text", "plan"), "project": ("project",)}.get(k)
            d = {x: d[x] for x in keep if x in d} if keep else d
            if k == "thing_added":
                d = dict(name=d["thing"]["name"])
            if k == "task":
                if d["task"]["at"] and d["task"]["state"] == "open":
                    continue  # only the beginning and the end of a task are news
                d = dict(text=d["task"]["text"], state=d["task"]["state"], why=d["task"]["why"])
            if k == "family":
                mate = engine.s["agents"].get(d["family"]["partner"])
                d = dict(partner=mate["name"] if mate else "", kids=[c["name"] for c in d["family"]["kids"]])
            if k == "say" or k == "bond":
                other = engine.s["agents"].get(d.get("to") or d.get("with"))
                d = dict(text=d.get("text", ""), kind=d.get("kind"), to=other["name"] if other else "someone")
            if k == "money":
                d = payment(a, e, past)
            if k == "debt" and d["why"] == "a ticket on credit":
                d = dict(d, to=store.right_after(a["id"], e["seq"], "ticket", "name"))
            if k in ("money", "debt"):
                d = dict(d, **meant(e, past))
            out.append(dict(seq=e["seq"], t=e["t"], ts=e["ts"], type=k, data=d))
        return dict(agent=card(a), now=engine.t, log=out, more=len(out) > 0 and out[-1]["seq"] or None, spending=store.spending(a["id"]))

    @app.get("/api/agents/{aid}/log")
    async def agent_log(before: int | None = None, after: int = 0, only: str = "", size: int = 60, a=Depends(owned), u=Depends(user)):
        """What my agent does, thinks and plans, newest first, and what it cost in real dollars. The page asks only for what is new, and in bigger pieces when the owner saves the whole log to a file."""
        limit("log" + u["id"], 120, 60)
        return log_of(a, before, True, after, only, max(1, min(400, size)))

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
        moved = engine.s.get("moved", 0)  # the old town, drawn by hand, is gone: what happened in it can be told, but not shown
        before = t < moved
        start = start if before else max(start, moved)
        base, events = store.window(start, end, shown, REPLAY)
        if before:
            base, events = [], [e for e in events if e["type"] not in ("walk", "act") and e["t"] < moved]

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
        return dict(start=start, end=end, base=list(visible(base)), events=list(visible(events)), before=before)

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

    # --- the characters that people play themselves ---
    async def played(request: Request):
        """What the browser hands over. It is read here and not by a model: a life has many parts, and lives.py looks at each that counts."""
        try:
            body = json.loads(await request.body())
        except ValueError:
            body = None
        if not isinstance(body, dict):
            raise HTTPException(422, "That was not understood.")
        return body

    def doing(f, *a):
        try:
            return f(*a)
        except No as why:
            raise HTTPException(409 if str(why) == "elsewhere" else 400, "Your character is being played on another device now." if str(why) == "elsewhere" else str(why))

    def handed(u, body):
        """Every wish comes with the life as it is now. Without one that can be true nothing is done."""
        if body.get("life") is not None and not doing(lives.save, u["id"], body.get("key"), body["life"]):
            r = lives.on[u["id"]]
            log.warning("a life that cannot be: player %s", r["id"])
            return dict(lives.state(r), life=r["life"])

    @app.put("/api/play/self")
    async def dress(u=Depends(user), body=Depends(played)):
        limit("dress" + u["id"], 30, 3600)
        me = doing(lives.dress, u["id"], body)
        players.dress(u["id"])
        return dict(self=me)

    @app.post("/api/play/start")
    async def start(u=Depends(user)):
        return dict(doing(lives.start, u["id"]), bank=bank.show(u["id"]), phone=phone.show(u["id"]), goods=goods.show(u["id"]), mission=missions.show(u["id"], lives.on[u["id"]]["id"]), law=law.show(u["id"], lives.on[u["id"]]["id"]), contest=contests.show(lives.on[u["id"]]["id"]), shares=shares.show(u["id"]), fame=fame.show(lives.on[u["id"]]["id"]), family=family.show(lives.on[u["id"]]["id"]), economy=economy.show(u["id"]))

    @app.post("/api/play/save")
    async def save(u=Depends(user), body=Depends(played)):
        return handed(u, body) or lives.state(lives.on[u["id"]])

    @app.post("/api/play/anew")
    async def begin_anew(u=Depends(user), body=Depends(played)):
        out = doing(lives.anew, u["id"], body.get("key"))
        players.dress(u["id"])
        return out

    @app.post("/api/play/give")
    async def give(u=Depends(user), body=Depends(played)):
        return handed(u, body) or doing(lives.give, u["id"], body.get("key"), body.get("to"), body.get("n"))

    @app.post("/api/play/firm")
    async def business(u=Depends(user), body=Depends(played)):
        out = handed(u, body) or doing(lives.do, u["id"], body.get("key"), body)
        players.dress(u["id"])
        return out

    @app.get("/api/play/firms")
    async def businesses(u=Depends(user)):
        """What stands in the streets, and who takes people on."""
        return dict(firms=lives.boards())

    @app.post("/api/play/bank")
    async def at_the_bank(u=Depends(user), body=Depends(played)):
        """The card of the city, accounts, deposits and loans of a player."""
        limit("bank" + u["id"], 40, 60, "One thing after the other.")
        return handed(u, body) or doing(bank.do, u["id"], body.get("key"), body)

    @app.post("/api/play/phone")
    async def by_phone(u=Depends(user), body=Depends(played)):
        """Contacts, money and calls. Every word of a call is ready-made, and only people who have swapped numbers reach each other."""
        limit("phone" + u["id"], 30, 60, "One thing after the other.")
        return handed(u, body) or dict(lives.state(lives.on[u["id"]]), phone=doing(phone.do, u["id"], body.get("key"), body), bank=bank.show(u["id"]))

    @app.post("/api/play/goods")
    async def owns(u=Depends(user), body=Depends(played)):
        """Vehicles, homes and fine things that a player buys and sells again."""
        limit("goods" + u["id"], 30, 60, "One thing after the other.")
        return handed(u, body) or dict(goods=doing(goods.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]), bank=bank.show(u["id"]))

    @app.post("/api/play/mission")
    async def on_a_mission(u=Depends(user), body=Depends(played)):
        """Small stories with places to go to. The server makes them, and looks for itself whether a player is there."""
        limit("mission" + u["id"], 40, 60, "One thing after the other.")
        return handed(u, body) or dict(mission=doing(missions.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]))

    @app.post("/api/play/law")
    async def before_the_law(u=Depends(user), body=Depends(played)):
        """A hand in a pocket, a call to the police, the court and the jail. Small by design, and it can be given back."""
        limit("law" + u["id"], 30, 60, "One thing after the other.")
        return handed(u, body) or dict(law=doing(law.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]))

    @app.get("/api/market")
    async def market():
        """What the great houses take, and what a share of each costs. The same for everybody."""
        return shares.board()

    @app.post("/api/play/family")
    async def at_home(u=Depends(user), body=Depends(played)):
        """A family among those who play: who belongs to it, a common purse, children and heirs."""
        limit("family" + u["id"], 40, 60, "One thing after the other.")
        return handed(u, body) or dict(family=doing(family.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]))

    @app.get("/api/economy")
    async def prices():
        """What things cost just now, how that has changed, and what is in the city's purse."""
        return economy.board()

    @app.post("/api/play/economy")
    async def purse(u=Depends(user), body=Depends(played)):
        """His own tax of this week, and help from the city for whoever has nothing."""
        limit("economy" + u["id"], 30, 60, "One thing after the other.")
        return handed(u, body) or dict(economy=doing(economy.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]))

    @app.get("/api/fame")
    async def renown():
        """What the paper writes about those who play, their mayor, and who stands for it."""
        return fame.board()

    @app.post("/api/play/fame")
    async def has_a_say(u=Depends(user), body=Depends(played)):
        """To stand for mayor with a ready-made promise, and to vote: one login, one vote."""
        limit("fame" + u["id"], 30, 60, "One thing after the other.")
        return handed(u, body) or dict(fame=doing(fame.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]))

    @app.post("/api/play/shares")
    async def at_the_market(u=Depends(user), body=Depends(played)):
        """Shares of the great houses, for money of the game."""
        limit("shares" + u["id"], 40, 60, "One thing after the other.")
        return handed(u, body) or dict(market=doing(shares.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]), bank=bank.show(u["id"]))

    @app.post("/api/play/contest")
    async def in_a_contest(u=Depends(user), body=Depends(played)):
        """Teams, races, lane cricket and the list of the richest."""
        limit("contest" + u["id"], 60, 60, "One thing after the other.")
        return handed(u, body) or dict(contest=doing(contests.do, u["id"], body.get("key"), body), **lives.state(lives.on[u["id"]]))

    @app.post("/api/play/folk")
    async def folk(u=Depends(user), body=Depends(played)):
        """What a player does with the people of the city. Every answer is ready-made: no model is asked, whoever they belong to."""
        limit("folk" + u["id"], 30, 60, "One thing after the other.")
        if engine.s["paused"]:
            raise HTTPException(400, "The city is paused.")
        if out := handed(u, body):
            return out
        do, key, who = body.get("do"), body.get("key"), body.get("who")
        deeds = dict(talk=lambda: ties.talk(u["id"], key, who, body.get("say")), give=lambda: ties.give(u["id"], key, who, body.get("n")), buy=lambda: ties.buy(u["id"], key, who), help=lambda: ties.help(u["id"], key, who),
                     hire=lambda: ties.hire(u["id"], key, who), along=lambda: ties.along(u["id"], key, who), part=lambda: ties.part(u["id"], key, who), call=lambda: ties.call(u["id"], key, who))
        if not isinstance(do, str) or do not in deeds:
            raise HTTPException(422, "That was not understood.")
        return doing(deeds[do])

    @app.get("/api/players")
    async def who_plays(id: str | None = None):
        """Everybody who plays right now. For one name: where he is, or only what he is called if he is not here."""
        on = players.who(id)
        if id and not on and (r := lives.by_id(id)):
            return dict(players=[], name=r["self"]["name"])
        return dict(players=on)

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
        for g in [g["id"] for g in engine.s["gone"].values() if g["owner"] == u["id"]]:
            engine.emit("forgotten", None, dict(id=g))
            engine.commit()
            store.erase_private(g)
        engine.snapshot()
        for table in ("connections", "sessions"):
            store.run(f"DELETE FROM {table} WHERE user=?", u["id"])
        pid = (lives.row(u["id"]) or {}).get("id")
        lives.forget(u["id"])
        phone.forget(u["id"], pid)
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
        out = [dict(id=k, name=n, example=m, keys=s, models=[dict(id=x, note=w) for x, w in llm.MODELS.get(k, ())]) for k, (n, _, m, s) in llm.PROVIDERS.items() if c.local or k != "ollama"]
        return out + ([dict(id="fake", name="Practice model (free, not a real AI)", example="demo", keys="", models=[])] if c.local else [])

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
        if body.area and body.area not in layout.AREA:
            raise HTTPException(422, "Choose a part of the city from the list.")
        if sum(a["owner"] == u["id"] for a in engine.s["agents"].values()) >= c.agents_per_user:
            raise HTTPException(409, f"You can have {c.agents_per_user} agents.")
        if any(a["name"].lower() == name.lower() for a in engine.s["agents"].values()):
            raise HTTPException(409, "Someone in the city already has that name. Try another one.")
        limit("new" + u["id"], 6, 86400, "That is enough new agents for today.")
        aid = engine.add_agent(name, sentence, body.salt, u["id"], edits, body.area or None)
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

    @app.post("/api/agents/{aid}/send")
    async def send(body: Send, a=Depends(owned), u=Depends(user)):
        """Sends somebody of mine to an event. No model is asked."""
        limit("tell" + u["id"], 12, 60, "Give them a moment to think.")
        how, why = engine.send(a["id"], body.event, body.play)
        return dict(how=how, why=why)

    @app.get("/api/events/mine")
    async def my_events(event: str = "", u=Depends(user)):
        """For the list of events: what came of those who were sent, and for the event that is open in the list, who of my own people can get there."""
        mine = [a for a in engine.s["agents"].values() if a["owner"] == u["id"]]
        sent = [x for a in mine for x in engine.outings_of(a)]
        on = [m for m in engine.s["meetings"].values() if engine.t < m["until"] and m["id"] in {event, *(x["event"] for x in sent)}]
        return dict(can={m["id"]: {a["id"]: engine.prospect(a, m, m["kind"] in feasts.WATCHES) for a in mine} for m in on}, sent=sent)

    # --- keeping it decent ---
    @app.post("/api/report")
    async def report(body: Report, request: Request, u=Depends(maybe_user)):
        limit("report" + ip_of(request), 5, 3600)
        if body.agent not in engine.s["agents"]:
            raise HTTPException(404, "Nobody here has that name.")
        store.run("INSERT INTO reports(ts,reporter,agent,reason) VALUES(?,?,?,?)", time.time(), u["id"] if u else "visitor", body.agent, clean(body.reason, 300))
        return dict(ok=True)

    @app.get("/api/admin/door")
    async def admin_door(request: Request, u=Depends(maybe_user)):
        """Does this browser already have the right to come in, and is there a key at all?"""
        return dict(open=has_pass(request) or bool(not c.admin_key and u and u["admin"]), key=bool(c.admin_key))

    @app.post("/api/admin/open")
    async def admin_open(body: AdminKey, request: Request):
        limit("admin" + ip_of(request), 5, 900, "Too many wrong tries. Wait fifteen minutes.")
        limit("admin-all", 40, 3600, "Too many tries. Wait an hour.")
        ok = hmac.compare_digest(hashlib.sha256(body.key.strip().encode()).digest(), hashlib.sha256((c.admin_key or secrets.token_hex(16)).encode()).digest())
        if not c.admin_key or not ok:
            store.audit("-", "admin key refused", ip_of(request))
            await asyncio.sleep(.6)
            raise HTTPException(401, "That key does not open this door." if c.admin_key else "No admin key is set on the server. Put UNSCRIPTIA_ADMIN_KEY into .env and restart.")
        rate.hits.pop("admin" + ip_of(request), None)
        store.audit("key", "admin opened", ip_of(request))
        r = JSONResponse(dict(ok=True))
        r.set_cookie(admin_cookie, pass_for(int(time.time()) + 12 * 3600), max_age=12 * 3600, httponly=True, samesite="strict", secure=not c.local, path="/")
        return r

    @app.post("/api/admin/close")
    async def admin_close():
        r = JSONResponse(dict(ok=True))
        r.delete_cookie(admin_cookie, path="/", secure=not c.local, httponly=True, samesite="strict")
        return r

    def makers():
        return {x["id"]: x for x in store.all("SELECT id,name,banned,created FROM users")}

    @app.get("/api/admin")
    async def admin_page(u=Depends(admin)):
        reports = store.all("SELECT * FROM reports WHERE state='open' ORDER BY id DESC LIMIT 50")
        for r in reports:
            a = engine.s["agents"].get(r["agent"])
            r.update(name=a["name"] if a else "gone", lines=[x["text"] for x in a["lines"][-5:]] if a else [])
        who = makers()
        per = {}
        for a in engine.s["agents"].values():
            if a["owner"]:
                per[a["owner"]] = per.get(a["owner"], 0) + 1
        plays = {x["user"]: json.loads(x["self"])["name"] for x in store.all("SELECT user,self FROM players")}
        return dict(paused=engine.s["paused"], viewers=hub.count(), reports=reports, world=store.used(today(), "world"), council=council.status(), files=files.say(), now=engine.t,
                    agents=[dict(card(a), resident=a["resident"], maker=who.get(a["owner"], {}).get("name", "") if a["owner"] else "", owner=a["owner"]) for a in engine.s["agents"].values()],
                    users=[dict(id=x["id"], name=x["name"], banned=bool(x["banned"]), created=x["created"], plays=plays.get(x["id"], ""), agents=per.get(x["id"], 0), usd=round(store.used(today(), "user:" + x["id"])["usd"], 6)) for x in who.values()],
                    things=[dict(id=x["id"], name=x["name"], maker=x["maker"]) for x in engine.s["things"].values()],
                    audit=store.all("SELECT ts,user,action,target FROM audit ORDER BY id DESC LIMIT 40"))

    @app.get("/api/admin/agents/{aid}")
    async def admin_agent(aid: str, before: int | None = None, after: int = 0, only: str = "", u=Depends(admin)):
        """Everything about one agent except two things: the owner's AI key, and the private messages between the owner and the agent."""
        a = engine.s["agents"].get(aid)
        if not a:
            raise HTTPException(404, "Nobody here has that name.")
        m = store.mind(aid) or dict(connections=[], ai_on=0, max_calls=0, max_usd=0)
        models = [x for x in (store.connection(i, a["owner"]) for i in m["connections"]) if x] if a["owner"] else []
        owner = makers().get(a["owner"])
        return dict(log_of(a, before, False, after, only), sentence=a["sentence"], backstory=a["backstory"], dream=a["dream"], traits=a["traits"], items=a["items"], plan=a["plan"], project=a["project"], promise=promise(aid), diary=a["diary"][-5:],
                    home=layout.AREA[layout.HOMES[a["home"]]["area"]]["name"], record=a["record"], memories=[x["text"] for x in reversed(a["memories"]) if not x.get("guide")][:20], bonds=social.bonds_of(engine.s, aid),
                    maker=dict(id=owner["id"], name=owner["name"], banned=bool(owner["banned"]), created=owner["created"]) if owner else None, models=[dict(provider=x["provider"], model=x["model"]) for x in models],
                    limits=dict(ai_on=bool(m["ai_on"]), max_calls=m["max_calls"], max_usd=m["max_usd"]), made=[x["name"] for x in engine.s["things"].values() if x["owner"] == aid], said=[dict(t=x["t"], text=x["text"]) for x in a["lines"][-12:]])

    @app.post("/api/admin")
    async def admin_do(body: AdminAction, u=Depends(admin)):
        a, t = engine.s["agents"].get(body.target), body.target
        if body.action in ("pause", "resume"):
            engine.emit("paused", None, dict(paused=body.action == "pause"))
        elif body.action == "close_report":
            store.run("UPDATE reports SET state='closed' WHERE id=?", t)
        elif body.action == "remove_thing":
            engine.emit("thing_removed", None, dict(id=t))
        elif body.action == "unban":
            if not store.run("UPDATE users SET banned=0 WHERE id=?", t):
                raise HTTPException(404, "Nobody has that account.")
        elif not a:
            raise HTTPException(404, "Nobody here has that name.")
        elif body.action in ("hide", "show"):
            engine.end_talk(t)
            engine.emit("agent_edited", t, dict(hidden=body.action == "hide"))
        elif body.action in ("stop", "go"):
            engine.stop_agent(t, body.action == "stop")
        elif body.action in ("block", "unblock"):  # blocked: stopped, thinks nothing, and nobody can see it
            engine.stop_agent(t, body.action == "block")
            if a["hidden"] != (body.action == "block"):
                engine.emit("agent_edited", t, dict(hidden=body.action == "block"))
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
        q.put_nowait(json.dumps(dict(hello=state.public_state(engine.s, engine.t), viewers=hub.count() + 1, players=len(players.on)), separators=(",", ":"), ensure_ascii=False))
        if air := planes.latest():
            q.put_nowait(air)
        hub.viewers[q] = (u["id"] if u else None, ip)

        async def send():
            while (text := await q.get()) is not None:
                await ws.send_text(text)
                hub.sent += len(text.encode())
            await ws.close(1013)

        async def listen():
            while True:
                text = await ws.receive_text()  # most have nothing to say here: only pings. Those who play say where they are
                if not rate.allow("ping" + str(id(q)), 170, 60) or text != "." and not players.hear(q, u and u["id"], text):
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
            players.gone(q)
            rate.hits.pop("ping" + str(id(q)), None)

    # --- the real map: small files that were packed when the map was made ---
    tiles, tile_name = ROOT / "web" / "public" / "city", re.compile(r"-?\d{1,4}_-?\d{1,4}\.bin|(lines|find)\.json")
    if not tiles.exists():
        tiles = ROOT / "web" / "dist" / "city"

    @app.get("/city/{version}/{name}")
    async def city(version: str, name: str):
        f = tiles / layout.CITY["v"] / name
        if version != layout.CITY["v"] or not tile_name.fullmatch(name) or not f.is_file():
            return JSONResponse(dict(detail="Not found."), 404)
        return FileResponse(f, media_type="application/json" if name.endswith("json") else "application/octet-stream", headers={"Content-Encoding": "gzip", "Cache-Control": "public, max-age=31536000, immutable"})

    # --- the bus routes: small packed files as well, made by tools/city/buses.py ---
    routes, route_name = ROOT / "web" / "public" / "bus", re.compile(r"[0-9a-f]{8}/-?\d{1,3}_-?\d{1,3}\.json")
    if not routes.exists():
        routes = ROOT / "web" / "dist" / "bus"

    @app.get("/bus/{version}/{name}")
    async def bus(version: str, name: str):
        if not route_name.fullmatch(f"{version}/{name}") or not (routes / version / name).is_file():
            return JSONResponse(dict(detail="Not found."), 404)
        return FileResponse(routes / version / name, media_type="application/json", headers={"Content-Encoding": "gzip", "Cache-Control": "public, max-age=31536000, immutable"})

    # --- the rooms that one can go into: a small packed plan each, made by tools/city/inside.py ---
    rooms, plan_name = ROOT / "web" / "public" / "inside", re.compile(r"[0-9a-f]{10}/[a-z0-9_]{2,40}\.json")
    if not rooms.exists():
        rooms = ROOT / "web" / "dist" / "inside"

    @app.get("/inside/{version}/{name}")
    async def inside(version: str, name: str):
        if not plan_name.fullmatch(f"{version}/{name}") or not (rooms / version / name).is_file():
            return JSONResponse(dict(detail="Not found."), 404)
        return FileResponse(rooms / version / name, media_type="application/json", headers={"Content-Encoding": "gzip", "Cache-Control": "public, max-age=31536000, immutable"})

    # --- pictures of the city from above, for those who fly: made by tools/city/above.py ---
    skies, sheet_name = ROOT / "web" / "public" / "above", re.compile(r"[0-9a-f]{10}/-?\d{1,3}_-?\d{1,3}\.webp")
    if not skies.exists():
        skies = ROOT / "web" / "dist" / "above"

    @app.get("/above/{version}/{name}")
    async def above(version: str, name: str):
        if not sheet_name.fullmatch(f"{version}/{name}") or not (skies / version / name).is_file():
            return JSONResponse(dict(detail="Not found."), 404)
        return FileResponse(skies / version / name, media_type="image/webp", headers={"Cache-Control": "public, max-age=31536000, immutable"})

    # --- photo textures of walls and roads (CC0, listed in docs/ASSETS.md) ---
    photos, photo_name = ROOT / "web" / "public" / "tex", re.compile(r"[a-z]{1,12}\d{0,2}(-[ns])?\.webp")
    if not photos.exists():
        photos = ROOT / "web" / "dist" / "tex"

    @app.get("/tex/{name}")
    async def photo(name: str):
        if not photo_name.fullmatch(name) or not (photos / name).is_file():
            return JSONResponse(dict(detail="Not found."), 404)
        return FileResponse(photos / name, media_type="image/webp", headers={"Cache-Control": "public, max-age=604800"})

    # --- the web page ---
    dist = ROOT / "web" / "dist"
    if (dist / "assets").exists():
        from starlette.middleware.gzip import GZipMiddleware
        app.add_middleware(GZipMiddleware, minimum_size=1000)
        app.mount("/assets", packed_files(dist / "assets"))

        # What search engines, AI assistants, phones and link previews ask for by name.
        plain = {"robots.txt": "text/plain; charset=utf-8", "llms.txt": "text/plain; charset=utf-8", "sitemap.xml": "application/xml", "manifest.webmanifest": "application/manifest+json", "share.jpg": "image/jpeg",
                 "icon.svg": "image/svg+xml", "icon-192.png": "image/png", "icon-512.png": "image/png", "icon-maskable.png": "image/png", "apple-touch-icon.png": "image/png"}

        @app.api_route("/{path:path}", methods=["GET", "HEAD"])
        async def page(path: str):
            if path.startswith("api/"):
                raise HTTPException(404, "Not found.")
            name = "icon-192.png" if path == "favicon.ico" else path
            if name in plain and (dist / name).is_file():
                return FileResponse(dist / name, media_type=plain[name], headers={"Cache-Control": f"public, max-age={3600 if name.endswith(('txt', 'xml', 'webmanifest')) else 86400}"})
            if re.search(r"\.[a-z0-9]{2,5}$", path, re.I):  # a file that is not there, and not the page under another name
                raise HTTPException(404, "Not found.")
            return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache", **({"X-Robots-Tag": "noindex"} if path else {})})
    return app
