"""What the city learns from the real world outside: now the weather of Mumbai.

A Source asks one address, once for everybody and rarely. The request runs in a thread, so the city never waits for it.
It keeps to what open services ask for: say who asks, never ask again before Expires, use If-Modified-Since, and stay away after a refusal.
When nothing comes, `value` is None after a while and the city goes on as if there were no source.

How to use it: s = Source("name", url, read, agent); every minute `await s.look()`; then use s.value.
"""
import asyncio
import datetime as dt
import email.utils
import gzip
import io
import json
import logging
import random
import time
import urllib.error
import urllib.request

log = logging.getLogger("unscriptia")
MOST = 3_000_000  # bytes of one answer


class _Stay(urllib.request.HTTPRedirectHandler):
    """An answer that sends us to another address is an error: only the address that was chosen is asked."""

    def redirect_request(self, *a, **k):
        return None


class Source:
    def __init__(self, name, url, read, agent, every=1800, timeout=8, keep=12 * 3600, clock=time.time):
        """read: turns the parsed JSON into the value, and raises an error for nonsense. keep: seconds that a value is good for."""
        self.name, self.url, self.read, self.agent, self.every, self.timeout, self.keep, self.clock = name, url, read, agent, every, timeout, keep, clock
        self.at, self.next, self.fails, self.changed, self.last, self.busy, self.why = 0.0, 0.0, 0, "", None, False, ""

    @property
    def value(self):
        return self.last if self.last is not None and self.clock() - self.at < self.keep else None

    def note(self):
        """What a restart must not forget: a new release is no reason to ask a free service again before it is time."""
        return json.dumps(dict(url=self.url, at=self.at, next=self.next, fails=self.fails, why=self.why, last=self.last))

    def recall(self, text):
        """Goes on where the note ends. A note about another question, or one that cannot be read, counts for nothing."""
        try:
            n = json.loads(text)
            if n["url"] == self.url and n["next"] < self.clock() + 8 * 86400:
                self.at, self.next, self.fails, self.why, self.last = float(n["at"]), float(n["next"]), int(n["fails"]), str(n["why"]), n["last"]
        except (ValueError, TypeError, KeyError):
            pass

    async def look(self):
        """Asks if it is time to. True if something new came."""
        if self.busy or self.clock() < self.next:
            return False
        self.busy = True
        try:
            status, head, body = await asyncio.to_thread(self.ask)
            return await asyncio.to_thread(self.take, status, head, body) and status != 304
        except Exception as e:  # no answer, a slow one, or nonsense
            self.wait(type(e).__name__)
            return False
        finally:
            self.busy = False

    def ask(self):
        head = {"User-Agent": self.agent, "Accept": "application/json", "Accept-Encoding": "gzip"}
        if self.changed and self.last is not None:
            head["If-Modified-Since"] = self.changed
        try:
            with urllib.request.build_opener(_Stay).open(urllib.request.Request(self.url, headers=head), timeout=self.timeout) as r:
                body = r.read(MOST + 1)
                if len(body) > MOST:
                    raise ValueError("too long")
                return r.status, r.headers, body
        except urllib.error.HTTPError as e:
            with e:
                return e.code, e.headers, b""

    def take(self, status, head, body):
        if status == 304 and self.last is not None:
            self.fails, self.at = 0, self.clock()
            self.later(head)
            return True
        if status not in (200, 203):
            self.wait(status, _seconds(head.get("Retry-After"), self.clock()))
            return False
        if head.get("Content-Encoding") == "gzip":
            with gzip.GzipFile(fileobj=io.BytesIO(body)) as f:
                body = f.read(MOST * 4)
        self.last, self.why = self.read(json.loads(body)), ""
        self.fails, self.at, self.changed = 0, self.clock(), head.get("Last-Modified") or ""
        self.later(head)
        if status == 203:
            log.warning("%s: this version of the service will end soon", self.name)
        return True

    def later(self, head):
        """Not before Expires, not before our own pause, and some minutes at random so that not everybody asks at once."""
        self.next = self.clock() + max(self.every, _seconds(head.get("Expires"), self.clock())) + random.uniform(5, 240)

    def wait(self, why, at_least=0):
        """10 minutes after a failure, then twice as long each time, up to 6 hours. A refusal means a whole day, being asked to slow down an hour or more."""
        self.fails, self.why = self.fails + 1, str(why)  # shown on the page of the news, so that one can see what is wrong
        pause = 86400 if why in (401, 403, 404, 410) else max(3600 if why == 429 else 600, min(21600, 600 * 2 ** (self.fails - 1)))
        self.next = self.clock() + max(pause, min(at_least, 7 * 86400)) + random.uniform(0, 60)
        log.warning("%s gave no data (%s); the city goes on without it, next try in %d min", self.name, why, (self.next - self.clock()) // 60)


def _seconds(value, now):
    """Seconds from now, out of a header with a date or a number."""
    if not value:
        return 0
    if str(value).strip().isdigit():
        return int(value)
    try:
        return max(0, min(86400, email.utils.parsedate_to_datetime(value).timestamp() - now))
    except (TypeError, ValueError):
        return 0


# --- the weather of Mumbai: MET Norway, Locationforecast 2.0 ---
PLACE = "https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=19.076&lon=72.8777"


def hours(data):
    """The forecast by the hour: (seconds, our weather). Raises an error when the answer is no forecast."""
    out = []
    for x in data["properties"]["timeseries"][:72]:
        d, hour = x["data"]["instant"]["details"], x["data"].get("next_1_hours") or {}
        mm, sign = float((hour.get("details") or {}).get("precipitation_amount") or 0), str((hour.get("summary") or {}).get("symbol_code") or "")
        temp, wind, cloud, fog = float(d["air_temperature"]), float(d.get("wind_speed") or 0), float(d.get("cloud_area_fraction") or 0), float(d.get("fog_area_fraction") or 0)
        if not (-10 < temp < 60 and 0 <= wind < 120 and 0 <= mm < 500 and 0 <= cloud <= 100.5 and 0 <= fog <= 100.5):
            raise ValueError("no weather of this world")
        if mm >= .1 or "rain" in sign or "sleet" in sign:
            kind, much = "rain", min(1, .25 + mm / 8)
        elif fog >= 20 or sign.startswith("fog"):
            kind, much = "fog", min(1, max(.6 if sign.startswith("fog") else 0, fog / 100))
        else:
            kind, much = ("cloudy" if cloud >= 45 else "clear"), cloud / 100
        out.append((dt.datetime.fromisoformat(x["time"].replace("Z", "+00:00")).timestamp(), dict(weather=kind, much=round(much, 1), temp=round(temp), wind=round(wind))))
    if not out:
        raise ValueError("an empty forecast")
    return out


def weather_now(source):
    """What the forecast says for this hour, or None when there is none."""
    t = source.clock()
    return next((w for at, w in reversed(source.value or ()) if at <= t < at + 5400), None)


def sky(config, version, clock=time.time):
    """The weather as a Source, or None. A public address must stand in the settings: the service wants to know who asks."""
    if not config.real_weather or not config.origin.startswith("https://"):
        return None
    return Source("The weather", config.weather_url or PLACE, hours, f"Unscriptia/{version[:12]} {config.origin}", clock=clock)
