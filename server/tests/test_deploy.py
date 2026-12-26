"""The parts of a deploy that run on any computer: copies of the world, and that all deploy files agree with each other.
The whole deploy runs for real in deploy/trial.sh, on a throwaway Linux machine of GitHub."""
import importlib.util
import json
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
DEPLOY = ROOT / "deploy"


def world(*args):
    return subprocess.run([sys.executable, "-I", str(DEPLOY / "world.py"), *map(str, args)], capture_output=True, text=True)


def read(path, sql):
    db = sqlite3.connect(path)
    try:
        return db.execute(sql).fetchall()
    finally:
        db.close()


@pytest.fixture
def data(tmp_path):
    sys.path.insert(0, str(ROOT / "server"))
    from unscriptia.store.db import Store
    store = Store(tmp_path / "data", "s" * 40)
    store.run("INSERT INTO users(id, name, pw, created) VALUES('u1', 'Asha', 'x', 0)")
    store.run("INSERT INTO sessions VALUES('t', 'u1', 9e9)")
    store.run("INSERT INTO minds(agent, user, connections) VALUES('a1', 'u1', '[\"c1\"]')")
    cols = [c[1] for c in store.db.execute("PRAGMA table_info(connections)")]
    store.run(f"INSERT INTO connections({','.join(cols)}) VALUES({','.join('?' * len(cols))})", *["c1" if c == "id" else "1" for c in cols])
    yield tmp_path / "data"  # still open: the city runs while its world is copied
    store.db.close()


def test_the_check_copy_can_never_call_an_ai_or_sign_someone_in(data, tmp_path):
    (tmp_path / "check").mkdir()
    r = world("for-check", data, tmp_path / "check")
    assert r.returncode == 0, r.stderr
    copy = tmp_path / "check" / "world.sqlite3"
    assert read(copy, "SELECT name FROM users") == [("Asha",)]
    assert read(copy, "SELECT * FROM connections") == [] and read(copy, "SELECT * FROM sessions") == []
    assert json.loads(read(copy, "SELECT connections FROM minds")[0][0]) == []
    assert len(read(data / "world.sqlite3", "SELECT * FROM connections")) == 1  # the real world is untouched


def test_save_and_restore(data):
    assert world("save", data).returncode == 0
    db = sqlite3.connect(data / "world.sqlite3")
    with db:
        db.execute("UPDATE users SET name='Broken'")
    db.close()
    if sys.platform != "win32":  # Windows cannot replace a file that is open; on the server the city is stopped
        assert world("restore", data).returncode == 0
        assert read(data / "world.sqlite3", "SELECT name FROM users") == [("Asha",)]
        assert read(data / "backups" / "after-failed-deploy.sqlite3", "SELECT name FROM users") == [("Broken",)]
    assert read(data / "backups" / "before-deploy.sqlite3", "SELECT name FROM users") == [("Asha",)]


def test_an_empty_server_has_nothing_to_save_and_no_old_copy_stays(tmp_path):
    (tmp_path / "backups").mkdir()
    old = tmp_path / "backups" / "before-deploy.sqlite3"
    old.write_text("old")
    assert world("save", tmp_path).returncode == 0 and not old.exists()
    assert world("for-check", tmp_path, tmp_path).returncode == 0
    assert world("restore", tmp_path).returncode != 0 and world("backup", tmp_path).returncode != 0


def test_make_admin(data):
    assert "Nobody" in world("make-admin", data, "nobody").stdout
    assert "Done" in world("make-admin", data, "asha").stdout
    assert read(data / "world.sqlite3", "SELECT admin FROM users") == [(1,)]


def test_all_files_name_the_same_folders_and_nothing_of_dynavids():
    texts = {f: (DEPLOY / f).read_text(encoding="utf8") for f in ("setup_server.sh", "send.sh", "release.sh", "unscriptia-ctl", "systemd/unscriptia-api.service", "world.py")}
    for name in ("setup_server.sh", "send.sh"):
        assert "/home/rahul/apps/unscriptia/backend" in texts[name] and "/home/rahul/apps/unscriptia/frontend" in texts[name]
    # only setup may name Dynavids: to refuse its port, and to ask its environment which Python it was made from
    for name, text in texts.items():
        if name != "setup_server.sh":
            assert "dynavids" not in text.lower() and "8862" not in text and "apps/env3.12" not in text
    written = set(re.search(r"for k in (.+?); do echo", texts["setup_server.sh"]).group(1).split())
    used = set(re.findall(r"\bUN_[A-Z_]+\b", texts["release.sh"] + texts["systemd/unscriptia-api.service"]))
    assert used <= written
    assert "--workers 1 " in texts["systemd/unscriptia-api.service"]


def test_no_secret_and_no_env_file_leaves_github():
    send = (DEPLOY / "send.sh").read_text(encoding="utf8")
    assert "--exclude='/.env'" in send and "--exclude=/data" in send
    flow = (ROOT / ".github" / "workflows" / "deploy.yml").read_text(encoding="utf8")
    assert set(re.findall(r"secrets\.(\w+)", flow)) == {"VPS_HOST", "VPS_USER", "VPS_PASSWORD", "VPS_PORT", "VPS_KNOWN_HOSTS"}
    assert "github.event_name == 'workflow_dispatch' || vars.AUTO_DEPLOY == 'true'" in flow


def test_linux_files_have_linux_line_ends():
    for f in DEPLOY.rglob("*"):
        if f.is_file():
            assert b"\r\n" not in f.read_bytes(), f


def test_health_names_the_version(monkeypatch, tmp_path):
    spec = importlib.util.spec_from_file_location("config_copy", ROOT / "server" / "unscriptia" / "config.py")
    config = importlib.util.module_from_spec(spec)
    sys.modules["config_copy"] = config
    spec.loader.exec_module(config)
    revision = ROOT / "REVISION"
    assert config.VERSION == (revision.read_text().strip() if revision.exists() else "dev")
