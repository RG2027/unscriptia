"""Teams, races, lane cricket and the list of the richest, for those who play.

A race has real places as its gates, and the server looks itself who is there and when. What the winners get is what all have put in, and not a rupee more. Cricket is played ball by ball: the server bowls, and works out
the runs from the moment in which the bat moves. A browser that cheats at it wins nothing but runs: there is no money in it.
"""
import json
import math
import random
import secrets

from ..world import layout
from .guards import bad, clean
from .lives import No

MATES, NAMED, TONES = 8, (3, 22), 8  # how many in a team; the letters of its name; the colours of its shirts
WAIT, LONG, MOST = 45, 900, 8  # seconds until a race starts; after which it is over; how many run
NEAR, GATE = 60, 26  # metres to the start, and to a gate
FEES, SHARES = (0, 100, 500), ((1,), (.7, .3), (.6, .3, .1))  # what each puts in, and how it is shared out by two, three and more
WAYS = {"foot": (9.5, 700, 4), "wheels": (45, 3200, 5)}  # metres a second that nobody exceeds, metres around the start in which the gates lie, how many of them
WEEK = 7 * 86400
BALLS, TOP = 6, 20
SWING = ((.045, 6), (.085, 4), (.13, 2), (.19, 1), (.27, 0))  # seconds too early or too late, and the runs; whoever is later than that is bowled, or misses it
PLACES = [dict(x=round(p["x"] + math.sin(p.get("face", 0)) * (p.get("d", 0) / 2 + 2.5), 1), z=round(p["z"] + math.cos(p.get("face", 0)) * (p.get("d", 0) / 2 + 2.5), 1), name=p["name"]) for k, p in layout.PLACES.items() if k.endswith(("_station", "_chai", "_food", "_park", "_temple", "_mall", "_school", "_college", "_office", "_street", "_sweets", "_cafe", "_dine"))]
STARTS = [dict(id=k[:-8], x=p["x"], z=p["z"], name=p["name"]) for k, p in layout.PLACES.items() if k.endswith("_station")]


def apart(a, b):
    return math.dist((a["x"], a["z"]), (b["x"], b["z"]))


class Contests:
    def __init__(self, engine, lives, players, bank, goods, seed=None):
        self.e, self.lives, self.players, self.bank, self.goods, self.r = engine, lives, players, bank, goods, random.Random(seed)
        self.teams = {r["id"]: json.loads(r["data"]) for r in lives.store.all("SELECT id,data FROM teams")}
        self.of = {m: i for i, t in self.teams.items() for m in t["mates"]}  # player: his team
        self.best = {r["key"]: json.loads(r["data"]) for r in lives.store.all("SELECT key,data FROM boards")}  # the best times of a course, and who does not want to stand in the list of the richest
        self.asks, self.races, self.run, self.games, self.bat = {}, {}, {}, {}, {}  # who is asked into which team or game; races; player: his race; games of cricket; player: his game
        self.rich = (0, [])
        self.shares = lambda user: 0  # what his shares are worth
        self.told, self.double = lambda pid, name, text: None, False  # who writes for the paper; do teams get double points this week?
        closes = lives.closes
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]

    # --- rows ---
    def team(self, i):
        if i in self.teams:
            return [("INSERT INTO teams(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", (i, json.dumps(self.teams[i], separators=(",", ":"))))]
        return [("DELETE FROM teams WHERE id=?", (i,))]

    def board(self, key):
        return [("INSERT INTO boards(key,data) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", (key, json.dumps(self.best[key], separators=(",", ":"))))]

    def closes(self, user, gone=False):
        """A new life keeps its friends and its team; when the login is gone, nothing of it stays."""
        r = self.lives.row(user)
        if r:
            self.quits(r["id"])
            self.ends(r["id"])
        if not r or not gone:
            return []
        out = self.parts(r["id"])
        for key, rows in self.best.items():
            if key != "shy" and any(q["id"] == r["id"] for q in rows):
                self.best[key] = [q for q in rows if q["id"] != r["id"]]
                out += self.board(key)
        if r["id"] in self.best.get("shy", []):
            self.best["shy"].remove(r["id"])
            out += self.board("shy")
        self.rich = (0, [])
        return out

    def player(self, pid):
        return next((p for p in self.players.on.values() if p.id == pid and p.row), None)

    def name(self, pid):
        r = self.lives.by_id(pid)
        return r["self"]["name"] if r else ""

    def tell(self, pid, **what):
        r = self.lives.by_id(pid)
        if r and r["plays"]:
            self.lives.tell(r["user"], dict(self.lives.state(r), contest=dict(self.show(pid), **what)))

    def show(self, pid):
        out, now = {}, self.lives.clock()
        if i := self.of.get(pid):
            t = self.teams[i]
            out["team"] = dict(id=i, name=t["name"], tone=t["tone"], pts=t["pts"], won=t["won"], boss=t["mates"][0] == pid, mates=[dict(id=m, name=self.name(m), on=bool(self.player(m))) for m in t["mates"]])
        if q := self.races.get(self.run.get(pid)):
            out["race"] = dict(id=q["id"], way=q["way"], fee=q["fee"], starts=round(q["starts"] - now, 1), gates=q["gates"], at=q["at"].get(pid, 0), home=q["home"], gone=pid in q["gone"],
                               who=sorted((dict(id=i, name=n, at=q["at"].get(i, 0), secs=q["home"].get(i)) for i, n in q["crew"].items() if i not in q["gone"]), key=lambda w: (w["secs"] or 1e9, -w["at"])))
        if g := self.games.get(self.bat.get(pid)):
            out["game"] = self.score(g, pid)
        return out

    # --- teams ---
    def parts(self, pid):
        i = self.of.pop(pid, None)
        if not i:
            return []
        t = self.teams[i]
        t["mates"].remove(pid)
        if not t["mates"]:
            del self.teams[i]
        for m in t["mates"]:
            self.tell(m)
        return self.team(i)

    def founds(self, r, name, tone):
        if r["id"] in self.of:
            raise No("Leave your team first.")
        name = clean(name if isinstance(name, str) else "", NAMED[1])
        if len(name) < NAMED[0] or bad(name) or not all(c.isalnum() or c in " '-" for c in name):
            raise No("Another name, please: 3 to 22 letters.")
        if any(t["name"].lower() == name.lower() for t in self.teams.values()):
            raise No("There is a team of that name already.")
        i = secrets.token_hex(4)
        self.teams[i], self.of[r["id"]] = dict(name=name, tone=tone if isinstance(tone, int) and not isinstance(tone, bool) and 0 <= tone < TONES else 0, mates=[r["id"]], pts=0, won=0), i
        self.lives.write(also=self.team(i))

    def beside(self, r, pid):
        o = self.lives.by_id(pid) if isinstance(pid, str) else None
        if not o or o is r or not o["plays"] or not self.lives.near(r["id"], o["id"]):
            raise No("Stand beside each other first.")
        return o

    def point(self, pid, n):
        """Points for the team of whoever has won something."""
        if i := self.of.get(pid):
            self.teams[i]["pts"] += n * (2 if self.double else 1)
            self.teams[i]["won"] += 1
            return self.team(i)
        return []

    # --- races ---
    def course(self, start, way):
        """The gates of this week from one station: the same for everybody, so that times can be compared."""
        _, far, n = WAYS[way]
        dice = random.Random(f"{int(self.lives.clock() // WEEK)} {start['id']} {way}")
        for wider in (1, 1.8, 3.2, 6):
            near = [p for p in PLACES if 120 < apart(p, start) < far * wider]
            dice.shuffle(near)
            out = []
            for p in near:
                if len(out) < n and all(apart(p, o) > 110 for o in out):
                    out.append(p)
            if len(out) == n:
                break
        here, left, turn = start, out, []
        while left:  # a round, and not to and fro
            here = min(left, key=lambda p: apart(p, here))
            left = [p for p in left if p is not here]
            turn.append(here)
        return [*turn, dict(x=round(start["x"], 1), z=round(start["z"], 1), name=start["name"])]

    def start(self, x, z):
        return min(STARTS, key=lambda s: (s["x"] - x) ** 2 + (s["z"] - z) ** 2)

    def key(self, start, way):
        return f"{int(self.lives.clock() // WEEK)} {start['id']} {way}"

    def offers(self, r):
        """What can be run from the nearest station, its best times, and who waits for others there."""
        p, now = self.player(r["id"]), self.lives.clock()
        if not p:
            raise No("Step into the city first.")
        x, z = p.street or (p.x, p.z)
        s = self.start(x, z)
        out = []
        for way in WAYS:
            gates = self.course(s, way)
            n, here = 0, s
            for g in gates:
                n, here = n + apart(here, g), g
            out.append(dict(way=way, far=round(n), gates=len(gates), best=[dict(name=q["name"], secs=q["secs"], me=q["id"] == r["id"]) for q in self.best.get(self.key(s, way), [])[:5]]))
        return dict(start=dict(name=s["name"], x=s["x"], z=s["z"], far=round(math.dist((x, z), (s["x"], s["z"])))), courses=out,
                    open=[dict(id=i, way=q["way"], fee=q["fee"], who=[*q["crew"].values()], starts=round(q["starts"] - now)) for i, q in self.races.items() if q["starts"] > now + 2 and q["from"] == s["id"]][:10])

    def enter(self, r, q):
        """He puts in what all put in."""
        if r["id"] in self.run:
            raise No("You are in a race already.")
        p = self.player(r["id"])
        if not p or p.place and not p.place.split(":")[-1].startswith("@") or math.dist((p.x, p.z), (q["gates"][-1]["x"], q["gates"][-1]["z"])) > NEAR:
            raise No("Come to the start first: it is before the station.")
        if len(q["crew"]) >= MOST:
            raise No("This race is full.")
        if q["fee"]:
            if self.lives.have(r) < q["fee"]:
                raise No("Not enough money.")
            self.lives.gives(r, q["fee"])
            r["free"] -= q["fee"]
            self.lives.book(r, -q["fee"], "Put into the pot of a race.")
            self.lives.write(r)
        q["pot"] += q["fee"]
        q["crew"][r["id"]], q["at"][r["id"]], self.run[r["id"]] = r["self"]["name"], 0, q["id"]

    def race(self, r, way, fee):
        if not isinstance(way, str) or way not in WAYS or not isinstance(fee, int) or fee not in FEES or isinstance(fee, bool):
            raise No("Which race?")
        p = self.player(r["id"])
        if not p:
            raise No("Step into the city first.")
        s, now = self.start(p.x, p.z), self.lives.clock()
        q = dict(id=secrets.token_hex(4), way=way, fee=fee, pot=0, starts=now + WAIT, gates=self.course(s, way), crew={}, at={}, last={}, home={}, gone=[], key=self.key(s, way), **{"from": s["id"]})
        self.enter(r, q)
        self.races[q["id"]] = q

    def back(self, q, pid):
        """He has his money again: nothing has been run."""
        if q["fee"] and (o := self.lives.by_id(pid)):
            q["pot"] -= q["fee"]
            self.lives.book(o, q["fee"], "Back out of the pot.")
            self.lives.write(o)

    def quits(self, pid):
        q = self.races.get(self.run.pop(pid, None))
        if not q:
            return
        if self.lives.clock() < q["starts"]:  # before the start he gets back what he put in
            self.back(q, pid)
            del q["crew"][pid]
        elif pid not in q["home"]:
            q["gone"].append(pid)
        self.after(q)

    def gate(self, r):
        """At the next gate? The server looks for itself."""
        pid, now = r["id"], self.lives.clock()
        q = self.races.get(self.run.get(pid))
        if not q or pid in q["home"]:
            raise No("You are in no race.")
        if now < q["starts"]:
            raise No("Not yet.")
        p, g = self.player(pid), q["gates"][q["at"][pid]]
        fast = WAYS[q["way"]][0]
        t, x, z = q["last"].get(pid, (q["starts"], q["gates"][-1]["x"], q["gates"][-1]["z"]))
        if not p or math.dist((p.x, p.z), (g["x"], g["z"])) > GATE:
            raise No("The gate is further on.")
        if q["way"] == "foot" and p.place:
            raise No("This one is run on foot.")
        if max(0, math.dist((x, z), (p.x, p.z)) - NEAR) > fast * (now - t):
            raise No("Nobody is that fast.")
        q["last"][pid] = (now, p.x, p.z)
        q["at"][pid] += 1
        if q["at"][pid] == len(q["gates"]):
            secs = q["home"][pid] = round(now - q["starts"], 1)
            rows = self.best.setdefault(q["key"], [])
            old = next((b for b in rows if b["id"] == pid), None)
            if not old or secs < old["secs"]:
                rows = [b for b in rows if b is not old] + [dict(id=pid, name=r["self"]["name"], secs=secs)]
                self.best[q["key"]] = sorted(rows, key=lambda b: b["secs"])[:TOP]
                self.lives.write(also=self.board(q["key"]))
        self.after(q, pid)

    def after(self, q, but=None):
        """Everybody hears how it stands; when all are home or have given up, the pot is shared out."""
        left = [i for i in q["crew"] if i not in q["home"] and i not in q["gone"]]
        if left:
            for i in q["crew"]:
                if i != but and i not in q["gone"] and self.run.get(i) == q["id"]:
                    self.tell(i)
            return
        self.races.pop(q["id"], None)
        home = sorted(q["home"], key=lambda i: q["home"][i])
        pot, out = q["pot"], {}
        if pot and len(home):
            part = SHARES[min(len(home), 3) - 1]
            out = {i: int(pot * s) for i, s in zip(home, part)}
            out[home[0]] += pot - sum(out.values())
        elif pot:  # nobody came home
            for i in list(q["crew"]):
                self.back(q, i)
        for n, i in enumerate(home):
            o = self.lives.by_id(i)
            if o and out.get(i):
                self.lives.book(o, out[i], f"{('First', 'Second', 'Third')[n]} in a race.")
                self.lives.write(o)
        if len(home) > 1:
            self.lives.write(also=self.point(home[0], min(5, len(home))))
            self.told(home[0], q["crew"][home[0]], f"won a {'run' if q['way'] == 'foot' else 'ride'} of {len(q['crew'])} from {q['gates'][-1]['name']}")
        for i in q["crew"]:
            if self.run.get(i) == q["id"]:
                self.run.pop(i)
            if i in q["gone"]:
                continue
            self.tell(i, result=dict(way=q["way"], list=[dict(name=q["crew"][k], secs=q["home"][k], n=out.get(k, 0), me=k == i) for k in home]))

    # --- cricket ---
    def score(self, g, pid):
        return dict(id=g["id"], city=g["city"], turn=g["who"][g["turn"]] == pid, sides=[dict(id=i, name=n, runs=s["runs"], balls=s["balls"], out=s["out"]) for i, n, s in zip(g["who"], g["names"], g["sides"])], over=g["over"], ball=g["ball"] and dict(pace=g["ball"]["pace"], line=g["ball"]["line"], n=g["ball"]["n"]))

    def plays(self, r, o=None):
        """One over each: against the lane, or against a friend."""
        g = dict(id=secrets.token_hex(4), city=not o, who=[r["id"], o["id"] if o else "city"], names=[r["self"]["name"], o["self"]["name"] if o else "The lane"], sides=[dict(runs=0, balls=0, out=0) for _ in "ab"], turn=0, over=False, ball=None, t=self.lives.clock())
        if not o:  # the lane has batted already
            runs = [self.r.choice((0, 1, 1, 2, 4, 6, -1)) for _ in range(BALLS)]
            n = next((k for k, v in enumerate(runs) if v < 0), BALLS)
            g["sides"][1] = dict(runs=sum(runs[:n]), balls=min(BALLS, n + 1), out=int(n < BALLS))
        for i in g["who"]:
            if i != "city":
                self.bat[i] = g["id"]
        self.games[g["id"]] = g

    def bowls(self, r):
        g = self.games.get(self.bat.get(r["id"]))
        if not g or g["over"] or g["who"][g["turn"]] != r["id"]:
            raise No("It is not your turn.")
        if not g["ball"]:
            g["ball"] = dict(n=g["sides"][g["turn"]]["balls"] + 1, pace=round(self.r.uniform(.75, 1.55), 2), line=self.r.choice((-1, 0, 1)), at=self.lives.clock())

    def hits(self, r, off, side):
        """off: seconds before or after the ball was there. side: where he plays it: -1 left, 0 straight, 1 right."""
        g = self.games.get(self.bat.get(r["id"]))
        if not g or g["over"] or g["who"][g["turn"]] != r["id"] or not g["ball"]:
            raise No("There is no ball to play.")
        b, s = g["ball"], g["sides"][g["turn"]]
        if self.lives.clock() - b["at"] < b["pace"] * .5:
            raise No("The ball is still in the hand.")
        fair = isinstance(off, (int, float)) and not isinstance(off, bool) and math.isfinite(off)
        runs = next((n for w, n in SWING if fair and abs(off) <= w * (1 if side == b["line"] else .62)), None)
        g["ball"] = None
        s["balls"] += 1
        how = "runs"
        if runs is None:
            how = "bowled" if b["line"] == 0 or not fair or self.r.random() < .45 else "missed"
            s["out"] = int(how == "bowled")
        elif runs == 6 and self.r.random() < .12:
            runs, how, s["out"] = 0, "caught", 1
        s["runs"] += runs or 0
        last = dict(runs=runs or 0, how=how)
        chase = g["turn"] == 1 or g["city"]
        target = g["sides"][0 if g["turn"] else 1]["runs"]
        if s["out"] or s["balls"] >= BALLS or chase and s["runs"] > target:
            if g["turn"] == 0 and not g["city"]:
                g["turn"] = 1
            else:
                return dict(last=last, **self.ends(r["id"], True))
        for i in g["who"]:
            if i not in ("city", r["id"]):
                self.tell(i, last=dict(last, who=r["self"]["name"]))
        return dict(last=last)

    def ends(self, pid, whole=False):
        """It is over. whole: played to its end, and not left."""
        g = self.games.pop(self.bat.pop(pid, None), None)
        if not g:
            return {}
        a, b = (s["runs"] for s in g["sides"])
        win = -1 if a == b else 0 if a > b else 1
        if not whole:
            win = 1 - g["who"].index(pid)
        g["over"], out = True, None
        for k, i in enumerate(g["who"]):
            if i == "city":
                continue
            self.bat.pop(i, None)
            end = dict(ended=dict(won=win == k, even=win < 0, left=not whole, sides=self.score(g, i)["sides"]))
            if win == k and not g["city"] and whole:
                self.lives.write(also=self.point(i, 2))
            if i == pid:
                out = end
            else:
                self.tell(i, **end)
        return out or {}

    # --- the richest ---
    def richest(self, me):
        """Everybody who has a character, by all that he has; whoever does not want to be seen in it is left out. Worked out at most every five minutes."""
        now = self.lives.clock()
        if self.rich[0] < now:
            shy, rows = set(self.best.get("shy", [])), []
            for q in self.lives.store.all("SELECT user,id FROM players"):
                if r := self.lives.row(q["user"]):
                    n = self.lives.have(r) + self.goods.worth(r["user"]) + self.shares(r["user"]) + self.bank.worth(r["user"]) - r["life"].get("debt", 0)
                    n += sum(f["till"] for i in self.lives.of(r) if (f := self.lives.firms.get(i)) and f["mates"][0]["id"] == r["id"])
                    rows.append((int(n), r["id"], r["self"]["name"], len(self.lives.of(r))))
            self.rich = (now + 300, sorted((q for q in rows if q[1] not in shy), reverse=True), {q[1]: q[0] for q in rows})
        rows = self.rich[1]
        at = next((k for k, q in enumerate(rows) if q[1] == me), None)
        return dict(list=[dict(name=q[2], n=q[0], firms=q[3], me=q[1] == me) for q in rows[:TOP]], at=at + 1 if at is not None else 0, of=len(rows), shy=me in self.best.get("shy", []))

    def names(self):
        """Everybody in the list, the richest first: what he has, and who he is."""
        self.richest("")
        return [(n, pid, name) for n, pid, name, _ in self.rich[1]]

    def best_teams(self):
        return [dict(name=t["name"], tone=t["tone"], pts=t["pts"], n=len(t["mates"])) for t in sorted(self.teams.values(), key=lambda t: -t["pts"])[:TOP]]

    # --- every step ---
    def do(self, user, key, d):
        r, what, now = self.lives.hold(user, key), d.get("do"), self.lives.clock()
        pid, more = r["id"], {}
        if what == "look":
            more = dict(races=self.offers(r), teams=self.best_teams())
        elif what == "rich":
            more = dict(rich=self.richest(pid))
        elif what == "shy":
            shy = self.best.setdefault("shy", [])
            if (d.get("on") is True) != (pid in shy):
                shy.remove(pid) if pid in shy else shy.append(pid)
                self.lives.write(also=self.board("shy"))
                self.rich = (0, [])
            more = dict(rich=self.richest(pid))
        elif what == "team":
            self.founds(r, d.get("name"), d.get("tone"))
        elif what == "part":
            if also := self.parts(pid):
                self.lives.write(also=also)
        elif what in ("mate", "match"):
            o = self.beside(r, d.get("to"))
            i = self.of.get(pid)
            if what == "mate" and (not i or len(self.teams[i]["mates"]) >= MATES):
                raise No("The team is full." if i else "Found a team first.")
            if what == "mate" and o["id"] in self.of:
                raise No(f"{o['self']['name']} is in a team already.")
            if what == "match" and (pid in self.bat or o["id"] in self.bat):
                raise No("One match after the other.")
            self.lives.bothers(r, o)
            self.asks[o["id"]] = (what, pid, now + 90)
            self.tell(o["id"], ask=dict(what=what, name=r["self"]["name"], team=self.teams[i]["name"] if what == "mate" else ""))
        elif what in ("yes", "no"):
            kind, by, until = self.asks.pop(pid, ("", "", 0))
            o = self.lives.by_id(by) if by else None
            if not o or until < now or not o["plays"]:
                raise No("That is over.")
            if what == "no":
                self.lives.refuses(pid, by)
                self.tell(by, say=f"{r['self']['name']} does not want to just now.")
            elif kind == "mate":
                i = self.of.get(by)
                if not i or pid in self.of or len(self.teams[i]["mates"]) >= MATES:
                    raise No("That is over.")
                self.teams[i]["mates"].append(pid)
                self.of[pid] = i
                self.lives.write(also=self.team(i))
                for m in self.teams[i]["mates"]:
                    if m != pid:
                        self.tell(m, say=f"{r['self']['name']} is in the team now.")
            else:
                if pid in self.bat or by in self.bat:
                    raise No("That is over.")
                self.plays(o, r)
                self.tell(by, say=f"{r['self']['name']} plays. You bat first.")
        elif what == "race":
            self.race(r, d.get("way"), d.get("fee"))
        elif what == "join":
            q = self.races.get(d.get("race")) if isinstance(d.get("race"), str) else None
            if not q or now > q["starts"]:
                raise No("They have started.")
            self.enter(r, q)
            self.after(q, pid)
        elif what == "gate":
            self.gate(r)
        elif what == "quit":
            self.quits(pid)
        elif what == "bat":
            if pid in self.bat:
                raise No("One match after the other.")
            self.plays(r)
        elif what == "ball":
            self.bowls(r)
        elif what == "hit":
            more = self.hits(r, d.get("off"), d.get("side"))
        elif what == "leave":
            self.ends(pid)
        else:
            raise No("That was not understood.")
        return dict(self.show(pid), **more)

    def tick(self):
        """Races that nobody finishes, and games that nobody goes on with."""
        now = self.lives.clock()
        for q in list(self.races.values()):
            if now > q["starts"] + LONG:
                q["gone"] += [i for i in q["crew"] if i not in q["home"] and i not in q["gone"]]
                self.after(q)
        for g in list(self.games.values()):
            if now > g["t"] + 1800:
                self.ends(next(i for i in g["who"] if i != "city"))

    def left(self, pid):
        """He has stopped playing."""
        self.quits(pid)
        self.ends(pid)
