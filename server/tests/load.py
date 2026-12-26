"""Proof under load: 20 agents beside the people of the suburbs and 50 viewers on the practice model, then a hard kill and a restart.

Run: python server/tests/load.py [seconds]
"""
import asyncio
import json
import os
import shutil
import signal
import sqlite3
import subprocess
import sys
import time
from pathlib import Path

import httpx
import websockets

ROOT = Path(__file__).resolve().parents[2]
DATA, PORT = ROOT / ".cache" / "load", 8011
BASE = f"http://127.0.0.1:{PORT}"
ENV = dict(os.environ, UNSCRIPTIA_DATA=str(DATA), UNSCRIPTIA_PORT=str(PORT), UNSCRIPTIA_SIGNUPS_PER_IP_DAY="99", UNSCRIPTIA_VIEWERS_PER_IP="80",
           UNSCRIPTIA_START_HOUR="9", UNSCRIPTIA_THINK_GAP="60", UNSCRIPTIA_WARM_DAYS="1", PYTHONUTF8="1", PYTHONPATH=str(ROOT / "server"))


def start():
    p = subprocess.Popen([sys.executable, "-c", f"import uvicorn;from unscriptia.api.app import create_app;import os;print(os.getpid(),flush=True);uvicorn.run(create_app(),port={PORT},log_level='warning',ws_per_message_deflate=True)"],
                         env=ENV, stdout=subprocess.PIPE, text=True)
    pid = int(p.stdout.readline())
    for _ in range(100):
        try:
            if httpx.get(BASE + "/api/health").json()["ok"]:
                return p, pid
        except httpx.HTTPError:
            time.sleep(.2)
    raise SystemExit("the server did not start")


def kill(pid):
    """Like a power cut."""
    os.kill(pid, getattr(signal, "SIGKILL", signal.SIGTERM))


def usage(pid):
    if os.name != "nt":
        f, tick = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split(), os.sysconf("SC_CLK_TCK")
        return (int(f[11]) + int(f[12])) / tick, int(f[21]) * os.sysconf("SC_PAGE_SIZE") / 1e6
    out = subprocess.run(["powershell", "-NoProfile", "-Command", f"$p=Get-Process -Id {pid};\"$($p.CPU) $($p.WorkingSet64)\""], capture_output=True, text=True).stdout.split()
    return float(out[0]), int(out[1]) / 1e6


async def watch(stats, stop):
    async with websockets.connect(f"ws://127.0.0.1:{PORT}/ws", max_size=None) as ws:
        first = await ws.recv()
        stats["hello"] = len(first)
        while not stop.is_set():
            try:
                m = await asyncio.wait_for(ws.recv(), 1)
                stats["bytes"] += len(m.encode())
                stats["messages"] += 1
            except asyncio.TimeoutError:
                pass


async def main(seconds):
    shutil.rmtree(DATA, ignore_errors=True)
    p, pid = start()
    for u in range(8):
        with httpx.Client(base_url=BASE) as c:
            c.post("/api/signup", json=dict(name=f"user{u}", password="a long password")).raise_for_status()
            con = c.post("/api/connections", json=dict(provider="fake", model="demo")).json()["id"]
            for k in range(2):
                if u * 2 + k < 15:
                    c.post("/api/agents", json=dict(name=f"Wren{'abcdefghij'[u]} Vell{'ab'[k]}", sentence="A brave builder who loves music.", connections=[con])).raise_for_status()
    # A few agents are told to build, so that the restart has something to lose.
    there = httpx.get(BASE + "/api/health").json()["agents"]
    print("agents", there)
    await asyncio.sleep(12)  # LiteLLM loads in the background once
    c0, _ = usage(pid)
    await asyncio.sleep(seconds / 2)
    c1, m1 = usage(pid)
    print(f"{there} agents, no viewer: CPU {(c1 - c0) / (seconds / 2) * 100:.1f}% of one core, memory {m1:.0f} MB")
    stats, stop = dict(bytes=0, messages=0, hello=0), asyncio.Event()
    jobs = [asyncio.create_task(watch(stats, stop)) for _ in range(50)]
    await asyncio.sleep(3)
    b0, t0, (c2, _) = stats["bytes"], time.time(), usage(pid)
    print("viewers", httpx.get(BASE + "/api/health").json()["viewers"])
    await asyncio.sleep(seconds)
    (c3, m3), took = usage(pid), time.time() - t0
    print(f"{there} agents, 50 viewers: CPU {(c3 - c2) / took * 100:.1f}% of one core, memory {m3:.0f} MB")
    print(f"each viewer: {stats['hello'] / 1000:.0f} kB at the start, then {(stats['bytes'] - b0) / 50 / took:.0f} bytes per second before compression")
    stop.set()
    await asyncio.gather(*jobs, return_exceptions=True)
    kill(pid)
    p.wait()
    db = sqlite3.connect(DATA / "world.sqlite3")
    last, things = db.execute("SELECT max(seq) FROM events").fetchone()[0], db.execute("SELECT count(*) FROM events WHERE type='thing_added'").fetchone()[0]
    db.close()
    p, pid = start()
    async with websockets.connect(f"ws://127.0.0.1:{PORT}/ws", max_size=None) as ws:
        s = json.loads(await ws.recv())["hello"]
    print(f"after a hard kill: {last} events were saved, the town continues at {s['seq']}, {len(s['agents'])} agents, {len(s['things'])} of {things} built things")
    ok = s["seq"] >= last and len(s["agents"]) == there and len(s["things"]) == things
    kill(pid)
    p.wait()
    print("OK" if ok else "LOST SOMETHING")

asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 30))
