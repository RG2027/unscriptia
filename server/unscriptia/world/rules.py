"""The rules of the city, and what happens to those who break them: tickets, roads, rent, hunger, the police.

The code decides, never a model. Every fine, bill and coin is an event.
"""
import math
import re

from . import layout, state

RULES = [
    ("Money", "Everybody earns their own coins. There is rent to pay every night, and nobody gets free money."),
    ("Rent", "Unpaid rent becomes debt. With more than 18 coins of debt you lose your room and sleep on a station bench until it is paid."),
    ("Food", "Without food you grow weak and slow. After about four hours with an empty stomach you faint and wake up in hospital, with a bill."),
    ("Trains", "Buy a ticket at the window before you board. Without one, the ticket checker takes a fine of 10 coins."),
    ("Roads", "Cross on the zebra, and only when the signal has stopped the traffic. The fine is 3 coins."),
    ("Rickshaws", "Long ways inside a suburb can be done by auto-rickshaw. The meter is paid before the ride."),
    ("Stealing, cheating and violence", "The police come at once. You give back what you took, pay a fine and sit in the lock-up."),
    ("Noise", "No building work between ten at night and six in the morning."),
    ("Shops", "Shops close at eleven at night and open at six. Only the tea on the platforms goes on."),
    ("Public goods", "Taxes and fines go to the Ward Office, which pays for schools, clinics and clean streets."),
    ("Community kitchen", "Whoever has nothing left gets one free plate of khichdi a day. It is small, and the line is long."),
]
IN_SHORT = ("City rules, the same for everyone: earn your own money; rent is due every night and unpaid rent becomes debt, then you lose your room; without food you faint and get a hospital bill; "
            "buy a ticket before a train; cross at the zebra on the signal; no building noise from 22 to 6; stealing, cheating or violence always brings the police, a fine and the lock-up.")
RENT, EVICT = 5, 18
STARVE = 240  # town minutes without any food before somebody faints
FINES = dict(ticket=10, crossing=3, theft=15, violence=20, damage=15, fraud=15, litter=2, noise=5)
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
        self.emit("memory", a["id"], dict(text=f"I was caught {WORDS[what]}. It cost me {fine} coins{' and I had to sit in the lock-up' if jail else ''}. Never again.", weight=6 if jail else 4))
        self.mood(a, "sad" if jail else "worried")
        self.mem(a["id"])["last"] = f"You were caught {WORDS[what]} and fined {fine} coins."
        if jail:
            self.emit("news", a["id"], dict(text=f"The police caught {a['name']} {WORDS[what]}."))
            for o in self.s["agents"].values():  # who saw it trusts them less
                if o["id"] != a["id"] and self.close(a, o, 16):
                    self.feel(o, a, -2, f"was caught {WORDS[what]}")
            area = layout.area_at(self.pos(a)[0])["id"]
            place = layout.POLICE[area]
            spot = self.free_spot(layout.VISIT[place], a) or layout.VISIT[place][0]
            return self.walk(a, spot["x"], spot["z"], f"taken to the {layout.PLACES[place]['name'] if area in layout.STREETS else 'police desk'}",
                             [dict(do="act", kind="jail", label="in the lock-up", seconds=JAIL[what] * self.minute, spot=spot, place=place), dict(do="freed")], place, law=True)
        if q["then"]:
            self.s_queue(a, q["then"])
        else:
            self.decide(a)

    def s_queue(self, a, steps):
        self.act(a, "look", "putting the receipt away", 1.5, steps)

    def do_freed(self, a, q, rest):
        self.emit("memory", a["id"], dict(text="They let me out of the lock-up. The street has never smelled so good.", weight=4))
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
        n = min(a["debt"], max(0, a["money"] - 3), most if most is not None else a["debt"])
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
            paid = min(RENT, a["money"])
            if paid:
                self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "rent"})
            if paid < RENT:
                self.owe(a, RENT - paid, "rent")
                self.emit("memory", a["id"], dict(text=f"I could not pay the rent. I owe {a['debt']} coins now.", weight=4))
            if a["debt"] > EVICT:
                self.emit("room", a["id"], dict(homeless=True))
                self.emit("news", a["id"], dict(text=f"{a['name']} could not pay the rent and lost the room."))
                self.emit("memory", a["id"], dict(text=f"I lost my room. I owe {a['debt']} coins. Tonight I sleep on a station bench.", weight=8))
        tax = max(0, a["money"] - 45) // 4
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
        if a["act"]["kind"] in ("ride", "faint", "jail", "caught", "hospital") or a["act"].get("by") or self.starving(a) < STARVE:
            return False
        area = layout.area_at(self.pos(a)[0])["id"]
        self.emit("news", a["id"], dict(text=f"{a['name']} fainted from hunger and was taken to hospital."))
        self.act(a, "faint", "fainted from hunger", 18, [dict(do="ambulance", to=layout.CLINIC[area])])
        return True

    def do_ambulance(self, a, q, rest):
        spot = self.free_spot(layout.VISIT[q["to"]], a) or layout.VISIT[q["to"]][0]
        stay = dict(do="act", kind="hospital", label="in hospital, on a drip", seconds=300 * self.minute * .6, spot=spot, place=q["to"])
        self.walk(a, spot["x"], spot["z"], "in an ambulance", [stay, dict(do="discharge")], q["to"], by="ambulance")

    def do_discharge(self, a, q, rest):
        self.emit("ate", a["id"], dict(item="hospital food", value=52))
        bill = 12
        paid = min(bill, a["money"])
        if paid:
            self.emit("money", a["id"], {"from": a["id"], "to": "hall", "amount": paid, "why": "the hospital bill"})
        if paid < bill:
            self.owe(a, bill - paid, "the hospital bill")
        self.emit("memory", a["id"], dict(text=f"I fainted from hunger and woke up in hospital. The bill was {bill} coins. I must earn and eat in time.", weight=7))
        self.mem(a["id"])["last"] = "You fainted from hunger and were in hospital. The bill was 12 coins."
        self.mood(a, "worried")
        self.stand(a, 8, "leaving the hospital")

    def kitchen(self, a):
        """The free plate for those who have nothing. Once a day. True if they go."""
        if self.t - (a["kitchen_t"] if a["kitchen_t"] is not None else -1e9) < 1200 * self.minute:
            return False
        area = layout.area_at(self.pos(a)[0])["id"]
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
        """Shops sleep from eleven to six. The tea on the platforms does not."""
        return 6 <= self.hour < 23 or layout.PLACES.get(key, {}).get("style") == "station"

    def quiet_hours(self):
        return self.hour >= 22 or self.hour < 6

    # --- the train ---
    def to_train(self, a, here, there, then):
        """First the ticket window, then the platform."""
        t = a["ticket"]
        if t and t["from"] == here["id"] and t["to"] == there["id"]:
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
            return self.fail(a, f"The ticket to {name} costs {fare} coins, and you only have {a['money']}.")
        spot = self.free_spot(here["tickets"], a) or self.r.choice(here["tickets"])
        self.walk(a, spot["x"], spot["z"], f"going to buy a ticket to {name}", [dict(do="ticket", to=there["id"], spot=spot, then=then)])

    def do_ticket(self, a, q, rest):
        here, there = layout.area_at(self.pos(a)[0]), layout.AREA[q["to"]]
        name, fare = there["platform"]["name"], layout.RAIL.fare(here["id"], there["id"])
        if a["money"] < fare:
            return self.fail(a, f"The ticket to {name} costs {fare} coins, and you only have {a['money']}.")
        till = f"{here['id']}_station" if here["id"] != "fort" else "station"
        self.emit("money", a["id"], {"from": a["id"], "to": till if till in self.s["shops"] else "station", "amount": fare, "why": f"a train ticket to {name}"})
        self.emit("ticket", a["id"], {"to": there["id"], "from": here["id"], "name": name, "fare": fare})
        self.act(a, "look", f"buying a ticket to {name}", 7, [dict(do="platform", to=there["id"], then=q["then"])], q["spot"], anim="serve", place="ticket window")

    def do_platform(self, a, q, rest):
        self.to_platform(a, layout.area_at(self.pos(a)[0]), layout.AREA[q["to"]], q["then"], q.get("dodge", False))

    def to_platform(self, a, here, there, then, dodge=False):
        if here is there:  # the plan changed on the way
            return self.do_walk(a, then, [])
        x, z, _ = self.pos(a)
        walk = lambda s: math.dist((x, z), (s["x"], s["z"])) * 1.5 / a["gait"]["speed"]
        some = {k: v[0] for k in range(4) if (v := layout.doors(here, k))}
        train = min((layout.RAIL.catch(here["id"], there["id"], self.t + walk(s)) for s in some.values()), key=lambda c: c["arrives"])
        spots = layout.doors(here, train["track"])
        spot = self.free_spot(spots, a) or self.r.choice(spots)
        self.walk(a, spot["x"], spot["z"], f"going to catch the train to {there['platform']['name']}", [dict(do="board", to=there["id"], track=train["track"], spot=spot, then=then, dodge=dodge)])

    def do_board(self, a, q, rest):
        here, there = layout.area_at(self.pos(a)[0]), layout.AREA[q["to"]]
        train = layout.RAIL.catch(here["id"], there["id"], self.t)
        if train["track"] != q.get("track") and here["real"]:  # another platform now
            return self.to_platform(a, here, there, q["then"], q.get("dodge", False))
        line = layout.RAIL.by_id[train["line"]].name
        self.act(a, "wait", f"waiting for the {line} to {there['platform']['name']}", max(.5, train["opens"] + 2 + self.r.random() * 5 - self.t), [dict(q, do="ride", line=train["line"], k=train["k"])], q["spot"], place="platform")

    def do_ride(self, a, q, rest):
        here, there = layout.area_at(self.pos(a)[0]), layout.AREA[q["to"]]
        l = layout.RAIL.by_id.get(q.get("line"))
        start = l and l.off + q["k"] * layout.railway.PERIOD
        if not l or not start + l.at[here["id"]]["arr"] - .1 <= self.t <= start + l.at[here["id"]]["dep"] - 1:
            return self.do_board(a, q, rest)  # a talk took too long, and the train left
        off = q["spot"]["x"] - here["platform"]["x"]
        door = min(layout.doors(there, l.track), key=lambda s: abs(s["x"] - there["platform"]["x"] - off))
        self.emit("act", a["id"], dict(kind="ride", x=door["x"], z=door["z"], face=q["spot"]["face"], pose="stand", anim=None,
                                       until=round(start + l.at[there["id"]]["arr"] + 1.5 + self.r.random() * 3, 2), label=f"on the {l.name} to {there['platform']['name']}", place="train",
                                       ride=dict(line=l.id, k=q["k"], off=round(off, 1)), queue=[dict(do="arrive", to=there["id"], dodge=q.get("dodge", False), then=q["then"])], **{"with": None}))

    def do_arrive(self, a, q, rest):
        if a["ticket"]:
            self.emit("ticket", a["id"], dict(used=True))
        then = dict(q["then"], do="walk")
        if q.get("dodge"):
            return self.catch(a, "ticket", [then])
        self.do_walk(a, then, [])

    # --- long ways inside a suburb ---
    def rickshaw(self, a, area, path_length):
        """The fare, if this way is long enough and the coins are there. The older part is small: people walk."""
        if not area["real"] or path_length < 420:
            return 0
        fare = min(6, 1 + round(path_length / 500))
        return fare if a["money"] >= fare + 16 else 0
