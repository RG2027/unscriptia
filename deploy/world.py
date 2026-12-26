"""Safe copies of the world (one SQLite file), also while the city runs. release.sh uses it.

  python world.py save DATA               copy to DATA/backups/before-deploy.sqlite3
  python world.py restore DATA            put that copy back; only while the city is stopped
  python world.py backup DATA             an extra copy with the date in its name
  python world.py for-check DATA FOLDER   a private copy for trying a new version, without AI keys and sign-ins
  python world.py make-admin DATA NAME    give a user the admin page
"""
import os
import shutil
import sqlite3
import sys
import time
from pathlib import Path


def copy(source, target):
    part = target.with_name(target.name + ".part")
    part.unlink(missing_ok=True)
    src, dst = sqlite3.connect(source, timeout=30), sqlite3.connect(part)
    try:
        src.backup(dst)
        good = dst.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    finally:
        src.close()
        dst.close()
    if not good:
        raise SystemExit("The copy of the world is damaged.")
    os.replace(part, target)


def main(what, data, *more):
    os.umask(0o077)
    data = Path(data)
    world, backups = data / "world.sqlite3", data / "backups"
    saved = backups / "before-deploy.sqlite3"
    if what == "restore":
        if not saved.exists():
            raise SystemExit("There is no copy to put back.")
        kept = backups / "after-failed-deploy.sqlite3"  # nothing is thrown away
        try:
            copy(world, kept)
        except (sqlite3.Error, SystemExit):
            shutil.copy2(world, kept)
        for tail in ("-wal", "-shm"):
            (data / f"world.sqlite3{tail}").unlink(missing_ok=True)
        copy(saved, world)
        return
    if not world.exists():
        if what in ("backup", "make-admin"):
            raise SystemExit("There is no world yet.")
        if what == "save":  # nothing to save, and an older copy must not be used by mistake
            saved.unlink(missing_ok=True)
        return
    if what == "save":
        backups.mkdir(exist_ok=True)
        copy(world, saved)
    elif what == "backup":
        backups.mkdir(exist_ok=True)
        target = backups / time.strftime("extra-%Y%m%d-%H%M%S.sqlite3", time.gmtime())
        copy(world, target)
        print("Saved", target)
    elif what == "for-check":
        target = Path(more[0]) / "world.sqlite3"
        copy(world, target)
        db = sqlite3.connect(target)
        with db:  # the copy must never call an AI, because that costs the owner of the key money
            db.execute("DELETE FROM connections")
            db.execute("UPDATE minds SET connections='[]'")
            db.execute("DELETE FROM sessions")
        db.close()
    elif what == "make-admin":
        db = sqlite3.connect(world, timeout=30)
        with db:
            found = db.execute("UPDATE users SET admin=1 WHERE name=?", (more[0],)).rowcount
        db.close()
        print("Done." if found else "Nobody has that name. Sign up on the page first.")
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    if len(sys.argv) != {"for-check": 4, "make-admin": 4}.get(sys.argv[1] if len(sys.argv) > 1 else "", 3):
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
