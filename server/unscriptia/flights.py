"""Real aircraft over Mumbai: one question for all viewers, asked now and then, and only while somebody watches.

Source: adsb.lol, data under the ODbL 1.0; without a key 500 requests a day for one address, then 429 with Retry-After (www.adsb.lol/docs/open-data/api).
We stay at 400 a day. Whatever goes wrong here, the city goes on: then browsers show the aircraft of their own model.
"""
import asyncio
import json
import logging
import math
import re
import time

from .models import safenet

log = logging.getLogger("unscriptia")
LAT, LON, REACH = 19.0895, 72.8660, 60  # the middle of the airport, and kilometres around it
GAP, PER_DAY, KEEP = 216, 400, 540  # seconds between two questions; questions a day; for how many seconds an answer is good
MOST, BYTES = 40, 2_000_000
CALL, KIND = re.compile(r"[A-Z0-9]{2,8}"), re.compile(r"[A-Z0-9]{2,4}")


def _num(v, lo, hi, default=None):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi else default


def read(data):
    """The aircraft of an answer, the nearest first: [id, call sign, type, lat, lon, height in m, metres a second, track, climb in m/s, seconds since it was seen]."""
    out = []
    for a in data.get("ac") or []:
        if not isinstance(a, dict) or re.match(r"[BCD]|A7", str(a.get("category") or "")):
            continue  # no gliders, balloons, vehicles and helicopters: we have no shape for them
        if isinstance(a.get("dbFlags"), int) and a["dbFlags"] & 13:
            continue  # military, or the owner asked for privacy
        lat, lon, seen = _num(a.get("lat"), -90, 90), _num(a.get("lon"), -180, 180), _num(a.get("seen_pos"), 0, 60, 0.0)
        speed, track = _num(a.get("gs"), 0, 700), _num(a.get("track", a.get("true_heading")), 0, 360)
        ground = a.get("alt_baro") == "ground"
        high = 0.0 if ground else _num(a.get("alt_geom"), -1500, 60000, _num(a.get("alt_baro"), -1500, 60000))
        if None in (lat, lon, speed, track, high) or isinstance(a.get("seen_pos"), (int, float)) and a["seen_pos"] > 60:
            continue
        far = math.hypot((lat - LAT) * 111.2, (lon - LON) * 111.2 * math.cos(math.radians(LAT)))
        hex_, call, kind = str(a.get("hex", "")).lower(), str(a.get("flight") or "").strip().upper(), str(a.get("t") or "").strip().upper()
        if far > REACH or not re.fullmatch(r"~?[0-9a-f]{6}", hex_) or ground and speed < 50:
            continue  # who taxies or stands is not shown
        climb = _num(a.get("baro_rate", a.get("geom_rate")), -12000, 12000, 0.0)
        out.append((far, [hex_, call if CALL.fullmatch(call) else "", kind if KIND.fullmatch(kind) else "", round(lat, 5), round(lon, 5), 0 if ground else max(1, round(high * .3048)), round(speed * .5144, 1), round(track, 1), round(climb * .00508, 1), round(seen, 1)]))
    return [q for _, q in sorted(out, key=lambda q: (q[0], q[1][0]))[:MOST]]


class Flights:
    def __init__(self, config, hub, engine, client=None, clock=time.time):
        self.on, self.url = config.flights, config.flights_url.rstrip("/")
        self.hub, self.engine, self.clock = hub, engine, clock
        self.client = client or (lambda: safenet.client(config.local, timeout=8))
        # Who asks: the public address of this site, nothing else.
        self.agent = f"Unscriptia (+{config.origin})" if config.origin else "Unscriptia (private copy)"
        self.file = config.data / "flights.json"
        self.text, self.at, self.fails, self.next, self.day, self.count = None, 0.0, 0, 0.0, 0, 0
        try:  # a restart does not begin a new day
            old = json.loads(self.file.read_text())
            self.next, self.day, self.count = min(float(old["next"]), clock() + 86400), int(old["day"]), int(old["count"])
        except (OSError, ValueError, KeyError, TypeError):
            pass

    def latest(self):
        """For somebody who has just come: the last answer, while it is good."""
        return self.text if self.text and self.clock() - self.at < KEEP else None

    def due(self):
        now = self.clock()
        if int(now // 86400) != self.day:
            self.day, self.count = int(now // 86400), 0
        return self.on and now >= self.next and self.count < PER_DAY and self.hub.count() > 0

    async def ask(self):
        now, wait = self.clock(), GAP
        self.count += 1
        self.next = now + GAP  # also when we are stopped in the middle
        try:
            async with self.client() as c, c.stream("GET", f"{self.url}/v2/lat/{LAT}/lon/{LON}/dist/{math.ceil(REACH / 1.852)}", headers={"User-Agent": self.agent, "Accept": "application/json"}) as r:
                if r.status_code == 429:
                    after = r.headers.get("Retry-After", "")
                    wait = max(GAP, min(86400, int(after) + 5)) if after.isdigit() else 3600
                    raise OSError("asked too often")
                if r.status_code != 200:
                    raise OSError(f"answer {r.status_code}")
                body = b""
                async for part in r.aiter_bytes():
                    body += part
                    if len(body) > BYTES:
                        raise OSError("the answer is too long")
            planes = await asyncio.to_thread(lambda: read(json.loads(body)))
            self.text, self.at, self.fails = json.dumps(dict(planes=dict(t=round(self.engine.t, 1), ac=planes)), separators=(",", ":")), self.clock(), 0
            for q in list(self.hub.viewers):
                self.hub.put(q, self.text)
        except Exception as e:  # no connection, no answer, or one that makes no sense
            self.fails += 1
            wait = max(wait, min(3600, GAP * 2 ** self.fails))
            log.warning("no flights: %s; next try in %d minutes", type(e).__name__ if not isinstance(e, OSError) else e, wait // 60)
        self.next = now + wait
        try:
            self.file.write_text(json.dumps(dict(next=self.next, day=self.day, count=self.count)))
        except OSError:
            pass

    async def run(self):
        while self.on:
            if self.due():
                try:
                    await asyncio.wait_for(self.ask(), 20)
                except asyncio.TimeoutError:
                    self.next = self.clock() + GAP * 4
            await asyncio.sleep(5)
