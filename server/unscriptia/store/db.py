"""Storage. The rest of the server uses only this class, so SQLite can be replaced later.

The world lives in the append-only event log. Accounts, keys and usage live in their own tables.
"""
import base64
import hashlib
import json
import os
import secrets
import sqlite3
import time
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from ..world import prices

SCHEMA = """
CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, t REAL NOT NULL, ts REAL NOT NULL, type TEXT NOT NULL,
  agent TEXT, private INTEGER NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_agent ON events(agent, seq);
CREATE INDEX IF NOT EXISTS coins_from ON events(json_extract(data,'$.from'), seq) WHERE type='money';
CREATE INDEX IF NOT EXISTS coins_to ON events(json_extract(data,'$.to'), seq) WHERE type='money';
CREATE INDEX IF NOT EXISTS events_debt ON events(agent, seq) WHERE type='debt';
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'the event log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events WHEN NEW.data<>'{"erased":true}' OR NEW.seq<>OLD.seq OR NEW.type<>OLD.type
  BEGIN SELECT RAISE(ABORT,'the event log is append-only'); END;
CREATE TABLE IF NOT EXISTS snapshots(seq INTEGER PRIMARY KEY, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL COLLATE NOCASE, pw TEXT NOT NULL, admin INTEGER DEFAULT 0,
  banned INTEGER DEFAULT 0, created REAL, max_calls INTEGER DEFAULT 300, max_tokens INTEGER DEFAULT 1000000, max_usd REAL DEFAULT 0.5);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user TEXT NOT NULL, expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS connections(id TEXT PRIMARY KEY, user TEXT NOT NULL, label TEXT, provider TEXT NOT NULL, model TEXT NOT NULL,
  small_model TEXT DEFAULT '', base_url TEXT DEFAULT '', region TEXT DEFAULT '', price_in REAL, price_out REAL, key BLOB, hint TEXT DEFAULT '', tested REAL);
CREATE TABLE IF NOT EXISTS minds(agent TEXT PRIMARY KEY, user TEXT, connections TEXT NOT NULL DEFAULT '[]', ai_on INTEGER DEFAULT 1,
  max_calls INTEGER DEFAULT 200, max_usd REAL DEFAULT 0.5);
CREATE TABLE IF NOT EXISTS usage(day TEXT, scope TEXT, calls INTEGER DEFAULT 0, tokens INTEGER DEFAULT 0, usd REAL DEFAULT 0, PRIMARY KEY(day, scope));
CREATE TABLE IF NOT EXISTS players(user TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, self TEXT NOT NULL, life TEXT NOT NULL, news TEXT NOT NULL DEFAULT '[]',
  seq INTEGER NOT NULL DEFAULT 0, free INTEGER NOT NULL DEFAULT 0, firm TEXT, made REAL);
CREATE TABLE IF NOT EXISTS firms(id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ties(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bank(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS goods(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS phones(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS missions(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS laws(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS teams(id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS boards(key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shares(user TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS market(key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS families(id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, ts REAL, reporter TEXT, agent TEXT, reason TEXT, state TEXT DEFAULT 'open');
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, ts REAL, user TEXT, action TEXT, target TEXT);
"""
ERASED = '{"erased":true}'


def hash_password(pw):
    salt = os.urandom(16)
    return base64.b64encode(salt + _scrypt(pw, salt)).decode()


def check_password(pw, stored):
    raw = base64.b64decode(stored)
    return secrets.compare_digest(_scrypt(pw, raw[:16]), raw[16:])


def _scrypt(pw, salt):
    return hashlib.scrypt(pw.encode(), salt=salt, n=2 ** 15, r=8, p=1, maxmem=2 ** 26, dklen=32)


class Vault:
    """AES-256-GCM. Each key is tied to its user and connection, so rows cannot be swapped."""

    def __init__(self, secret):
        self._aes = AESGCM(hashlib.sha256(b"unscriptia-vault|" + secret.encode()).digest())

    def lock(self, text, user, conn):
        nonce = os.urandom(12)
        return nonce + self._aes.encrypt(nonce, text.encode(), f"{user}|{conn}".encode())

    def open(self, blob, user, conn):
        return self._aes.decrypt(blob[:12], blob[12:], f"{user}|{conn}".encode()).decode()


class Store:
    def __init__(self, folder, secret):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / "world.sqlite3"
        self.db = sqlite3.connect(self.path, check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("PRAGMA secure_delete=ON")
        self.db.executescript(SCHEMA)
        self.vault = Vault(secret)
        self.coins = 0  # the event with which the city went over to rupees, if it ever counted in coins

    def close(self):
        self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        self.db.close()

    def one(self, sql, *args):
        row = self.db.execute(sql, args).fetchone()
        return dict(row) if row else None

    def all(self, sql, *args):
        return [dict(r) for r in self.db.execute(sql, args)]

    def run(self, sql, *args):
        return self.db.execute(sql, args).rowcount

    # --- event log ---
    def append(self, events):
        """All events in one transaction: either every one is saved, or none."""
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.executemany("INSERT INTO events VALUES(?,?,?,?,?,?,?)", [
                (e["seq"], e["t"], e["ts"], e["type"], e.get("agent"), int(e["private"]),
                 json.dumps(e["data"], separators=(",", ":"), ensure_ascii=False)) for e in events])
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK")
            raise

    def events(self, after=0):
        for r in self.db.execute("SELECT * FROM events WHERE seq>? ORDER BY seq", (after,)):
            yield dict(seq=r["seq"], t=r["t"], ts=r["ts"], type=r["type"], agent=r["agent"], private=bool(r["private"]), data=json.loads(r["data"]))

    def told(self, r):
        """What is in an event. Amounts from the time when the city counted in coins are given in rupees, as everywhere else."""
        d = json.loads(r["data"])
        return prices.event(r["type"], d) if r["seq"] < self.coins else d

    def history(self, agent, private, limit=60):
        rows = self.all("SELECT seq,t,type,data FROM events WHERE agent=? AND (?=1 OR private=0) AND type NOT IN('walk','act','mind','model_reply','owner_msg','memory') "
                        "ORDER BY seq DESC LIMIT ?", agent, int(private), limit)
        return [dict(r, data=self.told(r)) for r in rows]

    LOG = ("walk", "act", "mind", "say", "money", "ticket", "offence", "ate", "debt", "room", "model_reply", "job", "attempt", "thing_added", "project", "diary", "date", "stopped", "bond", "health", "task", "cert", "study", "flat", "land", "family", "guest")

    def log(self, agent, before=None, limit=60, after=0, money=False):
        """What an agent did and thought, newest first. For its owner and the people who run the city only. Money that others paid to them or took from them belongs to it too, also when it was the other one who acted.
        `after`: only what is newer. `money`: only what has to do with money."""
        span, picks, args = (before or 1 << 60, after, limit), [], []
        for where, *key in ([("agent=? AND type='debt'", agent)] if money else [(f"agent=? AND type IN({','.join('?' * len(self.LOG))})", agent, *self.LOG)]) + [(f"type='money' AND json_extract(data,'$.{side}')=?", agent) for side in ("from", "to")]:
            picks.append(f"SELECT * FROM (SELECT seq FROM events WHERE {where} AND seq<? AND seq>? ORDER BY seq DESC LIMIT ?)")
            args += [*key, *span]
        rows = self.all(f"SELECT seq,t,ts,type,agent,data FROM events WHERE seq IN({' UNION '.join(picks)}) ORDER BY seq DESC LIMIT ?", *args, limit)
        return [dict(r, data=self.told(r)) for r in rows]

    def around(self, agent, first, last):
        """What an agent did and thought between two events, oldest first: only the words, not the ways."""
        return self.all("SELECT seq,t,type,json_extract(data,'$.label') label,json_extract(data,'$.kind') kind,json_extract(data,'$.place') place,json_extract(data,'$.thought') thought,json_extract(data,'$.goal') goal FROM events "
                        "WHERE agent=? AND seq>=? AND seq<? AND type IN('walk','act','mind') ORDER BY seq", agent, first, last)

    def right_after(self, agent, seq, kind, field):
        """One word of the event that followed at once: whose goods were paid for, or where a ticket on credit goes."""
        r = self.one("SELECT json_extract(data,?) AS v FROM events WHERE seq=? AND agent=? AND type=?", f"$.{field}", seq + 1, agent, kind)
        return r["v"] if r else None

    def spending(self, agent):
        """Real dollars and calls of one agent, by what they were for."""
        return self.all("SELECT json_extract(data,'$.why') why, count(*) calls, total(json_extract(data,'$.cost')) usd FROM events WHERE agent=? AND type='model_reply' AND data NOT LIKE '%\"erased\"%' GROUP BY 1 ORDER BY 3 DESC", agent)

    def story(self, agent, limit=400):
        """The public milestones of a life, oldest first, and what was said on the way."""
        rows = self.all("SELECT seq,t,type,data FROM events WHERE agent=? AND private=0 AND type IN('thing_added','attempt','skill_added','bond','job','meeting','cert','flat','land','family','guest') ORDER BY seq DESC LIMIT ?", agent, limit)
        said = self.all("SELECT seq,t,type,data FROM events WHERE agent=? AND private=0 AND type='say' ORDER BY seq DESC LIMIT 1500", agent)
        return [dict(r, data=self.told(r)) for r in reversed(rows)], [dict(r, data=self.told(r)) for r in reversed(said)]

    def seq_at(self, t):
        """The last event at or before a moment. Time only grows, so halving is enough and no index is needed."""
        lo, hi = 0, (self.one("SELECT MAX(seq) AS n FROM events")["n"] or 0)
        while lo < hi:
            mid = (lo + hi + 1) // 2
            r = self.one("SELECT t FROM events WHERE seq<=? ORDER BY seq DESC LIMIT 1", mid)
            lo, hi = (mid, hi) if not r or r["t"] <= t else (lo, mid - 1)
        return lo

    def window(self, start, end, agents, kinds):
        """What everyone was doing at `start`, and what happened from then until `end`. Public events only."""
        a, b, full = self.seq_at(start), self.seq_at(end), lambda r: dict(r, data=self.told(r))
        base = [self.one("SELECT seq,t,type,agent,data FROM events WHERE agent=? AND seq<=? AND type IN('walk','act') ORDER BY seq DESC LIMIT 1", x, a) for x in agents]
        base.append(self.one("SELECT seq,t,type,agent,data FROM events WHERE seq<=? AND seq>? AND type='weather' ORDER BY seq DESC LIMIT 1", a, a - 60000))
        marks = ",".join("?" * len(kinds))
        rows = self.all(f"SELECT seq,t,type,agent,data FROM events WHERE seq>? AND seq<=? AND private=0 AND type IN({marks}) ORDER BY seq LIMIT 3000", a, b, *kinds)
        return [full(r) for r in base if r], [full(r) for r in rows]

    def save_snapshot(self, state):
        self.run("INSERT OR REPLACE INTO snapshots VALUES(?,?)", state["seq"], json.dumps(state, ensure_ascii=False))
        self.run("DELETE FROM snapshots WHERE seq NOT IN (SELECT seq FROM snapshots ORDER BY seq DESC LIMIT 3)")

    def snapshot(self):
        r = self.one("SELECT state FROM snapshots ORDER BY seq DESC LIMIT 1")
        return json.loads(r["state"]) if r else None

    def erase_private(self, agent):
        """When an owner deletes an agent, its private text goes. The fact that events happened stays."""
        self.run("UPDATE events SET data=? WHERE agent=? AND private=1", ERASED, agent)
        self.run("DELETE FROM snapshots")

    def meta(self, k, default=None):
        r = self.one("SELECT v FROM meta WHERE k=?", k)
        return r["v"] if r else default

    def set_meta(self, k, v):
        self.run("INSERT OR REPLACE INTO meta VALUES(?,?)", k, str(v))

    # --- accounts ---
    def add_user(self, name, pw_hash):
        uid = "u_" + secrets.token_hex(8)
        self.run("INSERT INTO users(id,name,pw,created) VALUES(?,?,?,?)", uid, name, pw_hash, time.time())
        return uid

    def new_session(self, user, days=30):
        token = secrets.token_urlsafe(32)
        self.run("DELETE FROM sessions WHERE expires<?", time.time())
        self.run("INSERT INTO sessions VALUES(?,?,?)", hashlib.sha256(token.encode()).hexdigest(), user, time.time() + days * 86400)
        return token

    def session_user(self, token):
        if not token:
            return None
        return self.one("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.expires>? AND u.banned=0",
                        hashlib.sha256(token.encode()).hexdigest(), time.time())

    def end_session(self, token):
        self.run("DELETE FROM sessions WHERE token=?", hashlib.sha256((token or "").encode()).hexdigest())

    # --- AI connections ---
    def add_connection(self, user, c, key):
        cid = "c_" + secrets.token_hex(8)
        hint = "…" + key[-4:] if len(key) >= 16 else ("saved" if key else "")
        self.run("INSERT INTO connections(id,user,label,provider,model,small_model,base_url,region,price_in,price_out,key,hint) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                 cid, user, c["label"], c["provider"], c["model"], c["small_model"], c["base_url"], c["region"], c["price_in"], c["price_out"],
                 self.vault.lock(key, user, cid) if key else None, hint)
        return cid

    def connection(self, cid, user, with_key=False):
        """Always asks for the user, so nobody can reach another person's key."""
        c = self.one("SELECT * FROM connections WHERE id=? AND user=?", cid, user)
        if c:
            blob = c.pop("key")
            if with_key:
                c["key"] = self.vault.open(blob, user, cid) if blob else ""
        return c

    def connections(self, user):
        return self.all("SELECT id,label,provider,model,small_model,base_url,region,price_in,price_out,hint,tested FROM connections WHERE user=?", user)

    def mind(self, agent):
        m = self.one("SELECT * FROM minds WHERE agent=?", agent)
        if m:
            m["connections"] = json.loads(m["connections"])
        return m

    # --- usage ---
    def used(self, day, scope):
        return self.one("SELECT calls,tokens,usd FROM usage WHERE day=? AND scope=?", day, scope) or dict(calls=0, tokens=0, usd=0.0)

    def add_usage(self, day, scopes, calls, tokens, usd):
        self.db.executemany("INSERT INTO usage VALUES(?,?,?,?,?) ON CONFLICT(day,scope) DO UPDATE SET calls=calls+excluded.calls,"
                            "tokens=max(0,tokens+excluded.tokens),usd=max(0,usd+excluded.usd)", [(day, s, calls, tokens, usd) for s in scopes])

    def audit(self, user, action, target=""):
        self.run("INSERT INTO audit(ts,user,action,target) VALUES(?,?,?,?)", time.time(), user, action, target)

    # --- backups ---
    def backup(self, keep=7, name=None):
        """A safe copy while the world runs. Opens its own connection, so it can use a thread. One with a name of its own is kept for good."""
        folder = self.folder / "backups"
        folder.mkdir(exist_ok=True)
        out = folder / time.strftime(f"{name or 'world'}-%Y%m%d-%H%M%S.sqlite3", time.gmtime())
        src, dst = sqlite3.connect(self.path), sqlite3.connect(out)
        try:
            src.backup(dst)
            ok = dst.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        finally:
            src.close()
            dst.close()
        if not ok:
            out.unlink()
            raise RuntimeError("the backup failed its integrity check")
        for old in sorted(folder.glob("world-*.sqlite3"))[:-keep]:
            old.unlink()
        return out
