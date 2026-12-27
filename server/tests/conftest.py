import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("UNSCRIPTIA_MODE", "local")
os.environ["UNSCRIPTIA_REAL_WEATHER"] = "0"  # no test asks the real service

from unscriptia.config import Config  # noqa: E402
from unscriptia.models.gateway import Gateway  # noqa: E402
from unscriptia.store.db import Store  # noqa: E402
from unscriptia.world.engine import Engine  # noqa: E402


@pytest.fixture
def make(tmp_path):
    made = []

    def build(seed=1, folder=None, **settings):
        c = Config(data=folder or tmp_path, **settings)
        store = Store(c.data, "test-secret")
        store.db.execute("PRAGMA synchronous=OFF")  # simulated hours need no real disk waits
        made.append(store)
        return Engine(store, Gateway(store, c), c, seed)
    yield build
    for s in made:
        try:
            s.close()
        except Exception:
            pass


def add_user(engine, name="ann", **limits):
    uid = engine.store.add_user(name, "x")
    lim = dict(max_calls=100000, max_tokens=10 ** 9, max_usd=100) | limits
    engine.store.run("UPDATE users SET max_calls=?,max_tokens=?,max_usd=? WHERE id=?", lim["max_calls"], lim["max_tokens"], lim["max_usd"], uid)
    return uid


def add_ai(engine, uid, name, sentence, model="demo", provider="fake", models=None, **conn):
    aid = engine.add_agent(name, sentence, 0, uid)
    cids = [engine.store.add_connection(uid, dict(dict(label=m, provider=provider, model=m, small_model="", base_url="", region="", price_in=None, price_out=None), **conn), "")
            for m in (models or [model])]
    import json
    engine.store.run("INSERT INTO minds(agent,user,connections,max_calls,max_usd) VALUES(?,?,?,100000,100)", aid, uid, json.dumps(cids))
    engine.commit()
    return aid


async def live(engine, seconds, dt=1.0):
    for _ in range(int(seconds / dt)):
        engine.tick(dt)
        if engine.tasks:
            await engine.settle()
