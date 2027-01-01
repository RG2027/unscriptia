"""Who plays in the city right now, and who can see whom.

Nothing of it is stored. Each player says about twice a second where he is, and only while he moves; somebody whom nobody can see says it every few seconds. Every half second each viewer hears of those near him,
and of nobody else. When nobody plays, or nobody is near, nothing is sent at all.
"""
import json
import math
from collections import defaultdict

from .lives import number, pack

CELL, MOST = 130, 24  # metres; how many players one viewer is shown at a time: the nearest
RIDES = ("train", "metro", "bus", "ferry", "auto", "taxi", "scooter", "car", "plane", "stadium")


def place_of(v):
    """The street, a room, or a vehicle: only words of a known form."""
    if not isinstance(v, str) or len(v) > 70 or not all(c.isprintable() and c not in '<>"&\\' for c in v):
        return ""
    return v if v.startswith("r:") or v.split(":")[0] in RIDES else ""


FINE = {**dict.fromkeys("efgh", "vayu"), **dict.fromkeys("ijkl", "mahal")}  # the paints of the two fine cars, as web/src/play/wheel.ts has them


class Player:
    def __init__(self, user, pid, name):
        self.user, self.id, self.name = user, pid, name
        self.x = self.z = self.y = 0.0
        self.what = self.place = ""
        self.cell, self.row, self.card, self.version = None, None, "", 0
        self.moved = self.seen = False
        self.heard = None  # has he been told whether anybody sees him?
        self.street = None  # where he was last under the open sky, on his own feet

    def wears(self, card):
        if (card := pack(card)) != self.card:
            self.version += 1
            self.card = card


class Players:
    def __init__(self, hub, lives):
        self.hub, self.lives = hub, lives
        self.on, self.at, self.knows = {}, {}, {}  # by the queue of the connection: the player, the cell that is looked at, and whom the viewer has been shown
        self.gone_ = lambda pid, p: None  # somebody has stopped playing (ties.py)
        self.owns = lambda user, k: False  # has he bought this fine car? (goods.py)
        lives.tell, lives.near, lives.serves, lives.stands = self.tell, self.near, self.serves, self.stands

    # --- what the connections say ---
    def hear(self, q, user, text):
        """A message of a browser. False if it makes no sense: then the connection ends."""
        try:
            m = json.loads(text)
        except ValueError:
            return False
        if not isinstance(m, dict):
            return False
        if "p" in m and q in self.on:
            self.moves(q, m["p"])
        elif "at" in m and q not in self.on:
            self.looks(q, m["at"])
        elif "play" in m:
            self.enters(q, user, m["play"])
        elif "stop" in m:
            self.leaves(q)
        return True

    def enters(self, q, user, key):
        r = self.lives.on.get(user) if user else None
        if not r or not r["key"] or r["key"] != key:
            return self.hub.put(q, '{"off":1}')
        for other in [o for o, p in self.on.items() if p.user == user and o is not q]:  # the same login on another device
            self.leaves(other, False)
            self.hub.put(other, '{"off":1}')
        r["plays"] = True
        if q not in self.on:
            self.on[q] = Player(user, r["id"], r["self"]["name"])
        self.dress(user)

    def dress(self, user):
        """His looks or his business have changed."""
        r = self.lives.on.get(user)
        for p in self.on.values():
            if r and p.user == user:
                p.name = r["self"]["name"]
                p.wears(dict(r["self"], firm=self.lives.board(r["firm"]), **(dict(firms=more) if (more := [self.lives.board(i) for i in self.lives.of(r)[1:]]) else {})))

    def moves(self, q, v):
        """Where he is: [x, z, height, direction, what he does, where, and in a vehicle his seat: x, z, direction, sitting]."""
        p = self.on[q]
        if not isinstance(v, list) or not 6 <= len(v) <= 10 or any(number(n, -2e5, 2e5) is None for n in (*v[:4], *v[6:])):
            return
        p.x, p.z = v[0], v[1]
        p.what = v[4] if isinstance(v[4], str) and len(v[4]) <= 20 and all(c.isalpha() or c == " " for c in v[4]) else ""
        if p.what[:6] == "drive " and (k := FINE.get(p.what[6:7])) and not self.owns(p.user, k):
            p.what = "drive a" + p.what[7:]  # nobody is seen in a car that he has not bought
        p.place = place_of(v[5])
        if not p.place:
            p.street = (p.x, p.z)
        p.row = pack([p.id, *(round(n, 2) for n in v[:4]), p.what, p.place, *(round(n, 2) for n in v[6:])])
        p.cell = self.at[q] = (p.x // CELL, p.z // CELL)
        p.moved = True

    def looks(self, q, at):
        """A viewer who only looks around says which part of the city he sees from near."""
        if isinstance(at, list) and len(at) == 2 and all(number(n, -2e5, 2e5) is not None for n in at):
            self.at[q] = (at[0] // CELL, at[1] // CELL)
        else:
            self.at.pop(q, None)
            self.forget(q)

    def forget(self, q):
        if gone := self.knows.pop(q, None):
            self.hub.put(q, '{"w":[],"x":' + pack(list(gone)) + "}")

    def leaves(self, q, last=True):
        """He stops playing, or his connection is gone. last: nobody else plays this character."""
        if p := self.on.pop(q, None):
            self.at.pop(q, None)
            self.forget(q)
            if last:
                self.lives.stop(p.user)
                self.gone_(p.id, p)

    def gone(self, q):
        self.knows.pop(q, None)
        self.leaves(q)
        self.at.pop(q, None)

    # --- what the connections hear ---
    def beat(self):
        """Tells every viewer of the players around him: who came, who moved, who is gone."""
        if not self.on and not self.knows:
            return
        cells = defaultdict(list)
        for p in self.on.values():
            p.seen = False
            if p.row:
                cells[p.cell].append(p)
        for q, (a, b) in list(self.at.items()):
            me, had = self.on.get(q), self.knows.get(q)
            near = [p for i in (a - 1, a, a + 1) for j in (b - 1, b, b + 1) if (i, j) in cells for p in cells[i, j] if p is not me]
            if not near and not had:
                continue
            for p in near:
                p.seen = True
            if len(near) > MOST:
                x, z = (me.x, me.z) if me else ((a + .5) * CELL, (b + .5) * CELL)
                near = sorted(near, key=lambda p: abs(p.x - x) + abs(p.z - z))[:MOST]
            had = had or {}
            new = [p for p in near if had.get(p.id) != p.version]
            say = [p.row for p in near if p.moved or had.get(p.id) != p.version]
            now = {p.id: p.version for p in near}
            gone = [k for k in had if k not in now]
            if say or gone:
                self.hub.put(q, '{"w":[' + ",".join(say) + "]" + (',"c":{' + ",".join(f'"{p.id}":{p.card}' for p in new) + "}" if new else "") + (',"x":' + pack(gone) if gone else "") + "}")
            if now:
                self.knows[q] = now
            else:
                self.knows.pop(q, None)
        for q, p in list(self.on.items()):
            p.moved = False
            if p.heard != p.seen:  # alone, he need not say it so often
                p.heard = p.seen
                self.hub.put(q, '{"near":1}' if p.seen else '{"near":0}')

    def tell(self, user, what):
        for q, p in list(self.on.items()):
            if p.user == user:
                self.hub.put(q, pack(dict(me=what)))
        self.dress(user)

    # --- what the lives ask ---
    def near(self, a, b):
        p, o = (next((p for p in self.on.values() if p.id == i and p.row), None) for i in (a, b))
        return bool(p and o) and (p.place == o.place and bool(p.place) or math.dist((p.x, p.z), (o.x, o.z)) < 15)

    def serves(self, f):
        mates = {m["id"] for m in f["mates"]}
        return sum(1 for p in self.on.values() if p.id in mates and p.what == "job serve" and not p.place and math.dist((p.x, p.z), (f["x"], f["z"])) < 10)

    def stands(self, pid, f):
        return any(p.id == pid and not p.place and math.dist((p.x, p.z), (f["x"], f["z"])) < 12 for p in self.on.values())

    def who(self, pid=None):
        """Everybody who plays now, for those who look for a friend."""
        return [dict(id=p.id, name=p.name, x=round(p.x), z=round(p.z), place=p.place) for p in self.on.values() if p.row and (pid is None or p.id == pid)][:100]
