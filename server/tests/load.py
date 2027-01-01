"""Proof under load: 20 agents beside the people of the suburbs and 50 viewers on the practice model, then 30 people who play characters of their own in front of them, then a hard kill and a restart.

Run: python server/tests/load.py [seconds]
"""
import asyncio
import json
import math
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
ENV = dict(os.environ, UNSCRIPTIA_DATA=str(DATA), UNSCRIPTIA_PORT=str(PORT), UNSCRIPTIA_SIGNUPS_PER_IP_DAY="99", UNSCRIPTIA_VIEWERS_PER_IP="200",
           UNSCRIPTIA_START_HOUR="9", UNSCRIPTIA_THINK_GAP="60", UNSCRIPTIA_WARM_DAYS="1", PYTHONUTF8="1", PYTHONPATH=str(ROOT / "server"))


def start():
    p = subprocess.Popen([sys.executable, "-c", f"import uvicorn;import unscriptia.api.lives as L;L.START=100000;from unscriptia.api.app import create_app;import os;print(os.getpid(),flush=True);uvicorn.run(create_app(),port={PORT},log_level='warning',ws_per_message_deflate=True)"],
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


async def watch(stats, stop, at=None):
    async with websockets.connect(f"ws://127.0.0.1:{PORT}/ws", max_size=None) as ws:
        first = await ws.recv()
        stats["hello"] = len(first)
        if at:
            await ws.send(json.dumps(dict(at=at)))
        while not stop.is_set():
            try:
                m = await asyncio.wait_for(ws.recv(), 1)
                stats["bytes"] += len(m.encode())
                stats["messages"] += 1
            except asyncio.TimeoutError:
                pass


SHEETS = (("shares", dict(do="buy", k="kesar", n=1)), ("shares", dict(do="look")), ("fame", dict(do="look")), ("family", dict(do="look")), ("economy", dict(do="look")))  # a share bought, and what one looks at


async def plays(i, stats, stop, talks, drives, firms, phones, shops, quests, laws, games, ids):
    """One who plays as a browser does: he walks without a rest among ten others, and hands over his life once a minute."""
    look = dict(form="man", height=1, build=1, skin="#b5794c", hair="short", hairColor="#1d1716", top="shirt", topColor="#2f7f94", bottom="trousers", bottomColor="#2f4a74", shoes="#3c2a20")
    async with httpx.AsyncClient(base_url=BASE, timeout=60, transport=httpx.AsyncHTTPTransport(local_address=f"127.0.0.{10 + i}")) as c:
        (await c.post("/api/signup", json=dict(name=f"player{i}", password="a long password"))).raise_for_status()
        (await c.put("/api/play/self", json=dict(name="Ravi" + "abcdefghijklmnopqrstuvwxyzabcdef"[i], look=look, gait=dict(speed=1.3)))).raise_for_status()
        r = (await c.post("/api/play/start")).json()
        key, me = r["key"], r["id"]
        ids[i] = me
        life = dict(money=100000, debt=0, got=0, food=70, rest=80, health=90, lines=[dict(day=1, text="Worked a shift as a cook at a place with a long name.", n=300)] * 60)
        async with websockets.connect(f"ws://127.0.0.1:{PORT}/ws", max_size=None, additional_headers=dict(Cookie="; ".join(f"{k}={v}" for k, v in c.cookies.items()))) as ws:
            await ws.send(json.dumps(dict(play=key)))

            async def hear():
                async for m in ws:
                    if m[:9] == '{"hello":':
                        people.extend(a for a in json.loads(m)["hello"]["agents"].values() if a["act"]["kind"] not in ("walk", "sleep", "rough", "hospital", "jail"))
                    stats["heard"] += len(m) * (m[:5] in ('{"w":', '{"nea'))
            own = []
            ear, n, people, done, way, was = asyncio.create_task(hear()), 0, [], 0, 0, -1
            while not stop.is_set():
                x = 2000 * (i // 10) + 20 * math.sin(n / 9 + i)
                z, a = i % 10 * 3 + n % 7 / 5, people[i % len(people)] if talks.is_set() and people else None
                if a:
                    x, z = a["act"]["x"] + 1 + n % 5 / 5, a["act"]["z"] + 1
                if drives.is_set():  # three convoys at fifty kilometres an hour, each at the wheel of a car
                    way = (way + 7) % 4000
                    await ws.send(json.dumps(dict(p=[2000 * (i // 10) + way + i % 10 * 9, 10, .37, 1.57, "drive a", f"car:0:@{me}", -.36, .06, 0, .88])))
                else:
                    await ws.send(json.dumps(dict(p=[round(x, 2), round(z, 2), 0, round(n % 6 / 2, 2), "", ""])))
                if firms.is_set():  # everybody opens five stalls and pays somebody in each, and every second player works for the next one
                    if len(own) < 5:
                        q = await c.post("/api/play/firm", json=dict(key=key, do="open", kind="chai", name=f"Stall {i} {len(own)}", x=60 * i, z=3000 + 20 * len(own), face=0, area="Dadar"))
                        q.raise_for_status()
                        own = q.json()["firms"]
                        (await c.post("/api/play/firm", json=dict(key=key, do="hire", n=1, firm=own[-1]["id"]))).raise_for_status()
                    elif n % 90 == i:
                        boss = next((f for f in (await c.get("/api/play/firms")).json()["firms"] if f["name"] == f"Stall {(i + 1) % 30} 0"), None)
                        if boss:
                            await ws.send(json.dumps(dict(p=[boss["x"], boss["z"] + 2, 0, 0, "job serve", ""])))
                            await asyncio.sleep(.2)
                            stats["shifts"] += (await c.post("/api/play/firm", json=dict(key=key, do="work", firm=boss["id"]))).status_code == 200
                if phones.is_set():  # two and two have swapped numbers; each calls the other, and answers, every eight seconds
                    await ws.send(json.dumps(dict(p=[2000 * (i // 10), i % 10 * 3, 0, 0, "", ""])))
                    step = int(time.time()) % 8
                    what = {0: dict(do="swap", to=ids[i ^ 1]), 3: dict(do="call", to=ids[i ^ 1], say="come")}.get(step) if i % 2 else {2: dict(do="yes"), 5: dict(do="answer", say="coming"), 7: dict(do="look")}.get(step)
                    if what and step != was:
                        q = await c.post("/api/play/phone", json=dict(key=key, life=life, **what))
                        assert q.status_code in (200, 400), q.text
                        stats["calls"] += q.status_code == 200 and what["do"] == "answer"
                    was = step
                if shops.is_set() and n % 12 == i % 12:  # something is bought every twelve seconds, and sold again six seconds later
                    had = (await c.post("/api/play/goods", json=dict(key=key, life=life, do="look"))).json().get("goods") or []
                    q = await c.post("/api/play/goods", json=dict(key=key, life=life, **(dict(do="sell", i=had[-1]["i"]) if had else dict(do="buy", k="shades", n=900, by="cash"))))
                    assert q.status_code in (200, 400), q.text
                    stats["deals"] += q.status_code == 200
                if quests.is_set() and n % 6 == i % 6:  # a mission every nine seconds: what is asked for here, one of them, and given up
                    q = await c.post("/api/play/mission", json=dict(key=key, life=life, do=("look", "take", "drop")[n // 6 % 3], kind="pictures"))
                    assert q.status_code in (200, 400), q.text
                    stats["quests"] = stats.get("quests", 0) + (q.status_code == 200)
                if laws.is_set() and n % 6 == i % 6:  # two and two: a hand in the pocket, a call to the police, and the judge
                    await ws.send(json.dumps(dict(p=[2000 * (i // 10), i % 10 * 3, 0, 0, "", ""])))
                    q = await c.post("/api/play/law", json=dict(key=key, life=life, **(dict(do="steal", to=ids[i ^ 1]), dict(do="report"), dict(do="plead", say="guilty", by="fine"))[n // 6 % 3]))
                    assert q.status_code in (200, 400), q.text
                    stats["laws"] = stats.get("laws", 0) + 1
                if games.is_set() and n % 4 == i % 4:  # an over of lane cricket, the board of the races, the list of the richest
                    what = ("bat", "ball", "hit", "ball", "hit", "look", "rich", "leave")[n // 4 % 8]
                    q = await c.post("/api/play/contest", json=dict(key=key, life=life, do=what, off=.03, side=0))
                    assert q.status_code in (200, 400), q.text
                    stats["games"] = stats.get("games", 0) + 1
                if "sheets" in ids and n % 4 == i % 4:  # the share market, the mayor, the family, the prices
                    path, say = SHEETS[n // 4 % len(SHEETS)]
                    q = await c.post("/api/play/" + path, json=dict(say, key=key, life=life))
                    assert q.status_code in (200, 400), q.text
                    ids["sheets"] += 1
                if a and n % 12 == i % 12:  # a question every six seconds
                    done += 1
                    if done % 2:  # the card, an account, and then money into it: every step at the bank is written to the disk at once
                        q = await c.post("/api/play/bank", json=dict(key=key, do=("card", "open", "in")[min(2, done // 2)], n=1))
                    else:
                        q = await c.post("/api/play/folk", json=dict(key=key, life=life, do="talk", who=a["id"], say=("hello", "how", "work", "news", "eat", "dream")[n // 12 % 6]))
                    stats["asked"] += 1
                    stats["told"] += q.status_code == 200
                    assert q.status_code in (200, 400, 409), q.text
                if n % 120 == 4 * i % 120:
                    (await c.post("/api/play/save", json=dict(key=key, life=life))).raise_for_status()
                n += 1
                stats["said"] += 1
                await asyncio.sleep(.5)
            ear.cancel()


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
    talks, drives, firms, phones, shops, quests, laws, games, ids = asyncio.Event(), asyncio.Event(), asyncio.Event(), asyncio.Event(), asyncio.Event(), asyncio.Event(), asyncio.Event(), asyncio.Event(), {}
    more, seen = dict(bytes=0, messages=0, hello=0, heard=0, said=0, asked=0, told=0, shifts=0, calls=0, deals=0), [asyncio.create_task(watch(dict(bytes=0, messages=0, hello=0), stop, [2000 * (k % 3), 10])) for k in range(20)]
    seen += [asyncio.create_task(plays(i, more, stop, talks, drives, firms, phones, shops, quests, laws, games, ids)) for i in range(30)]
    await asyncio.sleep(15)
    on = len(httpx.get(BASE + "/api/players").json()["players"])
    h0, s0, t0, (c4, _) = more["heard"], more["said"], time.time(), usage(pid)
    await asyncio.sleep(seconds)
    (c5, m5), took = usage(pid), time.time() - t0
    print(f"{on} players in three crowds, all on their feet, 20 more viewers look at them: CPU {(c5 - c4) / took * 100:.1f}% of one core, memory {m5:.0f} MB")
    print(f"each player: says {(more['said'] - s0) / 30 / took:.1f} words a second, hears {(more['heard'] - h0) / 30 / took:.0f} bytes per second of the others")
    talks.set()
    await asyncio.sleep(3)
    t0, (c6, _), a0, g0 = time.time(), usage(pid), more["asked"], more["told"]
    await asyncio.sleep(seconds)
    (c7, m7), took = usage(pid), time.time() - t0
    print(f"the same 30 each ask one of the people something or go to the bank, every six seconds: {more['asked'] - a0} questions, {more['told'] - g0} answers, CPU {(c7 - c6) / took * 100:.1f}% of one core, memory {m7:.0f} MB")
    talks.clear()
    drives.set()
    await asyncio.sleep(3)
    t0, (c8, _), h0 = time.time(), usage(pid), more["heard"]
    await asyncio.sleep(seconds)
    (c9, m9), took = usage(pid), time.time() - t0
    print(f"the same 30 drive in three convoys: each hears {(more['heard'] - h0) / 30 / took:.0f} bytes per second of the others, CPU {(c9 - c8) / took * 100:.1f}% of one core, memory {m9:.0f} MB")
    drives.clear()
    firms.set()
    await asyncio.sleep(8)
    t0, (c10, _), n0 = time.time(), usage(pid), more["shifts"]
    await asyncio.sleep(seconds)
    (c11, m11), took = usage(pid), time.time() - t0
    print(f"the same 30 have 150 businesses with somebody in each, and work for one another: {more['shifts'] - n0} shifts, CPU {(c11 - c10) / took * 100:.1f}% of one core, memory {m11:.0f} MB")
    firms.clear()
    phones.set()
    await asyncio.sleep(3)
    t0, (c12, _), n0 = time.time(), usage(pid), more["calls"]
    await asyncio.sleep(seconds)
    (c13, m13), took = usage(pid), time.time() - t0
    print(f"the same 30 call each other, two and two, again and again: {more['calls'] - n0} answered calls, CPU {(c13 - c12) / took * 100:.1f}% of one core, memory {m13:.0f} MB")
    phones.clear()
    shops.set()
    await asyncio.sleep(3)
    t0, (c14, _), n0 = time.time(), usage(pid), more["deals"]
    await asyncio.sleep(seconds)
    (c15, m15), took = usage(pid), time.time() - t0
    print(f"the same 30 buy and sell again, every six seconds: {more['deals'] - n0} deals, CPU {(c15 - c14) / took * 100:.1f}% of one core, memory {m15:.0f} MB")
    shops.clear()
    quests.set()
    await asyncio.sleep(3)
    t0, (c16, _), n0 = time.time(), usage(pid), more.get("quests", 0)
    await asyncio.sleep(seconds)
    (c17, m17), took = usage(pid), time.time() - t0
    print(f"the same 30 ask for missions, every three seconds: {more['quests'] - n0} steps, CPU {(c17 - c16) / took * 100:.1f}% of one core, memory {m17:.0f} MB")
    quests.clear()
    laws.set()
    await asyncio.sleep(3)
    t0, (c18, _), n0 = time.time(), usage(pid), more.get("laws", 0)
    await asyncio.sleep(seconds)
    (c19, m19), took = usage(pid), time.time() - t0
    print(f"the same 30 before the law, two and two, every three seconds: {more['laws'] - n0} steps, CPU {(c19 - c18) / took * 100:.1f}% of one core, memory {m19:.0f} MB")
    laws.clear()
    games.set()
    await asyncio.sleep(3)
    t0, (c18, _), n0 = time.time(), usage(pid), more.get("games", 0)
    await asyncio.sleep(seconds)
    (c19, m19), took = usage(pid), time.time() - t0
    print(f"the same 30 play lane cricket and look at the boards, every two seconds: {more['games'] - n0} steps, CPU {(c19 - c18) / took * 100:.1f}% of one core, memory {m19:.0f} MB")
    games.clear()
    ids["sheets"] = 0
    await asyncio.sleep(3)
    t0, (c20, _), n0 = time.time(), usage(pid), ids["sheets"]
    await asyncio.sleep(seconds)
    (c21, m21), took = usage(pid), time.time() - t0
    print(f"the same 30 buy shares and look at the market, the mayor, the family and the prices, every two seconds: {ids['sheets'] - n0} steps, CPU {(c21 - c20) / took * 100:.1f}% of one core, memory {m21:.0f} MB")
    stop.set()
    assert on == 30 and not [r for r in await asyncio.gather(*jobs, *seen, return_exceptions=True) if isinstance(r, Exception)]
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
