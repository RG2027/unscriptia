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
    assert re.search(r"^on:\n  workflow_dispatch:\n\n", flow, re.M), "one run per release, and only when somebody starts it"
    assert "needs: check" in flow and "deploy/trial.sh" in flow


def test_the_short_check_of_github_names_tests_that_exist():
    for x in (DEPLOY / "core-tests.txt").read_text(encoding="utf-8").splitlines():
        if not x.startswith("#"):
            file, _, name = x.partition("::")
            assert f"def {name}(" in (ROOT / file).read_text(encoding="utf-8") if name else (ROOT / file).exists(), x


def test_no_empty_value_that_the_script_check_of_github_refuses():
    """`NAME= command` looks like a slip, and shellcheck stops the whole release for it (SC1007). An empty value is written `NAME='' command`."""
    for f in [*DEPLOY.glob("*.sh"), DEPLOY / "unscriptia-ctl"]:
        slips = [x for x in f.read_text(encoding="utf-8").splitlines() if not x.lstrip().startswith("#") and re.search(r"(^|\s)[A-Z_]+= +[\w.$\"'/]", x)]
        assert not slips, f"{f.name}: {slips}"


@pytest.mark.skipif(sys.platform == "win32", reason="needs bash")
@pytest.mark.parametrize("closed, ends, calls", [(0, 0, ["ssh", "rsync", "rsync", "ssh"]), (9, 75, ["ssh"])])
def test_a_machine_that_the_server_does_not_answer_says_so_and_sends_nothing(tmp_path, closed, ends, calls):
    bin_, repo = tmp_path / "bin", tmp_path / "repo"
    (repo / "deploy").mkdir(parents=True)
    (repo / "web" / "dist").mkdir(parents=True)
    (repo / "web" / "dist" / "index.html").write_text("x")
    (repo / "deploy" / "send.sh").write_bytes((DEPLOY / "send.sh").read_bytes())
    bin_.mkdir()
    (bin_ / "sshpass").write_text(f'#!/bin/bash\necho "$2" >>{tmp_path}/calls\n[ "$2" = ssh ] && [ "$(wc -l <{tmp_path}/calls)" -le {closed} ] && exit 255\nexit 0\n')
    (bin_ / "sshpass").chmod(0o755)
    env = dict(PATH=f"{bin_}:/usr/bin:/bin", VPS_HOST="nowhere.invalid", VPS_USER="x", SSHPASS="x")
    r = subprocess.run(["bash", str(repo / "deploy" / "send.sh"), "a" * 40], env=env, capture_output=True, text=True)
    done = (tmp_path / "calls").read_text().split()
    assert r.returncode == ends, r.stdout + r.stderr
    assert done == calls
    flow = (ROOT / ".github" / "workflows" / "deploy.yml").read_text(encoding="utf8")
    assert '"$code" = 75' in flow and "needs.deploy.outputs.closed == 'yes'" in flow and "deploy-third-machine:" in flow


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
