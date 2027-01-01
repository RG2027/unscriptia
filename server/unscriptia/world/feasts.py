"""What is on in the city: cricket in the lanes, tournaments, parties, weddings, fairs and festivals.

The city has a calendar, people add their own events, and whoever is near, free and able to pay may go. Entry money goes to whoever hosts.
No model is asked: people with an AI read the list of events when they think anyway.
"""
import datetime as dt
import math
import re

from ..api.guards import bad
from . import layout, life, matches, social, state
from .prices import rs

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
NAMES = {"newyear": "New Year", "ganpati": "Ganeshotsav", "diwali": "Diwali", "holi": "Holi", "eid": "Eid", "christmas": "Christmas", "navratri": "Navratri", "sankranti": "Makar Sankranti", "gudipadwa": "Gudi Padwa",
         "republic": "Republic Day", "independence": "Independence Day", "janmashtami": "Dahi Handi"}
FIXED = {(12, 31): "newyear", (1, 1): "newyear", (1, 14): "sankranti", (1, 26): "republic", (8, 15): "independence", (12, 24): "christmas", (12, 25): "christmas"}
# Six town days pass in one real day, so the town keeps its own round of the other festivals: one on every sixth town day.
ROUND = ["holi", "navratri", "gudipadwa", "janmashtami", "ganpati", "diwali", "eid", "christmas"]
# Some last two town days in that round. The second is the day of the farewell, or of Lakshmi Pujan. Holi begins with the fires of the evening before, and Christmas with the mass of the night before.
SECOND = {"ganpati": "visarjan", "diwali": "pujan", "holi": None, "christmas": None}
EVE = {"holi": "dahan", "christmas": "eve"}
# Their real dates, on which they fill every town day. 2027: Ganesh Chaturthi on 4 September and Diwali on 29 October as in the list of public holidays of Maharashtra, Bhaubeej on 31 October as in the notification of the state;
# Anant Chaturdashi on 14 September and Dhanteras on 27 October as in the Hindu calendars. Idols go to the water after one and a half, five, seven and eleven days. Later years: add a line when the list of the state is out.
GREAT = [("ganpati", dt.date(2027, 9, 4), dt.date(2027, 9, 14), {1: "visarjan", 4: "visarjan", 6: "visarjan", 10: "visarjan"}), ("diwali", dt.date(2027, 10, 27), dt.date(2027, 10, 31), {2: "pujan"})]
# The others whose date moves. 2027: Eid on 10 March and Bakri Eid on 17 May (each by the moon, so it can be a day later) and Dasara on 9 October as in the list of holidays of Maharashtra, so the nine nights of Navratri from 30 September;
# the Holi fires on Sunday 21 March after sunset and the colours on the 22nd, as in the notification of the state and the Hindu calendars for Mumbai (the list of the central government has the 23rd).
DATED = [("eid", dt.date(2027, 3, 10), dt.date(2027, 3, 10), {}), ("holi", dt.date(2027, 3, 21), dt.date(2027, 3, 22), {0: "dahan"}), ("eid", dt.date(2027, 5, 17), dt.date(2027, 5, 17), {0: "bakri"}),
         ("navratri", dt.date(2027, 9, 30), dt.date(2027, 10, 8), {k: f"n{k + 1}" for k in range(9)})]
TITLES = {("eid", "bakri"): "Bakri Eid", ("holi", "dahan"): "Holika Dahan", ("christmas", "eve"): "Christmas Eve"}
SAYS = {"pujan": "Tonight is Lakshmi Pujan. Lamps stand before every door.", "dahan": "Tonight the Holi fires burn in the lanes. The colours come tomorrow.", "eve": "It is Christmas Eve. The churches are open until after midnight."}
DOES = {"cricket": "playing gully cricket", "tournament": "playing in the tournament", "match": "playing in the match", "party": "dancing at the party", "wedding": "celebrating the wedding", "festival": "celebrating {}", "fair": "walking round the fair", "gathering": "sitting together with the others",
        "exercise": "stretching and laughing with the others", "games": "playing carrom and chess", "talk": "listening to the talk", "music": "singing along", "stories": "listening to the stories"}
WATCHES = {"cricket": "watching the gully cricket", "tournament": "watching the tournament", "match": "watching the match"}  # here somebody can take part or only watch
LEADS = {"exercise": ("leading the laughter club", "wave"), "games": ("setting up the next board", None), "talk": ("giving a talk", "serve"), "music": ("singing for everybody", "wave"), "stories": ("telling a story", "serve")}
SIDE = 16  # so many can play at the same time
KINDS = [("tournament", r"tournament|championship|\bcup\b|league"), ("cricket", r"cricket"), ("match", r"\bmatch\b|football|kabaddi"), ("wedding", r"wedding|shaadi|marriage"), ("fair", r"\bfair\b|\bmela\b|carnival|flea market"),
         ("party", r"party|dance|disco|\bdj\b|concert|new year|birthday|song evening|music")]
# The small things of every day, each held by somebody who lives there: hour, minutes, kind, who holds it, name, what it is.
DAILY = [(6.25, 60, "exercise", (), "{who}'s laughter club", "Stretching, breathing and laughing aloud. Everybody can do it"), (7.5, 100, "cricket", (), "Morning cricket with {who}", "Gully cricket before the sun is high"),
         (9.2, 75, "stories", ("bookseller", "writer", "teacher", "clerk"), "Newspaper circle with {who}", "The morning papers, read aloud"), (10.5, 120, "games", (), "Carrom and chess with {who}", "Two boards in the shade. The winner stays"), (13.0, 90, "stories", ("writer", "bookseller", "taxi driver", "fisher", "boatman", "watchman"), "{who}'s stories of Mumbai", "Old stories of the city, in the lunch hour"),
         (14.75, 90, "talk", ("teacher", "doctor", "programmer", "nurse", "writer", "gardener", "cook", "tailor", "student", "clerk"), "{who} talks about {topic}", "A talk on the grass. Questions are welcome"), (16.5, 100, "cricket", (), "Gully cricket with {who}", "Gully cricket. Bring your own excuse"),
         (18.25, 100, "music", ("singer", "film extra", "street painter"), "Songs with {who}", "Old film songs. Everybody sings"), (20.25, 90, "games", (), "Evening carrom with {who}", "Carrom and chess under the lamp"),
         (21.25, 100, "cricket", (), "Night cricket with {who}", "Tennis ball cricket under the lights"), (22.75, 165, "music", ("singer", "film extra", "chaiwala"), "Late songs with {who}", "Quiet songs for those who cannot sleep"), (29.5, 75, "exercise", (), "Sunrise stretch with {who}", "Stretching while the sky turns light")]
TOPICS = {"teacher": "learning at any age", "doctor": "a healthy heart", "programmer": "how computers think", "nurse": "first aid at home", "writer": "writing one page a day", "gardener": "plants on a balcony", "cook": "good food for little money", "tailor": "making clothes last", "student": "exams without fear", "clerk": "filling in forms"}


def at_night(fest, part):
    """Festivals that begin when it is dark."""
    return fest == "navratri" or part in ("dahan", "eve", "pujan")


def kind_of(words):
    """The kind of event that these words describe."""
    w = words.lower()
    return next((k for k, p in KINDS if re.search(p, w)), "gathering")


def middle(place):
    """Where at a place the people meet: a point that one can walk to, and that has room round it."""
    p = layout.PLACES[place]
    if "inside" in p:  # nobody puts up a tent in a room: they meet before the door
        return layout.before(p["inside"])
    return min((s for s in layout.VISIT[place] if s["pose"] == "stand"), key=lambda s: math.dist((s["x"], s["z"]), (p["x"], p["z"])), default=layout.VISIT[place][0])


def ground_at(place):
    """The open ground that belongs to a place, if it has one within a short walk."""
    p = layout.PLACES[place]
    near = [g for g in layout.GROUNDS.get(p["area"], ()) if math.dist((g["x"], g["z"]), (p["x"], p["z"])) < 260]
    return min(near, key=lambda g: math.dist((g["x"], g["z"]), (p["x"], p["z"])), default=None)


def called(g):
    return g["name"] or f"the open ground near {layout.AREA[g['area']]['platform']['name']}"


def place_of(g):
    """The place of the map that is closest to a ground. Not a shop or a police station: whoever is at one of those is inside."""
    return min((k for k, p in layout.PLACES.items() if p["area"] == g["area"] and "inside" not in p and "trade" not in p), key=lambda k: math.dist((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), (g["x"], g["z"])))


def goals(queue):
    """The events that somebody is on the way to or at, also behind a train ride."""
    return [e for q in queue for e in (q.get("event"), *goals(q.get("queue") or []), *(goals([dict(q["then"])]) if isinstance(q.get("then"), dict) else [])) if e]


class Feasts:
    """Mixed into the engine."""

    def real_day(self):
        """The date in Mumbai. The festivals with a fixed date follow it."""
        d = self.real_date()
        return d.month, d.day

    def real_date(self):
        return dt.datetime.now(IST).date()

    def feast_of(self, day):
        """Which festival a day of the town is, and which part of it: by the real date, or by the round of the town. Two times None on a plain day."""
        if fixed := FIXED.get(self.real_day()):
            return fixed, "eve" if self.real_day() == (12, 24) else None
        now = self.real_date()
        for fest, first, last, parts in GREAT + DATED:
            if first <= now <= last:
                return fest, parts.get((now - first).days, "days" if first < now < last else None)
        fest = ROUND[day // 6 % len(ROUND)]
        return (fest, EVE.get(fest)) if day % 6 == 0 else (fest, SECOND[fest]) if day % 6 == 1 and fest in SECOND else (None, None)

    def ahead(self, hour, day=0):
        """The moment when the clock of the town next shows this hour, and some days after that."""
        return self.t + (((hour - self.hour) % 24) * 60 + day * 1440) * self.minute

    # --- the calendar ---
    def free_ground(self, areas, room=0, near=None):
        """An open ground without another event, in the first of these parts of the city that has one."""
        used = [(m["x"], m["z"]) for m in self.s["meetings"].values()]
        for area in areas:
            free = [g for g in layout.GROUNDS.get(area, ()) if g["r"] >= room and (not near or math.dist((g["x"], g["z"]), near) < 1500) and all(math.dist((g["x"], g["z"]), q) > 70 for q in used)]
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
        self.emit("meeting", by, dict(id=mid, kind=kind, name=name[:48], text=text[:120], at=round(at, 1), until=round(at + minutes * self.minute, 1), price=price, place=ground.get("hall") or place_of(ground), where=called(ground), x=ground["x"], z=ground["z"], **(extra or {})))
        if news:
            self.emit("news", by, dict(text=f"{name}: {called(ground)}, {self.time_of(at)}{f', entry {rs(price)}' if price else ''}."))
        return mid

    def time_of(self, t):
        m = int(self.config.start_hour * 60 + t / self.minute)
        return f"{m // 60 % 24:02d}:{m % 60:02d}"

    def calendar(self):
        """Every morning: is it a festival, and what is on today?"""
        day, areas = self.day(), self.lively()
        if not areas:
            return
        fest, part = self.feast_of(day)
        now = self.s["festival"]
        if now and self.t > now["until"]:
            now = None
            self.emit("festival", None, dict(id=None))
        if fest and not now:
            start, end = round(self.t, 1), round(self.ahead(4) if self.hour < 3.9 else self.t + 1430 * self.minute, 1)
            name = TITLES.get((fest, part), NAMES[fest])
            self.emit("festival", None, {"id": fest, "name": name, "from": start, "until": end, **({"stage": part} if part else {})})
            if part == "visarjan":
                return self.farewell()
            self.emit("news", None, dict(text=SAYS.get(part) or (f"Night {part[1]} of Navratri. After dark the city dances garba." if fest == "navratri" and part else f"Today is {name}. The whole city is on its feet.")))
            if areas := self.lively():
                self.tip("feast", f"{name}: the whole city is on its feet", areas[0], fact=f"Today is {name}. In {layout.AREA[areas[0]]['name']} the lanes {'fill as soon as it is dark' if at_night(fest, part) else 'are full since the morning'}.")
            hours, at = (300, 20.0) if fest == "newyear" else (240, 19.0) if part == "dahan" else (270, 20.0) if part == "eve" else (300 if part in (None, "n7", "n8", "n9") else 180, 19.0) if fest == "navratri" else (420, 11.0) if fest in ("holi", "republic", "independence", "sankranti", "janmashtami", "eid") else (330, 17.5)
            for area in areas[:3]:
                if fest != "newyear" and (ground := self.free_ground([area])):
                    self.announce(ground, "festival", f"{name} at {called(ground)}", f"{name}, everybody is welcome", self.ahead(at), hours, news=area == areas[0])
        if fest == "newyear":
            self.host_party(areas, "New Year party", 500)
        elif day % 3 == 0:
            self.host_party(areas[self.r.randrange(min(4, len(areas))):], "", 300)
        if day % 7 == 0 and (ground := self.free_ground(areas, 24)):
            self.announce(ground, "tournament", f"The {layout.AREA[ground['area']]['name']} Cup", "Cricket tournament. The winning side shares the prize", self.ahead(15.5), 210, 100)
        if day % 7 == 3 and (ground := self.free_ground(["charniroad", *areas], 18)):
            self.announce(ground, "fair", f"Mela at {called(ground)}", "A fair with rides and food", self.ahead(12), 480)

        self.small_things()

    def farewell(self):
        """The last day of Ganeshotsav: from noon until midnight the city walks to the water. How it looks follows from the clock (web: real/rites.ts)."""
        self.emit("news", None, dict(text="Today Ganpati goes home. The whole city walks to the sea."))
        beaches = [g for gs in layout.GROUNDS.values() for g in gs if g["name"] in ("Girgaon Chowpatty", "Juhu Beach")]
        for g in beaches:
            self.announce(g, "festival", f"Ganpati visarjan at {g['name']}", "The farewell. Ganpati Bappa Morya, come early next year", self.ahead(12), 710, news=False)
        self.tip("feast", "Ganpati goes home: the whole city walks to the sea", beaches[0]["area"], fact="Drums since noon, and red powder on every shirt. At the beaches families carry their Ganpati into the water, wait until he is gone, and walk home more quietly than they came.")
        self.small_things()

    def small_things(self):
        """What people hold every day, each in another part of the city, so that something is on or near at every hour."""
        busy, seen = {m["by"] for m in self.s["meetings"].values()}, set()
        folk = [a for a in self.s["agents"].values() if not a["owner"] and not a["ai"] and not a["homeless"] and not a["stopped"] and not a.get("hidden") and a["health"] > 40 and a["id"] not in busy and life.adult(a)]
        self.r.shuffle(folk)
        for hour, minutes, kind, jobs, name, text in DAILY:
            bird = 1 if hour < 9 or hour > 24 else -1 if hour > 20 else 0  # early birds hold the early ones, night owls the late ones
            home = lambda a: layout.HOMES[a["home"]]["door"]
            fit = lambda a: (bool(jobs) and a["job"] not in jobs, layout.HOMES[a["home"]]["area"] in seen, a["owl"] * bird)
            for a in sorted(folk, key=fit):
                area = layout.HOMES[a["home"]]["area"]
                if kind == "talk" and a["job"] not in TOPICS or not (ground := self.free_ground([area], near=home(a))):
                    continue
                folk.remove(a)
                seen.add(area)
                self.announce(ground, kind, name.format(who=social.first(a), topic=TOPICS.get(a["job"])), text, self.ahead(hour % 24, hour // 24), minutes, by=a["id"], news=False)
                break

    def host_party(self, areas, name, price):
        """Somebody with some money puts on a party, pays for the music and keeps the tickets."""
        hosts = [a for a in self.s["agents"].values() if not a["ai"] and not a["owner"] and a["money"] >= 3500 and not a["homeless"] and not a["stopped"]]
        host = max(hosts, key=lambda a: (layout.HOMES[a["home"]]["area"] in areas[:3], a["money"]), default=None)
        ground = self.free_ground([layout.HOMES[host["home"]]["area"]] if host else []) or self.free_ground(areas)
        if not ground:
            return
        if host:
            self.emit("money", host["id"], {"from": host["id"], "to": "hall", "amount": 1200, "why": "music and lights for a party"})
        name = name or (f"{social.first(host)}'s party" if host else "Open-air party")
        self.announce(ground, "party", name, f"{name}. Music till late", self.ahead(20), 240, price, host and host["id"])

    def hall_near(self, door, area):
        """The hall of a real hotel in the couple's part of the city or the next one, if no other wedding is there."""
        at, used = layout.AREA[area]["platform"], {m["place"] for m in self.s["meetings"].values() if m.get("hall")}
        far = lambda k: math.dist((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), (at["x"], at["z"]))
        k = min((k for k, v in layout.VENUES.items() if v == "hotel" and k not in used and far(k) < 6000), key=lambda k: (layout.PLACES[k]["area"] != area, far(k)), default=None)
        if not k:
            return None
        spot, p = layout.VISIT[k][0], layout.PLACES[k]
        return dict(name=f"the hall of {p['name']}", area=p["area"], x=spot["x"], z=spot["z"], hall=k)

    def plan_wedding(self, a, o):
        area = layout.HOMES[a["home"]]["area"]
        ground = self.hall_near(layout.HOMES[a["home"]]["door"], area) or self.free_ground([area, *self.lively()])
        if not ground:
            return
        hour = 18.5
        at = self.ahead(hour, 1 if (hour - self.hour) % 24 < 3 else 0)
        self.announce(ground, "wedding", f"{social.first(a)} & {social.first(o)}'s wedding", f"{a['name']} and {o['name']} are getting married. All friends are welcome", at, 210, by=a["id"], extra=dict(couple=[a["id"], o["id"]], hall="hall" in ground))
        return called(ground)

    # --- the stadiums ---
    def fixtures(self):
        """The next matches in the stadiums that people can walk to, each stadium once and Wankhede first. Who plays, and how it ends, follows from the clock (matches.py)."""
        if self.t < self.fixtures_at:
            return
        self.fixtures_at = self.t + 60 * self.minute
        on = [m["match"][0] for m in self.s["meetings"].values() if m.get("match")]
        for x in sorted(matches.between(self.t + 60 * self.minute, self.t + 900 * self.minute, self.minute, self.config.start_hour), key=lambda x: (x["stadium"] != "wankhede", x["at"])):
            a = matches.STADIUMS[x["stadium"]]
            if len(on) >= 3 or x["stadium"] in on or not a["gate"]:
                continue
            on.append(x["stadium"])
            what = f"Cricket, {a['overs']} overs a side" if a["sport"] == "cricket" else a["sport"].capitalize()
            self.announce(dict(name=a["name"], area=a["area"], x=a["gate"][0], z=a["gate"][1]), "stadium", f"{x['home']} v {x['away']}", f"{what}, at {a['name']}", x["at"], (x["until"] + 40 - x["at"]) / self.minute,
                          500 if x["stadium"] == "wankhede" else 200, extra=dict(match=x["key"]), news=x["stadium"] == "wankhede")

    def match_of(self, m):
        return matches.match(*m["match"], self.minute, self.config.start_hour)

    def events_over(self):
        """Ended events leave the list. After a tournament the winners share the prize."""
        self.fixtures()
        for m in list(self.s["meetings"].values()):
            if self.t <= m["until"]:
                if self.t > m["at"] + 40 * self.minute and not m["guests"] and (m["kind"] in LEADS or m["kind"] == "cricket") and (host := self.s["agents"].get(m["by"])) and not host["owner"] and m["id"] not in goals(host["queue"]):
                    self.emit("news", None, dict(text=f"{m['name']} is called off: {social.first(host)} did not come."))  # nothing stands on the list that does not happen
                    self.emit("meeting_over", None, dict(id=m["id"]))
                continue
            here = [self.s["agents"][g] for g in m["players"] if g in self.s["agents"]]
            if m["kind"] == "tournament" and here:
                side = self.r.sample(here, max(1, len(here) // 2))
                share = min(m["price"] * len(here) + 2400, max(0, self.s["shops"]["hall"]["till"] - 2000)) // len(side)
                for a in side:
                    if share:
                        self.emit("money", a["id"], {"from": "hall", "to": a["id"], "amount": share, "why": "prize money"})
                    self.emit("memory", a["id"], dict(text=f"We won {m['name']}. My share was {rs(share)}.", weight=6))
                    self.mood(a, "proud", f"won {m['name']}", 40)
                self.emit("news", None, dict(text=f"{', '.join(social.first(a) for a in side[:3])}{' and others' if len(side) > 3 else ''} won {m['name']}."))
            if m.get("match") and m["price"] > 300:
                self.emit("news", None, dict(text=f"{m['where']}: {matches.story(x := self.match_of(m), x['until'])}."))
                self.tip("match", f"{m['where']}: {matches.story(x, x['until'])}", layout.area_at(m["x"], m["z"])["id"], fact=f"{matches.story(x, x['until'])}. The people went home singing, at least half of them.")
            self.emit("meeting_over", None, dict(id=m["id"]))

    # --- going there ---
    def entry(self, a, m, play=False):
        """What this event costs somebody at the gate. Whoever only watches a tournament pays nothing."""
        return 0 if a["id"] in m["guests"] and (not play or a["id"] in m["players"] or m["kind"] != "tournament") or a["id"] == m["by"] or m["kind"] == "tournament" and not play else m["price"]

    def cost_to_go(self, a, m, play=True):
        here, there = self.area(a), layout.AREA[layout.PLACES[m["place"]]["area"]]
        return self.entry(a, m, play) + (0 if here is there else (1 if (a["ticket"] or {}).get("to") == there["id"] else 2) * layout.RAIL.fare(here["id"], there["id"]))  # there and back

    def could_join(self, a, m, spare=200):
        """Is there still time, and is the money there?"""
        return a["id"] not in m["guests"] and self.t + self.travel_time(a, m["x"], m["z"]) < m["until"] - 20 * self.minute and a["money"] >= self.cost_to_go(a, m, False) + spare

    def outing(self, a):
        """People without an AI go to an event by themselves when it is near, they are free and they can pay. True if they go."""
        needs = None
        if (d := self.date_of(a["id"])) and d["at"] - self.t < 200 * self.minute:
            return False  # somebody is waiting for them before it would be over
        for m in self.s["meetings"].values():
            if m["at"] - self.t > 700 or (m["id"], a["id"]) in self.asked or a["id"] in (m.get("couple") or [m["by"]]):
                continue  # cheap to know, before the way is worked out
            early = m["at"] - self.t - self.travel_time(a, m["x"], m["z"])
            far = layout.PLACES[m["place"]]["area"] != self.area(a)["id"]
            if early > 12 * self.minute or not self.could_join(a, m, 200 if far or m["price"] else 0):
                continue
            self.asked.add((m["id"], a["id"]))  # everybody decides once about every event
            friend = any(self.s["agents"][g]["id"] in a["opinions"] and a["opinions"][g]["score"] >= 4 for g in (m.get("couple") or [m["by"]]) if g in self.s["agents"])
            chance = {"festival": .55, "wedding": .1, "party": .3, "tournament": .3, "cricket": .45, "fair": .35, "stadium": .8 if m.get("match") and matches.side_of(a["id"]) in m["name"] else .35}.get(m["kind"], .5) * (.5 if far else 1) + (.5 if friend else 0)
            if self.r.random() > chance:
                continue
            needs = needs or self.needs(a)
            if needs["food"] < 25 or needs["rest"] < 15 or (call := self.called_for(a)) and call[0] - self.t < 100 * self.minute:
                continue
            self.join(a, m)
            return True
        return False

    def join(self, a, m, play=None):
        self.walk(a, *self.place_in(a, m), f"going to {m['name'] or m['text']}", [dict(do="guest", event=m["id"], **(dict(play=play) if play is not None else {}))], m["place"])

    def leg(self, area, p, q):
        """The metres on foot between two points of one part of the city, along the real way: that can be much longer than it looks. p and q are kept in steps of 60 metres."""
        key = (area["id"], round(p[0] / 60), round(p[1] / 60), round(q[0]), round(q[1]))
        if key not in self.trips:
            if len(self.trips) > 4000:
                self.trips.clear()
            self.trips[key] = layout.length(layout.path_between(p, q, self.t, 1.3, area=area)[0])
        return self.trips[key]

    def trip(self, a, m, start=None):
        """The seconds it takes somebody to get to an event, with the train and the time at the stations."""
        at, goal, poor = start or self.pos(a)[:2], (m["x"], m["z"]), a["money"] < 500
        if step := layout.stairs(at, goal):  # by the moving stairs, and on from there
            on, off, up = step
            return self.trip(a, dict(m, x=on["x"], z=on["z"]), at) + 10 * abs(up) + self.trip(a, m, (off["x"], off["z"]))
        time = lambda far: far / a["gait"]["speed"] * 1.12 + 10 if far < 420 or poor else far / 7 + 90
        here, there = layout.between(at, goal)
        if here is there:
            return time(self.leg(here, at, goal))
        if layout.meet(here, there, at, goal):
            return self.travel_time(a, *goal) * 1.3
        stop = lambda area: (area["platform"]["x"], area["platform"]["z"])
        return time(self.leg(here, at, stop(here))) + time(self.leg(there, stop(there), goal)) + layout.RAIL.ride_time(here["id"], there["id"]) + 420

    def called_for(self, a):
        """When somebody has to set off for an event that they hold, marry at or were sent to, and which one it is. Nobody sleeps through it."""
        x = state.step_of(a)[1]
        mine = [m for m in self.s["meetings"].values() if a["id"] not in m["guests"] and self.t < m["until"] - 20 * self.minute and (a["id"] in (m.get("couple") or [m["by"]]) or x and x["kind"] == "attend" and x["target"] == m["id"])]
        return min(((m["at"] - self.trip(a, m) - 35 * self.minute, m) for m in mine), key=lambda c: c[0], default=None)

    def no_time_for(self, a, x, z, queue):
        """The event that somebody would miss by a trip to another part of the city now. Whoever is very hungry or tired goes all the same."""
        d, needs = self.date_of(a["id"]), self.needs(a)
        if d and not state.step_of(a)[1] and not any(q["do"] == "meet" for q in queue) and d["at"] - self.way_to(a, d) - self.t < 2 * self.travel_time(a, x, z) + 60 * self.minute and needs["food"] > 25 and needs["rest"] > 20:
            o = self.s["agents"].get(d["b"] if d["a"] == a["id"] else d["a"])
            return o and dict(id=d["id"], name=f"the meeting with {social.first(o)}")
        call = self.called_for(a)
        if not call or call[1]["id"] in goals(queue) or call[0] - self.t > 2 * self.travel_time(a, x, z) + 60 * self.minute:
            return None
        return call[1] if needs["food"] > 25 and needs["rest"] > 20 else None

    def keep_word(self, a):
        """Whoever holds an event goes there in time, and begins nothing long shortly before. True if there is something to do for it."""
        if not (call := self.called_for(a)) or call[0] - self.t > 50 * self.minute:
            return False
        off, m = call
        mine, needs = a["id"] in (m.get("couple") or [m["by"]]), self.needs(a)
        if needs["food"] < (22 if mine else 28) or needs["rest"] < 10:
            return False
        if self.t < off:
            self.shade(a, "excitement", 34, f"{m['name'] or m['text']} is today")
            self.stand(a, min(120, off - self.t + 1), f"getting ready for {m['name'] or m['text']}")
            return True
        if mine and self.could_join(a, m, 0):
            self.join(a, m)
            return True
        return False

    def place_in(self, a, m):
        """A free spot in the circle."""
        taken = [(o["act"]["x"], o["act"]["z"]) if o["act"]["kind"] != "walk" else tuple(o["act"]["path"][-1]) for o in self.s["agents"].values() if o["id"] != a["id"]]
        if m.get("hall") and (spot := self.free_spot([*layout.VISIT[m["place"]], *layout.WORK[m["place"]]], a)):  # through the door, into the hall
            return spot["x"], spot["z"]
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
        kind, host = m["kind"], m["by"] if m["by"] in self.s["agents"] else "hall"
        play = kind in WATCHES and (a["id"] in m["players"] or len(m["players"]) < SIDE) and (q["play"] if q.get("play") is not None else host == a["id"] or kind != "match" and a["money"] >= self.entry(a, m, True) and self.r.random() < .7)
        if price := self.entry(a, m, play):
            if a["money"] < price:
                return self.fail(a, f"The entry is {rs(price)}, and you only have {a['money']}.")
            self.emit("money", a["id"], {"from": a["id"], "to": host, "amount": price, "why": f"tickets: {m['name']}"})
        fest = self.s["festival"]
        label, anim = (WATCHES if kind in WATCHES and not play else DOES).get(kind, DOES["gathering"]).format(fest["name"] if fest else "together"), "cheer" if kind in ("party", "tournament", "match", "festival", "cricket") else "wave" if kind == "exercise" else None
        if host == a["id"] and kind in LEADS:
            label, anim = LEADS[kind]
        if m.get("match"):  # through the gate, and to a seat beside the others
            taken = [layout.act_at(o["act"]) for o in self.s["agents"].values() if o["id"] != a["id"]]
            seat = next((q for q in matches.STADIUMS[m["match"][0]]["seats"] if all(abs(q[0] - p[0]) + abs(q[1] - p[1]) > .3 for p in taken)), None)
            if not seat:
                return self.fail(a, "The block was full.")
            spot, label, anim = dict(x=seat[0], z=seat[1], face=seat[2], pose="sit"), f"watching {m['name']}", None
        self.emit("guest", a["id"], dict(id=m["id"], name=m["name"] or m["text"], kind=kind, **(dict(play=play) if kind in WATCHES else {})))
        self.emit("boost", a["id"], dict(need="company", value=35))
        self.emit("boost", a["id"], dict(need="purpose", value=15))
        if host not in ("hall", a["id"]) and self.s["agents"][host]["id"] in a["opinions"]:
            self.feel(a, self.s["agents"][host], 1, "puts on a good party" if kind == "party" else "invited everybody")
        self.emit("memory", a["id"], dict(text=f"I was at {m['name'] or m['text']}.", weight=3))
        self.mood(a, "happy", f"was at {m['name'] or 'a gathering'}", 30)
        self.act(a, "look", label, m["until"] - self.t if host == a["id"] else min(m["until"] - self.t, self.r.uniform(*((100, 200) if m.get("match") else (35, 80))) * self.minute), [dict(do="had_fun", event=m["id"], play=play)], spot, anim=anim, place=m["place"])

    def do_had_fun(self, a, q, rest):
        """The visit is over. Whoever was sent there, or lives with an AI, keeps what they did."""
        m, x = self.s["meetings"].get(q.get("event")), state.step_of(a)[1]
        if m and m.get("match"):
            x_, mine = self.match_of(m), matches.side_of(a["id"])
            if mine in (x_["home"], x_["away"]) and self.t >= x_["until"] and (won := matches.winner(x_)):
                self.mood(a, *(("proud", "our side won") if won == mine else ("sad", "our side lost")))
        if m and (a["owner"] or m.get("match") or x and x["kind"] == "attend"):
            did = self.mem(a["id"])["did"] = self.what_they_did(a, m, q.get("play"))
            self.emit("memory", a["id"], dict(text=f"{m['name'] or m['text']}: {did}", weight=4))
        self.decide(a)

    def what_they_did(self, a, m, play):
        at, minutes = self.pos(a)[:2], (self.t - a["act"]["t0"]) / self.minute
        met = [social.first(o) for o in self.s["agents"].values() if o["id"] != a["id"] and o["id"] in m["guests"] and not o.get("hidden") and math.dist(self.pos(o)[:2], at) < 12]
        host = self.s["agents"].get(m["by"])
        who = social.first(host) if host and host is not a else "somebody"
        if m.get("match"):
            text = f"I watched the match. {matches.story(self.match_of(m), self.t)}"
        elif play:
            out = self.r.randint(0, 2)
            text = f"I played and made {self.r.randint(2, 6 + int(minutes / 4))} runs{f', and got {out} of them out' if out else ''}"
        else:
            text = {"cricket": "I watched and cheered", "tournament": "I watched and cheered", "match": "I watched and cheered", "party": "I danced", "festival": "I celebrated with everybody", "fair": "I walked round and tried the food", "exercise": "I stretched and laughed", "games": f"I played {self.r.randint(2, 5)} games of carrom",
                    "wedding": "I celebrated with the couple", "talk": f"I listened to {who}", "music": f"I sang along with {who}", "stories": f"I listened to {who}"}.get(m["kind"], "I sat with the others and talked")
        return text + (f". I met {' and '.join(met[:2])}{f' and {len(met) - 2} more' if len(met) > 2 else ''}." if met else ".")

    # --- sent by the owner ---
    def prospect(self, a, m, play=False):
        """Can somebody get to an event? One word for the page and the reason in plain words: ok, earn, no, way or there."""
        act, trip = a["act"], self.trip(a, m)
        if a["stopped"]:
            return "no", "Stopped by the people who run the city"
        if m["id"] in goals(a["queue"]):
            near = act["kind"] not in ("walk", "ride") and math.dist(self.pos(a)[:2], (m["x"], m["z"])) < 15
            return ("there" if near else "way"), "Waits there for the start" if act["kind"] == "wait" and near else act["label"] if near else "On the way"
        if act["kind"] in ("jail", "caught"):
            return "no", "Is with the police now"
        if act["kind"] in ("hospital", "faint"):
            return "no", "Is ill and cannot come now"
        if act["kind"] == "ride":
            trip += act["until"] - self.t
        left = m["until"] - 25 * self.minute - self.t - trip * 1.1
        if left < 0:
            return "no", f"Too far away: the trip takes {self.span(trip)} of city time, and it ends at {self.time_of(m['until'])}"
        if self.needs(a)["rest"] < 9:
            return "no", "Too tired: has to sleep first"
        cost, asleep = self.cost_to_go(a, m, play), "Asleep, but will get up. " if act["kind"] in ("sleep", "rough") else ""
        wait = m["at"] - self.t - trip
        early = (int(self.config.start_hour * 60 + m["at"] / self.minute) // 60 - 1) % 24 < 9
        if early and wait > 120 * self.minute and self.travel_time(a, *(door := tuple(layout.HOMES[a["home"]]["door"]))) * 1.25 + (270 + 45) * self.minute + self.trip(a, m, door) > m["at"] - self.t:  # home, some sleep, and there
            return "no", "Too far from home for such an early hour"
        if a["money"] < cost + (100 if wait > 150 * self.minute else 0):  # a long wait costs a meal
            if left < 480 * self.minute:
                return "no", f"Too little money: it costs {rs(cost)} with the trip and a meal, and there is {rs(a['money'])}" if a["money"] >= cost else f"Too little money: it costs {rs(cost)} with the trip, and there is {rs(a['money'])}"
            return "earn", f"{asleep}{f'It costs {rs(cost)} and there is' if cost else 'Has only'} {rs(a['money'])}: will work first, and may be late"
        return "ok", f"{asleep}Can be there at {self.time_of(max(m['at'], self.t + trip))}{f', costs {rs(cost)} with the trip' if cost else ''}"

    def outings_of(self, a):
        """The last events that the owner sent somebody to, and what came of it, the newest first."""
        out = []
        for k in reversed(a["tasks"]):
            x = next((x for x in k["steps"] if x["kind"] == "attend"), None)
            if x and self.t - k.get("over", self.t) < 1440 * self.minute and k["state"] != "dropped":
                out.append(dict(who=a["id"], event=x["target"] if x["target"] in self.s["meetings"] else None, name=x.get("name") or "an event", state=k["state"], why=k["why"], t=k["t"], play=bool(x.get("play"))))
        return out[:4]

    def span(self, seconds):
        """A time of the town in words."""
        n = max(1, round(seconds / self.minute))
        return f"{n} min" if n < 60 else f"{n // 60} h {n % 60} min"

    def send(self, aid, mid, play=False):
        """The owner sends somebody to an event. It becomes a task at once, without asking any model."""
        a, m = self.s["agents"][aid], self.s["meetings"].get(mid)
        if not m or self.t >= m["until"]:
            return "no", "This event is over"
        play = bool(play and m["kind"] in WATCHES)
        how, why = self.prospect(a, m, play)
        if how == "no" or how in ("way", "there") and a["id"] == m["by"]:
            return how, why
        for k in [k for k in a["tasks"] if k["state"] == "open" and k["steps"][k["at"]]["kind"] == "attend" and k["steps"][k["at"]]["target"] == mid]:
            if k["steps"][k["at"]].get("play", False) == play:
                return how, why
            self.task_over(a, k, "dropped", "", quiet=True)
        name = m["name"] or m["text"]
        text = f"Go to {name}{' and play' if play else ''}"
        self.emit("owner_msg", aid, dict(who="owner", text=text))
        self.emit("command_done", aid)
        steps = [dict(kind="attend", target=mid, amount=0, name=name, play=play)]
        self.give_task(a, text, steps)
        self.emit("owner_msg", aid, dict(who="agent", text=self.promise_words(steps), ai=False))
        if how not in ("way", "there") or play:
            self.nudge(aid)
        self.commit()
        return (how, why) if how != "ok" else ("way" if m["at"] - self.t < 400 else "ok", why)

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
        self.announce(ground, kind, name, text, at, 210, max(0, min(2000, q["price"])), a["id"])
        self.emit("memory", a["id"], dict(text=f"I am putting on {name} at {called(ground)}, {self.time_of(at)}.", weight=5))
        self.mood(a, "hopeful", "looks forward to the event")
        self.act(a, "look", "telling everybody about it", 12, anim="wave")

    def start_attend(self, a, target, d=None):
        t = target.lower().strip()
        on = [m for m in self.s["meetings"].values() if self.could_join(a, m, 0)]
        m = next((m for m in on if t in (m["id"], m["name"].lower(), m["kind"])), None) or next((m for m in on if t and (t in m["name"].lower() or t in m["text"].lower() or m["place"] == t)), None) or (min(on, key=lambda m: self.travel_time(a, m["x"], m["z"]), default=None) if not t else None)
        if not m:
            return self.fail(a, "There is no such event now, or you cannot pay for it.")
        if m["at"] - self.t > 150 * self.minute:
            return self.fail(a, f"{m['name'] or m['text']} begins at {self.time_of(m['at'])}. That is a long time to wait.")
        self.join(a, m)
