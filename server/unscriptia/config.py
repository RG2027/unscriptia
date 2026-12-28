"""All settings, read once from the environment."""
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Written by the deploy workflow: the commit this copy was made from.
VERSION = (ROOT / "REVISION").read_text().strip() if (ROOT / "REVISION").is_file() else "dev"


def _num(name, default):
    return type(default)(os.environ.get("UNSCRIPTIA_" + name, default))


def _list(name, default):
    return [x.strip() for x in os.environ.get("UNSCRIPTIA_" + name, default).split(",") if x.strip()]


def _dollars(name):
    """A limit in dollars, or None when there is none. Whatever is no number counts as none."""
    try:
        x = float(os.environ.get("UNSCRIPTIA_" + name, "").strip().lstrip("$"))
        return x if 0 <= x <= 1000 else None
    except ValueError:
        return None


def _price():
    try:
        a, b = (float(x) for x in _list("DECIDE_PRICE", ".10,.50"))
        return (a, b) if a > 0 and b > 0 else (.1, .5)
    except ValueError:
        return .1, .5


@dataclass
class Config:
    # "local": only this computer; allows Ollama and private addresses.
    # "public": hosted for strangers; needs HTTPS and an explicit secret.
    mode: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_MODE", "local"))
    data: Path = field(default_factory=lambda: Path(os.environ.get("UNSCRIPTIA_DATA", ROOT / "data")))
    origin: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_ORIGIN", ""))
    secret: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_SECRET", ""))
    # The key that opens the admin page. The owner of the site chooses it and keeps it in .env, never in the code.
    admin_key: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_ADMIN_KEY", "").strip(), repr=False)
    town_day_hours: float = field(default_factory=lambda: _num("TOWN_DAY_HOURS", 4.0))
    start_hour: float = field(default_factory=lambda: _num("START_HOUR", 8.0))
    # A new city first lives this many days on its own, in a few seconds, so no visitor meets an empty world.
    warm_days: float = field(default_factory=lambda: _num("WARM_DAYS", 3.0))
    agents_per_user: int = field(default_factory=lambda: _num("AGENTS_PER_USER", 2))
    max_viewers: int = field(default_factory=lambda: _num("MAX_VIEWERS", 500))
    viewers_per_ip: int = field(default_factory=lambda: _num("VIEWERS_PER_IP", 12))
    signups_per_ip_day: int = field(default_factory=lambda: _num("SIGNUPS_PER_IP_DAY", 3))
    world_calls_per_minute: int = field(default_factory=lambda: _num("WORLD_CALLS_PER_MINUTE", 120))
    world_calls_per_day: int = field(default_factory=lambda: _num("WORLD_CALLS_PER_DAY", 20000))
    think_gap: float = field(default_factory=lambda: _num("THINK_GAP", 210.0))
    # Real aircraft over the city (flights.py): asks api.adsb.lol while somebody watches. On for a public site, off on one's own computer; UNSCRIPTIA_FLIGHTS=0 or 1 decides.
    flights: bool = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_FLIGHTS", "1" if os.environ.get("UNSCRIPTIA_MODE", "local") == "public" else "0") == "1")
    flights_url: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_FLIGHTS_URL", "https://api.adsb.lol"))
    # The real weather of Mumbai from MET Norway, one request in half an hour. 0 turns it off. It needs the public address (origin), because the service wants to know who asks.
    real_weather: int = field(default_factory=lambda: _num("REAL_WEATHER", 1))
    real_news: int = field(default_factory=lambda: _num("REAL_NEWS", 1))
    news_url: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_NEWS_URL", ""))
    weather_url: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_WEATHER_URL", ""))
    # The AI of the house (models/council.py), for the big decisions of people who have no AI of their own. Off until there is a key of OpenRouter and a daily limit in dollars.
    decide_key: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_DECIDE_KEY", "").strip(), repr=False)
    decide_usd: float | None = field(default_factory=lambda: _dollars("DECIDE_USD"))
    decide_free: list = field(default_factory=lambda: _list("DECIDE_FREE", "z-ai/glm-5.3:free,google/gemma-4-26b-a4b-it:free,openrouter/free"))
    decide_paid: str = field(default_factory=lambda: os.environ.get("UNSCRIPTIA_DECIDE_PAID", "deepseek/deepseek-v4.1-flash").strip())
    decide_price: tuple = field(default_factory=_price)  # dollars for a million tokens in and out: nobody dearer is asked
    decide_calls: int = field(default_factory=lambda: _num("DECIDE_CALLS", 300))  # most questions a day, free ones too
    port: int = field(default_factory=lambda: _num("PORT", 8000))

    @property
    def local(self):
        return self.mode == "local"
