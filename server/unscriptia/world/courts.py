"""Courts: a case is filed, gets a lawyer and a date, is put off now and then, and a judge decides it.

Which court hears what follows the real city: magistrates for theft and cheating, the Sessions Court for violence, the railway courts for travelling without a ticket, Small Causes for rooms and rent, the Family
Court, the Labour Court, the City Civil Court for money, and the High Court for whoever does not accept a judgment. The houses stand where the real ones stand (tools/city/civic.py). The people in them are
made up: no judge or lawyer here is a real person. No AI is asked, and nothing that somebody made or owns is taken away by a court.
"""
import zlib

from . import layout, life, social
from .feelings import HOUR, level
from .prices import rs

COURTS = {k: q for k, q in layout.CIVIC.items() if q["hears"]}
SERVES = {(h, a): k for k, q in COURTS.items() for h in q["hears"] for a in q["serves"]}
DAY = 24 * HOUR
HEARS = dict(theft="magistrate", damage="magistrate", fraud="magistrate", name="magistrate", violence="sessions", ticket="ticket", wages="work", room="rent", family="family", bank="civil", deal="civil", appeal="appeal")
WHAT = dict(theft="stealing", damage="breaking things", fraud="cheating people", violence="hurting somebody", ticket="travelling without a ticket", wages="unpaid wages", room="a lost room", family="a divorce", bank="what the bank took back",
            name="bad words in public", deal="a deal")
# What happens to everybody in a big city now and then: kind, against whom, about what, how good the proof is, and the rupees.
TROUBLE = [("room", "the landlord", "a roof that has leaked since June", .6, 800), ("room", "the landlord", "a deposit that never came back", .62, 1200), ("deal", "the contractor", "a kitchen that was paid for and never finished", .6, 1200),
           ("deal", "the power company", "a bill for three flats instead of one", .66, 900), ("deal", "the removal men", "a cupboard that arrived in four pieces", .55, 700), ("deal", "a phone shop", "a phone that stopped working on the second day", .6, 900),
           ("deal", "the builder", "a lift that was promised and is a staircase", .5, 1000), ("room", "the landlord", "a rent that went up in the middle of the year", .58, 600)]
POLICE = ("theft", "damage", "fraud", "violence", "ticket")  # here the city itself goes to court
WEIGHTY = dict.fromkeys(HEARS, True) | dict(ticket=False)  # nobody writes about a missing ticket
FEE, SITTING, LATE = 600, 25, 2  # a lawyer's fee; how many town minutes a case takes once it is called; how often a case is put off because somebody did not come
KEPT = 40  # decided cases that the city remembers
WINS, YEARS = 5, 14  # what makes a judge of a lawyer: cases won, and days at the bar
# Invented on purpose, so that nothing here is said about a real judge or lawyer.
JUDGES = ("Judge Meghdoot", "Judge Suryavel", "Judge Nilkanthi", "Judge Samudrika", "Judge Chandraketu", "Judge Vanamala", "Judge Himadrishi", "Judge Kadambini", "Judge Varshadhar",
          "Judge Kesarbai Doot", "Judge Neelambari", "Judge Agastyavel", "Judge Sindhuja Rang", "Judge Tarakshya")
BAR = ("Advocate Tarangini", "Advocate Meghvarna", "Advocate Shankhdhar", "Advocate Rituraja", "Advocate Kumudini", "Advocate Vajrakant")


def docket(s, open_=True):
    return [c for c in s["cases"].values() if (c["over"] is None) == open_]


def sides(c):
    """Everybody of the city who has to be there: the two sides, a lawyer and a judge who live here."""
    return [i for i in (c["a"], c["b"], c["law"][0], c["judge"][0]) if i]


def title(c):
    return f"{c['one']} against {c['other']}"


class Courts:
    """Mixed into the engine."""

    def case_of(self, a):
        """The next hearing that somebody has to go to."""
        return min((c for c in docket(self.s) if a["id"] in sides(c)), key=lambda c: c["at"], default=None)

    def court_day(self, days=1):
        """A morning or an afternoon on a weekday, so many days from now."""
        at = self.ahead(self.r.choice((10.6, 11.2, 12, 14.2, 15, 15.8)), days)
        while self.day(at) % 7 in (0, 6):
            at += DAY
        return round(at, 1)

    # --- people of the law ---
    def counsel(self, a, court):
        """A lawyer who lives here, if one is free and no party to it; else one from the bar room of the court. Who cannot pay gets legal aid."""
        busy = [c["law"][0] for c in docket(self.s)]
        free = [o for o in self.s["agents"].values() if o["job"] == "lawyer" and o is not a and not o.get("hidden") and not o["ai"] and busy.count(o["id"]) < 3]
        if free:
            o = max(free, key=lambda o: (self.area(o) is self.area(a), social.score(a, o), o["id"]))
            return [o["id"], o["name"]]
        return [None, BAR[(zlib.crc32(court.encode()) + self.day()) % len(BAR)]]

    def bench(self, court, *not_):
        o = next((o for o in self.s["agents"].values() if o["job"] == "judge" and o["id"] not in not_ and sum(c["judge"][0] == o["id"] for c in docket(self.s)) < 3), None)
        return [o["id"], f"Judge {o['name']}"] if o and court != "court_highcourt" else [None, JUDGES[list(COURTS).index(court) % len(JUDGES)]]

    # --- filing ---
    def file_case(self, a, kind, other, proof, claim, shop=None, against=None, about=""):
        """A case begins. `a` brings it, or stands before the court when the police do. False if there is one already."""
        if any(a["id"] in (c["a"], c["b"]) for c in docket(self.s)):
            return False
        court = SERVES.get((HEARS[kind], layout.HOMES[a["home"]]["area"]))
        if not court:
            return False
        law, state = self.counsel(a, court), kind in POLICE
        fee = FEE if a["money"] >= 1500 else 0
        if fee:
            self.emit("money", a["id"], {"from": a["id"], "to": law[0] or "hall", "amount": fee, "why": "a lawyer"})
        c = dict(id=self.new_id("c"), kind=kind, about=about or WHAT[kind], a=None if state else a["id"], b=a["id"] if state else against, one="The city" if state else a["name"], other=a["name"] if state else other, court=court,
                 at=self.court_day(2 if kind in POLICE else 1), law=law, judge=self.bench(court, a["id"], against, law[0]), proof=round(proof, 2), claim=claim, shop=shop, put_off=0, filed=round(self.t, 1), over=None, higher=False, aid=not fee)
        self.emit("case", None, dict(case=c))
        where = layout.PLACES[court]["name"]
        self.emit("memory", a["id"], dict(text=(f"I have to answer for {c['about']} at the {where}." if state else f"I filed a case about {c['about']} at the {where}.") + f" {law[1]} speaks for me{'' if fee else ', and the city pays: legal aid'}.", weight=6))
        self.emit("news", a["id"], dict(text=f"{title(c)}, about {c['about']}: the {where} hears it at {self.time_of(c['at'])}."))
        if law[0]:
            self.emit("memory", law[0], dict(text=f"I took the case {title(c)}, about {c['about']}.", weight=4))
        self.touch(a, "worry", 20, "has to go to court")
        if a["owner"]:
            self.emit("owner_msg", a["id"], dict(who="agent", ai=False, text=f"There is a case at the {where}: {title(c)}, about {c['about']}. I go there {self.time_of(c['at'])}."))
        return True

    def wants_justice(self, a):
        """Is there something that somebody will not simply bear? True if they set out to file a case now."""
        m = self.mem(a["id"])
        if self.t < m.get("sue", 0) or a["ill"] or not 9.6 <= self.hour < 16 or self.day() % 7 in (0, 6):
            return False
        m["sue"] = self.t + 6 * HOUR
        if any(a["id"] in (c["a"], c["b"]) and (c["over"] is None or self.t - c["over"]["t"] < 8 * DAY) for c in self.s["cases"].values()):
            return False
        spine = .5 + .25 * len({"stubborn", "honest", "blunt", "proud"} & set(a["traits"])) - .15 * len({"patient", "gentle", "wary", "dreamy"} & set(a["traits"]))
        rival = next((self.s["agents"][i] for i, q in a["opinions"].items() if q["score"] <= -4 and q["met"] >= 3 and i in self.s["agents"] and not self.s["agents"][i]["ai"] and not self.s["agents"][i]["owner"]), None)
        if m.get("trouble"):
            kind, other, about, proof, claim = m.pop("trouble")
            why, spine = dict(kind=kind, other=other, about=about, proof=proof, claim=claim), 1
        elif a["unpaid"] >= 2:
            why = dict(kind="wages", other="the boss", proof=.72, claim=min(4, a["unpaid"]) * life.WAGE, shop=layout.JOBS[a["job"]][3])
        elif a["homeless"]:
            why = dict(kind="room", other="the landlord", proof=.55, claim=0)
        elif rival and level(a["heart"], "anger", self.t) + 14 * -a["opinions"][rival["id"]]["score"] > 60:
            why = dict(kind="name", other=rival["name"], proof=.45, claim=800, against=rival["id"])
        else:
            return False
        if self.r.random() > spine:
            return False
        court = SERVES[HEARS[why["kind"]], layout.HOMES[a["home"]]["area"]]
        p = layout.PLACES[court]
        step = dict(do="file", why=why)
        if self.travel_time(a, p["x"], p["z"]) > 700 or a["money"] < 50 and self.area(a)["id"] != p["area"]:
            self.act(a, "sit" if a["act"].get("pose") == "sit" and "x" in a["act"] else "look", "filing a case on the phone, form by form", 25 * self.minute, [step], spot=a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None)
            return True
        self.go(a, court, f"going to the {p['name']} to file a case", lambda spot: [dict(do="act", kind="wait", label=f"at the filing counter of the {p['name']}", seconds=25 * self.minute, spot=spot, place=court), step])
        return True

    def do_file(self, a, q, rest):
        self.file_case(a, **q["why"])
        self.stand(a, 6, "folding the receipt of the court")

    # --- the day of the hearing ---
    def by_hearing(self, a):
        """In time for the hearing. It goes before work, moods and an AI's own plans, and costs no thought. True if they go or wait there."""
        c = self.case_of(a)
        if not c or self.t > c["at"] + 10 * self.minute or a["ill"] and self.r.random() < .5:
            return False
        p = layout.PLACES[c["court"]]
        way = self.way_to(a, dict(place=c["court"])) * 1.4 + 120  # a train may be late or full, and nobody cuts it fine on such a day
        if self.t < c["at"] - way - 25 * self.minute or c["at"] - self.t > 9 * HOUR:
            return False
        m = self.mem(a["id"])
        if m.get("hearing") == (c["id"], c["at"]):
            return False
        m["hearing"] = c["id"], c["at"]
        here, there = self.area(a), layout.AREA[p["area"]]
        if here is not there and a["money"] < layout.RAIL.fare(here["id"], there["id"]) or state_of(self, a) < 14:
            return False
        role = self.role(a, c)
        self.go(a, c["court"], f"on the way to the {p['name']}", lambda spot: [dict(do="wait_court", case=c["id"], spot=spot, role=role)], layout.WORK[c["court"]] if role in ("judge", "lawyer") else None)
        return True

    def role(self, a, c):
        return "judge" if a["id"] == c["judge"][0] else "lawyer" if a["id"] == c["law"][0] else "party"

    def do_wait_court(self, a, q, rest):
        c, w = self.s["cases"].get(q["case"]), self.minute
        if not c or c["over"] or self.t > c["at"] + SITTING * w:
            return self.stand(a, 6, "reading the board of the court twice")
        if c["at"] - self.t > 9 * HOUR:  # too late: the court has given another date already, and nobody sits there for days
            return self.stand(a, 6, "reading the new date on the board of the court")
        name = layout.PLACES[c["court"]]["name"]
        label = {"judge": f"on the bench of the {name}: {title(c)}", "lawyer": f"speaking for {c['other'] if c['kind'] in POLICE else c['one']} at the {name}", "party": f"in the court room of the {name}, waiting to be heard"}[q["role"]]
        self.act(a, "court", label, c["at"] + (SITTING + 8) * w - self.t, spot=q["spot"], place=c["court"])

    def hearings(self):
        """Called often, looks at the clock: cases whose hour has passed are heard."""
        for c in docket(self.s):
            if self.t >= c["at"]:
                self.ask_judge(c)
            if self.t >= c["at"] + SITTING * self.minute:
                self.hear(c)
        for c in sorted(docket(self.s, False), key=lambda c: c["over"]["t"])[:-KEPT]:
            self.emit("case", None, dict(case=None, id=c["id"]))

    def there(self, c, i):
        o = self.s["agents"].get(i)
        return bool(o) and o["act"]["kind"] == "court" and o["act"].get("place") == c["court"]

    def hear(self, c):
        s, who = self.s["agents"], c["b"] if c["kind"] in POLICE else c["a"]
        a = s.get(who)
        gone = not a or c["b"] and c["b"] not in s
        if gone:
            return self.emit("case", None, dict(case=dict(c, over=dict(t=round(self.t, 1), won=False, text="closed: one side does not live here any more"))))
        missing = [i for i in (c["a"], c["b"]) if i and not self.there(c, i)]
        where = layout.PLACES[c["court"]]["name"]
        if missing and c["put_off"] < LATE or not missing and c["put_off"] < 1 and self.r.random() < .3:
            why = f"{social.first(s[missing[0]])} did not come" if missing else self.r.choice(("the file was not found", "a witness was missing", "the list of the day was too long", "a lawyer asked for time"))
            self.emit("case", None, dict(case=dict(c, put_off=c["put_off"] + 1, at=self.court_day(self.r.choice((1, 2, 2, 3))))))
            for i in {c["a"], c["b"]} - {None}:
                self.emit("memory", i, dict(text=f"The {where} gave another date, because {why}.", weight=3))
                if self.there(c, i):
                    self.touch(s[i], "anger", 12, "another date, and nothing decided")
            return
        if missing and who in missing and c["kind"] not in POLICE:
            return self.decide_case(c, False, "nobody came to speak for it")
        skill = lambda i: .5 if not i or i not in s else min(.9, .4 + .06 * s[i].get("wins", 0) + .1 * ("honest" in s[i]["traits"]) + .1 * ("witty" in s[i]["traits"]))
        good = (skill(c["law"][0]) - .5) * .5 * (-1 if c["kind"] in POLICE else 1)  # in a police case the lawyer speaks for the one who is accused
        won = self.r.random() < max(.06, min(.94, c["proof"] + good + (.15 if c["b"] in missing else 0)))
        said, why = self.thought(("case", c["id"], c["put_off"]))
        if said:  # the judge has thought about it
            won = said == "yes"
        self.decide_case(c, won, why.rstrip(".") if why else "the proof was clear" if won else "there was not enough proof")

    # --- the judgment ---
    def decide_case(self, c, won, why):
        """`won`: the side that brought the case is right. In a police case that is the city, and the other one is guilty."""
        s, kind, where = self.s["agents"], c["kind"], layout.PLACES[c["court"]]["name"]
        a, b = s.get(c["a"]), s.get(c["b"])
        text = self.judgment(c, a, b, won)
        self.emit("case", None, dict(case=dict(c, over=dict(t=round(self.t, 1), won=won, text=text))))
        me = b if kind in POLICE else a
        happy = won != (kind in POLICE)
        self.emit("news", me["id"], dict(text=f"{where}: {title(c)}. {c['judge'][1]} decided: {text}, because {why}."))
        if WEIGHTY[kind] or c["higher"]:
            self.tip("court", f"{title(c)}: {text}", layout.PLACES[c["court"]]["area"], c["court"], who=[c["a"], c["b"]], fact=f"The case {title(c)}, about {c['about']}, is over. {c['judge'][1]} at the {where} decided: {text}, because {why}.", ref=c["id"])
        for p, glad in ((me, happy), (b if me is a else None, not won)):
            if not p:
                continue
            self.emit("memory", p["id"], dict(text=f"{c['judge'][1]} at the {where} decided the case {title(c)}: {text}.", weight=7))
            self.shade(p, "relief", 36, "the case is over")
            self.touch(p, *(("pride", 26, "was right, and the court said so") if glad else ("sadness", 24, "lost the case")))
            if p["owner"]:
                self.emit("owner_msg", p["id"], dict(who="agent", ai=False, text=f"The case {title(c)} is decided: {text}."))
        law, judge = s.get(c["law"][0]), s.get(c["judge"][0])
        if law:
            if happy:
                self.emit("bar", law["id"], dict(wins=law.get("wins", 0) + 1))
                self.touch(law, "pride", 22, "won a case")
            self.emit("memory", law["id"], dict(text=f"I {'won' if happy else 'lost'} the case {title(c)}.", weight=4))
            self.feel(me, law, 2 if happy else -1, "spoke well for me in court" if happy else "lost my case")
        if judge:
            self.emit("memory", judge["id"], dict(text=f"I decided the case {title(c)}: {text}.", weight=4))
        # Who lost and does not accept it goes to the High Court, once.
        if not happy and not c["higher"] and kind != "family" and me["money"] >= 1500 and {"stubborn", "proud", "honest"} & set(me["traits"]):
            if not self.think_over("appeal", me, f"You lost the case {title(c)}. Do you take it to the High Court? That costs {rs(FEE)}.", dict(yes="go to the High Court", no="let it be"),
                                   dict(you=self.about_them(me), case=c["about"], judge_said=text, because=why), lambda choice, _: choice == "yes" and me["money"] >= FEE and me["id"] in s and self.appeal(c, me, won), others=(b if me is a else a,)) and self.r.random() < .4:
                self.appeal(c, me, won)

    def appeal(self, c, me, won):
        court = SERVES["appeal", layout.HOMES[me["home"]]["area"]]
        self.emit("money", me["id"], {"from": me["id"], "to": "hall", "amount": FEE, "why": "an appeal"})
        new = dict(c, id=self.new_id("c"), court=court, at=self.court_day(3), judge=self.bench(court), proof=round(c["proof"] * .8 if won else c["proof"], 2), put_off=0, filed=round(self.t, 1), over=None, higher=True)
        self.emit("case", None, dict(case=new))
        self.emit("news", me["id"], dict(text=f"{social.first(me)} does not accept the judgment and goes to the {layout.PLACES[court]['name']}."))
        self.emit("memory", me["id"], dict(text=f"I do not accept it. I go to the {layout.PLACES[court]['name']}.", weight=6))

    def pay_out(self, who, to, amount, why):
        """Money changes hands as far as there is any. How much did."""
        have = self.s["agents"][who]["money"] if who in self.s["agents"] else self.s["shops"][who]["till"]
        n = max(0, min(amount, have))
        if n:
            self.emit("money", to if to in self.s["agents"] else who, {"from": who, "to": to, "amount": n, "why": why})
        return n

    def judgment(self, c, a, b, won):
        """What the judgment does, and says."""
        kind = c["kind"]
        if kind in POLICE:
            if won:
                self.shade(b, "awkwardness", 26, "was found guilty")
                return f"{social.first(b)} is guilty of {WHAT[kind]}; the fine stands, and the time in the lock-up counts" if kind != "ticket" else f"{social.first(b)} is guilty of {WHAT[kind]}, and the fine stands"
            n = self.pay_out("hall", b["id"], c["claim"], "a fine given back")
            self.emit("cleared", b["id"], dict(what=kind))
            return f"{social.first(b)} is not guilty{f', and gets {rs(n)} back' if n else ''}"
        if kind == "wages":
            if not won:
                return "the boss owes nothing"
            n = self.pay_out(c["shop"], a["id"], c["claim"], "wages, by order of the court") or self.pay_out("hall", a["id"], c["claim"], "wages, by order of the court")
            self.emit("fair", a["id"], {})
            return f"the boss pays {rs(n)} of wages" if n else "the boss has to pay, but the till is empty"
        if kind == "room":
            if not won:
                return "the landlord is right"
            if not a["homeless"]:
                n = self.pay_out("hall", a["id"], c["claim"], "from the landlord, by order of the court")
                return f"the landlord pays {rs(n)}"
            if a["debt"]:
                self.emit("debt", a["id"], dict(amount=-(a["debt"] - a["debt"] // 2), why="the court"))
            self.emit("room", a["id"], dict(homeless=False))
            return f"{social.first(a)} gets the room back, and half of the debt is forgiven"
        if kind == "family":
            rich, poor = (a, b) if a["money"] >= b["money"] else (b, a)
            n = self.pay_out(rich["id"], poor["id"], min(1500, (rich["money"] - poor["money"]) // 3), "a fair share, by order of the court") if won and rich["money"] - poor["money"] > 600 and not rich["owner"] else 0
            return "they are divorced" + (f", and {social.first(rich)} pays {social.first(poor)} {rs(n)}" if n else ", and each keeps what they have")
        if kind == "deal":
            n = self.pay_out("hall", a["id"], c["claim"], f"from {c['other']}, by order of the court") if won else 0
            return f"{c['other']} must pay {rs(n)}" if won else "nothing has to be paid"
        if kind == "bank":
            n = self.pay_out("hall", a["id"], c["claim"], "a part back, by order of the court") if won else 0
            return f"the bank gives {rs(n)} back" if n else "the bank was right"
        n = self.pay_out(b["id"], a["id"], c["claim"], "for bad words, by order of the court") if won else 0
        self.feel(b, a, -1, "took me to court")
        return f"{social.first(b)} pays {rs(n)} for bad words" if won else f"nobody has to pay {social.first(a)} for words"

    # --- who becomes a lawyer, and who a judge ---
    def bar_council(self):
        """Every morning. The city wants two lawyers of its own; and one who has won often is asked to be a judge."""
        folk = [a for a in self.s["agents"].values() if not a.get("hidden") and not a["owner"] and not a["ai"] and life.adult(a)]
        for a in folk:
            if a["job"] == "lawyer" and a.get("wins", 0) >= WINS and self.t - a["job_t"] > YEARS * DAY and not any(o["job"] == "judge" for o in folk):
                self.emit("job", a["id"], dict(job="judge", was="lawyer"))
                self.emit("news", a["id"], dict(text=f"{a['name']} is a judge from today, after {a['wins']} cases won."))
                self.emit("memory", a["id"], dict(text="They asked me to be a judge. From now on I listen to both sides.", weight=9))
                self.mood(a, "proud", "is a judge now", 70)
        if folk and self.day() % 7 and self.r.random() < .7:
            a, trouble = self.r.choice(sorted(folk, key=lambda a: a["id"])), self.r.choice(TROUBLE)
            if not self.case_of(a) and not a["homeless"] and not (a["flat"] and trouble[0] == "room"):
                self.mem(a["id"])["trouble"] = trouble
                self.emit("memory", a["id"], dict(text=f"I have had enough of {trouble[1]}: {trouble[2]}. This goes to court.", weight=4))
                self.touch(a, "anger", 26, trouble[2])
        reads = [a for a in folk if (a["study"] or {}).get("course") == "law" or "law" in a["certs"]]
        if len(reads) < 2:
            fit = [a for a in folk if a not in reads and a["job"] not in life.NEEDED and not a["study"] and not a["ill"] and a["money"] >= 700 and self.t - a["job_t"] > 4 * DAY]
            if fit:
                a = max(fit, key=lambda a: (3 * (a["job"] == "clerk") + 2 * len({"honest", "stubborn", "witty", "patient", "curious"} & set(a["traits"])), a["id"]))
                self.emit("study", a["id"], dict(study=dict(course="law", done=0)))
                self.emit("memory", a["id"], dict(text="I want to know how a court works. I start to read law.", weight=6))
                self.emit("news", a["id"], dict(text=f"{a['name']} starts to read law in the evenings."))
        for a in reads:
            if "law" in a["certs"] and a["job"] not in ("lawyer", "judge") and not self.gateway.can_think(a["id"]) and sum(o["job"] == "lawyer" for o in folk) < 2:
                self.change_job(a, "lawyer")

    def reads_law(self, a):
        """Whoever began goes to the lessons: one a day, in the evening."""
        m = self.mem(a["id"])
        if (a["study"] or {}).get("course") != "law" or m.get("lesson") == self.day() or not 17 <= self.hour < 20 or a["money"] < life.COURSES["law"][3] + 500 or state_of(self, a) < 35:
            return False
        m["lesson"] = self.day()
        self.start_study(a, "law")
        return True

    def in_court(self):
        """For the page: what is waiting, and what was decided."""
        s = self.s["agents"]
        name = lambda i, n: dict(id=i if i in s else None, name=n)
        row = lambda c: dict(id=c["id"], what=c["about"], one=name(c["a"], c["one"]), other=name(c["b"], c["other"]), court=layout.PLACES[c["court"]]["name"], x=layout.PLACES[c["court"]]["x"], z=layout.PLACES[c["court"]]["z"],
                             at=c["at"], law=name(c["law"][0], c["law"][1]), judge=name(c["judge"][0], c["judge"][1]), put_off=c["put_off"], higher=c["higher"], over=c["over"])
        return dict(waits=[row(c) for c in sorted(docket(self.s), key=lambda c: c["at"])], done=[row(c) for c in sorted(docket(self.s, False), key=lambda c: -c["over"]["t"])[:12]])


def state_of(e, a):
    """The lower of food and rest."""
    n = e.needs(a)
    return min(n["food"], n["rest"])
