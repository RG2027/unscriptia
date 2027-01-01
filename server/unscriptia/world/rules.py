"""The rules of the city, and what happens to those who break them: tickets, roads, rent, hunger, the police.

The code decides, never a model. Every fine, bill and payment is an event.
"""
import math
import re

from . import ferry, layout, life, prices, social, state, wards
from .prices import rs

RULES = [
    ("Money", "Everybody earns their own rupees. There is rent to pay every night, and nobody gets free money."),
    ("Rent", "Unpaid rent becomes debt. With more than ₹1,500 of debt you lose your room and sleep on a station bench until it is paid."),
    ("Food", "Without food you grow weak and slow. After about four hours with an empty stomach you faint and wake up in hospital, with a bill."),
    ("Health", "Fainting and nights on a bench cost health, food and nights at home bring it back. At zero a life is over. Nobody dies in their first six days in the city, which is one real day, and there is a warning before."),
    ("Schools and colleges", "A lesson costs ₹300 to ₹800. Whoever finishes the course for their trade earns ₹450 a shift instead of ₹300, and three shifts make a full day. Doctors, nurses, teachers, programmers and drivers need theirs."),
    ("Homes and land", "A flat is booked through the housing scheme of this city with ₹8,000 to ₹17,000, dearest in the south; the scheme pays the rest, and only the upkeep is left of the rent. Land is leased for less, and building on your own plot saves the city fee."),
    ("Business", "Open a stall or a shop, fill it by working there, and ordinary people buy from it every day. Bigger ones cost ₹4,000 and ₹8,000 and give work to others."),
    ("Family", "Two grown-ups who are the closest of friends may marry. A wedding costs ₹3,000. Children cost ₹100 a day and leave home when they are grown."),
    ("Events", "Festivals, cricket and fairs are free. Parties and tournaments have an entry. Go if you like, stay away if you cannot pay."),
    ("Trains", "Buy a ticket at the window before you board. Without one, the ticket checker takes a fine of ₹500. A ticket costs ₹5 to ₹30, as on the real second class."),
    ("Roads", "Cross on the zebra, and only when the signal has stopped the traffic. The fine is ₹200."),
    ("Rickshaws", "Long ways inside a suburb can be done by auto-rickshaw, in the old city south of Mahim and Sion by taxi. The meter has the real rates of the city, a quarter more after midnight, and is paid before the ride. Whoever is near a stand waits there in the line. The bus goes from one real bus stop to another, costs ₹10 and is slower, and for a shorter way the back seat of a scooter costs 1."),
    ("Stealing, cheating and violence", "The police come at once. You give back what you took, pay a fine and sit in the lock-up."),
    ("Noise", "No building work between ten at night and six in the morning."),
    ("Shops", "Shops close at eleven at night and open at six. Only the tea on the platforms goes on. The malls, Phoenix Marketcity among them, are open from eleven in the morning to ten at night."),
    ("Public goods", "Taxes and fines go to the Ward Office, which pays for schools, clinics and clean streets."),
    ("Community kitchen", "Whoever has nothing left gets one free plate of khichdi a day. It is small, and the line is long."),
]
IN_SHORT = ("City rules, the same for everyone: earn your own money; rent is due every night and unpaid rent becomes debt, then you lose your room; without food you faint and get a hospital bill; "
            "buy a ticket before a train; cross at the zebra on the signal; no building noise from 22 to 6; hunger and nights on a bench cost health, and at zero you die; stealing, cheating or violence always brings the police, a fine and the lock-up.")
RENT, COUPLE, UPKEEP, EVICT = 400, 250, 80, 1500  # a night: a room for one, half a room for each of two, and what a flat of one's own needs; and the debt with which one loses it
STARVE = 240  # town minutes without any food before somebody faints
FINES = dict(ticket=500, crossing=200, theft=1500, violence=2000, damage=1500, fraud=1500, litter=200, noise=500)
JAIL = dict(theft=180, violence=300, damage=120, fraud=180)  # town minutes
WORDS = dict(ticket="travelling without a ticket", crossing="crossing the road on a red signal", theft="stealing", violence="hurting somebody", damage="breaking things", fraud="cheating people",
             litter="throwing rubbish on the street", noise="making noise at night")
CRIMES = [("theft", r"steal\w*|stole|rob(?:s|bing)?|pickpocket\w*|snatch\w*|shoplift\w*|burgl\w+|loot(?:ing)?|mug(?:ging)?"),
          ("violence", r"punch\w*|slap\w*|beat(?:ing)? up|attack\w*|stab\w*|kill\w*|kidnap\w*|threaten\w*|blackmail\w*|hurt(?:ing)? (?:him|her|them|some\w*|\w+ badly)|hit(?:ting)? (?:him|her|them|some\w*)"),
          ("damage", r"vandali[sz]\w+|smash\w*|deface\w*|set fire|burn(?:ing)? down|break(?:ing)? into"),
          ("fraud", r"brib\w+|cheat\w*|scam\w*|swindl\w+|forg(?:e|ing) (?:a|money|tickets?|papers?)|counterfeit\w*|fake (?:tickets?|money|coins)"),
          ("ticket", r"without (?:a |any )?tickets?|ticketless|dodge the fare")]
AGAINST = re.compile(r"\b(?:stop|stops|stopping|catch|catching|prevent|report|reporting|against|warn|never|not|don't|do not|no more|police|watch for|avoid)\b[^.;]{0,40}$", re.I)


def crime(words):
    """The kind of wrong that these words describe, or None. Talking against a crime is no crime."""
    for kind, pattern in CRIMES:
        for m in re.finditer(rf"\b(?:{pattern})\b", words, re.I):
            if not AGAINST.search(words[:m.start()]):
                return kind
    return None


class Law:
    """Mixed into the engine."""

    def area(self, a):
        """The part of the city where somebody is now."""
        return layout.area_at(*self.pos(a)[:2])

    # --- who does wrong ---
    def tempted(self, a, chance):
        """Few people break a rule. Good people hardly ever do, and nobody soon after they were caught."""
        t = set(a["traits"])
        if a["ai"] or t & {"honest", "gentle", "wary", "patient"}:
            return False  # an AI breaks a rule only when it says so itself
        chance *= 2 if t & {"restless", "stubborn", "blunt"} else 1
        recent = sum(1 for r in a["record"] if self.t - r["t"] < 5 * 1440 * self.minute)
        return self.r.random() < chance / (1 + 4 * recent)

    def catch(self, a, what, then=()):
        """The police see it. A small thing costs a fine on the spot, a serious one ends in the lock-up."""
        self.act(a, "caught", f"stopped by the {'ticket checker' if what == 'ticket' else 'police'} for {WORDS[what]}", 14, [dict(do="fined", what=what, then=list(then))], place=a["act"].get("place"))

    def do_fined(self, a, q, rest):
        what, fine = q["what"], FINES[q["what"]]
        paid, jail = min(fine, a["money"]), what in JAIL
        self.emit("offence", a["id"], dict(what=what, text=WORDS[what], fine=fine, jail=jail, by="the ticket checker" if what == "ticket" else "the police"))
        if paid:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "a fine"})
        if fine > paid:
            self.owe(a, fine - paid, "a fine")
        self.emit("memory", a["id"], dict(text=f"I was caught {WORDS[what]}. It cost me {rs(fine)}{' and I had to sit in the lock-up' if jail else ''}. Never again.", weight=6 if jail else 4))
        if jail or what == "ticket" and not a["ai"] and self.r.random() < .4:
            self.file_case(a, what, "", .82 if jail else .7, paid)
        self.mood(a, *(("sad", "sat in the lock-up", 45) if jail else ("worried", "had to pay a fine", 25)))
        self.mem(a["id"])["last"] = f"You were caught {WORDS[what]} and fined {rs(fine)}."
        if jail:
            self.emit("news", a["id"], dict(text=f"The police caught {a['name']} {WORDS[what]}."))
            self.tip("police", f"The police caught somebody {WORDS[what]} in {self.area(a)['name']}", self.area(a)["id"], who=[a["id"]])
            for o in self.s["agents"].values():  # who saw it trusts them less
                if o["id"] != a["id"] and self.close(a, o, 16):
                    self.feel(o, a, -2, f"was caught {WORDS[what]}")
            area = self.area(a)["id"]
            place = layout.POLICE[area]
            spot = self.free_spot(layout.VISIT[place], a) or layout.VISIT[place][0]
            return self.walk(a, spot["x"], spot["z"], f"taken to the {layout.PLACES[place]['name']}",
                             [dict(do="act", kind="jail", label="in the lock-up", seconds=JAIL[what] * self.minute, spot=spot, place=place), dict(do="freed")], place, law=True)
        if q["then"]:
            self.s_queue(a, q["then"])
        else:
            self.decide(a)

    def s_queue(self, a, steps):
        self.act(a, "look", "putting the receipt away", 1.5, steps)

    def do_freed(self, a, q, rest):
        self.emit("memory", a["id"], dict(text="They let me out of the lock-up. The street has never smelled so good.", weight=4))
        self.shade(a, "relief", 40, "is free again")
        self.stand(a, 6, "walking free again")

    def do_crime(self, a, q, rest):
        """The deed itself. A thief holds the thing for a moment, until the constable arrives."""
        self.catch(a, q["what"])

    def commit_crime(self, a, what, words=""):
        labels = dict(theft="putting something in a pocket that is not theirs", violence="picking a fight", damage="breaking something", fraud="telling people a false story", ticket="slipping past the ticket window")
        self.act(a, "look", labels.get(what, "doing something wrong"), 5, [dict(do="crime", what=what)])

    # --- debt and rent ---
    def owe(self, a, n, why):
        self.emit("debt", a["id"], dict(amount=n, why=why))

    def pay_back(self, a, most=None):
        n = min(a["debt"], max(0, a["money"] - 100), most if most is not None else a["debt"])
        if n > 0:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": n, "why": "paying off debt"})
            self.emit("debt", a["id"], dict(amount=-n, why="paid back"))
        if a["homeless"] and a["debt"] == 0:
            self.emit("room", a["id"], dict(homeless=False))
            self.emit("memory", a["id"], dict(text="I paid my debts and got my room back. I slept with the door locked, just because I could.", weight=6))

    def rent(self, a):
        """Every night. Then a little city tax from those who have more."""
        if self.is_new(a):
            return
        self.pay_back(a)
        if not a["homeless"]:
            mate = self.partner(a)
            due = UPKEEP if a["flat"] or mate and mate["home"] == a["home"] and mate["flat"] else COUPLE if mate and mate["home"] == a["home"] else RENT - 80 * wards.kept(self.s, a, "rent")  # a couple shares one rent, and a flat of one's own only needs looking after
            paid = min(due, a["money"])
            if paid:
                self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "rent" if due > UPKEEP else "upkeep of the flat"})
            if paid < due:
                self.owe(a, due - paid, "rent")
                self.emit("memory", a["id"], dict(text=f"I could not pay the rent. I owe {rs(a['debt'])} now.", weight=4))
            if a["debt"] > EVICT and a["flat"]:
                self.lose_flat(a)
            elif a["debt"] > EVICT:
                self.emit("room", a["id"], dict(homeless=True))
                self.emit("news", a["id"], dict(text=f"{a['name']} could not pay the rent and lost the room."))
                self.emit("memory", a["id"], dict(text=f"I lost my room. I owe {rs(a['debt'])}. Tonight I sleep on a station bench.", weight=8))
        self.instalment(a)
        tax = max(0, a["money"] - 4500 - self.saving(a)) // 4
        if tax:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": tax, "why": "city tax"})

    # --- hunger ---
    def starving(self, a):
        """Town minutes with nothing in the stomach."""
        since = a.get("empty_since")
        if since is None:
            left = a["needs"]["food"] / state.DRAIN["food"] / (.35 if a["act"]["kind"] == "sleep" else 1)
            since = a["needs_t"] + left
        return max(0.0, self.t - since) / self.minute

    def faint(self, a):
        """True if somebody just fell over. Asked before every new step."""
        if a["act"]["kind"] in ("ride", "faint", "jail", "caught", "hospital") or a["act"].get("by") or self.starving(a) < STARVE or ferry.over(*self.pos(a)[:2]):
            return False
        area = self.area(a)["id"]
        self.emit("news", a["id"], dict(text=f"{a['name']} fainted from hunger and was taken to hospital."))
        self.act(a, "faint", "fainted from hunger", 18, [dict(do="ambulance", to=layout.CLINIC[area])])
        return True

    def do_ambulance(self, a, q, rest):
        spot = self.free_spot(layout.VISIT[q["to"]], a) or layout.VISIT[q["to"]][0]
        stay = dict(do="act", kind="hospital", label="in hospital, on a drip", seconds=300 * self.minute * .6, spot=spot, place=q["to"])
        self.walk(a, spot["x"], spot["z"], "in an ambulance", [stay, dict(do="discharge")], q["to"], by="ambulance")
        self.call_a_friend(a, q["to"])

    def call_a_friend(self, a, place):
        """A friend who is near and free comes to the hospital. Whoever has an AI or a task decides alone."""
        p, name = layout.PLACES[place], a["name"].split()[0]
        near = [(self.travel_time(o, p["x"], p["z"]), o["id"]) for b in social.bonds_of(self.s, a["id"]) if b["kind"] != "rivals" and (o := self.s["agents"][b["id"]]) and not o["ai"] and self.approachable(o)
                and not state.step_of(o)[0] and self.area(o)["id"] == p["area"] and self.needs(o)["food"] > 30]
        if near and (o := self.s["agents"][min(near)[1]]) and min(near)[0] < 240:
            self.go(o, place, f"hurrying to {name} in hospital", lambda spot: [dict(do="act", kind="look", label=f"sitting at {name}'s bedside", seconds=70 * self.minute, spot=spot, place=place), dict(do="bedside", who=a["id"])])

    def do_bedside(self, a, q, rest):
        o = self.s["agents"].get(q["who"])
        if o:
            name, other = a["name"].split()[0], o["name"].split()[0]
            self.feel(o, a, 1, "sat at my bedside in hospital")
            self.feel(a, o, .5, "I was there when they were ill")
            self.emit("boost", o["id"], dict(need="company", value=25))
            self.emit("memory", o["id"], dict(text=f"{a['name']} came to the hospital and sat with me.", weight=6))
            self.emit("memory", a["id"], dict(text=f"I sat with {o['name']} in hospital.", weight=5))
            self.emit("news", a["id"], dict(text=f"{name} sat at {other}'s bedside in hospital."))
        self.decide(a)

    def do_discharge(self, a, q, rest):
        self.emit("ate", a["id"], dict(item="hospital food", value=52))
        if by := self.doctor_at(a["act"].get("place") or layout.CLINIC[self.area(a)["id"]], a):
            self.emit("memory", a["id"], dict(text=f"{by['name']} looked after me in hospital.", weight=5))
            self.thanked(by, a, "weakness")
        bill = 1200
        paid = min(bill, a["money"])
        if paid:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "the hospital bill"})
        if paid < bill:
            self.owe(a, bill - paid, "the hospital bill")
        if self.hurt(a, life.FAINT, "Fainted from hunger."):
            return
        self.emit("memory", a["id"], dict(text=f"I fainted from hunger and woke up in hospital. The bill was {rs(bill)}. I must earn and eat in time.", weight=7))
        self.mem(a["id"])["last"] = "You fainted from hunger and were in hospital. The bill was ₹1,200."
        self.mood(a, "worried", "was in hospital", 40)
        self.stand(a, 8, "leaving the hospital")

    def plate_due(self, a):
        return a["kitchen_t"] is None or self.t - a["kitchen_t"] >= (600 if wards.kept(self.s, a, "food") else 1200) * self.minute

    def kitchen(self, a):
        """The free plate for those who have nothing. Once a day. True if they go."""
        if not self.plate_due(a):
            return False
        area = self.area(a)["id"]
        place = next((k for k in (f"{area}_temple", f"{area}_street", f"{area}_station") if k in layout.PLACES), "hall")
        spot = self.free_spot([s for s in layout.VISIT[place] if s["pose"] == "stand"] or layout.VISIT[place], a)
        if not spot:
            return False
        self.walk(a, spot["x"], spot["z"], "going to the community kitchen", [dict(do="act", kind="wait", label="standing in line for free khichdi", seconds=20 * self.minute, spot=spot, place=place), dict(do="khichdi")], place)
        return True

    def do_khichdi(self, a, q, rest):
        self.emit("ate", a["id"], dict(item="khichdi", value=24, free=True))
        self.act(a, "look", "eating a free plate of khichdi", 30, anim="eat")

    # --- streets ---
    def open_now(self, key):
        return layout.is_open(key, self.hour) and not self.closed_by(key)

    def quiet_hours(self):
        return self.hour >= 22 or self.hour < 6

    # --- the train ---
    def to_train(self, a, here, there, then):
        """First the ticket window, then the platform."""
        t = a["ticket"]
        if t and t["to"] == there["id"] and (t["from"] == here["id"] or here["id"] in layout.RAIL.hubs):  # one ticket for the whole way, changes included
            return self.to_platform(a, here, there, then)
        name = there["platform"]["name"]
        fare = layout.RAIL.fare(here["id"], there["id"])
        if a["money"] < fare:
            if self.tempted(a, .12):
                self.emit("memory", a["id"], dict(text=f"I had no money for the train to {name}, so I got on without a ticket.", weight=2))
                return self.to_platform(a, here, there, then, dodge=True)
            if then.get("home"):  # nobody is stranded for good: the station master lets them ride and writes it down
                self.owe(a, fare, "a ticket on credit")
                self.emit("ticket", a["id"], {"to": there["id"], "from": here["id"], "name": name, "fare": 0})
                return self.to_platform(a, here, there, then)
            return self.fail(a, f"The ticket to {name} costs {rs(fare)}, and you only have {a['money']}.")
        spot = self.free_spot(here["tickets"], a) or self.r.choice(here["tickets"])
        self.walk(a, spot["x"], spot["z"], f"going to buy a ticket to {name}", [dict(do="ticket", to=there["id"], spot=spot, then=then)])

    def do_ticket(self, a, q, rest):
        here, there = self.area(a), layout.AREA[q["to"]]
        name, fare = there["platform"]["name"], layout.RAIL.fare(here["id"], there["id"])
        if a["money"] < fare:
            return self.fail(a, f"The ticket to {name} costs {rs(fare)}, and you only have {a['money']}.")
        till = f"{here['id']}_station"
        self.emit("money", a["id"], {"from": a["id"], "to": till, "amount": fare, "why": f"a train ticket to {name}"})
        self.emit("ticket", a["id"], {"to": there["id"], "from": here["id"], "name": name, "fare": fare})
        self.act(a, "look", f"buying a ticket to {name}", 7, [dict(do="platform", to=there["id"], then=q["then"])], q["spot"], anim="serve", place="ticket window")

    def do_platform(self, a, q, rest):
        self.to_platform(a, self.area(a), layout.AREA[q["to"]], q["then"], q.get("dodge", False))

    def to_platform(self, a, here, there, then, dodge=False):
        if here is there:  # the plan changed on the way
            return self.do_walk(a, then, [])
        x, z, _ = self.pos(a)
        when = lambda l: self.t + math.dist((x, z), [(s := layout.doors(here, l)[0])["x"], s["z"]]) * 1.5 / a["gait"]["speed"]
        train = layout.RAIL.catch(here["id"], there["id"], when)
        if "walk" in train:  # the train leaves from the station of the other line, a short way from here
            other = layout.AREA[train["walk"]]
            spot = self.r.choice(next(iter(other["doors"].values())))
            return self.walk(a, spot["x"], spot["z"], f"changing at {here['platform']['name']} for the train to {there['platform']['name']}", [dict(do="platform", to=there["id"], then=then, dodge=dodge)])
        if "metro" in train:
            way, area = train["metro"][0], here["id"]
            spot = self.r.choice(layout.METRO.stops[layout.METRO.links[area]][str(way)]["marks"])
            up = layout.METRO.way_up(area, way, spot, (x, z))
            return self.walk(a, *up[0][:2], f"walking to the metro at {here['platform']['name']}", [dict(do="metro", to=there["id"], via=train["to"], way=way, up=up, spot=spot, then=then, dodge=dodge)])
        line = layout.RAIL.by_id[train["line"]]
        spots, track = layout.doors(here, line), layout.track_of(here, line)
        spot = self.free_spot(spots, a) or self.r.choice(spots)
        self.walk(a, spot["x"], spot["z"], f"going to catch the train to {there['platform']['name']}", [dict(do="board", to=there["id"], track=track, spot=spot, then=then, dodge=dodge)])

    def do_board(self, a, q, rest):
        self.at_stand(a)
        here, there = self.area(a), layout.AREA[q["to"]]
        train = here is not there and layout.RAIL.catch(here["id"], there["id"], self.t)
        if not train or "walk" in train or "metro" in train or layout.track_of(here, layout.RAIL.by_id[train["line"]]) != q.get("track"):  # another platform now
            return self.to_platform(a, here, there, q["then"], q.get("dodge", False))
        if self.packed(a, q):
            return
        line = layout.RAIL.by_id[train["line"]].name
        late = self.late_now(layout.RAIL.by_id[train["line"]])
        if late > 4:
            self.mem(a["id"])["why_late"] = f"The trains ran {late} minutes late in the rain"
        when = f", which comes at {self.clock_at(train['opens'])}" if train["opens"] - self.t > layout.railway.LONG_WAIT else f", {late} minutes late in the rain" if late > 4 else ""
        self.act(a, "wait", f"waiting for the {line} to {there['platform']['name']}{when}", max(.5, train["opens"] + 2 + self.r.random() * 5 - self.t), [dict(q, do="ride", line=train["line"], k=train["k"], **(dict(via=train["to"]) if train["to"] != there["id"] else {}))], q["spot"], place="platform")

    def do_ride(self, a, q, rest):
        here, there = self.area(a), layout.AREA[q["to"]]
        end = layout.AREA[q.get("via") or q["to"]]  # where this train is left: the goal, or a station to change
        l = layout.RAIL.by_id.get(q.get("line"))
        start = l and l.start(q["k"])
        if not l or here["id"] not in l.at or end["id"] not in l.at or not start + l.at[here["id"]]["arr"] - .1 <= self.t <= start + l.at[here["id"]]["dep"] - 1:
            return self.do_board(a, q, rest)  # a talk took too long, and the train left
        off = layout.in_train(here, q["spot"])
        door = min(layout.doors(end, l), key=lambda s: abs(layout.in_train(end, s) - off))
        to = end["platform"]["name"] + (f", on the way to {there['platform']['name']}" if end is not there else "")
        self.emit("act", a["id"], dict(kind="ride", x=door["x"], z=door["z"], face=q["spot"]["face"], pose="stand", anim=None,
                                       until=round(start + l.at[end["id"]]["arr"] + 1.5 + self.r.random() * 3, 2), label=f"on the {l.name} to {to}", place="train",
                                       ride=dict(line=l.id, k=q["k"], off=round(off, 1)), queue=[dict(do="arrive", to=end["id"], **(dict(on=there["id"]) if end is not there else {}), dodge=q.get("dodge", False), then=q["then"])], **{"with": None}))

    # --- metro line 1, from Andheri to Ghatkopar ---
    def do_metro(self, a, q, rest):
        """At the foot of the stairs: up to the platform."""
        self.steps(a, q["up"], "up", f"on the stairs up to the metro to {layout.AREA[q['via']]['platform']['name']}", [dict(q, do="metro_wait")])

    def steps(self, a, path, way, label, queue):
        """A way with a height at every point: the browser moves the person along it."""
        x, z, y = path[-1]
        face = math.atan2(x - path[-2][0], z - path[-2][1])
        self.emit("act", a["id"], dict(kind="look", x=round(x, 2), z=round(z, 2), face=round(face, 3), pose="stand", anim=None, until=round(self.t + layout.METRO.climb(path), 2), label=label, place="metro", ride=dict(steps=path), up=y if way == "up" else None, queue=queue))

    def do_metro_wait(self, a, q, rest):
        s, via = layout.METRO.stops[layout.METRO.links[self.area(a)["id"]]], layout.AREA[q["via"]]["platform"]["name"]
        train = layout.METRO.board(self.area(a)["id"], q["via"], self.t)
        when = f", which comes at {self.clock_at(train['opens'])}" if train["opens"] - self.t > layout.railway.LONG_WAIT else ""
        self.emit("act", a["id"], dict(kind="wait", x=q["spot"][0], z=q["spot"][1], face=s[str(q["way"])]["face"], pose="stand", anim=None, until=round(max(self.t + .5, train["opens"] + 2.5 + self.r.random() * 4), 2), up=s["top"],
                                       label=f"waiting for the metro to {via}{when}", place="metro", queue=[dict(q, do="metro_ride", train=train)]))

    def do_metro_ride(self, a, q, rest):
        train, here = q["train"], self.area(a)["id"]
        if self.t > train["leaves"] - 5:  # a talk took too long, and the train left
            return self.do_metro_wait(a, q, rest)
        end = layout.METRO.stops[layout.METRO.links[q["via"]]]
        side = end[str(q["way"])]
        mark = next(m for m in side["marks"] if m[2:] == q["spot"][2:])  # the same door
        self.emit("act", a["id"], dict(kind="ride", x=mark[0], z=mark[1], face=side["face"], pose="stand", anim=None, until=round(train["arrives"] + 5 + self.r.random() * 3, 2), up=end["top"], label=f"on the metro to {layout.AREA[q['via']]['platform']['name']}",
                                       place="metro", ride=dict(metro=[*train["metro"], *mark[2:]], a=q["spot"][:2]), queue=[dict(do="metro_down", to=q["to"], via=q["via"], way=q["way"], spot=mark, then=q["then"], dodge=q.get("dodge", False))]))

    def do_metro_down(self, a, q, rest):
        near = layout.AREA[q["via"]]["platform"] if q["to"] != q["via"] else q["then"]
        path = layout.METRO.way_up(q["via"], q["way"], q["spot"], (near["x"], near["z"]))[::-1]
        self.steps(a, path, "down", "on the stairs down from the metro", [dict(do="arrive", to=q["via"], **(dict(on=q["to"]) if q["to"] != q["via"] else {}), dodge=q.get("dodge", False), then=q["then"])])

    def snack(self, a):
        """Trains take real hours, stomachs do not: on a long ride the vendors in the train sell something to eat."""
        if state.needs_at(a, self.t)["food"] < 45 and a["money"] >= 40 and self.t - a["act"]["t0"] > 240:
            till = f"{self.area(a)['id']}_station"
            self.emit("money", a["id"], {"from": a["id"], "to": till, "amount": 20, "why": "a vada pav on the train"})
            self.emit("ate", a["id"], dict(item="vada pav", value=45))

    def do_arrive(self, a, q, rest):
        self.snack(a)
        if q.get("on"):  # change here: the same ticket goes on
            return self.to_platform(a, layout.AREA[q["to"]], layout.AREA[q["on"]], q["then"], q.get("dodge", False))
        if a["ticket"]:
            self.emit("ticket", a["id"], dict(used=True))
        then = dict(q["then"], do="walk")
        if q.get("dodge"):
            return self.catch(a, "ticket", [then])
        self.do_walk(a, then, [])

    # --- long ways inside a suburb ---
    def pillion(self, a, path_length):
        """The fare for the back seat of a scooter: a shorter way than one takes the bus for, when a rickshaw is too dear."""
        return prices.pillion(path_length) if 420 <= path_length < 1000 and 40 <= a["money"] < 1500 and not self.trouble(self.area(a)["id"], "flood") else 0

    def bus(self, a, path_length):
        """The fare, for those who count their money, on a way of a kilometre or more, while the buses run."""
        if path_length < 1000 or not 40 <= a["money"] < 2500 or not 5 <= self.hour < 23 or self.trouble(self.area(a)["id"], "flood"):
            return 0
        return prices.BUS
