"""The real weather, with a made-up weather service. No test asks a real one."""
import asyncio
import datetime as dt
import email.utils
import gzip
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import Config
from unscriptia.world import outside, state

NOW = 1_798_000_000 // 3600 * 3600 + 600


def forecast(at=NOW, n=6, mm=0.0, sign="cloudy", temp=27.4, cloud=80.0, fog=0.0, wind=3.2):
    """An answer in the documented form of Locationforecast 2.0 (complete)."""
    series = [dict(time=dt.datetime.fromtimestamp(at // 3600 * 3600 + 3600 * k, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), data=dict(
        instant=dict(details=dict(air_pressure_at_sea_level=1012.1, air_temperature=temp + k, cloud_area_fraction=cloud, fog_area_fraction=fog, relative_humidity=71.0, wind_from_direction=310.2, wind_speed=wind)),
        next_1_hours=dict(summary=dict(symbol_code=sign), details=dict(precipitation_amount=mm)))) for k in range(n)]
    del series[-1]["data"]["next_1_hours"]
    return dict(type="Feature", geometry=dict(type="Point", coordinates=[72.8777, 19.076, 8]), properties=dict(meta=dict(updated_at="x", units={}), timeseries=series))


class Service:
    """Answers what it is told to, and remembers who asked."""

    def __init__(self):
        me, self.asked, self.plan = self, [], []

        class Answer(BaseHTTPRequestHandler):
            def do_GET(self):
                me.asked.append(dict(self.headers, path=self.path))
                status, head, body, slow = me.plan[min(len(me.asked), len(me.plan)) - 1]
                time.sleep(slow)
                try:
                    self.send_response(status)
                    for k, v in head.items():
                        self.send_header(k, v)
                    self.end_headers()
                    self.wfile.write(body)
                except OSError:
                    pass

            def log_message(self, *a):
                pass
        self.server = HTTPServer(("127.0.0.1", 0), Answer)
        self.url = f"http://127.0.0.1:{self.server.server_port}/complete?lat=19.076&lon=72.8777"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def says(self, data=None, status=200, expires=1900, slow=0, zipped=False, **head):
        body = data if isinstance(data, bytes) else json.dumps(data).encode() if data is not None else b""
        head = {"Expires": email.utils.formatdate(NOW + expires, usegmt=True), "Last-Modified": "Sat, 26 Dec 2026 20:00:00 GMT", **{k.replace("_", "-"): v for k, v in head.items()}}
        self.plan.append((status, dict(head, **({"Content-Encoding": "gzip"} if zipped else {})), gzip.compress(body) if zipped else body, slow))
        return self


@pytest.fixture
def service():
    s = Service()
    yield s
    s.server.shutdown()
    s.server.server_close()


class Clock:
    t = NOW

    def __call__(self):
        return self.t


def source(service, **more):
    c = Clock()
    return outside.Source("The weather", service.url, outside.hours, "Unscriptia/test https://unscriptia.example", clock=c, **more), c


def look(s):
    return asyncio.run(s.look())


@pytest.mark.parametrize("said,ours", [
    (dict(mm=2.4, sign="rain"), "rain"), (dict(mm=0.0, sign="lightrainshowers_night"), "rain"), (dict(sign="fog", fog=70.0), "fog"), (dict(sign="fog"), "fog"), (dict(sign="partlycloudy_day", fog=30.0), "fog"),
    (dict(sign="cloudy", cloud=80.0), "cloudy"), (dict(sign="clearsky_day", cloud=5.0), "clear"), (dict(sign="fair_night", cloud=25.0), "clear")])
def test_the_forecast_becomes_our_weather(service, said, ours):
    s, _ = source(service.says(forecast(**said), zipped=True))
    assert look(s)
    w = outside.weather_now(s)
    assert w["weather"] == ours and w["temp"] == 27 and w["wind"] == 3 and 0 <= w["much"] <= 1


def test_heavy_rain_is_stronger_than_a_drizzle(service):
    one, two = (outside.hours(forecast(mm=mm, sign="rain"))[0][1]["much"] for mm in (.2, 7.0))
    assert one < .4 < .9 <= two


def test_it_keeps_to_the_rules_of_the_service(service):
    service.says(forecast(), expires=2700).says(status=304, expires=2700).says(forecast(temp=31.0))
    s, clock = source(service)
    assert look(s) and not look(s) and len(service.asked) == 1, "never again before Expires"
    clock.t += 2699
    assert not look(s) and len(service.asked) == 1
    clock.t = s.next + 1
    assert clock.t > NOW + 2700
    assert not look(s) and len(service.asked) == 2 and s.fails == 0 and outside.weather_now(s), "304: what we have still holds"
    first, second = service.asked
    assert "If-Modified-Since" not in first and second["If-Modified-Since"] == "Sat, 26 Dec 2026 20:00:00 GMT"
    assert first["User-Agent"] == "Unscriptia/test https://unscriptia.example" and first["path"].endswith("lat=19.076&lon=72.8777")
    clock.t = s.next + 1
    assert look(s) and outside.weather_now(s)["temp"] in (31, 32)


def test_the_pause_is_half_an_hour_even_when_expires_is_short(service):
    s, clock = source(service.says(forecast(), expires=5))
    look(s)
    assert s.next >= clock.t + 1800


def test_the_hours_go_on_without_a_new_answer(service):
    s, clock = source(service.says(forecast(n=5)))
    look(s)
    clock.t += 2 * 3600
    assert outside.weather_now(s)["temp"] == 29
    clock.t += 5 * 3600
    assert outside.weather_now(s) is None, "the forecast has ended"


@pytest.mark.parametrize("status,head,at_least", [(403, {}, 86000), (429, {}, 3600), (429, {"Retry_After": "9000"}, 9000), (500, {}, 600), (302, {"Location": "http://127.0.0.1:1/"}, 600)])
def test_after_a_refusal_it_stays_away(service, status, head, at_least):
    s, clock = source(service.says(status=status, **head))
    assert not look(s) and s.value is None and s.next >= clock.t + at_least
    clock.t += 599
    assert not look(s) and len(service.asked) == 1


def test_failures_wait_longer_every_time_and_a_success_forgets_them(service):
    service.says(status=500).says(status=500).says(b"<html>busy</html>").says(forecast())
    s, clock = source(service)
    pauses = []
    for _ in range(3):
        look(s)
        pauses.append(s.next - clock.t)
        clock.t = s.next + 1
    assert pauses[0] < pauses[1] < pauses[2] < 21700
    assert look(s) and s.fails == 0


@pytest.mark.parametrize("body", [b"", b"not json", b"[]", b"{}", json.dumps(dict(properties=dict(timeseries=[]))).encode(), json.dumps(forecast(temp=4000.0)).encode(), json.dumps(forecast(mm=-3.0)).encode(), b"9" * 100])
def test_nonsense_changes_nothing(service, body):
    s, clock = source(service.says(forecast(sign="fog")).says(body))
    look(s)
    clock.t = s.next + 1
    assert not look(s) and s.fails == 1 and outside.weather_now(s)["weather"] == "fog"


def test_an_answer_that_is_too_long_is_not_read(service, monkeypatch):
    monkeypatch.setattr(outside, "MOST", 1000)
    s, _ = source(service.says(b"x" * 5000))
    assert not look(s) and s.value is None


def test_a_slow_service_never_holds_the_city(service):
    s, _ = source(service.says(forecast(), slow=1.2), timeout=.4)

    async def both():
        beats, task = [], asyncio.create_task(s.look())
        while not task.done():
            t = time.perf_counter()
            await asyncio.sleep(.01)
            beats.append(time.perf_counter() - t)
        return await task, max(beats)
    got, worst = asyncio.run(both())
    assert got is False and worst < .2 and s.fails == 1


def test_it_is_off_without_a_public_address_or_by_the_setting(tmp_path):
    c = Config(data=tmp_path, real_weather=1)
    assert outside.sky(c, "v") is None, "nobody asks from a computer at home"
    c.origin = "https://unscriptia.example"
    assert outside.sky(c, "abcdef0123456789").agent == "Unscriptia/abcdef012345 https://unscriptia.example" and "lat=19.076&lon=72.8777" in outside.sky(c, "v").url
    c.real_weather = 0
    assert outside.sky(c, "v") is None


# --- in the city ---
def test_the_town_shows_it_and_goes_on_alone_when_it_ends(make):
    e = make()
    e.outside = dict(weather="fog", much=.7, temp=22, wind=1)
    e.tick(1)
    assert e.s["weather"] == "fog" and e.s["air"] == dict(much=.7, temp=22, wind=1)
    n = sum(x["type"] == "weather" for x in e.store.events(0))
    for _ in range(4000):
        e.tick(1)
    assert sum(x["type"] == "weather" for x in e.store.events(0)) == n and e.s["weather"] == "fog", "one event, and no weather of our own in between"
    e.outside = None
    for _ in range(800):
        e.tick(1)
    assert e.s["air"], "a short silence changes nothing"
    for _ in range(9000):
        e.tick(1)
    assert e.s["air"] is None and len([x for x in e.store.events(0) if x["type"] == "weather"]) >= n + 2, "and then the town has its own again"
    s = state.upgrade(state.new_state())
    for ev in e.store.events(0):
        state.apply(s, ev)
    assert s == e.s


def test_the_page_gets_it(tmp_path, service):
    began = int(time.time())
    s = service.says(forecast(at=began, sign="rain", mm=3.0))
    app = create_app(Config(data=tmp_path, warm_days=0, origin="https://testserver", weather_url=s.url, real_weather=1))
    with TestClient(app, base_url="https://testserver") as c:
        for _ in range(80):
            time.sleep(.1)
            if app.state.engine.s["air"]:
                break
        with c.websocket_connect("wss://testserver/ws", headers=dict(origin="https://testserver")) as ws:
            hello = json.loads(ws.receive_text())["hello"]
        assert hello["weather"] == "rain" and hello["air"]["temp"] - 27 in (0, int(time.time()) // 3600 - began // 3600) and len(service.asked) == 1  # it gets a degree warmer with every hour, and the hour may turn meanwhile
