"""What goes wrong in a big city: water in the streets after heavy rain, a packed local, a power cut, no water in the taps, a small fire.

Everybody gets home in the end. Trouble costs time, shoes and patience, and it brings neighbours together; it takes nobody's health and nobody's money.
The places where the water stands are those that Mumbai knows from every monsoon. It only happens while it really rains there (outside.py).
"""
from . import layout, railway, state

WATER = {"andheri": "Andheri subway", "santacruz": "Milan subway", "khar": "Khar subway", "malad": "Malad subway", "dahisar": "Dahisar subway", "parel": "Hindmata", "dadarc": "Dadar TT", "gtbnagar": "King's Circle", "sion": "Sion Road No. 24", "kurla": "LBS Road", "chunabhatti": "Chunabhatti"}
# Where the water stands, in metres of the map: under the tracks, and at the crossings that lie lowest.
LOW = {"andheri": (-28068, -2187), "santacruz": (-24292, -1765), "khar": (-22609, -1550), "malad": (-35235, -2410), "dahisar": (-42618, -3413), "parel": (-15280, -1660), "dadarc": (-16242, -2245), "gtbnagar": (-17262, -3060), "sion": (-18629, -3556), "kurla": (-21837, -5133), "chunabhatti": (-20162, -4616)}
LINES = {"W": "Western line", "C": "Central line", "H": "Harbour line", "T": "Trans-Harbour line", "U": "Uran line"}
# Minutes that the trains of each line run late in heavy rain, and in the heaviest. So the papers told it in July 2026: 10 to 15 on all lines on the 2nd, 25 to 30 on two and 15 on the Harbour line on the 4th.
LATE = {"W": ((10, 15), (25, 30)), "C": ((10, 15), (25, 30)), "H": ((10, 15), (12, 16)), "T": ((5, 10), (10, 15)), "U": ((5, 10), (10, 15))}
KINDS = dict(  # how often in a town day, how many town minutes it lasts, and between which hours it begins
    local=(.4, (40, 90), (8, 20)), power=(.3, (50, 150), (10, 23)), taps=(.25, (120, 300), (6, 10)), fire=(.12, (40, 80), (11, 21)))
HEADS = dict(flood="Water in the streets at {name}. No rickshaw goes through, and people carry their shoes.", local="A signal has failed on the {name}. The trains are so full that people let one go.", power="The power has gone in {name}.",
             taps="No water in the taps in {name} since the morning. A tanker is on its way.", fire="A small fire at {name}. The fire engine was there at once, and everybody is out.")
OVER = dict(flood="The water at {name} has gone down.", local="The trains on the {name} run as they should again.", power="The power is back in {name}. A cheer went through the houses.", taps="The taps in {name} run again.", fire="The fire at {name} is out. The market opens again tomorrow." )
DEED = dict(flood=("waiting under a shop roof until the water goes down", "pushing a car out of the water with four others", "carrying shoes in one hand and an umbrella in the other"), power=("sitting outside with the neighbours until the power is back", "telling old stories by the light of one candle", "fanning themselves with a newspaper"),
            taps=("standing in line at the water tanker with two buckets", "carrying a full bucket up the stairs"), fire=("watching the fire engine from across the street", "handing water to the people who came out"))
WORRY = dict(flood=("worry", 18, "water in the streets at {name}"), local=("anger", 14, "the packed trains on the {name}"), power=("boredom", 18, "no power in {name}"), taps=("worry", 14, "no water in the taps"), fire=("fear", 22, "a fire at {name}"))
GENERATORS = "HPJ"  # hospitals, the police and the courts have light of their own


class Trouble:
    """Mixed into the engine."""

    def trouble(self, area, kind):
        """What of this kind goes on in a part of the city now, or None."""
        return next((x for x in self.s["troubles"].values() if x["kind"] == kind and self.t < x["until"] and (x["area"] == area or kind == "local" and x["line"] == layout.AREA[area]["corr"])), None)

    def troubles(self):
        """Called often, looks once in a while: what begins, and what is over."""
        if self.t < getattr(self, "trouble_at", 0):
            return
        self.trouble_at = self.t + 15 * self.minute
        for x in list(self.s["troubles"].values()):
            if self.t >= x["until"]:
                self.emit("trouble_over", None, dict(id=x["id"]))
                self.emit("news", None, dict(text=OVER[x["kind"]].format(name=x["name"])))
                for a in self.around(x):
                    self.shade(a, "relief", 26, "the light is back" if x["kind"] == "power" else "it is over", odds=.6)
        going = {x["kind"] for x in self.s["troubles"].values()}
        rain = self.s["weather"] == "rain" and (self.s["air"] or {}).get("much", .6)
        wetter = lambda much: min(6, much + (rain if rain and rain >= .45 else -.5)) if rain else max(0, much - .5)
        self.wet, self.soaked = wetter(getattr(self, "wet", 0)), wetter(getattr(self, "soaked", 0))  # a flood begins the first count anew; the tracks stay as wet as they are
        if self.wet >= 3 and "flood" not in going and getattr(self, "floods", ()) != (self.day(), 2) and self.r.random() < .12:  # an hour of heavy rain, or longer
            area = self.r.choice(sorted(k for k in WATER if k in layout.AREA))
            self.goes_wrong("flood", area, WATER[area], self.r.uniform(70, 200))
            self.wet, day = 0, self.day()
            self.floods = (day, 2 if getattr(self, "floods", ()) == (day, 1) else 1)  # two in one day are enough
        self.run_late(rain >= .45 and rain)
        if self.from_outside():
            return
        for kind, (often, (least, most), (start, end)) in KINDS.items():
            if kind in going or not start <= self.hour < end or self.r.random() > often / ((end - start) * 4):
                continue
            people = self.lively()
            if not people:
                return
            area = self.r.choice(people[:14])
            if kind == "local":
                area = self.r.choices(people, [1 / (1 + i / 3) for i in range(len(people))])[0]
                name = LINES.get(layout.AREA[area]["corr"])
                if not name:
                    continue
            elif kind == "fire":
                spots = [k for k, v in layout.VENUES.items() if v == "market" and layout.PLACES[k]["area"] in people]
                if not spots:
                    continue
                k = self.r.choice(sorted(spots))
                area, name = layout.PLACES[k]["area"], layout.PLACES[k]["name"]
            else:
                name = layout.AREA[area]["name"]
            self.goes_wrong(kind, area, name, self.r.uniform(least, most))

    def run_late(self, rain):
        """After half an hour of the heaviest rain, or an hour of heavy rain, the trains run late, line by line. An hour or two after it they are on time again. `rain`: how heavy it is, or False."""
        late = self.s["late"]
        for x in list(late.values()):
            if not x.get("over") and self.t > x["until"] + x["most"] / railway.ENDS:
                self.emit("late", None, dict(late=dict(x, over=True)))
                if all(y.get("over") for y in late.values()):
                    self.emit("news", None, dict(text="The rain has let up, and the local trains run on time again."))
            elif x.get("over") and self.t > x["until"] + 8000:  # nobody is on one of those trains any more
                self.emit("late", None, dict(late=dict(x, gone=True)))
        if not rain or self.soaked < 2:
            return
        now, new = {x["corr"]: x for x in late.values() if not x.get("over")}, []
        for corr in LATE:
            x = now.get(corr)
            if x and self.t < x["until"] < self.t + 45 * self.minute:  # it goes on
                self.emit("late", None, dict(late=dict(x, until=round(self.t + 60 * self.minute, 1))))
            elif not x:  # a minute is a minute of the town: a quarter of an hour late is as much for them as for us
                least, most = LATE[corr][rain >= .8]
                x = dict(id=self.new_id("l"), corr=corr, at=round(self.t + 9 * self.minute, 1), most=round(self.r.uniform(least, most) * self.minute, 1), until=round(self.t + 90 * self.minute, 1))
                self.emit("late", None, dict(late=x))
                new.append((least, most, LINES[corr]))
        if new:
            slow = {}
            for least, most, name in new:
                slow.setdefault((least, most), []).append(name)
            text = "Heavy rain slows the local trains. " + " ".join(f"{' and '.join([', '.join(n[:-1]), n[-1]] if n[1:] else n)}: {a} to {b} minutes late." for (a, b), n in slow.items())
            self.emit("news", None, dict(text=text))
            self.tip("local", "Heavy rain slows the local trains", "dadar2" if "dadar2" in layout.AREA else next(iter(layout.AREA)), fact=text)

    def late_now(self, line):
        """How many minutes late a train is that starts now."""
        return round(line.row.late_by(self.t) / self.minute)

    def goes_wrong(self, kind, area, name, minutes, place=None, key=None):
        """`key`: it happened in the real Mumbai today (wire.py)."""
        p = layout.PLACES.get(place or (f"market_{area}" if kind == "fire" else "")) or layout.AREA[area]["platform"]
        if kind == "flood" and area in LOW:
            p = dict(x=LOW[area][0], z=LOW[area][1])
        x = dict(id=self.new_id("w"), kind=kind, area=area, line=layout.AREA[area]["corr"], name=name, x=round(p["x"], 1), z=round(p["z"], 1), at=round(self.t, 1), until=round(self.t + minutes * self.minute, 1), text=HEADS[kind].format(name=name) + (" It is the same in the real Mumbai today." if key else ""), **(dict(key=key) if key else {}))
        self.emit("trouble", None, dict(trouble=x))
        self.tip(kind, (HEADS.get(kind) or x["text"]).split(". ")[0].format(name=name).rstrip("."), area, place or (f"market_{area}" if kind == "fire" else None), fact=x["text"], ref=x["id"], real=bool(key))
        self.emit("news", None, dict(text=x["text"]))
        feel, much, why = WORRY[kind]
        for a in self.around(x):
            self.touch(a, feel, much, why.format(name=name))
            self.emit("memory", a["id"], dict(text=f"{x['text'].split('.')[0]}. I was there.", weight=3))
        return x

    def spot_of(self, kind, area):
        """How the place of a trouble is called: a subway, a line, a market, or the part of the city. None if there is nothing of the kind."""
        a = layout.AREA[area]
        if kind == "fire":
            return layout.PLACES[f"market_{area}"]["name"] if f"market_{area}" in layout.VENUES else None
        return WATER.get(area, a["name"]) if kind == "flood" else LINES.get(a["corr"]) if kind == "local" else a["name"]

    def around(self, x):
        """Who is in the middle of it. Whoever sleeps does not notice."""
        return [a for a in self.s["agents"].values() if a["act"]["kind"] not in ("sleep", "hospital", "ride") and self.area(a)["id"] == x["area"] and not a["stopped"]] if x["kind"] != "local" else \
            [a for a in self.s["agents"].values() if a["act"].get("place") in ("platform", "ticket window", "train") and self.area(a)["corr"] == x["line"]]

    def closed_by(self, place):
        """A shop without light sells nothing, and nothing is sold where it has burnt."""
        p = layout.PLACES.get(place, {})
        if "trade" not in p or not self.s["troubles"]:
            return False
        return bool(p["trade"] not in GENERATORS and layout.VENUES.get(place) != "hotel" and self.trouble(p["area"], "power")) or any(x["kind"] == "fire" and place == f"market_{x['area']}" for x in self.s["troubles"].values())

    def packed(self, a, q):
        """The train comes, and nobody else gets in: they let one go. Then they squeeze in like everybody. True if they wait."""
        x = self.trouble(self.area(a)["id"], "local")
        m = self.mem(a["id"])
        if x and m.get("knows") == x["id"] != m.get("let_go"):  # it was on the news: they left earlier, and stand at the right door
            m["let_go"] = x["id"]
            self.shade(a, "relief", 18, "I knew it from the news")
        if not x or m.get("let_go") == x["id"] or self.r.random() > .75:
            return False
        m["let_go"], m["why_late"] = x["id"], "The local was so full that I had to let one go"
        self.act(a, "wait", f"letting a packed train of the {x['name']} go", self.r.uniform(9, 16) * self.minute, [q], spot=q.get("spot"), place="platform")
        return True

    def by_trouble(self, a):
        """What people do about it. True if they do it now."""
        if not self.s["troubles"]:
            return False
        here, m = self.area(a)["id"], self.mem(a["id"])
        for kind in ("flood", "fire", "power", "taps"):
            x = self.trouble(here, kind)
            if not x or m.get("trouble_" + kind) == x["id"] or self.r.random() > .35:
                continue
            needs = state.needs_at(a, self.t)
            if needs["food"] < 25 or needs["rest"] < 15 or kind == "taps" and (a["homeless"] or layout.HOMES[a["home"]]["area"] != here):
                continue
            m["trouble_" + kind] = x["id"]
            label = self.r.choice(DEED[kind])
            seat = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
            self.act(a, "sit" if seat else "look", label, self.r.uniform(12, 30) * self.minute, [dict(do="helped", kind=kind, name=x["name"], label=label)], spot=seat, place=a["act"].get("place"))
            return True
        return False

    def do_helped(self, a, q, rest):
        """In trouble people talk to each other who never did before."""
        self.emit("boost", a["id"], dict(need="company", value=22))
        if "pushing" in q["label"] or "handing" in q["label"]:
            self.touch(a, "pride", 24, "helped when it mattered")
            self.emit("memory", a["id"], dict(text=f"At {q['name']} I helped people whom I had never seen before. We laughed a lot, afterwards.", weight=4))
        else:
            self.shade(a, "amusement", 24, "strangers who joke in the middle of trouble", odds=.4)
        self.decide(a)
