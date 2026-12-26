"""Start Unscriptia with one command:  python run.py

Other commands:  python run.py make-admin NAME   |   python run.py backup
Settings are environment variables, or lines in a file called .env beside this one; see README.md.
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def prepare():
    """First run: create the private Python folder and build the web page. All inside this folder."""
    cache = ROOT / ".cache"
    if not VENV.exists():
        print("Preparing Python packages (first run only)…")
        subprocess.check_call([sys.executable, "-m", "venv", str(ROOT / ".venv")])
        subprocess.check_call([str(VENV), "-m", "pip", "install", "-q", "--cache-dir", str(cache / "pip"), "--require-hashes", "-r", str(ROOT / "server" / "requirements.txt")])
    if not (ROOT / "web" / "dist" / "index.html").exists():
        npm = shutil.which("npm")
        if not npm:
            raise SystemExit("Node.js is needed once, to build the web page: https://nodejs.org")
        print("Building the web page (first run only)…")
        for cmd in (["ci"], ["run", "build"]):
            subprocess.check_call([npm, *cmd], cwd=ROOT / "web")


def read_env():
    """Settings from .env. What is already set in the real environment wins."""
    f = ROOT / ".env"
    for line in f.read_text(encoding="utf8").splitlines() if f.is_file() else ():
        name, sep, value = line.strip().partition("=")
        if sep and name.strip().startswith("UNSCRIPTIA_"):
            os.environ.setdefault(name.strip(), value.strip().strip("\"'"))


def main():
    read_env()
    in_docker = os.environ.get("UNSCRIPTIA_DOCKER") == "1"
    if not in_docker:
        prepare()
        if Path(sys.executable).resolve() != VENV.resolve() and Path(sys.prefix).resolve() != (ROOT / ".venv").resolve():
            raise SystemExit(subprocess.call([str(VENV), str(ROOT / "run.py"), *sys.argv[1:]]))
    sys.path.insert(0, str(ROOT / "server"))
    from unscriptia.config import Config
    c = Config()
    if len(sys.argv) > 1:
        from unscriptia.store.db import Store
        store = Store(c.data, "not-used-here")
        if sys.argv[1] == "make-admin" and len(sys.argv) == 3:
            print("Done." if store.run("UPDATE users SET admin=1 WHERE name=?", sys.argv[2]) else "Nobody has that name. Sign up on the page first.")
        elif sys.argv[1] == "backup":
            print("Saved", store.backup())
        else:
            print(__doc__)
        store.db.close()
        return
    import logging

    import uvicorn
    from unscriptia.api.app import create_app
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    app = create_app(c)
    print(f"\n  Unscriptia is open at http://localhost:{c.port}\n", flush=True)
    uvicorn.run(app, host="0.0.0.0" if in_docker else "127.0.0.1", port=c.port, workers=1, access_log=False, ws_max_size=2048, ws_per_message_deflate=False,
                proxy_headers=in_docker, forwarded_allow_ips=os.environ.get("UNSCRIPTIA_PROXY", "127.0.0.1"), timeout_graceful_shutdown=5, server_header=False)


if __name__ == "__main__":
    main()
