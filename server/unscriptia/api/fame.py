"""Fame among those who play: lines about them for the morning paper, and a mayor, whom they elect once in a week of the city.

One login has one vote. Whoever stands for it chooses one of a few ready-made promises, and that promise is the whole power of the office: small, kind to everybody, and over after a week. There are no parties and no speeches, and
nothing here is about anybody outside this city.
"""
import json

from .lives import No

PERKS = ("rides", "school", "doctor", "points")  # free rides in trains, the metro and buses; lessons for a quarter less; the doctor for a half; double points for the teams. As in web/src/play/fame.ts
WEEK, ENOUGH, GROWN, MOST, TERMS, KEPT = 7, 2, 900, 12, 2, 24  # days; votes that it takes at least; seconds of play before one has a say; who stand; times in a row; lines that are kept
RICH = ((2500000, "is very rich now: more than ₹25,00,000"), (10000000, "is a crorepati"))


class Fame:
    def __init__(self, engine, lives, contests):
        self.e, self.lives, self.contests, self.perk = engine, lives, contests, ""
        row = lives.store.all("SELECT data FROM market WHERE key='fame'")
        self.m = json.loads(row[0]["data"]) if row else dict(week=self.week(), day=0, mayor=None, stand={}, votes={}, lines=[], top="", seen={})
        closes = lives.closes
        lives.closes = lambda user, gone=False: [*closes(user, gone), *self.closes(user, gone)]
        contests.told = self.won
        self.sets()

    # --- rows ---
    def rows(self):
        return [("INSERT INTO market(key,data) VALUES('fame',?) ON CONFLICT(key) DO UPDATE SET data=excluded.data", (json.dumps(self.m, separators=(",", ":"), ensure_ascii=False),))]

    def closes(self, user, gone=False):
        """A new life keeps its office and its vote. When the login is gone, nothing with its name stays."""
        r = self.lives.row(user)
        if not r or not gone:
            return []
        pid, m = r["id"], self.m
        m["lines"] = [q for q in m["lines"] if q["id"] != pid]
        m["stand"].pop(pid, None)
        m["seen"].pop(pid, None)
        m["votes"] = {k: v for k, v in m["votes"].items() if k != pid and v != pid}
        if m["mayor"] and m["mayor"]["id"] == pid:
            m["mayor"] = None
        self.sets()
        return self.rows()

    def sets(self):
        """What the mayor has promised holds."""
        self.perk = self.m["mayor"]["perk"] if self.m["mayor"] else ""
        self.contests.double = self.perk == "points"

    def line(self, pid, name, text):
        self.m["lines"] = [dict(id=pid, name=name, t=text, d=self.e.day()), *self.m["lines"]][:KEPT]

    def won(self, pid, name, text):
        self.line(pid, name, text)
        self.lives.write(also=self.rows())

    # --- time ---
    def week(self):
        return (self.e.day() - 1) // WEEK

    def left(self):
        """Seconds until the votes are counted: a week ends at four in the morning."""
        return max(0, round(((self.m["week"] + 1) * WEEK * 1440 + 240 - self.e.town_minutes) * self.e.minute))

    def tick(self):
        day = self.e.day()
        if day == self.m["day"]:
            return
        self.m["day"] = day
        if self.week() != self.m["week"]:
            self.counts()
        self.looks()
        self.lives.write(also=self.rows())

    def counts(self):
        m, old = self.m, self.m["mayor"]
        n = {}
        for who in m["votes"].values():
            n[who] = n.get(who, 0) + 1
        best = sorted((q for q in m["stand"] if n.get(q, 0) >= ENOUGH and self.lives.by_id(q)), key=lambda q: (-n[q], m["stand"][q]["t"]))
        m["mayor"] = None
        if best:
            who, q = best[0], m["stand"][best[0]]
            name = self.lives.by_id(who)["self"]["name"]
            m["mayor"] = dict(id=who, name=name, perk=q["perk"], n=n[who], terms=old["terms"] + 1 if old and old["id"] == who else 1)
            self.line(who, name, f"is the mayor of this week, with {n[who]} of {len(m['votes'])} votes")
        m.update(week=self.week(), stand={}, votes={})
        self.sets()
        for r in list(self.lives.on.values()):
            if r["plays"]:
                self.lives.tell(r["user"], dict(self.lives.state(r), fame=self.show(r["id"])))

    def looks(self):
        """Once a day: who is the richest, and who has come far. Nobody is named who does not want to be seen in the list."""
        rows = self.contests.names()
        for n, pid, name in rows:
            at = sum(n >= q for q, _ in RICH)
            if at > self.m["seen"].get(pid, 0):
                self.line(pid, name, RICH[at - 1][1])
                self.m["seen"][pid] = at
        if rows and rows[0][1] != self.m["top"] and rows[0][0] >= 100000:
            self.m["top"] = rows[0][1]
            self.line(rows[0][1], rows[0][2], "is the richest of all who play")

    # --- what one sees ---
    def board(self):
        m = self.m
        return dict(lines=[dict(t=q["t"], name=self.now(q), d=q["d"]) for q in m["lines"]], mayor=m["mayor"] and {k: m["mayor"][k] for k in ("id", "name", "perk", "n")}, left=self.left(), voted=len(m["votes"]),
                    stand=[dict(id=i, name=(self.lives.by_id(i) or dict(self=dict(name="")))["self"]["name"], perk=q["perk"]) for i, q in m["stand"].items()])

    def now(self, q):
        r = self.lives.by_id(q["id"])
        return r["self"]["name"] if r else q["name"]

    def show(self, pid):
        return dict(self.board(), mine=self.m["votes"].get(pid, ""))

    def do(self, user, key, d):
        r, what, m = self.lives.hold(user, key), d.get("do"), self.m
        pid = r["id"]
        if what in ("stand", "vote") and r["life"].get("age", 0) < GROWN:
            raise No("Live in the city for a quarter of an hour first, then you have a say.")
        if what == "stand":
            if d.get("perk") not in PERKS:
                raise No("What do you promise?")
            if m["mayor"] and m["mayor"]["id"] == pid and m["mayor"]["terms"] >= TERMS:
                raise No("Twice in a row is enough. Let somebody else try.")
            if pid not in m["stand"] and len(m["stand"]) >= MOST:
                raise No("Enough people stand this week.")
            m["stand"][pid] = dict(perk=d["perk"], t=m["stand"].get(pid, {}).get("t", self.lives.clock()))
        elif what == "back":
            m["stand"].pop(pid, None)
            m["votes"] = {k: v for k, v in m["votes"].items() if v != pid}
        elif what == "vote":
            if not isinstance(d.get("to"), str) or d["to"] not in m["stand"]:
                raise No("Nobody of that name stands.")
            m["votes"][pid] = d["to"]
        elif what != "look":
            raise No("That was not understood.")
        if what != "look":
            self.lives.write(also=self.rows())
        return self.show(pid)
