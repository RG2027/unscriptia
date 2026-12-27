"""The matches in the stadiums of the city, as the browser shows them.

Teams, runs and goals follow from the clock and from nothing else, in the browser (web/src/scene/match.ts) and here in the same way: so that whoever was at a match remembers the score that was on the board.
Only what counts is worked out here, not where everybody stands. server/tests/test_matches.py holds both against each other.
"""
import functools
import json
import math
from pathlib import Path

_D = json.loads((Path(__file__).parent / "stadiums.json").read_text())
SIDES, STADIUMS = _D["sides"], {s["id"]: s for s in _D["stadiums"]}
BALL, GAP, LEFT, BREAK = 8, 5, 12, 300  # seconds: a ball, after an over, after a wicket, between the innings
PASS, HALF, REST = 2.3, 540, 90
FORM = [(-.96, 0), (-.62, -.62), (-.68, -.2), (-.68, .2), (-.62, .62), (-.2, -.45), (-.28, .05), (-.2, .5), (.3, -.6), (.42, 0), (.3, .6)]
WORD = 0xFFFFFFFF


def seeded(seed):
    """The same steady random numbers as in the browser (luck.ts)."""
    a = seed & WORD

    def one():
        nonlocal a
        a = (a + 0x6D2B79F5) & WORD
        t = ((a ^ (a >> 15)) * (1 | a)) & WORD
        t ^= (t + ((t ^ (t >> 7)) * (61 | t) & WORD)) & WORD
        return ((t ^ (t >> 14)) & WORD) / 4294967296
    return one


def _innings(r, start, target, overs):
    """Balls as (second, runs, wickets) after each, and the end."""
    t, total, out_, balls, n = start, 0, 0, [], 0
    while n < overs * 6 and out_ < 10 and total < target:
        late, q = 1 if n > overs * 6 * .78 else 0, r()
        odds, k, s = [.31 - late * .08, .37, .08, .115 + late * .02, .05 + late * .05, .055 + late * .02], 0, 0.0
        while k < 5:
            s += odds[k]
            if s >= q:
                break
            k += 1
        run, out = (0, 1, 2, 4, 6, 0)[k], k == 5
        caught = out and r() >= .42
        r(), r()  # to whom, and which way
        if caught or run == 1 or not run and not out and r() < .7:
            if caught:
                r(), r()
            else:
                r(), r(), r()
        elif run in (2, 6):
            r(), r()
        elif run == 4 or not out:
            r()
        if run == 6:
            r()
        total, out_ = total + run, out_ + out
        balls.append((t, total, out_))
        t += BALL + (GAP if n % 6 == 5 else 0) + (LEFT if out else 0)
        n += 1
    return balls, t


def _stand(i, side, x, z, L, W):
    d, (u, v) = -1 if side else 1, FORM[i]
    return (max(-L + 4, min(L - 3, d * u * L * .72 + x * .68)), max(-W + 1.5, min(W - 1.5, v * d * W * .78 + z * .24)))


def _game(half, r):
    """The goals of one half: (second, side)."""
    L, W = half
    x = z = fx = fz = 0.0
    side, who, kick, run, late, goals, t, last = 0, 9, True, 0, 0, [], 0.0, None

    def put(side_, who_, x_, z_, goal=False, kick_=False):
        nonlocal fx, fz, late, last
        if kick_:
            fx = fz = 0.0
            late = 3
        elif goal:
            fx, fz = fx * .6, fz * .6
        else:
            fx, fz = fx + (x_ - fx) * .3, fz + (z_ - fz) * .3
        if not goal and late:
            late -= 1
        last = who_, side_
    while t < HALF:
        put(side, who, x, z, kick_=kick)
        kick, dir_ = False, -1 if side else 1
        run += 1
        if L - x * dir_ < L * .42 and run > 3 and r() < .3:
            t += PASS
            if r() < .13:
                if t < HALF:  # what comes after the whistle does not count
                    goals.append((t, side))
                put(side, -1, dir_ * (L + .9), (r() - .5) * 2.6, goal=True)
                for _ in range(4):
                    t += PASS
                    put(side, -1, dir_ * (L + .7), 0, goal=True)
                side, x, z, who, kick = 0 if side else 1, 0.0, 0.0, 9, True
            else:
                side = 0 if side else 1
                put(side, 0, dir_ * (L - 1.5), (r() - .5) * 4)
                who = 2 + int(r() * 2)
                x, z = _stand(who, side, fx, fz, L, W)
            run = 0
            t += PASS
            continue
        if r() < .13 and late < 1:
            side, run = 0 if side else 1, 0
        go, best = -1 if side else 1, -1e9
        for i in range(1, 11):
            if (i, side) == last:
                continue
            px, pz = _stand(i, side, fx, fz, L, W)
            w = (px - x) * go * .5 - abs(math.hypot(px - x, pz - z) - 15) * .9 + r() * 16
            if w > best:
                best, who = w, i
        px, pz = _stand(who, side, fx, fz, L, W)
        x = max(-L + 2, min(L - 2, px + (r() - .3) * 5 * go))
        z = max(-W + 1, min(W - 1, pz + (r() - .5) * 6))
        t += PASS
    return goals


def gate_of(x, z):
    """The gate of the stadium that a point lies in, as a spot, or None for any other place."""
    a = next((s for s in STADIUMS.values() if s["gate"] and math.dist((x, z), (s["x"], s["z"])) < s["r"] - 1 and math.dist((x, z), s["gate"][:2]) > 8), None)
    return a and dict(x=a["gate"][0], z=a["gate"][1], face=a["gate"][2], pose="stand")


def side_of(aid):
    """Everybody has a team, and keeps it for life."""
    return SIDES[sum(map(ord, aid)) % len(SIDES)]


def winner(m):
    """The name of the side that wins, or an empty string."""
    a, b = score(m, m["until"] + 1)
    return "" if a == b else m["home"] if a > b else m["away"]


@functools.lru_cache(maxsize=80)
def match(sid, day, k, minute, start_hour):
    """The match that begins in a stadium on a day of the town, at the k-th of its hours."""
    a = STADIUMS[sid]
    r = seeded(a["i"] * 7919 + day * 31 + k * 977 + 5)
    for _ in range(3):
        r()
    p = int(r() * 8)
    q = (p + 1 + int(r() * 7)) % 8
    at = (day * 24 + a["hours"][k] - start_hour) * minute * 60
    m = dict(key=[sid, day, k], stadium=sid, sport=a["sport"], at=at, home=SIDES[p], away=SIDES[q])
    if a["sport"] == "cricket":
        one, end = _innings(r, 60, 1e9, a["overs"])
        two, last = _innings(r, end + BREAK, one[-1][1] + 1, a["overs"])
        return dict(m, innings=(one, two), until=at + last)
    first = _game(a["half"], r)
    return dict(m, goals=[*first, *((t + HALF + REST, s) for t, s in _game(a["half"], r))], until=at + 2 * HALF + REST)


def between(t0, t1, minute, start_hour):
    """All matches that begin between two moments, the first one first."""
    out, days = [], [math.floor((t / (minute * 60) + start_hour) / 24) for t in (t0, t1)]
    for sid, a in STADIUMS.items():
        for day in range(days[0], days[1] + 1):
            if (day + a["off"]) % a["every"]:
                continue
            for k, h in enumerate(a["hours"]):
                if t0 <= (day * 24 + h - start_hour) * minute * 60 < t1:
                    out.append(match(sid, day, k, minute, start_hour))
    return sorted(out, key=lambda m: m["at"])


def score(m, t):
    """Two numbers at a moment: goals, or the runs of both sides."""
    s = t - m["at"]
    if "goals" in m:
        return tuple(sum(1 for at, side in m["goals"] if side == k and at <= s) for k in (0, 1))
    return tuple(max((b[1] for b in balls if b[0] + 4.6 < s), default=0) for balls in m["innings"])


def story(m, t):
    """What somebody saw who leaves at a moment, in one sentence. True, whatever the hour."""
    a, b = score(m, t)
    over = t >= m["until"] - 1
    if "goals" in m:
        if over:
            return f"{m['home'] if a > b else m['away']} won {max(a, b)}-{min(a, b)}" if a != b else f"It ended {a}-{a}"
        return f"It was {a}-{b} for {m['home'] if a >= b else m['away']}" if a > b else f"It was {b}-{a} for {m['away']}" if b > a else f"It was {a}-{a} when I left"
    one, two = m["innings"]
    if over:
        if b > a:
            left = 10 - two[-1][2]
            return f"{m['away']} won by {left} wicket{'' if left == 1 else 's'}"
        return "It was a tie" if a == b else f"{m['home']} won by {a - b} run{'' if a - b == 1 else 's'}"
    if t - m["at"] < two[0][0]:
        out = max((x[2] for x in one if x[0] + 4.6 < t - m["at"]), default=0)
        return f"{m['home']} had made {a} for {out} when I left"
    return f"{m['away']} needed {a + 1 - b} more to win when I left"
