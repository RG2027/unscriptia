"""The living town. Needs no browser and no network.

tick(dt) moves the clock and lets every agent act. All changes leave through emit() as events.
"""
import asyncio
import itertools
import logging
import math
import random
import re
import time

from ..api.guards import bad
from ..mind import prompts, routines
from ..mind.schemas import Decision, Line, Plan
from . import bank, body, bolly, career, characters, courts, danger, darshan, feasts, ferry, films, growth, heart, hire, kit, layout, life, matches, move, places, press, prices, referee, rules, saga, shades, social, state, streets, tasks, trouble, wards, weigh, wire
from .prices import rs

log = logging.getLogger("unscriptia")
DRINK = re.compile(r"\b(chai|tea|coffee|cappuccino|espresso|mocha|latte|juice|lassi|water|sherbet|paani)$")
OPEN_TO_TALK = ("sit", "look", "wait", "work", "think")
WEATHERS = {"clear": ["cloudy", "clear", "cloudy"], "cloudy": ["clear", "rain", "clear"], "rain": ["cloudy"], "fog": ["cloudy", "clear"]}


class Engine(heart.Heart, shades.Shades, growth.Growth, places.Places, press.Press, danger.Danger, bolly.Bollywood, career.Career, saga.Sagas, hire.Hire, ferry.Ferry, darshan.Darshan, wire.Wire, trouble.Trouble, weigh.Weigh, courts.Courts, body.Body, bank.Bank, wards.Wards, social.Social, rules.Law, life.Life, feasts.Feasts, films.Films, tasks.Tasks):
    def __init__(self, store, gateway, config, seed=None):
        self.store, self.gateway, self.config = store, gateway, config
        self.r = random.Random(seed)
        self.listeners = []  # called with each saved batch of events
        self.batch = []
        self.rt = {}  # per agent, not saved: next_think, busy, last
        self.talks = {}  # agent id: the talk it is in
        self.ties = None  # what people have to do with those who play (api/ties.py)
        self.tasks = set()
        self.asked = set()  # (event, agent): who has already made up their mind about an event
        self.trips = {}  # how long the way to an event is, from about here
        self.minute = config.town_day_hours * 3600 / 1440  # real seconds in one town minute
        self.weather_at = 0.0
        self.outside, self.air_ends = None, 0.0  # the real weather of Mumbai, when there is any, and how long it still holds without news
        self.fixtures_at = 0.0  # when the matches of the stadiums are looked up next
        self.beat = 0.0
        if store.one("SELECT 1 FROM events LIMIT 1") and store.meta("map") != layout.MAP:
            raise SystemExit("This saved world belongs to another map. Choose a new folder with UNSCRIPTIA_DATA.")
        store.set_meta("map", layout.MAP)
        if not store.one("SELECT 1 FROM events LIMIT 1"):
            store.set_meta("born", "real")
        older = store.meta("born") != "real"  # it began when a part of the city was still drawn by hand
        if not store.one("SELECT 1 FROM events LIMIT 1"):
            store.set_meta("purse", "rupees")
        self.s = state.upgrade(store.snapshot() or state.new_state(older, store.meta("purse") != "rupees"))  # it began when the city still counted in coins
        for ev in store.events(self.s["seq"]):
            state.apply(self.s, ev)
        self.t = max(self.s["t"], float(store.meta("clock", 0)))
        self.saved_seq = self.s["seq"]
        if older and "moved" not in self.s:
            self.move_to_the_real_map()
        if self.s["rupees"] is None:
            self.go_over_to_rupees()
        store.coins = self.s["rupees"]
        if not self.s["agents"] and self.s["seq"] == 0:
            for name, sentence, salt in characters.RESIDENTS:
                self.add_agent(name, sentence, salt, None, area=layout.MAIN)
        # One person for every station. A world that was saved before a part of the city was built gets its people now.
        done = str(len(characters.SUBURBANITES))  # grows with every part of the city that is added later
        if store.meta("suburbs") != done:
            names = {a["name"] for a in self.s["agents"].values()}
            for area, name, sentence, salt in characters.SUBURBANITES:
                if name not in names:
                    self.add_agent(name, sentence, salt, None, area=area)
            store.set_meta("suburbs", done)
        self.life_begins()
        self.commit()

    def move_to_the_real_map(self):
        """Once in the life of an older world. First a copy of the file, then everything in one event: it is in the log completely or not at all."""
        copy = self.store.backup(name="before-the-move")
        data = move.plan(self.s, self.t)
        lost = [x["name"] for k, x in self.s["things"].items() if k not in data["things"]]
        self.emit("moved", None, data)
        self.emit("news", None, dict(text="The old town has moved: every place now stands where it really is in Mumbai."))
        self.commit()
        self.snapshot()
        log.warning("moved %d people, %d things and %d tills to the real map%s; the world as it was is in %s", len(data["agents"]), len(data["things"]), len(data["shops"]), f"; no room for {', '.join(lost)}" if lost else "", copy)

    def go_over_to_rupees(self):
        """Once in the life of a world that still counted in coins. First a copy of the file, then everything in one event: it is in the log completely or not at all. Nobody loses anything."""
        copy = self.store.backup(name="before-rupees")
        had = [a["money"] for a in self.s["agents"].values()]
        self.emit("rupees", None, dict(shops={k: layout.SHOPS[k][1] for k in self.s["shops"] if k in layout.SHOPS}, entry=prices.ENTRY,
                                       things={k: prices.of(x["item"], x["price"]) for k, x in self.s["things"].items() if x["item"]}))
        self.emit("news", None, dict(text=f"From today the city counts in rupees. Every coin became {rs(prices.COIN)}, in every pocket and every till."))
        self.commit()
        self.snapshot()
        log.warning("went over to rupees: %d people, %d coins in their pockets became %s; the world as it was is in %s", len(had), sum(had), rs(sum(a["money"] for a in self.s["agents"].values())), copy)

    def warm_up(self):
        """Lives the first days quickly. Only free residents exist then, so no model is ever called."""
        if self.t == 0 and self.config.warm_days > 0 and all(a["resident"] for a in self.s["agents"].values()):
            self.store.db.execute("PRAGMA synchronous=OFF")  # nobody is here yet: no need to wait for the disk each time
            for _ in range(int(self.config.warm_days * 1440 * self.minute)):
                self.tick(1.0)
            self.store.db.execute("PRAGMA synchronous=FULL")
            self.snapshot()

    # --- time ---
    @property
    def town_minutes(self):
        return self.config.start_hour * 60 + self.t / self.minute

    @property
    def hour(self):
        return self.town_minutes / 60 % 24

    def clock_text(self):
        m = int(self.town_minutes)
        return f"day {m // 1440 + 1}, {m // 60 % 24:02d}:{m % 60:02d}"

    def clock_at(self, t):
        """The time of day at second `t` of the city."""
        m = int(self.config.start_hour * 60 + t / self.minute)
        return f"{m // 60 % 24:02d}:{m % 60:02d}"

    # --- events ---
    def emit(self, type_, agent=None, data=None, private=None):
        if private is None:
            private = type_ not in state.PUBLIC_EVENTS
        if type_ in ("walk", "act"):
            data = dict(data, next=self.whats_next(data.get("queue") or ()))
        ev = dict(seq=self.s["seq"] + 1, t=round(self.t, 3), ts=time.time(), type=type_, agent=agent, data=data or {}, private=private)
        state.apply(self.s, ev)
        self.batch.append(ev)
        return ev

    def whats_next(self, queue):
        """The steps that are already decided, in plain words. Everyone may see them."""
        out = []
        name = lambda aid: self.s["agents"].get(aid, {}).get("name", "someone").split()[0]
        place = lambda k: self.s["things"].get(k, {}).get("name") or layout.PLACES.get(k, {}).get("name", "a shop")
        for q in queue:
            while q:
                do, then = q["do"], q.get("then") if isinstance(q.get("then"), dict) else None
                text = {"walk": lambda: q["label"], "act": lambda: q["label"], "clock": lambda: q["label"], "set_off_late": lambda: "go to work", "sorry": lambda: f"say sorry to {name(q['to'])}", "sleep": lambda: "sleep at home", "wage": lambda: "collect the wages", "restock": lambda: "fill the shelves",
                        "buy": lambda: f"{'eat' if q.get('eat') else 'buy something'} at {place(q['seller'])}", "talk": lambda: f"talk with {name(q['to'])}", "give": lambda: f"give {name(q['to'])} some money",
                        "seek": lambda: f"find {name(q['step']['to'])}", "meet": lambda: "meet a friend, as promised", "met": lambda: "find out where they are", "helps": lambda: "work at the stall", "buys": lambda: "buy something there", "parted": lambda: "go home", "build": lambda: f"finish: {q['name'].lower()}", "discharge": lambda: "leave the hospital", "bedside": lambda: "sit with a friend",
                        "khichdi": lambda: "eat a free plate", "ambulance": lambda: "go to hospital", "freed": lambda: "walk free again", "ticket": lambda: f"buy a ticket to {layout.AREA[q['to']]['platform']['name']}",
                        "platform": lambda: "go to the platform", "board": lambda: f"take the train to {layout.AREA[q['to']]['platform']['name']}", "ride": lambda: f"get on the train to {layout.AREA[q['to']]['platform']['name']}",
                        "metro": lambda: f"take the metro to {layout.AREA[q['via']]['platform']['name']}", "metro_wait": lambda: "wait for the metro", "metro_ride": lambda: "get on the metro", "metro_down": lambda: f"get off at {layout.AREA[q['via']]['platform']['name']}",
                        "boat_ticket": lambda: f"buy a ticket for the boat to {ferry.ROUTES[q['way']]['ends'][1]}", "to_stage": lambda: f"walk to the boat to {ferry.ROUTES[q['way']]['ends'][0 if q.get('back') else 1]}", "sail": lambda: f"take the boat to {ferry.ROUTES[q['way']]['ends'][0 if q.get('back') else 1]}",
                        "ashore": lambda: f"go ashore at {ferry.ROUTES[q['way']]['ends'][1]}", "far_side": lambda: f"see {ferry.ROUTES[q['way']]['sees']}", "quay": lambda: "go ashore at the Gateway", "line": lambda: f"stand in the line at {darshan.NAME}", "stand_line": lambda: f"stand in the line at {darshan.NAME}", "darshan": lambda: f"see Ganpati at {darshan.NAME}",
                        "arrive": lambda: f"get off at {layout.AREA[q['to']]['platform']['name']}", "enrol": lambda: f"take a lesson: {life.COURSES[q['course']][0].lower()}", "plot": lambda: "buy a piece of land", "bigger": lambda: "open the bigger place", "hired": lambda: "collect the wages",
                        "propose": lambda: f"ask {name(q['to'])} something important", "guest": lambda: f"join {self.s['meetings'].get(q['event'], {}).get('name') or 'an event'}", "fined": lambda: "pay the fine", "rough": lambda: "sleep on a bench"}.get(do, lambda: "")()
                if text and text not in out:
                    out.append(text)
                if then:
                    q = dict(then, do="walk")
                elif do == "walk" and q.get("queue"):
                    q = q["queue"][0]
                else:
                    q = None
        return out[:3]

    def commit(self):
        """Save first, then tell the viewers."""
        if not self.batch:
            return
        batch, self.batch = self.batch, []
        self.store.append(batch)
        for f in self.listeners:
            f(batch)
        if self.s["seq"] - self.saved_seq > 5000:
            self.snapshot()

    def snapshot(self):
        self.store.save_snapshot(self.s)
        self.saved_seq = self.s["seq"]

    def new_id(self, p):
        while True:
            i = f"{p}{self.r.getrandbits(32):08x}"
            if i not in self.s["agents"] and i not in self.s["things"]:
                return i

    # --- people ---
    def free_home(self, area=None):
        used = {a["home"] for a in self.s["agents"].values()}
        if area:  # somebody chose their part of the city
            home = next((i for i, h in enumerate(layout.HOMES) if h["area"] == area and i not in used), None)
            if home is not None:
                return home
        full = [layout.HOMES[i]["area"] for i in used]
        # Churchgate and Marine Drive stay the busiest. The other areas fill up more slowly, but nobody lives alone for long.
        # A place where a resident is about comes first, so that somebody can say hello.
        about = [(self.pos(a)[:2], self.area(a)["id"]) for a in self.greeters()]
        settled = {layout.HOMES[a["home"]]["area"] for a in self.s["agents"].values() if not a["owner"]}  # not where somebody only passes by: many stations have no resident
        about = [q for q in about if q[1] in settled] or about
        lively = {k for _, k in about}
        far = lambda i: min((round(math.dist(layout.HOMES[i]["door"], p) / 50) for p, _ in about), default=0)
        share = lambda i: (full.count(layout.HOMES[i]["area"]) + 1) / (4 if layout.HOMES[i]["area"] == layout.MAIN else 1) + (layout.HOMES[i]["area"] not in lively)
        return min((i for i in range(layout.MAX_HOMES) if i not in used), key=lambda i: (share(i) + min(12, far(i)) / 3, i), default=None)

    def add_agent(self, name, sentence, salt, owner, edits=None, area=None):
        home = self.free_home(area)
        if home is None:
            return None
        taken = {characters.signature(a) for a in self.s["agents"].values()}
        p = characters.make_unique(name, sentence, salt, taken)
        p.update({k: v for k, v in (edits or {}).items() if v})
        door = layout.HOMES[home]["door"]
        aid = self.new_id("a")
        agent = dict(p, id=aid, name=name, sentence=sentence, owner=owner, home=home, money=life.START, items={}, mood="curious", mode="free",
                     goal=p["dream"], thought="", thought_t=self.t, needs=dict(food=74.0, rest=82.0, company=60.0, purpose=55.0), needs_t=self.t,
                     act=dict(kind="look", x=door[0], z=door[1], face=layout.HOMES[home]["face"], pose="stand", anim=None, until=self.t + 2 + self.r.random() * 5,
                              t0=self.t, label="leaving home", place="home"),
                     queue=[], lines=[], memories=[], opinions={}, inbox=[], command="", heard=True, skills=[], calls=0, cost=0.0, born=self.t,
                     resident=owner is None, ai=False, hidden=False, diary=[], project=None, unpaid=0, plan="",
                     health=100.0, safe=round(self.t + life.GRACE_NEW * 1440 * self.minute, 1), certs=[], hurts=[], study=None, flat=None, family=None, tasks=[],
                     debt=0, homeless=False, record=[], ticket=None, kitchen_t=None, empty_since=None, intent="", stopped=False)
        course = life.FOR_JOB.get(agent["job"])
        if course and (characters.trade(sentence) == agent["job"] or agent["job"] in life.NEEDED or owner is None):
            agent["certs"] = [course]  # they come with the trade they know
        self.emit("agent_added", aid, dict(agent=agent))
        if owner:
            self.emit("news", aid, dict(text=f"{name} arrived in Mumbai."))
            self.send_welcome(self.s["agents"][aid])
            self.new_here(self.s["agents"][aid], f"{name} is new in Mumbai")
        return aid

    def is_new(self, a):
        """In their first hour here, people whom somebody brought are too curious to sleep. Late at night half of that is enough: the last trains home leave soon."""
        return bool(a["owner"]) and self.t - a["born"] < (1800 if self.hour >= 23 or self.hour < 5 else 3600)

    def greeters(self):
        """Residents who could go and say hello now, out of bed if need be. Never somebody else's agent."""
        return [o for o in self.s["agents"].values() if not o["owner"] and not o["hidden"] and not self.mem(o["id"])["busy"] and "welcome" not in self.mem(o["id"])
                and (o["act"]["kind"] == "sleep" or self.approachable(o))]

    def send_welcome(self, a):
        """The nearest resident comes to say hello."""
        x, z, _ = self.pos(a)
        o = min(self.greeters(), key=lambda o: self.travel_time(o, x, z), default=None)
        if o and self.travel_time(o, x, z) < 300:
            self.mem(o["id"]).update(welcome=a["id"], tries=4)
            self.act(o, "look", "waking up" if o["act"]["kind"] == "sleep" else "looking who is new", 2)

    def go_welcome(self, a):
        """True while there is still somebody to say hello to."""
        m = self.mem(a["id"])
        o = self.s["agents"].get(m.get("welcome"))
        if not o or m["tries"] <= 0 or o["id"] in self.talks or a["id"] in self.talks:
            m.pop("welcome", None)
            return False
        m["tries"] -= 1
        if self.approachable(o):
            words = self.r.choice(routines.WELCOME).format(me=a["name"].split()[0], other=o["name"].split()[0])
            self.start_talk(a, o["id"], dict(words=words))
        else:
            self.stand(a, 8, f"waiting to meet {o['name'].split()[0]}")
        return True

    def remove_agent(self, aid, forget=True):
        self.end_talk(aid)
        name = self.s["agents"][aid]["name"]
        for x in [x for x in self.s["things"].values() if x["owner"] == aid]:
            self.emit("thing_changed", aid, dict(id=x["id"], set=dict(owner=None)))
        self.emit("agent_removed", aid)
        self.emit("news", None, dict(text=f"{name} left the city."))
        self.commit()
        self.rt.pop(aid, None)
        if forget:
            self.store.erase_private(aid)
            self.snapshot()

    def mem(self, aid):
        if aid not in self.rt:  # after a restart people think one by one, but a newcomer thinks at once
            new = aid in self.s["agents"] and self.t - self.s["agents"][aid]["born"] < 30
            self.rt[aid] = dict(next=self.t + (0 if new else 3 + self.r.random() * 20), busy=False, last="", filler=0)
        return self.rt[aid]

    def pos(self, a):
        return state.pos_at(a, self.t)

    def needs(self, a):
        return state.needs_at(a, self.t)

    # --- the loop ---
    def tick(self, dt):
        if self.s["paused"]:
            return
        self.t += dt
        layout.RAIL.late = self.s["late"]
        if w := self.outside:  # Mumbai as it is now, whatever the clock of the town says
            self.air_ends = self.t + 900
            if w["weather"] != self.s["weather"] or not self.s["air"] or any(w[k] != self.s["air"][k] for k in ("much", "temp")):
                self.emit("weather", None, w)
        elif self.s["air"]:
            self.air_ends = self.air_ends or self.t + 900  # just started: the first answer may be on its way
            if self.t > self.air_ends:  # the news from outside has ended: the town has its own weather again
                self.emit("weather", None, dict(weather=self.s["weather"]))
                self.weather_at = self.t + self.r.uniform(300, 900)
        elif self.t >= self.weather_at:
            if self.weather_at:
                self.emit("weather", None, dict(weather=self.r.choice(WEATHERS[self.s["weather"]])))
            self.weather_at = self.t + self.r.uniform(1200, 3000)
        self.new_day()
        self.events_over()
        self.count_votes()
        self.hearings()
        self.troubles()
        self.press()
        for aid in list(self.s["agents"]):
            a = self.s["agents"].get(aid)
            if a and aid not in self.talks and self.t >= a["act"]["until"] and not a["stopped"]:
                self.advance(a)
        for talk in list({id(x): x for x in self.talks.values()}.values()):
            self.talk_step(talk)
        self.commit()
        if self.t - self.beat > 5 or self.t < self.beat:
            self.beat = self.t
            self.store.set_meta("clock", self.t)

    def advance(self, a):
        """The current step ended: do the next one, or decide."""
        queue = a["queue"]
        try:
            if self.faint(a):
                return
            if queue and not (a["command"] and not self.bound(queue) and not self.mem(a["id"])["busy"]):  # a word from the owner comes before a plan to rest or look around
                getattr(self, "do_" + queue[0]["do"])(a, queue[0], queue[1:])
            else:
                self.decide(a)
        except Exception:
            log.exception("an agent step failed")
            self.stand(a, 10)

    @staticmethod
    def bound(queue):
        """True if something in the plan must be finished first: a thing being built, or business with the police or the clinic."""
        return any(q["do"] in ("build", "caught", "freed", "discharge", "fined") or Engine.bound(q.get("queue") or []) for q in queue)

    # --- movement and acts ---
    def walk(self, a, x, z, label, queue, place=None, by=None, law=False):
        """Go somewhere: on foot, by bus or rickshaw when it is far, and by train to another part of the city. Never across a red light, or hardly ever."""
        if by != "ambulance" and self.by_water(a, x, z, label, queue, place):
            return
        px, pz, _ = self.pos(a)
        if gate := matches.gate_of(px, pz):  # out of a stadium by its gate
            px, pz = gate["x"], gate["z"]
        if step := layout.stairs((px, pz), (x, z)):
            on, off, up = step
            words = f"on the moving stairs {'up' if up > 0 else 'down'}, {label}"
            ride = [dict(do="act", kind="look", label=words, seconds=round(9 * abs(up) + 2, 1), spot=on, place=place), dict(do="act", kind="look", label=words, seconds=1.5, spot=off, place=place)]
            return self.walk(a, on["x"], on["z"], label, [*ride, dict(do="walk", x=x, z=z, label=label, queue=queue, place=place)], None, by, law)
        here, there = layout.between((px, pz), (x, z))
        if here is not there and not layout.meet(here, there, (px, pz), (x, z)):
            if not by and not law and (m := self.no_time_for(a, x, z, queue)):
                return self.stand(a, 90, f"passing the time before {m['name'] or m['text']}")
            return self.to_train(a, here, there, dict(x=x, z=z, label=label, queue=queue, place=place, home=place == "home"))
        slow = body.speed(a, self.t) * (.8 if state.needs_at(a, self.t)["rest"] < 15 else 1) * (.7 if here is there and self.trouble(here["id"], "flood") else 1)
        if state.needs_at(a, self.t)["food"] < 8:
            slow *= .75
        if self.mem(a["id"]).get("welcome"):  # nobody lets a newcomer stand alone for long
            slow *= 1.9
        speed, start = round(a["gait"]["speed"] * slow, 3), (round(px, 2), round(pz, 2))
        path, waits = layout.path_between(start, (x, z), self.t, speed, area=here if here is there else None)
        if by == "ambulance":
            speed = 9.0
            path, waits = layout.path_between(start, (x, z), self.t, speed, True, there)[0], []
        elif not law and here is there and (fare := self.bus(a, layout.length(path))) and (line := layout.bus_way(here, start, (x, z), self.t, 5.5)):
            stop, end, way, halts, lead = line
            rest = [dict(do="walk", x=x, z=z, label=label, queue=queue, place=place)]
            if math.dist(start, stop[1:]) > 4:  # first to the stop, on foot
                path, waits = layout.path_between(start, stop[1:], self.t, speed, area=here)
                return self.set_off(a, path, waits, speed, f"walking to the bus stop {stop[0]}, {label}", rest, None)
            if self.missed_bus(a):
                return self.act(a, "wait", "just missed the bus, waiting for the next one", self.r.uniform(9, 20) * self.minute, rest)
            self.emit("money", a["id"], {"from": a["id"], "to": f"{here['id']}_station", "amount": fare, "why": "a bus ticket"})
            # the bus comes to the stop, and people get in
            return self.set_off(a, way, [[0, 7.0], *halts], 5.5, f"in a bus to {end[0]}, {label}", rest, None, "bus", lead)
        elif not law and here is there and (fare := (seat := self.pillion(a, layout.length(path))) or self.rickshaw(a, here, layout.length(path))) and (room := (lane := layout.STREETS[here["id"]]).room_for(path, seat)) and (out := lane.alight(path, room)) and lane.drive_length(start, out, room) > 300:
            ride, rest = "scooter" if seat else self.cab_for(a, px, pz), [dict(do="walk", x=x, z=z, label=label, queue=queue, place=place)]
            if lane.nearest(start, room)[0] > 15:  # on a platform or deep in a yard no vehicle comes: walk the usual way and hire one at the first street
                stop = lane.boarding(path, out, room)
                if stop:
                    path, far = path[:stop + 1], layout.length(path[:stop + 1])
                    waits = [w for w in waits if w[0] < far]
                    label, queue, place = f"walking to a {ride}, {label}", [dict(do="walk", x=x, z=z, label=label, queue=queue, place=place)], None
                return self.set_off(a, path, waits, speed, label, queue, place)
            if not seat and (line := self.in_line(a, ride, px, pz)):  # to the stand, and wait for one's turn
                rank, minutes = line
                goal, far = (rank["x"], rank["z"]), math.dist(start, (rank["x"], rank["z"]))
                if far <= hire.AT:
                    self.mem(a["id"])["lined"] = self.t
                    return self.act(a, "wait", f"in the line at the {hire.called(rank)}, {label}", minutes * self.minute, rest)
                to, halts = layout.path_between(start, goal, self.t, speed, area=here)
                if layout.length(to) < min(1.9 * hire.NEAR, .5 * layout.length(path)):
                    self.mem(a["id"])["to_rank"] = self.t
                    return self.set_off(a, to, halts, speed, f"walking to the {hire.called(rank)}, {label}", rest, None)
            if not seat and self.waved_off(a, ride, layout.length(path)):
                return self.act(a, "wait", f"the rickshaw driver will not go so short a way, waiting for the next one, {label}", self.r.uniform(1.5, 5) * self.minute, rest)
            fast = "why_late" in self.mem(a["id"]) and self.hurries(a)  # late, and the driver is asked to hurry
            speed, by = danger.FAST if fast else danger.SLOW, "bike" if seat else "cab" if ride == "taxi" != layout.cab(px, pz) else "auto"
            path, waits = layout.path_between(start, out, self.t, speed, room, here)
            way = layout.length(path)
            fare = fare if seat else min(hire.rupees(ride, way, self.hour), a["money"])
            self.emit("money", a["id"], {"from": a["id"], "to": f"{here['id']}_station", "amount": fare, "why": "the back seat of a scooter" if seat else hire.receipt(ride, way, self.hour)})
            ends = self.on_the_way(a, "ride", fast, rest)
            label, queue, place = f"{'on' if seat else 'in'} a {ride}{', much too fast' if fast else ''}, {label}", ends, None
        elif waits and not by and not law and queue and self.tempted(a, .02):
            waits, queue = [], q if (q := self.on_the_way(a, "crossing", True, queue)) is not queue else [dict(do="caught", what="crossing", then=queue)]
        self.set_off(a, path, waits, speed, label, queue, place, by)

    def set_off(self, a, path, waits, speed, label, queue, place, by=None, lead=None):
        """On the way, on foot or with a driver. lead: the road that a bus comes along to its stop."""
        self.emit("walk", a["id"], dict(path=path, speed=speed, until=round(self.t + streets.timeline(path, waits, speed), 2), label=label, place=place, queue=queue,
                                        **(dict(waits=waits) if waits else {}), **(dict(by=by) if by else {}), **(dict(lead=lead) if lead else {})))

    def pull_over(self, a):
        """The owner has something to say: the rickshaw or the bus stops at the kerb a little further on, away from the corners."""
        act, here = a["act"], self.area(a)
        path, speed, waits = act["path"], act["speed"], act.get("waits") or []
        gone = self.t - act["t0"]
        done = streets.distance(waits, speed, gone)
        lane, at = layout.STREETS[here["id"]], 0.0
        for p, q in zip(path, path[1:]):
            d = math.dist(p, q)
            k = max(done + 8, at + 5)
            if k <= at + d - 5:
                ux, uz = (q[0] - p[0]) / d, (q[1] - p[1]) / d
                sx, sz = p[0] + ux * (k - at), p[1] + uz * (k - at)
                out = lane.kerb((sx, sz))
                turns = [v for v, s in zip(path, itertools.accumulate((math.dist(u, v) for u, v in zip(path, path[1:])), initial=0.0)) if done < s < k - 3]
                left, before = [], 0.0
                for w_at, w in waits:
                    rest = min(w, w - (gone - w_at / speed - before)) if w_at <= done + .01 else w  # a red light that is half over
                    before += w
                    if w_at < k - 3 and rest > 0:
                        left.append([round(max(0.0, w_at - done), 2), round(rest, 2)])
                new = [[round(v, 2) for v in self.pos(a)[:2]], *turns, [round(sx - ux * 3, 2), round(sz - uz * 3, 2)], [round(sx + uz * out, 2), round(sz - ux * out, 2)]]
                return self.emit("walk", a["id"], dict(path=new, speed=speed, until=round(self.t + streets.timeline(new, left, speed), 2), label="asking the driver to stop", place=None, queue=[], by=act["by"], **(dict(waits=left) if left else {})))
            at += d

    def do_caught(self, a, q, rest):
        self.catch(a, q["what"], q["then"])

    def do_walk(self, a, q, rest):
        self.walk(a, q["x"], q["z"], q["label"], q["queue"], q["place"])

    def travel_time(self, a, x, z):
        """About how many seconds it takes to get somewhere, trains and rickshaws included."""
        px, pz, _ = self.pos(a)
        floors = abs(layout.floor(px) - layout.floor(x))
        (px, pz), (x, z) = layout.flat((px, pz)), layout.flat((x, z))
        speed, (here, there) = a["gait"]["speed"], layout.between((px, pz), (x, z))

        def local(p, q):
            d = math.dist(p, q) * 1.45 + 40 * floors
            if self.bus(a, d):
                return d / 5.5 + 35
            return d / speed + 10 if d < 420 or a["money"] < 350 and not self.pillion(a, d) else d / 7 + 25
        if here is there or layout.meet(here, there, (px, pz), (x, z)):
            return local((px, pz), (x, z))
        stop = lambda area: (area["platform"]["x"], area["platform"]["z"])
        return local((px, pz), stop(here)) + local(stop(there), (x, z)) + layout.RAIL.ride_time(here["id"], there["id"]) + 100 + (layout.RAIL.hold(here["id"], there["id"], self.t) if self.hour < 5 or self.hour > 21 else 0)

    def act(self, a, kind, label, seconds, queue=(), spot=None, anim=None, place=None, with_=None, thing=None):
        x, z, face = self.pos(a)
        spot = spot or dict(x=round(x, 2), z=round(z, 2), face=round(face, 3), pose="stand")
        self.emit("act", a["id"], dict(kind=kind, x=spot["x"], z=spot["z"], face=spot["face"], pose=spot["pose"], anim=anim, until=round(self.t + seconds, 2),
                                       label=label, place=place or a["act"].get("place"), thing=thing, queue=list(queue), **{"with": with_}))

    def stand(self, a, seconds, label="looking around"):
        self.act(a, "look", label, seconds)

    def free_spot(self, options, a):
        taken = set()
        for o in self.s["agents"].values():
            if o["id"] != a["id"]:
                act = o["act"]
                taken.add(tuple(act["path"][-1]) if act["kind"] == "walk" else (act["x"], act["z"]))
        free = [p for p in options if (p["x"], p["z"]) not in taken]
        return self.r.choice(free) if free else None

    def go(self, a, place, label, make_queue, options=None):
        """Walk to a free spot of a place, then carry on with the queue."""
        if layout.PLACES.get(place, {}).get("style") != "home" and "inside" in layout.PLACES.get(place, {}) and not self.open_now(place):
            return self.fail(a, f"{layout.PLACES[place]['name']} is closed. The mall is open from eleven in the morning to ten at night.")
        spot = self.free_spot(options or layout.VISIT[place], a)
        if not spot:
            self.fail(a, f"{layout.PLACES[place]['name'] if place in layout.PLACES else 'The taxi stand'} is full.")
            return
        self.walk(a, spot["x"], spot["z"], label, make_queue(spot), place)

    def fail(self, a, why):
        m = self.mem(a["id"])
        m["last"] = why
        self.task_failed(a, why)
        self.went_wrong(a)
        if m.pop("eager", False):  # the guide asked for this: think again at once, one time, with the same wish in mind
            m["next"], m["again"] = self.t, m.get("order", "")
        self.stand(a, 6 + self.r.random() * 6, "changing plans")

    def nearby(self, a, options, reach=60):
        """A free choice, but close places come to mind first."""
        return routines.near(self.r, a, self.s, options, reach)

    # --- actions ---
    def start(self, a, d):
        """Begin a chosen action. Common ones are pure code."""
        what, target = d["action"], str(d.get("target") or "").strip()
        k, x = state.step_of(a)
        if k and what in ("buy", "give", "try", "home", "land", "expand", "study") and not self.mem(a["id"]).get("task_try") and (aside := self.price_of(a, x)) > 500:
            return self.fail(a, f"You are keeping your money together: you still want to {tasks.say(self.s, x)}, and that costs {rs(aside)}.")
        getattr(self, "start_" + what)(a, target, d)

    def place_id(self, target):
        t = target.lower().strip()
        if t in layout.PLACES:
            return t
        return next((k for k, p in layout.PLACES.items() if t and (t in p["name"].lower() or k in t.split())), None)

    def near_place(self, a, target):
        """The place with that id or name, and of several with one name the closest."""
        t, at = target.lower().strip(), self.pos(a)[:2]
        found = [k for k, p in layout.PLACES.items() if t and (k == t or (t in p["name"].lower() if "trade" not in p else t == p["name"].lower() or " " in t and t in p["name"].lower()) or k in t.split())]
        return t if t in layout.PLACES else min(found, key=lambda k: layout.apart((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), at), default=None)

    def thing(self, target):
        t = target.lower().strip()
        return self.s["things"].get(target) or next((x for x in self.s["things"].values() if t and x["name"].lower() == t), None)

    def start_walk(self, a, target, d):
        x = self.thing(target)
        if x:
            side = self.r.uniform(-.9, .9)
            face = math.atan2(x["x"] - x["door"][0] - side, x["z"] - x["door"][1])
            spot = dict(x=round(x["door"][0] + side, 2), z=x["door"][1], face=round(face, 3), pose="stand")
            return self.walk(a, spot["x"], spot["z"], f"walking to {x['name']}",
                             [dict(do="act", kind="look", label=f"looking at {x['name']}", seconds=self.r.uniform(15, 40), spot=spot, thing=x["id"])])
        if (to := ferry.named(target)) and self.sails(ferry.ROUTES[to]):
            return self.boat_trip(a, to)
        if darshan.named(target):
            return self.to_line(a) if self.before_door(a) else self.fail(a, f"The line at {darshan.NAME} is too long to get in before the temple closes.")
        place = self.near_place(a, target) or self.nearby(a, [k for k in layout.STROLL if k not in layout.VENUES or self.open_now(k)])
        name = layout.PLACES[place]["name"]
        if a["ill"] and not a["ill"]["seen"] and place in layout.CLINIC.values():
            return self.to_doctor(a, place)
        self.go(a, place, f"walking to {name}", lambda spot: [dict(
            do="act", kind="sit" if spot["pose"] == "sit" else "look", label=f"{'sitting' if spot['pose'] == 'sit' else 'spending time'} at {name}",
            seconds=self.r.uniform(25, 80), spot=spot, place=place)])

    def start_rest(self, a, target, d):
        place = self.near_place(a, target)
        if (target.lower() in ("home", "at home") or place not in layout.SITS and self.r.random() < .5) and self.at_home(a, "resting at home", self.r.uniform(60, 150)):
            return
        if place not in layout.SITS:
            place = self.nearby(a, layout.REST)
        name = layout.PLACES[place]["name"]
        seats = [s for s in layout.VISIT[place] if s["pose"] == "sit"]
        self.go(a, place, f"going to sit at {name}",
                lambda spot: [dict(do="act", kind="sit", label=f"resting at {name}", seconds=self.r.uniform(60, 150), spot=spot, place=place)], seats)

    def start_sleep(self, a, target, d):
        if a["homeless"]:
            place = f"{self.area(a)['id']}_station"
            seats = [s for s in layout.VISIT[place] if s["pose"] == "sit"]
            spot = self.free_spot(seats, a) or seats[0]
            return self.walk(a, spot["x"], spot["z"], "looking for a bench for the night", [dict(do="rough", spot=spot, place=place)], place)
        home = layout.HOMES[a["home"]]
        if home.get("beds"):  # one can go into this home: to a bed that is free, or to the edge of one
            bed = self.free_spot(home["beds"], a) or home["beds"][0]
            return self.walk(a, bed["x"], bed["z"], "going home to bed", [dict(do="sleep", bed=bed)], "home")
        x, z = home["door"]
        self.walk(a, x, z, "going home", [dict(do="sleep")], "home")

    def do_rough(self, a, q, rest):
        if not self.close_day(a):
            return  # it was the last day
        night = (self.hour - a["owl"]) % 24
        dark = night >= 21 or night < 5
        nap = ((6 - night) % 24 + self.r.uniform(-.6, .4)) * 60 * self.minute if dark else 900
        self.act(a, "rough", "sleeping on a station bench", self.until_hungry(a, nap), [dict(do="wake", t0=round(self.t, 1), night=dark)], spot=q["spot"], place=q["place"])

    def do_sleep(self, a, q, rest):
        if self.up_late(a, q):
            return
        tired = 100 - state.needs_at(a, self.t)["rest"]
        if not self.close_day(a):
            return
        nap, night = max(240, min(4200, tired * 36)), (self.hour - a["owl"]) % 24
        if night >= 21 or night < 5:  # the night lasts until the morning, not until the first yawn is gone
            nap = ((6 - night) % 24 + self.r.uniform(-.6, .8)) * 60 * self.minute
        self.act(a, "sleep", "asleep at home", self.until_hungry(a, nap), [dict(do="wake", t0=round(self.t, 1), night=night >= 21 or night < 5), *(self.morning(a) if q.get("bed") else ())], spot=q.get("bed"), place="home")

    def morning(self, a):
        """What somebody does who gets up in a home that one can look into: tea first."""
        h = layout.HOMES[a["home"]]
        tea = dict(do="act", kind="look", label="making the first tea of the day", seconds=25, spot=h["stove"], anim="serve", place="home")
        return [dict(do="walk", x=h["stove"]["x"], z=h["stove"]["z"], label="getting up", queue=[tea], place="home")]

    def at_home(self, a, label, seconds):
        """Somewhere to sit in one's own home, if it is one that can be entered and lies in this part of the city."""
        h = layout.HOMES[a["home"]]
        seats = [s for s in layout.VISIT[h["inside"]] if s["pose"] == "sit"] if h.get("inside") and not a["homeless"] and h["area"] == self.area(a)["id"] else []
        spot = self.free_spot(seats, a) if seats else None
        if spot:
            self.walk(a, spot["x"], spot["z"], "going home for a while", [dict(do="act", kind="sit", label=label, seconds=seconds, spot=spot, place="home")], "home")
        return bool(spot)

    def until_hungry(self, a, nap):
        """An empty stomach wakes people up, long before they faint."""
        left = state.needs_at(a, self.t)["food"] / (state.DRAIN["food"] * .35) + (rules.STARVE / 2 - self.starving(a)) * self.minute
        if call := self.called_for(a):  # somebody holds an event, or was sent to one
            left = min(left, call[0] - self.t)
        if d := self.date_of(a["id"]):  # nobody sleeps through a promise: up in time for tea and the way
            left = min(left, d["at"] - self.way_to(a, d) - 120 - self.t)
        return max(120, min(nap, left))

    def start_work(self, a, target, d):
        mine = [x for x in self.s["things"].values() if x["owner"] == a["id"] and x["item"] and x["stock"] < 12]
        if mine and (self.r.random() < .7 or target in [x["id"] for x in mine]):
            x = self.r.choice(mine)
            spot = dict(x=round(x["door"][0] + .9, 2), z=x["door"][1], face=x["face"], pose="stand")
            return self.walk(a, spot["x"], spot["z"], f"going to work at {x['name']}", [
                dict(do="act", kind="work", label=f"working at {x['name']}", seconds=self.r.uniform(80, 160), spot=spot, anim="serve", thing=x["id"]),
                dict(do="restock", thing=x["id"])])
        if (x := self.hiring(a)) and self.r.random() < .5:
            spot = dict(x=round(x["door"][0] - .9, 2), z=x["door"][1], face=x["face"], pose="stand")
            return self.walk(a, spot["x"], spot["z"], f"going to work at {x['name']}", [
                dict(do="act", kind="work", label=f"working at {x['name']}", seconds=self.r.uniform(90, 200), spot=spot, anim="serve", thing=x["id"]), dict(do="hired", thing=x["id"])])
        home, here = layout.HOMES[a["home"]], self.pos(a)[:2]
        base = (home["x"], home["z"])
        if layout.AREA[home["area"]] is not layout.area_at(*here) and a["money"] < 60:
            base = here  # no money for the way home yet: earn some where you are
        anim, places = layout.JOBS[a["job"]][1], layout.workplaces(a["job"], base)
        area = layout.area_at(*here)
        far = lambda w: layout.PLACES.get(w[0], {}).get("area", area["id"]) != area["id"]
        if a["money"] < 100 and far(places[0]):  # two tickets would eat what is left: stay in this suburb
            places = [w for w in places if not far(w)]
        places = [w for w in places if self.can_work(w[0])] or [w for w in places if "inside" not in layout.PLACES[w[0]]] or places
        places.sort(key=lambda w: w[0] != a["act"].get("place") or a["act"]["kind"] == "walk" or self.s["shops"][w[2]]["till"] < life.WAGE)  # who stands at work takes the next shift there, and does not cross the city for it
        if not places or a["money"] < 150 and a["unpaid"] >= 2:  # broke, and the own trade does not pay: a day's help wherever there is money in the till
            paying = [(w, j) for j in layout.JOBS for w in layout.workplaces(j, here) if not far(w) and self.can_work(w[0]) and self.s["shops"][w[2]]["till"] >= life.WAGE and self.free_spot(layout.WORK[w[0]], a)]
            if not paying and not places and state.needs_at(a, self.t)["food"] < 30 and self.kitchen(a):
                return
            places = places or layout.workplaces(a["job"], base)
            if paying:
                (place, label, shop), job = min(paying, key=lambda o: layout.apart((layout.WORK[o[0][0]][0]["x"], layout.WORK[o[0][0]][0]["z"]), here) + self.r.random() * 20)
                places, anim = [(place, label, shop)], layout.JOBS[job][1]
        place, label, shop = next((w for w in places if self.free_spot(layout.WORK[w[0]], a)), places[0])
        self.go(a, place, "going to work", lambda spot: [dict(do="clock", spot=spot, place=place, label=label), dict(do="act", kind="work", label=label, seconds=self.r.uniform(90, 200), spot=spot, anim=anim, place=place),
                                                        dict(do="wage", shop=shop)], layout.WORK[place])

    def can_work(self, place):
        """A shop in a mall has work only while the mall is open; everywhere else there is always something to do."""
        return not {"inside", "hours"} & layout.PLACES[place].keys() or self.open_now(place)

    def do_wage(self, a, q, rest):
        shop, s = q["shop"], self.s["shops"][q["shop"]]
        wage = min(self.wage_of(a, a["act"].get("label") not in self.own_work(a)), max(0, s["till"]))
        if wage:
            self.emit("money", a["id"], {"from": shop, "to": a["id"], "amount": wage, "why": "wages"})
            self.paid_work(a, a["money"] - wage)
        if s["item"] and s["stock"] < (60 if s["item"] == "wood" else 30):
            self.emit("item", a["id"], dict(to=shop, item=s["item"], qty=4))
        if not wage:
            self.mem(a["id"])["last"] = "You worked, but there was no money to pay you."
            self.unpaid(a)
        if a["debt"]:
            self.pay_back(a, life.WAGE // 2)
        self.slips(a)
        self.decide(a)

    def do_restock(self, a, q, rest):
        x = self.s["things"].get(q["thing"])
        if x and x["stock"] < 20 * x.get("level", 1):
            self.emit("item", a["id"], dict(to=x["id"], item=x["item"], qty=4 + 2 * x.get("level", 1)))
        self.decide(a)

    def food_places(self, a, anywhere=False):
        """Where they can eat now: in this part of the city, because a ticket costs more than a meal."""
        here, mall = self.area(a)["id"], layout.building(layout.inside_of(self.pos(a)[:2]) or "")
        shops, own = self.s["shops"], layout.WHOLE.get(mall, ())
        out = [k for k in (shops if anywhere else (*layout.AT.get(here, ()), *own)) if (x := shops.get(k)) and x["item"] in layout.FOOD and x["stock"] > 0 and x["price"] <= a["money"] and self.open_now(k) and (layout.VENUES.get(k) != "hotel" or a["money"] >= places.RICH)]
        return self.off_food(a, out + [k for k, x in self.s["things"].items() if x["item"] in layout.FOOD and x["stock"] > 0 and x["price"] <= a["money"] and (anywhere or x["area"] == here) and x["owner"] != a["id"]])

    def start_eat(self, a, target, d):
        carried = next((i for i in a["items"] if i in layout.FOOD), None)
        if carried:
            self.emit("item", a["id"], {"from": a["id"], "item": carried, "qty": 1})
            self.emit("ate", a["id"], dict(item=carried, value=layout.FOOD[carried]))
            return self.act(a, "sit" if a["act"].get("pose") == "sit" else "look", f"{'drinking' if DRINK.search(carried) else 'eating'} {carried}", 25, anim="eat")
        x = self.thing(target)
        target = x["id"] if x else self.near_place(a, target)
        options = self.food_places(a)
        if target not in options and target not in self.food_places(a, True):
            if not options:
                here = self.area(a)["id"]
                broke = not any(x["item"] in layout.FOOD and x["price"] <= a["money"] for k, x in self.s["shops"].items() if layout.PLACES[k]["area"] == here)
                if broke and self.tempted(a, .1):
                    return self.commit_crime(a, "theft")
                if broke and self.kitchen(a):
                    return
                return self.fail(a, "You have no money for food, and the community kitchen serves one plate a day." if broke else "Every food shop is closed at this hour.")
            target = self.nearby(a, options, 40)
        mate = self.s["agents"].get(d.get("mate") or "")
        if mate and target in layout.TABLES and self.comes_along(a, mate, target):
            for who, other in ((a, mate), (mate, a)):
                self.mem(who["id"])["table"] = (other["id"], target, self.t)
            self.start(mate, dict(action="eat", target=target))
        self.buy_at(a, target, True)

    def comes_along(self, a, o, place):
        """Would they come to the same table? They have to be about, near enough, not full, and able to pay; whoever has an AI or a task decides alone."""
        p = layout.PLACES[place]
        return (o["id"] != a["id"] and not o["ai"] and self.approachable(o) and not state.step_of(o)[0] and o["money"] >= self.s["shops"][place]["price"] + 100 and self.needs(o)["food"] < 88
                and self.area(o)["id"] == p["area"] and self.travel_time(o, p["x"], p["z"]) < 260 and a["opinions"].get(o["id"], {}).get("score", 0) > -3)

    def start_buy(self, a, target, d):
        x = self.thing(target)
        target = x["id"] if x else self.near_place(a, target)
        if target not in self.s["things"] and not self.s["shops"].get(target, {}).get("item"):
            return self.fail(a, "Nothing is sold there.")
        if target not in self.s["things"] and not self.open_now(target):
            return self.fail(a, "The shop is closed. " + ("The mall is open from eleven in the morning to ten at night." if "inside" in layout.PLACES[target] else "It opens at {}:{:02.0f}.".format(int(h := layout.PLACES[target]["hours"][0]), h % 1 * 60) if "hours" in layout.PLACES[target] else "Shops open at six in the morning."))
        self.buy_at(a, target, False)

    def buy_at(self, a, seller, eat):
        step = dict(do="buy", seller=seller, eat=eat)
        x = self.s["things"].get(seller)
        if x:
            return self.walk(a, round(x["door"][0] + self.r.uniform(-1, .4), 2), x["door"][1], f"going to {x['name']}", [step])
        name = layout.PLACES[seller]["name"]
        self.go(a, seller, f"going to {name}", lambda spot: [dict(step, spot=spot)])

    def do_buy(self, a, q, rest):
        x = self.s["things"].get(q["seller"])
        shop = x or self.s["shops"].get(q["seller"])
        if not shop or not shop["item"] or shop["stock"] < 1:
            return self.fail(a, "It was sold out.")
        if a["money"] < shop["price"]:
            return self.fail(a, "You did not have enough money.")
        item, to = shop["item"], (x["owner"] or "hall") if x else q["seller"]
        if to != a["id"]:
            self.emit("money", a["id"], {"from": a["id"], "to": to, "amount": shop["price"], "why": f"bought {item}"})
        self.emit("item", a["id"], {"from": q["seller"], "to": None if q["eat"] else a["id"], "item": item, "qty": 1})
        where = name = x["name"] if x else layout.PLACES[q["seller"]]["name"]
        if q["eat"] and item in layout.FOOD:
            self.emit("ate", a["id"], dict(item=item, value=layout.FOOD[item]))
            sit, table = bool(q.get("spot") and q["spot"]["pose"] == "sit"), q["seller"] in layout.TABLES  # inside at a table one takes one's time
            self.ate_at(a, q["seller"], name, table)
            other, there, since = self.mem(a["id"]).get("table") or ("", "", 0)
            o = self.s["agents"].get(other)
            if table and there == q["seller"] and o and self.t - since < 40 * 60:  # a meal with company
                self.emit("boost", a["id"], dict(need="company", value=18))
                where = f"{where} with {o['name'].split()[0]}"
            return self.act(a, "sit" if sit else "look", f"{'drinking' if DRINK.search(item) else 'eating'} {item} at {where}", self.r.uniform(70, 130) if table else self.r.uniform(40, 80), spot=q.get("spot"), anim="eat")
        if item in layout.FUN:
            self.emit("boost", a["id"], dict(need="purpose", value=layout.FUN[item]))
        self.act(a, "look", f"buying {item} at {where}", 12, [dict(do="cinema", at=q["seller"])] if item == "film ticket" and not x else (), spot=q.get("spot"))

    def do_cinema(self, a, q, rest):
        self.film(a, q["at"])

    def start_wait(self, a, target, d):
        self.stand(a, self.r.uniform(15, 35), "thinking things over")

    # --- with those who play (api/ties.py) ---
    def do_met(self, a, q, rest):
        self.ties.met(a, q) if self.ties else self.decide(a)

    def do_parted(self, a, q, rest):
        self.ties.parted(a, q) if self.ties else self.decide(a)

    def do_helps(self, a, q, rest):
        self.ties.begins(a, q) if self.ties else self.decide(a)

    def do_buys(self, a, q, rest):
        self.ties.buys(a, q) if self.ties else self.decide(a)

    def do_act(self, a, q, rest):
        self.act(a, q["kind"], q["label"], q["seconds"], rest, q.get("spot"), q.get("anim"), q.get("place"), thing=q.get("thing"))
        if q["kind"] in ("sit", "look"):
            self.takes_in(a, q.get("place"))

    def start_job(self, a, target, d):
        job = next((j for j in layout.JOBS if j == target.lower()), None)
        if job in layout.CHOSEN:
            return self.fail(a, f"Nobody becomes a {job} by asking. The city asks a lawyer who has won often.")
        if not job:
            return self.fail(a, "There is no such job here.")
        if (c := life.NEEDED.get(job)) and c not in a["certs"]:
            return self.fail(a, f"To work as a {job} you first need the course {life.COURSES[c][0]}.")
        self.change_job(a, job)
        self.start_work(a, "", d)

    # --- meeting people ---
    def approachable(self, o):
        if o["act"].get("anim") == "eat" and o["act"].get("place") in layout.TABLES:  # at a table inside, not in the street
            return False
        if (o["act"].get("ride") or {}).get("queue") is not None:  # whoever leaves the line loses the place
            return False
        if ferry.over(*self.pos(o)[:2]):  # on a boat, or on the other side of the harbour
            return False
        return (o["id"] not in self.talks and not o.get("hidden") and (o["act"]["kind"] in OPEN_TO_TALK and not matches.gate_of(*self.pos(o)[:2]) or (
            o["act"]["kind"] == "walk" and not o["act"].get("by") and not any(q["do"] in ("talk", "build", "sleep", "caught", "freed", "bedside", "met", "helps", "buys") or q.get("seller") in layout.TABLES for q in o["queue"]))) and not o["stopped"])

    def start_talk(self, a, target, d):
        o = referee.find_agent(self.s, target, a["id"])
        if not o:
            return self.fail(a, "You could not find that person.")
        if not self.approachable(o):
            return self.fail(a, f"{o['name']} was busy or asleep.")
        self.approach(a, o, dict(do="talk", to=o["id"], words=d.get("words", "")))

    def start_give(self, a, target, d):
        o = referee.find_agent(self.s, target, a["id"])
        if not o or not self.approachable(o):
            return self.fail(a, "You could not reach that person.")
        if not 0 < d.get("amount", 0) <= a["money"]:
            return self.fail(a, "You do not have that much money to give.")
        self.approach(a, o, dict(do="give", to=o["id"], amount=d["amount"], words=d.get("words", "")))

    def do_seek(self, a, q, rest):
        """Arrived in their part of the city: are they still about?"""
        o = self.s["agents"].get(q["step"]["to"])
        if o and not self.approachable(o) and q["tries"] > 0 and self.mem(a["id"]).get("task_try") and o["act"]["kind"] not in ("sleep", "rough", "hospital", "jail", "stopped") and not o["stopped"]:
            return self.act(a, "wait", f"waiting for {o['name'].split()[0]} to have a moment", 30, [dict(q, tries=q["tries"] - 1)])
        if not o or not self.approachable(o):
            return self.fail(a, "They were busy when you got there.")
        if q["tries"] < 1 and self.travel_time(a, *self.pos(o)[:2]) > 100:
            return self.fail(a, "They had already gone somewhere else.")
        self.approach(a, o, q["step"], q["tries"] - 1)

    def approach(self, a, o, step, tries=2):
        """Walk up to someone, who stops to wait. Nobody waits for a person who still has to cross the city."""
        ox, oz, oface = self.pos(o)
        ax, az, _ = self.pos(a)
        if self.travel_time(a, ox, oz) > 100 and "to" in step:
            goal = min((s for k in layout.STROLL for s in layout.VISIT.get(k, ())), key=lambda s: layout.apart((s["x"], s["z"]), (ox, oz)))
            return self.walk(a, goal["x"], goal["z"], f"going to find {o['name'].split()[0]}", [dict(do="seek", step=step, tries=tries)])
        if o["act"]["kind"] == "walk":
            self.act(o, "wait", f"waiting for {a['name'].split()[0]}", 5, o["queue"][:0])
        if o["act"].get("pose") == "sit":
            dx, dz = math.sin(oface), math.cos(oface)
        else:
            n = math.dist((ax, az), (ox, oz)) or 1
            dx, dz = (ax - ox) / n, (az - oz) / n
            if n > 6:  # come along the path, not through a wall
                dx, dz = (1 if ax > ox else -1), 0
        self.walk(a, round(ox + dx * 1.35, 2), round(oz + dz * 1.35, 2), f"walking over to {o['name'].split()[0]}", [step])
        if o["act"]["until"] < a["act"]["until"] + 3:
            act = o["act"]
            self.emit("act", o["id"], dict({k: act.get(k) for k in ("kind", "x", "z", "face", "pose", "anim", "label", "place", "with", "thing")},
                                           until=round(a["act"]["until"] + 3, 2), queue=o["queue"]))

    def close(self, a, o, reach=3):
        p, q = self.pos(a), self.pos(o)
        return math.dist(p[:2], q[:2]) < reach

    def do_give(self, a, q, rest):
        o = self.s["agents"].get(q["to"])
        if not o or not self.close(a, o) or a["money"] < q["amount"]:
            return self.fail(a, "The moment passed and you kept your money.")
        self.emit("money", a["id"], {"from": a["id"], "to": o["id"], "amount": q["amount"], "why": "a gift"})
        self.feel(o, a, 2, f"gave me {rs(q['amount'])}")
        self.shade(o, "surprise", 30, f"a gift from {social.first(a)}", a["id"])
        self.emit("memory", o["id"], dict(text=f"{a['name']} gave me {rs(q['amount'])}.", weight=3))
        self.do_talk(a, dict(q, words=q["words"] or "This is for you."), [])

    def do_talk(self, a, q, rest):
        o = self.s["agents"].get(q["to"])
        if not o or not self.approachable(o) or not self.close(a, o):
            return self.fail(a, "They had already moved on.")
        for one, other in ((a, o), (o, a)):  # whoever spoke first, they have met now
            if self.mem(one["id"]).get("welcome") == other["id"]:
                self.mem(one["id"]).pop("welcome")
        ax, az, _ = self.pos(a)
        ox, oz, _ = self.pos(o)
        face = math.atan2(ox - ax, oz - az)
        old = o["act"]
        self.act(a, "talk", f"talking with {o['name'].split()[0]}", 120, spot=dict(x=round(ax, 2), z=round(az, 2), face=round(face, 3), pose="stand"), with_=o["id"])
        sitting = old.get("pose") == "sit"
        self.act(o, "talk", f"talking with {a['name'].split()[0]}", 120, o["queue"], spot=dict(
            x=round(ox, 2), z=round(oz, 2), face=old["face"] if sitting else round(face + math.pi, 3), pose="sit" if sitting else "stand"), with_=a["id"])
        talk = dict(a=a["id"], b=o["id"], lines=[], turn=0, next=self.t + .6, max=self.r.choice([4, 5, 6]), opener=q.get("words", "") or not a["ai"] and self.words_for(a, o) or "", wait=False,
                    after=dict(old) if o["queue"] else None)
        self.talks[a["id"]] = self.talks[o["id"]] = talk

    def talk_step(self, talk):
        if talk["wait"] or self.t < talk["next"]:
            return
        who, other = (talk["a"], talk["b"]) if talk["turn"] % 2 == 0 else (talk["b"], talk["a"])
        a, o = self.s["agents"].get(who), self.s["agents"].get(other)
        if not a or not o or talk["turn"] >= talk["max"]:
            return self.end_talk(who)
        if talk["turn"] == 0 and talk["opener"]:
            return self.say(talk, a, o, talk["opener"], a["ai"])
        if a["ai"] and self.gateway.can_think(who):
            talk["wait"] = True
            return self.background(self.think_line(talk, a, o), lambda: self.talk_fallback(talk, a, o))
        self.talk_fallback(talk, a, o)

    def talk_fallback(self, talk, a, o):
        if self.talks.get(a["id"]) is not talk:
            return
        last, text = talk["turn"] >= talk["max"] - 1, ""
        if last and talk.get("invite"):  # the other one has just suggested to meet
            text = self.r.choice(routines.YES)
            self.promise(o, a, talk.pop("invite"))
        elif talk["turn"] == 1 and self.is_new(a) and not o["owner"]:
            text = self.r.choice(routines.ARRIVED).format(other=o["name"].split()[0])
        elif talk.get("ask"):  # a question gets its answer
            kind, third = talk.pop("ask")
            traits = self.s["agents"][third]["traits"] if third in self.s["agents"] else []
            self.hearsay(o, a, third)
            text = routines.answer(self.r, self.s, a, kind, third, state.needs_at(a, self.t), next((social.ILL[t] for t in traits if t in social.ILL), ""))
        elif talk["turn"] == talk["max"] - 2 and (plan := self.invite(a, o)):
            talk["invite"] = plan
            text = self.r.choice(routines.INVITE).format(place=layout.PLACES[plan["place"]]["name"], time=plan["words"])
        elif 0 < talk["turn"] < talk["max"] - 2 and social.bond(self.s, a["id"], o["id"]) != "rivals" and self.r.random() < .7:
            kind, text, third = routines.ask(self.r, self.s, a, o, self.is_new(o))
            talk["ask"] = (kind, third)
        self.say(talk, a, o, text or routines.line(self.r, self.s, a, o, talk["turn"], last, self.hour, state.needs_at(a, self.t), social.bond(self.s, a["id"], o["id"])), False)
        if last or talk["turn"] == talk["max"] - 1:
            self.after_talk(a, o)

    async def think_line(self, talk, a, o):
        res = await self.gateway.ask(a["id"], "small", prompts.system(prompts.TALK, a), prompts.talk_facts(self.s, a, o, talk["lines"], self.clock_text(), talk.get("invite") if talk.get("by") == o["id"] else None), Line, 500)
        self.record(a, "talk", res)
        if self.talks.get(a["id"]) is not talk or a["id"] not in self.s["agents"]:
            return
        x = res.data
        if not x or not x.say:
            return self.talk_fallback(talk, a, o)
        self.mood(a, x.mood, f"talking with {social.first(o)}" if x.mood in ("happy", "amused", "sad", "angry", "wary") else "", 14, o["id"])
        if x.feeling or x.remember:
            self.feel(a, o, x.feeling, x.remember)
        if x.remember:
            self.emit("memory", a["id"], dict(text=x.remember, weight=1 + abs(x.feeling)))
        if x.meet in layout.VISIT:
            hours = (x.meet_hour - self.hour) % 24
            plan = talk.get("invite")
            if plan and talk.get("by") == o["id"] and plan["place"] == x.meet:
                self.promise(o, a, plan)  # both named the same place: it is agreed
                talk.pop("invite")
            elif hours > .7:
                talk.update(invite=dict(place=x.meet, at=self.t + hours * 60 * self.minute, words=f"at {x.meet_hour}:00"), by=a["id"])
        if x.goodbye:
            talk["max"] = min(talk["max"], talk["turn"] + 2)
        talk.pop("ask", None)  # it has been answered in their own words
        self.say(talk, a, o, x.say, True)

    def hearsay(self, a, o, third):
        """What a friend says about somebody rubs off. Whether it changes a friendship shows when the two next meet."""
        if not third or a["ai"] or third not in a["opinions"] or social.bond(self.s, a["id"], o["id"]) not in ("friends", "close"):
            return
        said, mine = o["opinions"].get(third, {}).get("score", 0), a["opinions"][third]["score"]
        change = 1 if said >= 3 and mine < said else -1 if said <= -2 and mine > said else 0
        if change:
            self.emit("opinion", a["id"], dict(about=third, change=change, note=f"{o['name'].split()[0]} speaks {'well' if change > 0 else 'badly'} of them"))

    def leaks(self, a, text, n=7):
        """True if public text repeats n words in a row from the owner's private messages."""
        words = lambda s: "".join(c if c.isalnum() else " " for c in s.lower()).split()
        said = words(text)
        parts = {tuple(said[i:i + n]) for i in range(len(said) - n + 1)}
        if parts:  # the name of an event is no secret
            for m in self.s["meetings"].values():
                w = words(m["name"])
                parts -= {tuple(w[i:i + n]) for i in range(len(w) - n + 1)}
        for m in a["inbox"]:
            w = words(m["text"])
            if any(tuple(w[i:i + n]) in parts for i in range(len(w) - n + 1)):
                return True
        return False

    def say(self, talk, a, o, text, ai):
        talk["wait"] = False
        if bad(text) or self.leaks(a, text):
            text, ai = "Never mind. It is nothing.", False
        self.emit("say", a["id"], dict(to=o["id"], text=text, ai=ai))
        talk["lines"].append(dict(who=a["id"], text=text))
        talk["turn"] += 1
        talk["next"] = self.t + 1.6 + min(6.5, len(text) * .055)

    def end_talk(self, aid):
        talk = self.talks.pop(aid, None)
        if not talk:
            return
        for me, other in ((talk["a"], talk["b"]), (talk["b"], talk["a"])):
            self.talks.pop(me, None)
            a, o = self.s["agents"].get(me), self.s["agents"].get(other)
            if not a:
                continue
            if o and talk["lines"]:
                last = next((x["text"] for x in reversed(talk["lines"]) if x["who"] == other), "")
                self.emit("memory", me, dict(text=f"I talked with {o['name']}. They said: \"{last[:90]}\"", weight=1))
                self.mem(me)["last"] = f"You finished talking with {o['name']}."
            if o and len({x["who"] for x in talk["lines"]}) > 1:
                self.keen(a, o)
                if me == talk["a"]:
                    self.passes_on(a, o)
                    self.romance(a, o)
            old = talk["after"] if me == talk["b"] else None
            if old and old["kind"] != "walk":  # go back to what the talk interrupted
                self.act(a, old["kind"], old["label"], max(8, old["until"] - old["t0"]) / 2, a["queue"], old, old.get("anim"), old.get("place"), thing=old.get("thing"))
            else:
                self.stand(a, 1.5 + self.r.random() * 3)

    # --- anything in plain words ---
    def start_try(self, a, target, d):
        words = d.get("words") or target
        if not words:
            return self.start_wait(a, "", d)
        if bad(words) or self.leaks(a, words) and not a["command"]:
            return self.fail(a, "You thought better of it.")
        if wrong := rules.crime(words):
            return self.commit_crime(a, wrong, words)
        if m := bank.ASK.search(words):  # a loan is an old and simple thing: no referee is needed
            n = re.search(r"\d+", words)
            if not self.to_bank(a, min(45, max(5, int(n.group()) if n else 30))):
                return self.fail(a, "There is no loan desk near here.")
            return
        known = referee.find_skill(self.s, a, words)
        if known:
            return self.follow(a, words, known["steps"], known["name"], True)
        self.act(a, "think", "working out a plan", 60)
        self.mem(a["id"])["busy"] = True
        self.background(self.ask_referee(a, words), lambda: self.free(a["id"], "Your idea did not work out."))

    async def ask_referee(self, a, words):
        res = await self.gateway.ask(a["id"], "big", prompts.REFEREE, prompts.referee_facts(self.s, a, words), Plan, 1200)
        self.record(a, "referee", res)
        self.mem(a["id"])["busy"] = False
        if a["id"] not in self.s["agents"] or a["id"] in self.talks:
            return
        if not res.data:
            return self.fail(a, "You could not work out how to do that.")
        plan = res.data.model_dump()
        self.follow(a, words, plan["steps"], plan["name"], False, plan)

    def follow(self, a, words, steps, name, knows, plan=None):
        try:
            steps = referee.outline(plan or dict(possible=True, reason="", steps=steps))
            price, wood, minutes = referee.needs(steps, knows, referee.own_land(self.s, a["id"]))
            if a["money"] < price:
                raise referee.Refused(f"It costs {rs(price)} and {a['name'].split()[0]} has {rs(a['money'])}.")
            build = next((x for x in steps if x["op"] == "create"), None)
            if build and self.quiet_hours():
                raise referee.Refused("Building work is not allowed between ten at night and six in the morning.")
            name = name or words[:48]
            if self.leaks(a, name, 4):  # the owner's own words stay private
                name = f"make {kit.a(build['kind'])}" if build else "do something new"
            step = dict(do="build", steps=steps, words=words, name=name, knows=knows)
            seconds = max(12, minutes * self.minute * .35)
            if build:
                i, spot = referee.free_site(self.s, kit.KIT[build["kind"]][0], self.pos(a), me=a["id"])
                face = math.atan2(spot["x"] - spot["door"][0], spot["z"] - spot["door"][1])
                step["spot"] = i
                work = dict(do="act", kind="build", label=f"building {kit.a(build['kind'])}", seconds=seconds, anim="hammer",
                            spot=dict(x=spot["door"][0], z=spot["door"][1], face=round(face, 3), pose="stand"))
                return self.walk(a, *spot["door"], f"off to build {kit.a(build['kind'])}", [work, step])
            person = next((x["person"] for x in steps if x["person"] and x["op"] in ("pay", "teach", "own", "agree")), None)
            if person:
                o = referee.find_agent(self.s, person, a["id"])
                if not o or not self.approachable(o):
                    raise referee.Refused("That person is not free right now.")
                return self.approach(a, o, step)
            self.act(a, "think", f"trying to {(name or 'do something new').lower()}", min(seconds, 25), [step], anim="write")
        except referee.Refused as e:
            self.refused(a, name or words[:48], str(e))

    def refused(self, a, name, why):
        if bad(name) or self.leaks(a, name, 4):
            name = "do something new"
        self.emit("attempt", a["id"], dict(name=name[:60], ok=False, reason=why))
        self.emit("memory", a["id"], dict(text=f"I tried to {name[:60].lower()}, but it failed. {why}", weight=3))
        self.fail(a, f"You tried to {name.lower()}, but: {why}")

    def do_build(self, a, q, rest):
        try:
            events = referee.check(self.s, a, q["steps"], self.pos(a), self.new_id, self.pos, self.minute, q.get("spot"))
        except referee.SpotTaken:
            return self.follow(a, q["words"], q["steps"], q["name"], q["knows"])
        except referee.Refused as e:
            return self.refused(a, q["name"], str(e))
        shown = " ".join(str(v) for ev in events for v in (ev[2].get("text"), (ev[2].get("thing") or {}).get("name"), (ev[2].get("thing") or {}).get("text"),
                                                           *(ev[2].get("set") or {}).values()) if v)
        if bad(shown) or bad(q["name"]) or self.leaks(a, shown):
            return self.refused(a, "something new", "The town did not allow it.")
        for type_, who, data, private in events:
            self.emit(type_, who, data, private)
        self.emit("attempt", a["id"], dict(name=q["name"], ok=True, reason=""))
        made = next((ev[2]["thing"]["name"] for ev in events if ev[0] == "thing_added"), None)
        self.emit("memory", a["id"], dict(text=f"I built {made}. It is really there." if made else f"I managed to {q['name'].lower()}.", weight=6))
        self.mem(a["id"])["last"] = f"It worked: {q['name']}."
        if not q["knows"]:
            k = referee.key(q["name"])
            sid = next((x["id"] for x in self.s["skills"].values() if x["key"] == k), None)
            if not sid:
                sid = self.new_id("k")
                # The recipe is saved without names, so others can use it their own way.
                recipe = [dict(x, name="", person="" if x["op"] == "agree" else x["person"], target=x["target"] if x["op"] in ("schedule", "move") else "") for x in q["steps"]]
                if all(x["op"] in ("create", "agree", "schedule", "move") for x in recipe):
                    self.emit("skill_added", a["id"], dict(skill=dict(id=sid, name=q["name"], key=k, steps=recipe, by=a["name"])))
                else:
                    sid = None
            if sid:
                self.emit("skill_learned", a["id"], dict(id=sid))
        self.mood(a, "proud", "made something", 45)
        if thing := next((ev[2]["thing"] for ev in events if ev[0] == "thing_added"), None):
            self.new_here(a, f"{social.first(a)} built {made}", thing["id"])
            self.tip("opening", f"New in {self.area(a)['name']}: {made}", self.area(a)["id"], at=dict(x=thing["x"], z=thing["z"]), who=[a["id"]], fact=f"{a['name']} built {made} in {self.area(a)['name']} with own hands and own money.", ref=thing["id"])
        self.act(a, "look", "admiring the result", 12, anim="cheer")

    # --- deciding ---
    def decide(self, a):
        aid, m = a["id"], self.mem(a["id"])
        if m["busy"]:
            return self.stand(a, 5, "thinking")
        offer = next((o for o in self.s["offers"].values() if o["to"] == aid and o["state"] == "open" and o["from"] in self.s["agents"]), None)
        ai = self.gateway.kind(aid)
        if ai != a["ai"]:
            self.emit("ai", aid, dict(ai=ai))
        if offer and offer.get("kind") and ai and self.t < m["next"]:
            offer = None  # a question about family waits for the next regular thought: other people's wishes cost an owner nothing
        if not a["command"] and not offer and (date := self.due(a)) and self.keep(a, date):
            return  # a promise comes before new ideas
        if not a["command"] and not offer and self.by_hearing(a):
            return  # a judge does not wait
        if not a["command"] and not offer and self.task_step(a):
            return  # what the owner asked for comes before what they would do by themselves
        if ai and (a["command"] or offer or self.t >= m["next"]):
            m["busy"] = True
            m["next"] = self.t + self.config.think_gap * self.r.uniform(.8, 1.3)
            pose = a["act"] if a["act"]["kind"] == "sit" else None
            self.act(a, "sit" if pose else "think", "thinking", 60, spot=pose)
            return self.background(self.think(a, offer, a["command"]), lambda: self.free(aid, ""))
        if offer and offer.get("kind") == "marry" and self.council and self.ask_marry(a, self.s["agents"][offer["from"]], offer):
            return self.act(a, "think", "holding a hand and thinking about the biggest question of a life", 26)
        if offer:
            yes = a["opinions"].get(offer["from"], {}).get("score", 0) + self.r.randint(-2, 4) > (4 if offer.get("kind") else 0)
            if said := self.thought(("marry", offer["id"]))[0]:
                yes = said == "yes"
            self.answer(a, offer, yes)
        if a["command"]:
            people = [(o["id"], o["name"]) for o in self.s["agents"].values() if o["id"] != aid and self.approachable(o)]
            here = self.pos(a)[:2]
            people.sort(key=lambda p: math.dist(here, self.pos(self.s["agents"][p[0]])[:2]))  # the nearest first
            words, steps = a["command"], tasks.read(self.s, a, a["command"], here)
            if steps == "stop":
                d, reply = None, "All right, I will leave it." if self.drop_tasks(a) else "There was nothing I was doing for you."
            elif steps:
                self.give_task(a, words, steps)
                d, reply = None, self.promise_words(steps)
            else:
                d, reply = routines.obey(words, people)
            self.emit("owner_msg", aid, dict(who="agent", text=reply, ai=False))
            self.emit("command_done", aid)
            if d:
                return self.start(a, d)
            if steps and self.task_step(a):
                return
        if "welcome" in m and self.go_welcome(a):
            return
        if self.due(a, 700) and self.needs(a)["food"] > 30:  # somebody expects them soon: they stay near and rest a little
            return self.start_rest(a, "", {})
        own = not ai and not state.step_of(a)[0]  # what the owner asked for goes before habits and moods
        if self.keep_word(a) or own and (self.ill_day(a) or self.by_mortal_fear(a) or self.by_candle(a) or self.by_vote(a) or self.reads_law(a) or self.by_habit(a) or self.wants_justice(a) or self.by_press(a) or self.by_film(a) or self.by_ferry(a) or self.by_darshan(a) or self.duty(a) or self.wants_loan(a) or self.by_trouble(a) or self.by_news(a) or self.by_fear(a) or self.by_evening(a)) or self.pursue(a) or own and (self.by_heart(a) or self.by_car(a) or self.by_wish(a) or self.by_place(a) or self.by_homesick(a)) or self.outing(a):
            return
        here = self.pos(a)[:2]
        free = [o["id"] for o in self.s["agents"].values() if o["id"] != aid and math.dist(here, at := self.pos(o)[:2]) < 420 and self.approachable(o) and self.travel_time(a, *at) < 110]  # farther than that nobody gets in time
        d = routines.choose(self.r, self.s, a, state.needs_at(a, self.t), self.hour, free, self.food_places(a), self.is_new(a), self.plate_due(a), self.t)
        self.mood_now(a)
        self.daily(a, d)
        self.start(a, d)

    def answer(self, a, offer, yes):
        o = self.s["agents"][offer["from"]]
        self.emit("offer_answer", a["id"], dict(id=offer["id"], yes=yes))
        if self.settle_offer(a, o, offer, yes):
            return
        for who, other in ((a, o), (o, a)):
            self.emit("memory", who["id"], dict(text=f"{other['name']} and I {'agreed' if yes else 'did not agree'}: {offer['text']}", weight=4, quiet=True))
        self.emit("news", a["id"], dict(text=f"{a['name']} {'agreed with' if yes else 'turned down'} {o['name']}."))

    async def think(self, a, offer, command):
        aid, m = a["id"], self.mem(a["id"])
        x, z, _ = self.pos(a)
        near = sorted((o for o in self.s["agents"].values() if o["id"] != aid and not o.get("hidden")),
                      key=lambda o: math.dist((x, z), self.pos(o)[:2]))
        asked = command or m.pop("again", "")
        busy = {o["id"] for o in near if not self.approachable(o)}
        facts = prompts.decide_facts(self.s, a, self.t, self.clock_text(), near, m["last"], offer, asked, busy)
        big = bool(command or offer or not a["goal"] or self.r.random() < .06)
        res = await self.gateway.ask(aid, "big" if big else "small", prompts.system(prompts.DECIDE, a), facts, Decision, 900 if big else 700)
        self.record(a, "decide", res)
        m["busy"] = False
        if aid not in self.s["agents"]:
            return
        d = res.data
        if not d:
            m["last"] = ""
            if command:
                self.emit("owner_msg", aid, dict(who="agent", text=f"I cannot think clearly right now. ({res.error})", ai=False))
                self.emit("command_done", aid)
            if aid not in self.talks:
                self.stand(a, 2)
            return
        m["last"] = ""
        self.emit("mind", aid, dict(thought=d.thought, goal=d.goal, next=d.next, guided=bool(command) or (a.get("goal_from_guide") and d.goal == a["goal"])))
        self.mood(a, d.mood, by=8)
        if d.remember:
            self.emit("memory", aid, dict(text=d.remember, weight=3, guide=bool(command)))
        steps = None
        if command:
            at = self.pos(a)[:2]
            steps = (tasks.read(self.s, a, d.task, at) if d.task else None) or tasks.read(self.s, a, command, at)
            if not steps and d.action == "try" and d.words:
                steps = [tasks.q("try", text=d.words)]
            self.emit("owner_msg", aid, dict(who="agent", text=d.reply or d.thought or "I heard you.", ai=True))
            if steps == "stop":
                self.drop_tasks(a)
                steps = None
            elif steps:
                self.give_task(a, command, steps)
            else:
                m["eager"], m["order"] = True, command
            if a["command"] == command:
                self.emit("command_done", aid)
        if offer and d.offer_answer != "none" and self.s["offers"].get(offer["id"], {}).get("state") == "open" and offer["from"] in self.s["agents"]:
            self.answer(a, offer, d.offer_answer == "yes")
        elif offer and self.s["offers"].get(offer["id"], {}).get("state") == "open":
            self.emit("offer_answer", aid, dict(id=offer["id"], yes=False))
        if aid in self.talks:
            return  # someone started talking meanwhile: talk first
        if steps and self.task_step(a):
            return
        words = d.words
        if d.action in ("talk", "give") and asked and self.leaks(a, words):
            words = ""
        self.start(a, dict(action=d.action, target=d.target, words=words, amount=d.amount))

    def record(self, a, why, res):
        """Save every model reply, so a replay never needs the model again."""
        for c in res.calls:
            self.emit("model_reply", a["id"], dict(c, why=why))
        if res.error:
            self.mem(a["id"])["error"] = res.error
        elif res.calls:
            self.mem(a["id"])["error"] = ""

    def background(self, work, otherwise):
        async def run():
            try:
                await work
            except Exception as e:
                log.error("a thought failed: %s", type(e).__name__)
                otherwise()
            self.commit()
        task = asyncio.get_running_loop().create_task(run())
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    def free(self, aid, why):
        self.mem(aid).update(busy=False, last=why)
        if aid in self.s["agents"] and aid not in self.talks:
            self.stand(self.s["agents"][aid], 3)

    # --- the people who run the city ---
    def stop_agent(self, aid, stop=True):
        """Stands still, thinks nothing and costs nothing until it is let go again."""
        a = self.s["agents"][aid]
        if a["stopped"] == stop:
            return
        self.end_talk(aid)
        self.emit("stopped", aid, dict(stopped=stop))
        if stop:
            self.act(a, "stopped", "stopped by the people who run the city", 1e9)
        else:
            self.act(a, "look", "looking around", 2)
        self.commit()

    # --- owner commands ---
    def tell(self, aid, text):
        self.emit("owner_msg", aid, dict(who="owner", text=text))
        self.nudge(aid)
        self.commit()

    def nudge(self, aid):
        """Something new to do: whoever is free stops, listens and decides at once."""
        a = self.s["agents"][aid]
        busy = self.mem(aid)["busy"] or aid in self.talks or a["stopped"] or a["act"].get("by") or a["act"]["kind"] in ("ride", "jail", "hospital", "faint", "caught") or self.bound(a["queue"])
        if a["act"].get("by") in ("auto", "cab", "bus", "bike") and not a["stopped"] and not self.bound(a["queue"]):
            self.pull_over(a)
        if not busy:
            if a["act"]["kind"] in ("sleep", "rough"):
                self.act(a, "look", "waking up", 1, place="home" if a["act"]["kind"] == "sleep" else "station", spot=dict(a["act"], pose="stand"))
            else:
                sitting = a["act"].get("pose") == "sit"
                self.act(a, "sit" if sitting else "think", "listening", .3, spot=a["act"] if sitting else None)

    async def settle(self):
        """Wait for every running thought. For tests, headless runs and shutdown."""
        while self.tasks:
            await asyncio.gather(*list(self.tasks), return_exceptions=True)
