"""Real aircraft: with a made-up server and a clock that stands still. The real one is never asked."""
import asyncio
import json
from pathlib import Path

import httpx
import pytest
from conftest import Config
from fastapi.testclient import TestClient

from unscriptia import flights
from unscriptia.api.app import create_app

SAMPLE = {"ac": [
    {"hex": "800abc", "type": "adsb_icao", "flight": "AIC101  ", "r": "VT-XXX", "t": "A20N", "alt_baro": 2300, "alt_geom": 2400, "gs": 140.2, "track": 270.4, "baro_rate": -704, "category": "A3", "lat": 19.0893, "lon": 72.9421, "seen_pos": 1.2, "seen": .3},
    {"hex": "800abd", "flight": "IGO55", "t": "A21N", "alt_baro": "ground", "gs": 90.0, "track": 272.0, "category": "A3", "lat": 19.0897, "lon": 72.8790, "seen_pos": .4},
    {"hex": "800abe", "flight": "TAXI1", "t": "A320", "alt_baro": "ground", "gs": 12.0, "track": 100.0, "lat": 19.0931, "lon": 72.8650, "seen_pos": .4},
    {"hex": "800abf", "flight": "HELI1", "t": "B06", "alt_baro": 900, "gs": 80.0, "track": 10.0, "category": "A7", "lat": 19.05, "lon": 72.85, "seen_pos": 2},
    {"hex": "800ac0", "flight": "ARMY1", "t": "C130", "alt_baro": 9000, "gs": 250.0, "track": 10.0, "dbFlags": 1, "lat": 19.05, "lon": 72.85, "seen_pos": 2},
    {"hex": "800ac1", "flight": "OLD1", "alt_baro": 9000, "gs": 250.0, "track": 10.0, "lat": 19.05, "lon": 72.85, "seen_pos": 400},
    {"hex": "800ac2", "flight": "FAR1", "alt_baro": 9000, "gs": 250.0, "track": 10.0, "lat": 20.5, "lon": 72.85, "seen_pos": 1},
    {"hex": "800ac3", "flight": "<b>x</b>", "t": "../..", "alt_baro": 31000, "gs": 440.0, "track": 200.0, "lat": 19.30, "lon": 72.95, "seen_pos": 5},
    {"hex": "zz", "gs": 440.0, "track": 200.0, "alt_baro": 31000, "lat": 19.30, "lon": 72.95}, {"hex": "800ac4"}, "nonsense", None], "msg": "No error", "now": 1, "total": 8}


def test_an_answer_becomes_a_short_clean_list():
    out = flights.read(SAMPLE)
    assert [q[1] for q in out] == ["IGO55", "AIC101", ""]
    assert out[1] == ["800abc", "AIC101", "A20N", 19.0893, 72.9421, 732, 72.1, 270.4, -3.6, 1.2]
    assert out[0][5] == 0 and out[2][:3] == ["800ac3", "", ""] and "<" not in json.dumps(out)
    assert flights.read({}) == flights.read({"ac": None}) == []
    many = {"ac": [dict(SAMPLE["ac"][0], hex=f"8{i:05x}") for i in range(300)]}
    assert len(flights.read(many)) == flights.MOST and len(json.dumps(flights.read(many))) < 4000


class Engine:
    t = 500.0


class Hub:
    def __init__(self, n=1):
        self.viewers, self.got = {i: None for i in range(n)}, []

    def count(self):
        return len(self.viewers)

    def put(self, q, text):
        self.got.append(json.loads(text))


@pytest.fixture
def service(tmp_path):
    asked, now = [], [1_800_000_000.0]

    def build(answer, viewers=1, **kw):
        def handle(request):
            asked.append(request)
            r = answer(len(asked)) if callable(answer) else answer
            if isinstance(r, Exception):
                raise r
            return r
        c = Config(data=tmp_path, flights=True, origin="https://town.example.com", **kw)
        f = flights.Flights(c, Hub(viewers), Engine(), lambda: httpx.AsyncClient(transport=httpx.MockTransport(handle)), lambda: now[0])
        return f, asked, now
    return build


def step(f, now, seconds, dt=5):
    """What run() does, without waiting."""
    async def go():
        for _ in range(int(seconds / dt)):
            if f.due():
                await f.ask()
            now[0] += dt
    asyncio.run(go())


def test_one_question_for_everybody_and_never_too_many(service):
    f, asked, now = service(httpx.Response(200, json=SAMPLE), viewers=50)
    step(f, now, 60)
    assert len(asked) == 1 and len(f.hub.got) == 50 and f.hub.got[0]["planes"]["t"] == 500 and len(f.hub.got[0]["planes"]["ac"]) == 3
    r = asked[0]
    assert r.url.path == "/v2/lat/19.0895/lon/72.866/dist/33" and r.headers["user-agent"] == "Unscriptia (+https://town.example.com)" and "authorization" not in r.headers
    step(f, now, 86400, 30)
    assert 300 < len(asked) <= flights.PER_DAY + 1
    n = len(asked)
    f.hub.viewers.clear()
    step(f, now, 7200)
    assert len(asked) == n and f.latest() is None  # nobody watches: nobody asks, and old news is not told


def test_the_daily_limit_holds_over_a_restart(service):
    f, asked, now = service(httpx.Response(200, json=SAMPLE))
    f.day, f.count = int(now[0] // 86400), flights.PER_DAY - 1
    step(f, now, 1000)
    assert len(asked) == 1
    again, asked2, now2 = service(httpx.Response(200, json=SAMPLE))
    step(again, now2, 3600)
    assert not asked2[1:] and again.count == flights.PER_DAY
    now2[0] = (int(now2[0] // 86400) + 1) * 86400.0  # the next day begins
    step(again, now2, 60)
    assert again.count == 1


def test_it_waits_longer_after_every_failure(service):
    f, asked, now = service(lambda n: [httpx.ConnectError("no"), httpx.Response(500), httpx.Response(200, text="<html>"), httpx.Response(200, json=[1]), httpx.Response(302, headers={"Location": "http://127.0.0.1/"})][(n - 1) % 5])
    step(f, now, 4 * 3600)
    assert 4 <= len(asked) <= 8 and f.text is None and not f.hub.got


def test_it_obeys_retry_after(service):
    f, asked, now = service(lambda n: httpx.Response(429, headers={"Retry-After": "7200"}) if n == 1 else httpx.Response(200, json=SAMPLE))
    step(f, now, 7000)
    assert len(asked) == 1
    step(f, now, 300)
    assert len(asked) == 2 and f.latest() and f.fails == 0


def test_a_huge_answer_is_refused(service):
    f, asked, now = service(httpx.Response(200, content=b"x" * (flights.BYTES + 10)))
    step(f, now, 10)
    assert asked and f.text is None


def test_it_is_off_on_ones_own_computer_and_on_for_a_public_site(monkeypatch):
    assert not Config().flights
    monkeypatch.setenv("UNSCRIPTIA_MODE", "public")
    assert Config().flights and Config().flights_url == "https://api.adsb.lol"
    monkeypatch.setenv("UNSCRIPTIA_FLIGHTS", "0")
    assert not Config().flights


def test_a_new_viewer_gets_the_last_answer_and_the_bus_files_are_served(tmp_path, monkeypatch):
    monkeypatch.setattr(flights.Flights, "latest", lambda self: '{"planes":{"t":1.0,"ac":[]}}')
    with TestClient(create_app(Config(data=tmp_path, warm_days=0))) as c:
        with c.websocket_connect("/ws") as ws:
            assert "hello" in ws.receive_json() and ws.receive_json() == dict(planes=dict(t=1.0, ac=[]))
        base = flights.__file__.rsplit("server", 1)[0] + "web/public/bus"
        import os
        v = os.listdir(base)[0]
        name = sorted(os.listdir(f"{base}/{v}"))[0]
        r = c.get(f"/bus/{v}/{name}")
        assert r.status_code == 200 and set(r.json()) == {"r", "p", "s"} and "immutable" in r.headers["cache-control"]
        assert c.get(f"/bus/{v}/../../../README.md").status_code == 404 and c.get(f"/bus/00000000/{name}").status_code == 404


def test_the_pictures_from_above_are_served_and_nothing_else(tmp_path):
    folder = next(p for p in (Path(__file__).resolve().parents[2] / "web" / "public" / "above").iterdir() if p.is_dir())
    with TestClient(create_app(Config(data=tmp_path, warm_days=0))) as c:
        r = c.get(f"/above/{folder.name}/{next(folder.iterdir()).name}")
        assert r.status_code == 200 and r.headers["content-type"] == "image/webp" and "immutable" in r.headers["cache-control"]
        for bad in ("none.webp", "..%2f..%2findex.html", "1_1.png", "99_99.webp"):
            assert c.get(f"/above/{folder.name}/{bad}").status_code == 404
        assert c.get("/above/0000000000/" + next(folder.iterdir()).name).status_code == 404
