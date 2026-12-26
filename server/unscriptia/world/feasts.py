"""What is on in the city: cricket in the lanes, tournaments, parties, weddings, fairs and festivals.

The city has a calendar, people add their own events, and whoever is near, free and able to pay may go. Entry money goes to whoever hosts.
No model is asked: people with an AI read the list of events when they think anyway.
"""
import datetime as dt
import math
import re

from ..api.guards import bad
from . import layout, social

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
NAMES = {"newyear": "New Year", "ganpati": "Ganeshotsav", "diwali": "Diwali", "holi": "Holi", "eid": "Eid", "christmas": "Christmas", "navratri": "Navratri", "sankranti": "Makar Sankranti", "gudipadwa": "Gudi Padwa",
         "republic": "Republic Day", "independence": "Independence Day", "janmashtami": "Dahi Handi"}
FIXED = {(12, 31): "newyear", (1, 1): "newyear", (1, 14): "sankranti", (1, 26): "republic", (8, 15): "independence", (12, 25): "christmas"}
# Six town days pass in one real day, so the town keeps its own round of the other festivals: one on every sixth town day.
ROUND = ["ganpati", "eid", "diwali", "holi", "navratri", "gudipadwa", "janmashtami"]
DOES = {"cricket": "playing gully cricket", "tournament": "playing in the tournament", "match": "watching the match", "party": "dancing at the party", "wedding": "celebrating the wedding", "festival": "celebrating {}", "fair": "walking round the fair", "gathering": "sitting together with the others"}
KINDS = [("tournament", r"tournament|championship|\bcup\b|league"), ("cricket", r"cricket"), ("match", r"\bmatch\b|football|kabaddi"), ("wedding", r"wedding|shaadi|marriage"), ("fair", r"\bfair\b|\bmela\b|carnival|flea market"),
         ("party", r"party|dance|disco|\bdj\b|concert|new year|birthday|song evening|music")]
MOST = 14  # events that are known at the same time


def kind_of(words):
    """The kind of event that these words describe."""
    w = words.lower()
    return next((k for k, p in KINDS if re.search(p, w)), "gathering")


def middle(place):
    """Where at a place the people meet: a point that one can walk to, and that has room round it."""
    p = layout.PLACES[place]
    return min((s for s in layout.VISIT[place] if s["pose"] == "stand"), key=lambda s: math.dist((s["x"], s["z"]), (p["x"], p["z"])), default=layout.VISIT[place][0])


def ground_at(place):
    """The open ground that belongs to a place, if it has one within a short walk."""
    p = layout.PLACES[place]
    near = [g for g in layout.GROUNDS.get(p["area"], ()) if math.dist((g["x"], g["z"]), (p["x"], p["z"])) < 260]
    return min(near, key=lambda g: math.dist((g["x"], g["z"]), (p["x"], p["z"])), default=None)


def called(g):
    return g["name"] or f"the open ground near {layout.AREA[g['area']]['platform']['name']}"


def place_of(g):
    """The place of the map that is closest to a ground."""
    return min((k for k, p in layout.PLACES.items() if p["area"] == g["area"]), key=lambda k: math.dist((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), (g["x"], g["z"])))


class Feasts:
    """Mixed into the engine."""

    def real_day(self):
        """The date in Mumbai. The festivals with a fixed date follow it."""
        d = dt.datetime.now(IST)
        return d.month, d.day

    def ahead(self, hour, day=0):
        """The moment when the clock of the town next shows this hour, and some days after that."""
        return self.t + (((hour - self.hour) % 24) * 60 + day * 1440) * self.minute

    # --- the calendar ---
    def free_ground(self, areas, room=0):
        """An open ground without another event, in the first of these parts of the city that has one."""
        used = [(m["x"], m["z"]) for m in self.s["meetings"].values()]
        for area in areas:
            free = [g for g in layout.GROUNDS.get(area, ()) if g["r"] >= room and all(math.dist((g["x"], g["z"]), q) > 70 for q in used)]
            if free:
                return free[0]
        return None

    def lively(self):
        """The parts of the city by how many people live there, the fullest first."""
        n = {}
        for a in self.s["agents"].values():
            k = layout.HOMES[a["home"]]["area"]
            n[k] = n.get(k, 0) + 1
        return sorted(n, key=lambda k: (-n[k], self.r.random()))

    def announce(self, ground, kind, name, text, at, minutes, price=0, by=None, extra=None, news=True):
        mid = self.new_id("m")
        self.emit("meeting", by, dict(id=mid, kind=kind, name=name[:48], text=text[:120], at=round(at, 1), until=round(at + minutes * self.minute, 1), price=price, place=place_of(ground), where=called(ground), x=ground["x"], z=ground["z"], **(extra or {})))
        if news:
            self.emit("news", by, dict(text=f"{name}: {called(ground)}, {self.time_of(at)}{f', entry {price} coins' if price else ''}."))
        return mid

    def time_of(self, t):
        m = int(self.config.start_hour * 60 + t / self.minute)
        return f"{m // 60 % 24:02d}:{m % 60:02d}"

    def calendar(self):
        """Every morning: is it a festival, and what is on today?"""
        day, areas = self.day(), self.lively()
        if not areas:
            return
        fixed = FIXED.get(self.real_day())
        fest = fixed or (ROUND[day // 6 % len(ROUND)] if day % 6 == 0 else None)
        now = self.s["festival"]
        if now and self.t > now["until"]:
            now = None
            self.emit("festival", None, dict(id=None))
        if fest and not now:
            start, end = round(self.t, 1), round(self.ahead(4) if self.hour < 3.9 else self.t + 1430 * self.minute, 1)
            self.emit("festival", None, {"id": fest, "name": NAMES[fest], "from": start, "until": end})
            self.emit("news", None, dict(text=f"Today is {NAMES[fest]}. The whole city is on its feet."))
            hours, at = (300, 20.0) if fest == "newyear" else (420, 11.0) if fest in ("holi", "republic", "independence", "sankranti", "janmashtami", "eid") else (330, 17.5)
            for area in areas[:3]:
                if fest != "newyear" and (ground := self.free_ground([area])):
                    self.announce(ground, "festival", f"{NAMES[fest]} at {called(ground)}", f"{NAMES[fest]}, everybody is welcome", self.ahead(at), hours, news=area == areas[0])
        if fest == "newyear":
            self.host_party(areas, "New Year party", 8)
        elif day % 3 == 0:
            self.host_party(areas[self.r.randrange(min(4, len(areas))):], "", 5)
        if ground := self.free_ground(areas[day % 2:], 24 if day % 7 == 0 else 0):
            if day % 7 == 0:
                self.announce(ground, "tournament", f"The {layout.AREA[ground['area']]['name']} Cup", "Cricket tournament. The winning side shares the prize", self.ahead(15.5), 210, 4)
            else:
                self.announce(ground, "cricket", f"Gully cricket at {called(ground)}", "Gully cricket. Bring your own excuse", self.ahead(16.5), 100, news=False)
        if day % 7 == 3 and (ground := self.free_ground(["charniroad", *areas], 18)):
            self.announce(ground, "fair", f"Mela at {called(ground)}", "A fair with rides and food", self.ahead(12), 480)

    def host_party(self, areas, name, price):
        """Somebody with some money puts on a party, pays for the music and keeps the tickets."""
        hosts = [a for a in self.s["agents"].values() if not a["ai"] and not a["owner"] and a["money"] >= 50 and not a["homeless"] and not a["stopped"]]
        host = max(hosts, key=lambda a: (layout.HOMES[a["home"]]["area"] in areas[:3], a["money"]), default=None)
        ground = self.free_ground([layout.HOMES[host["home"]]["area"]] if host else []) or self.free_ground(areas)
        if not ground:
            return
        if host:
            self.emit("money", host["id"], {"from": host["id"], "to": "hall", "amount": 12, "why": "music and lights for a party"})
        name = name or (f"{social.first(host)}'s party" if host else "Open-air party")
        self.announce(ground, "party", name, f"{name}. Music till late", self.ahead(20), 240, price, host and host["id"])

    def plan_wedding(self, a, o):
        area = layout.HOMES[a["home"]]["area"]
        ground = self.free_ground([area, *self.lively()])
        if not ground:
            return
        hour = 18.5
        at = self.ahead(hour, 1 if (hour - self.hour) % 24 < 3 else 0)
        self.announce(ground, "wedding", f"{social.first(a)} & {social.first(o)}'s wedding", f"{a['name']} and {o['name']} are getting married. All friends are welcome", at, 210, by=a["id"], extra=dict(couple=[a["id"], o["id"]]))

    def events_over(self):
        """Ended events leave the list. After a tournament the winners share the prize."""
        for m in list(self.s["meetings"].values()):
            if self.t <= m["until"]:
                continue
            here = [self.s["agents"][g] for g in m["guests"] if g in self.s["agents"]]
            if m["kind"] == "tournament" and here:
                side = self.r.sample(here, max(1, len(here) // 2))
                share = min(m["price"] * len(here) + 24, max(0, self.s["shops"]["hall"]["till"] - 20)) // len(side)
                for a in side:
                    if share:
                        self.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": share, "why": "prize money"})
                    self.emit("memory", a["id"], dict(text=f"We won {m['name']}. My share was {share} coins.", weight=6))
                    self.mood(a, "proud")
                self.emit("news", None, dict(text=f"{', '.join(social.first(a) for a in side[:3])}{' and others' if len(side) > 3 else ''} won {m['name']}."))
            self.emit("meeting_over", None, dict(id=m["id"]))

    # --- going there ---
    def cost_to_go(self, a, m):
        here, there = self.area(a), layout.AREA[layout.PLACES[m["place"]]["area"]]
        return m["price"] + (0 if here is there else 2 * layout.RAIL.fare(here["id"], there["id"]))

    def could_join(self, a, m, spare=10):
        """Is there still time, and are the coins there?"""
        return a["id"] not in m["guests"] and self.t + self.travel_time(a, m["x"], m["z"]) < m["until"] - 20 * self.minute and a["money"] >= self.cost_to_go(a, m) + spare

    def outing(self, a):
        """People without an AI go to an event by themselves when it is near, they are free and they can pay. True if they go."""
        needs = None
        for m in self.s["meetings"].values():
            early = m["at"] - self.t - self.travel_time(a, m["x"], m["z"])
            mine = a["id"] in (m.get("couple") or [m["by"]])
            if early > (20 if mine else 12) * self.minute or not self.could_join(a, m, 0 if mine else 12):
                continue
            far = layout.PLACES[m["place"]]["area"] != self.area(a)["id"]
            if not mine:
                key = (m["id"], a["id"])
                if key in self.asked:
                    continue
                self.asked.add(key)  # everybody decides once about every event
                friend = any(self.s["agents"][g]["id"] in a["opinions"] and a["opinions"][g]["score"] >= 4 for g in (m.get("couple") or [m["by"]]) if g in self.s["agents"])
                chance = {"festival": .55, "wedding": .1, "party": .3, "tournament": .3, "cricket": .3, "fair": .35}.get(m["kind"], .3) * (.5 if far else 1) + (.5 if friend else 0)
                if self.r.random() > chance:
                    continue
            needs = needs or self.needs(a)
            if needs["food"] < 25 or needs["rest"] < 15:
                continue
            self.join(a, m)
            return True
        return False

    def join(self, a, m):
        self.walk(a, *self.place_in(a, m), f"going to {m['name'] or m['text']}", [dict(do="guest", event=m["id"])], m["place"])

    def place_in(self, a, m):
        """A free spot in the circle."""
        taken = [(o["act"]["x"], o["act"]["z"]) if o["act"]["kind"] != "walk" else tuple(o["act"]["path"][-1]) for o in self.s["agents"].values() if o["id"] != a["id"]]
        for dx, dz in layout.CIRCLE:
            p = (round(m["x"] + dx, 2), round(m["z"] + dz, 2))
            if all(abs(p[0] - q[0]) + abs(p[1] - q[1]) > .7 for q in taken):
                return p
        return round(m["x"] + self.r.uniform(-3, 3), 2), round(m["z"] + self.r.uniform(-3, 3), 2)

    def do_guest(self, a, q, rest):
        m = self.s["meetings"].get(q["event"])
        if not m or self.t > m["until"] - 5 * self.minute:
            return self.fail(a, "It was over when you got there.")
        x, z, _ = self.pos(a)
        spot = dict(x=round(x, 2), z=round(z, 2), face=round(math.atan2(m["x"] - x, m["z"] - z), 3), pose="stand")
        if self.t < m["at"]:
            return self.act(a, "wait", f"waiting for {m['name'] or m['text']}", min(60, m["at"] - self.t + .5), [q], spot, place=m["place"])
        host = m["by"] if m["by"] in self.s["agents"] else "hall"
        if m["price"] and a["id"] not in m["guests"] and host != a["id"]:
            if a["money"] < m["price"]:
                return self.fail(a, f"The entry is {m['price']} coins, and you only have {a['money']}.")
            self.emit("money", a["id"], {"from": a["id"], "to": host, "amount": m["price"], "why": f"tickets: {m['name']}"})
        fest = self.s["festival"]
        label = DOES.get(m["kind"], DOES["gathering"]).format(fest["name"] if fest else "together")
        self.emit("guest", a["id"], dict(id=m["id"], name=m["name"] or m["text"], kind=m["kind"]))
        self.emit("boost", a["id"], dict(need="company", value=35))
        self.emit("boost", a["id"], dict(need="purpose", value=15))
        if host not in ("hall", a["id"]) and self.s["agents"][host]["id"] in a["opinions"]:
            self.feel(a, self.s["agents"][host], 1, "puts on a good party" if m["kind"] == "party" else "invited everybody")
        self.emit("memory", a["id"], dict(text=f"I was at {m['name'] or m['text']}.", weight=3))
        self.mood(a, "happy")
        self.act(a, "look", label, min(m["until"] - self.t, self.r.uniform(35, 80) * self.minute), [dict(do="had_fun")], spot, anim="cheer" if m["kind"] in ("party", "tournament", "match", "festival", "cricket") else None, place=m["place"])

    def do_host(self, a, q, rest):
        """Somebody puts on an event of their own."""
        place = q["place"] if q["place"] in layout.VISIT else None
        near = ground_at(place) if place else None
        ground = near if near and all(math.dist((near["x"], near["z"]), (m["x"], m["z"])) > 70 for m in self.s["meetings"].values()) else self.free_ground([layout.PLACES[place]["area"] if place else self.area(a)["id"], layout.HOMES[a["home"]]["area"], *self.lively()])
        if not ground:
            return self.fail(a, "Every open place is taken by another event.")
        text = q["text"] if not (bad(q["text"]) or self.leaks(a, q["text"])) else q["name"]
        name = q["name"] if not (bad(q["name"]) or self.leaks(a, q["name"], 5)) else f"{social.first(a)}'s event"
        kind = kind_of(f"{q['name']} {q['text']}")
        at = self.t + 150 * self.minute if 8 <= self.hour < 19 else self.ahead(17.5)
        self.announce(ground, kind, name, text, at, 210, max(0, min(20, q["price"])), a["id"])
        self.emit("memory", a["id"], dict(text=f"I am putting on {name} at {called(ground)}, {self.time_of(at)}.", weight=5))
        self.mood(a, "hopeful")
        self.act(a, "look", "telling everybody about it", 12, anim="wave")

    def do_had_fun(self, a, q, rest):
        self.decide(a)

    def start_attend(self, a, target, d=None):
        t = target.lower().strip()
        on = [m for m in self.s["meetings"].values() if self.could_join(a, m, 0)]
        m = next((m for m in on if t in (m["id"], m["name"].lower(), m["kind"])), None) or next((m for m in on if t and (t in m["name"].lower() or t in m["text"].lower() or m["place"] == t)), None) or (min(on, key=lambda m: self.travel_time(a, m["x"], m["z"]), default=None) if not t else None)
        if not m:
            return self.fail(a, "There is no such event now, or you cannot pay for it.")
        if m["at"] - self.t > 150 * self.minute:
            return self.fail(a, f"{m['name'] or m['text']} begins at {self.time_of(m['at'])}. That is a long time to wait.")
        self.join(a, m)
