"""The news: something happens, a reporter goes there, looks and asks, an editor checks it, and it goes out on television and in the morning paper.

The Lamplight is made up, like everybody who works for it. It only writes about what really happened in this city, and it asks no AI: the facts come from the event itself,
the words of the people from what their trade and their temper would say. The paper is printed before dawn, a van brings it to the stations, and when it is gone it is gone.
"""
import math

from . import layout, life, paper, social, state

PAPER, TV = "The Lamplight", "Lamplight TV"
KEPT, OLD = 40, 10 * 60  # stories that the city remembers; after how many town minutes something is no news any more
PRICE, FEE = 6, 300  # rupees for the paper, and what a story brings the one who wrote it
MOST = 6  # stories in one paper
WEIGHT = dict(flood=9, fire=9, power=7, local=7, taps=6, vote=8, court=6, police=5, crash=7, wedding=6, match=5, feast=5, film=5, opening=4, promotion=4, portrait=2)
NIGHT_DESK = "the night desk"
# What people say to a reporter. The first line is for somebody who has nothing to do with it.
SAID = dict(
    flood=("Every year they tell us it was the last time. I keep a pair of old shoes for it.", "I saw a car float. The driver waved, so I waved back.", "We pushed three rickshaws out. Nobody asked for a rupee."),
    fire=("First the smoke, then the shouting, and then everybody carried something.", "The fire engine was here before I had finished my call.", "Tomorrow I am open again. What else should I do?"),
    power=("Without a fan you learn who your neighbours are.", "I have candles, but no matches. My neighbour has matches, but no candles.", "The ice cream had to go, so the children had a party."),
    local=("I let two trains go. On the third I had no choice, I was carried in.", "The boss will not believe me. Please write it in large letters.", "Nobody pushes out of bad will. There is just no room."),
    taps=("Two buckets for five people. You learn to count.", "The tanker came, and suddenly the whole house was awake.", "I washed with half a bucket. It works, but do not ask me how."),
    court=("Whoever is right still needs patience here.", "I only came to see how it ends.", "The judge listened to both. That is more than I expected."),
    police=("Things are better when people look out for each other.", "I saw it from my window. It was over in a minute.", "One is sorry for both of them, somehow."),
    vote=("I voted for the promise. Now I want to see it.", "My ink is still on the finger.", "Let them come here once when it is not an election."),
    wedding=("I do not know them, but I got sweets. May they be happy.", "The drummer was the best part.", "Everybody cried, even the caterer."),
    match=("My voice is gone, and it was worth it.", "They played as if it were the last match of the world.", "I said it before the first ball. Nobody listened."),
    feast=("For one evening nobody asks where you come from.", "My feet hurt, and I am not going home.", "The best place is always next to the food."),
    opening=("We needed that here.", "I looked in twice, and the second time I bought something.", "Somebody simply did it. That is what I like."),
    promotion=("Always the first one here. It had to come.", "I hope they still say good morning to us.", "Now let us see who makes the tea."),
    crash=("I heard the brakes. Then it was very quiet.", "Everybody ran there at once. That is this city too.", "Always in a hurry, and for what? One gets there two minutes earlier."),
    film=("I stood there for two hours and saw one step, eleven times. It was wonderful.", "My cousin says he is in it, on the left, behind the bus.", "They asked us to be quiet. In this city!"),
    portrait=("Everybody here knows that face.", "You can set your watch by it.", "The street would be a different one without them."))
MORE = dict(flood="The Ward Office asks people to stay out of the low lanes until the water has gone down.", fire="Nobody was hurt.", power="Hospitals have light of their own.", local="The railway asks people to let the first train go.",
            taps="Whoever has water in a tank shares it.", vote="The whole city can now count the promises.", crash="The doctors ask everybody to look twice, and drivers to go slowly.", court="Whoever does not accept a judgment can go to the High Court.", police="The police ask people to call them early.")


def fresh():
    return dict(stories={}, edition=None)


class Press(paper.Paper):
    """Mixed into the engine."""

    # --- something happened ---
    def tip(self, kind, head, area, place=None, at=None, who=(), fact="", ref=None, real=False):
        """Somebody calls the paper. Whatever is told twice counts once."""
        place = place if place in layout.VISIT else f"{area}_station" if f"{area}_station" in layout.VISIT else None
        p = at or (layout.PLACES[place] if place else layout.AREA[area]["platform"])
        if any(x["head"] == head and self.t - x["t"] < OLD * self.minute for x in self.s["press"]["stories"].values()):
            return None
        return self.told(dict(id=self.new_id("n"), kind=kind, stage="lead", head=head, fact=fact, area=area, place=place, x=round(p["x"], 1), z=round(p["z"], 1), t=round(self.t, 1), at=round(self.t, 1),
                              who=[i for i in who if i], ref=ref, by=None, editor=None, said=[], text="", back=False, **(dict(real=True) if real else {})))

    def told(self, x, **new):
        self.emit("story", None, dict(story=(x := {**x, **new})))
        return x

    def stories(self, *stages):
        return [x for x in self.s["press"]["stories"].values() if x["stage"] in stages]

    def about(self, x):
        """Lines of a finished story."""
        words = [x["fact"] or f"{x['head'].rstrip('.')}."]
        for name, text in x["said"]:
            words.append(f"\u201c{text[:-1] + ',' if text.endswith('.') else text}\u201d says {name}.")
        return " ".join([*words, *([MORE[x["kind"]]] if x["kind"] in MORE else [])])

    # --- the people of the paper ---
    def staff(self, job):
        return [a for a in self.s["agents"].values() if a["job"] == job and not a["ai"] and not a.get("hidden") and not a["stopped"]]

    def hire(self):
        """Every morning. The city wants two reporters, an editor and somebody who sells the paper. One is asked a day, but nothing stays without anybody."""
        asked = 0
        for job, n, likes in (("reporter", 2, {"curious", "restless", "blunt", "witty", "stubborn"}), ("paper seller", 1, {"warm", "witty", "patient", "gentle"}), ("editor", 1, {"honest", "wary", "patient", "stubborn", "blunt"})):
            have = sum(a["job"] == job for a in self.s["agents"].values())
            if have >= n or have and asked:
                continue
            crowd = [a["job"] for a in self.s["agents"].values()]
            folk = [a for a in self.s["agents"].values() if not a.get("hidden") and not a["owner"] and not a["ai"] and life.adult(a) and not a["ill"] and not a["homeless"] and not a["study"] and a["job"] not in life.NEEDED
                    and a["job"] not in ("reporter", "editor", "paper seller", "singer") and self.t - a["job_t"] > 4 * 1440 * self.minute]
            if folk:
                a = max(folk, key=lambda a: (2 * (a["job"] in ("writer", "clerk", "bookseller")) * (job != "paper seller") + 2 * len(likes & set(a["traits"])) + .5 * crowd.count(a["job"]), a["id"]))
                self.change_job(a, job)
                asked += 1

    def press(self):
        """Called often, looks once in a while: what waits on the desk, what is too old, and whether the paper is printed."""
        if self.t < getattr(self, "press_at", 0):
            return
        self.press_at = self.t + 5 * self.minute
        for x in self.stories("lead", "going", "desk"):
            age, by = (self.t - x["at"]) / self.minute, x["by"] and self.s["agents"].get(x["by"][0])
            if x["stage"] == "desk" and age > 12:
                self.check(x)
            elif x["stage"] == "going" and (not by or age > 260):  # something came between
                self.told(x, stage="lead", by=None, at=round(self.t, 1))
            elif x["stage"] == "lead" and (self.t - x["t"]) / self.minute > (150 if WEIGHT[x["kind"]] > 4 else OLD):
                if WEIGHT[x["kind"]] > 4 and self.t - x["t"] < OLD * self.minute:  # nobody had time to go: the desk asks on the phone
                    self.told(x, stage="desk", at=round(self.t, 1), by=[None, "our own desk"], said=[[f"a caller from {layout.AREA[x['area']]['name']}", self.r.choice(SAID[x["kind"]])]])
                else:
                    self.told(x, stage="gone")
        done = sorted(self.stories("out", "gone"), key=lambda x: x["at"])
        for x in [x for x in done if x["stage"] == "gone"] + [x for x in done if x["stage"] == "out"][:-KEPT]:
            self.emit("story", None, dict(story=None, id=x["id"]))
        if self.hour >= 4 and (self.s["press"]["edition"] or {}).get("day") != self.day():
            self.print_paper()
        elif (ed := self.s["press"]["edition"]) and "front" not in ed:  # a paper from before it had pages
            last = ed["t"] - 1440 * self.minute
            new = [x for i in ed["stories"] if (x := self.s["press"]["stories"].get(i))]
            self.emit("edition", None, dict(edition=dict(ed, **self.make_up(new, last)), paper=self.cover(ed["day"], new)))
        if 9 <= self.hour < 17 and not self.stories("lead", "going", "desk") and self.staff("reporter") and self.r.random() < .04:
            self.portrait()

    def portrait(self):
        """A quiet day: a story about somebody whom everybody passes and nobody asks."""
        seen = {i for x in self.stories("out") if x["kind"] == "portrait" for i in x["who"]}
        folk = [a for a in self.s["agents"].values() if a["id"] not in seen and not a.get("hidden") and life.adult(a) and a["job"] != "reporter" and a["act"]["kind"] == "work" and a["act"].get("place") in layout.VISIT]
        if folk:
            a = self.r.choice(sorted(folk, key=lambda a: a["id"]))
            area = self.area(a)
            self.tip("portrait", f"One day with {a['name']}, {a['job']} in {area['name']}", area["id"], place=a["act"]["place"], who=[a["id"]],
                     fact=f"{a['name']} {social.WHY_JOB[a['job']]} in {area['name']}. Hundreds pass every day, and hardly anybody asks.")

    # --- the reporter ---
    def by_press(self, a):
        """A story waits, and somebody has to go there. True if they set off."""
        if a["job"] != "reporter" or not 7 <= self.hour < 21.5 or a["ill"] or a["short"] >= 3:
            return False
        needs = state.needs_at(a, self.t)
        if needs["food"] < 32 or needs["rest"] < 25 or not (leads := self.stories("lead")):
            return False
        far = {x["id"]: self.travel_time(a, x["x"], x["z"]) for x in leads}
        soon = [x for x in leads if x["place"] and far[x["id"]] < 1300 and (self.t - x["t"] + far[x["id"]]) / self.minute < 260 and (a["money"] >= 60 or self.area(a)["id"] == x["area"])]
        if not soon:
            calls = [x for x in leads if WEIGHT[x["kind"]] >= 4 and self.t - x["t"] > 40 * self.minute]
            return bool(calls) and self.on_the_phone(a, max(calls, key=lambda x: (WEIGHT[x["kind"]], x["id"])))
        x = max(soon, key=lambda x: (WEIGHT[x["kind"]] - far[x["id"]] / 200, x["id"]))
        spot = self.free_spot(layout.VISIT[x["place"]], a) or self.r.choice(layout.VISIT[x["place"]])
        self.told(x, stage="going", by=[a["id"], a["name"]], at=round(self.t, 1))
        name = layout.PLACES[x["place"]]["name"]
        self.walk(a, spot["x"], spot["z"], f"hurrying to {name} for {PAPER}", [dict(do="look_there", story=x["id"], spot=dict(spot, pose="stand"))], x["place"])
        return True

    def on_the_phone(self, a, x):
        """Too far for today: the reporter calls people there until somebody picks up."""
        where, seat = layout.AREA[x["area"]]["name"], a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
        self.told(x, stage="going", by=[a["id"], a["name"]], at=round(self.t, 1), said=[[f"a caller from {where}", self.r.choice(SAID[x["kind"]])]])
        self.act(a, "sit" if seat else "look", f"on the phone with people in {where}, for {PAPER}", self.r.uniform(14, 24) * self.minute, [dict(do="file_story", story=x["id"])], spot=seat, place=a["act"].get("place"))
        return True

    def mine(self, a, q):
        x = self.s["press"]["stories"].get(q["story"])
        return x if x and x["stage"] == "going" and x["by"][0] == a["id"] else None

    def do_look_there(self, a, q, rest):
        if not (x := self.mine(a, q)):
            return self.stand(a, 6, "putting the notebook away")
        self.act(a, "look", f"taking pictures and notes: {x['head'].rstrip('.')[:70]}", self.r.uniform(7, 12) * self.minute, [dict(q, do="ask_there")], spot=q["spot"], anim="write", place=x["place"])

    def do_ask_there(self, a, q, rest):
        """Whoever stands there is asked. Two people see more than one."""
        if not (x := self.mine(a, q)):
            return self.stand(a, 6, "putting the notebook away")
        at = self.pos(a)[:2]
        near = [o for o in self.s["agents"].values() if o is not a and not o.get("hidden") and o["act"]["kind"] in ("sit", "look", "wait", "work", "court") and (o["id"] in x["who"] or math.dist(at, self.pos(o)[:2]) < 90)]
        near.sort(key=lambda o: (o["id"] not in x["who"], math.dist(at, self.pos(o)[:2])))
        lines = list(SAID[x["kind"]])
        said = []
        for o in near[:2]:
            said.append([social.first(o) if o["id"] in x["who"] else f"{o['name']}, {o['job']}", lines.pop(self.r.randrange(len(lines)))])
            self.emit("memory", o["id"], dict(text=f"{a['name']} of {PAPER} asked me about it: {x['head'].rstrip('.')}. I said what I think.", weight=3))
            self.shade(o, "pride", 16, "somebody wrote down what I said", a["id"], odds=.6)
        while len(said) < (1 if near else 2):
            said.append([self.r.choice(("a woman at the tea stall", "a passer-by", "somebody who lives next door", "a porter", "an old man on the bench")), lines.pop(self.r.randrange(len(lines)))])
        self.told(x, said=said)
        self.act(a, "look", "asking people what they saw", self.r.uniform(8, 14) * self.minute, [dict(q, do="write_up")], spot=q["spot"], anim="wave", place=x["place"])

    def do_write_up(self, a, q, rest):
        if not self.mine(a, q):
            return self.stand(a, 6, "putting the notebook away")
        self.act(a, "look", "typing the story into the phone, on the spot", self.r.uniform(7, 12) * self.minute, [dict(q, do="file_story")], spot=q["spot"], anim="write", place=a["act"].get("place"))

    def do_file_story(self, a, q, rest):
        if x := self.mine(a, q):
            self.told(x, stage="desk", at=round(self.t, 1))
            self.touch(a, "satisfaction", 14, "the story is on its way")
        self.decide(a)

    # --- the editor ---
    def check(self, x):
        """Somebody reads it before everybody does. Now and then it goes back once."""
        here = [a for a in self.staff("editor") if a["act"]["kind"] not in ("sleep", "hospital")]
        ed = here[0] if here else None
        by = self.s["agents"].get(x["by"][0])
        if by and not x["back"] and self.r.random() < (.3 if ed and {"wary", "honest", "blunt"} & set(ed["traits"]) else .18):
            left = [w for w in SAID[x["kind"]] if w not in [q[1] for q in x["said"]]]
            self.emit("memory", by["id"], dict(text=f"{ed['name'] if ed else 'The desk'} sent my story back: who else saw it? I called one more person.", weight=3))
            self.shade(by, "awkwardness", 14, "the story came back from the desk", ed and ed["id"])
            return self.told(x, at=round(self.t, 1), back=True, said=[*x["said"], ["a second witness", self.r.choice(left)]][:3])
        x = self.told(x, stage="out", at=round(self.t, 1), text=self.about(x), editor=[ed["id"], ed["name"]] if ed else [None, NIGHT_DESK])
        self.emit("news", by["id"] if by else None, dict(text=f"{TV}: {x['head']}"))
        if by:
            self.pay_out("hall", by["id"], FEE, "a story in the paper")
            self.touch(by, "pride", 18, "the story is out")
            self.emit("memory", by["id"], dict(text=f"My story is out: {x['head'].rstrip('.')}.", weight=4))
        if ed:
            self.shade(ed, "satisfaction", 14, "a clean story", by and by["id"])

    # --- paper and television ---
    def print_paper(self):
        """Before dawn: the stories since the last paper, the heaviest first. A van brings the bundles to the stations where people live."""
        last = (self.s["press"]["edition"] or {}).get("t", self.t - 1440 * self.minute)
        new = sorted({x["head"]: x for x in self.stories("out") if x["at"] >= last}.values(), key=lambda x: (-WEIGHT[x["kind"]], x["at"]))[:MOST]
        homes = {}
        for a in self.s["agents"].values():
            homes[k] = homes.get(k := layout.HOMES[a["home"]]["area"], 0) + 1
        self.emit("edition", None, dict(edition=dict(day=self.day(), t=round(self.t, 1), stories=[x["id"] for x in new], left={k: 1 + math.ceil(n * .5) for k, n in sorted(homes.items())}, sold=0, **self.make_up(new, last)), paper=self.cover(self.day(), new)))

    def cover(self, day, new):
        """What everybody sees of the paper from afar: its day and its largest headline."""
        return dict(day=day, head=new[0]["head"] if new else "")

    def buy_paper(self, a):
        """At the stand of the station. True if there was one left, or if a neighbour shares it."""
        ed, area = self.s["press"]["edition"], self.area(a)["id"]
        if not ed or ed["day"] != self.day() or a["read"]["paper"] == ed["day"] or a["money"] < 100 or self.hour < 5.3:
            return False
        got = ed["left"].get(area, 0) > 0
        if got:
            shop = f"{area}_station" if f"{area}_station" in self.s["shops"] else "hall"
            self.emit("money", a["id"], {"from": a["id"], "to": shop, "amount": PRICE, "why": "the morning paper"})
        self.reads(a, [x for i in ed["stories"] if (x := self.s["press"]["stories"].get(i))], "paper", area if got else None)
        return True

    def at_stand(self, a):
        """Before the train comes there is time for the headlines."""
        if self.hour < 11 and self.r.random() < (.6 if "curious" in a["traits"] else .35):
            self.buy_paper(a)

    def by_news(self, a):
        """In the evening the television runs. True if they sit down before it."""
        if not 18.5 <= self.hour < 23 or a["act"].get("place") != "home" or a["read"]["tv"] == self.day() or a["homeless"] or self.mem(a["id"]).get("tv") == self.day():
            return False
        self.mem(a["id"])["tv"] = self.day()
        if self.trouble(self.area(a)["id"], "power") or not self.unread(a) or self.r.random() > .75 or state.needs_at(a, self.t)["food"] < 25:
            return False
        seat = a["act"] if a["act"].get("pose") == "sit" and "x" in a["act"] else None
        self.act(a, "sit" if seat else "look", f"watching the news on {TV}", self.r.uniform(10, 18) * self.minute, [dict(do="saw_news")], spot=seat, place="home")
        return True

    def do_saw_news(self, a, q, rest):
        self.reads(a, self.unread(a), "tv")
        self.decide(a)

    def unread(self, a):
        return [x for x in self.stories("out") if self.t - x["at"] < 1440 * self.minute and x["id"] not in a["read"]["seen"]]

    def reads(self, a, stories, how, area=None):
        """Two stories stay in the head: those about people one knows, about the own part of the city, and the heavy ones."""
        home = layout.HOMES[a["home"]]["area"]
        near = lambda x: (3 if a["id"] in x["who"] else 0) + 2 * any(i in a["opinions"] for i in x["who"]) + 2 * (x["area"] == home) + WEIGHT[x["kind"]] / 5
        new = [x for x in stories if x["id"] not in a["read"]["seen"] and not (x["by"] and x["by"][0] == a["id"])]
        pick = sorted(new, key=lambda x: (-near(x), x["id"]))[:2]
        self.emit("read", a["id"], dict(how=how, day=self.day(), seen=[x["id"] for x in pick], kind=pick[0]["kind"] if pick else None, area=area))
        for x in pick:
            self.struck(a, x, "On television I saw" if how == "tv" else "I read in the paper")

    def struck(self, a, x, how):
        """What a story does to somebody who sees it."""
        kind, m, head = x["kind"], self.mem(a["id"]), x["head"].rstrip(".")
        if a["id"] in x["who"]:
            bad = kind == "police"
            self.emit("memory", a["id"], dict(text=f"My name is in the news: {head}.", weight=6))
            self.touch(a, "shame" if bad else "pride", 26, "my name is in the news")
            return
        self.emit("memory", a["id"], dict(text=f"{how}: {head}.", weight=2, quiet=True))
        friend = next((o for i in x["who"] if (o := self.s["agents"].get(i)) and a["opinions"].get(i, {}).get("score", 0) >= 3), None)
        if friend:
            self.shade(a, "empathy" if kind in ("police", "court") else "admiration", 24, f"{social.first(friend)} is in the news", friend["id"])
        elif kind in ("flood", "local", "power", "taps", "fire"):
            if x["ref"] in self.s["troubles"]:
                m["knows"] = x["ref"]  # whoever knows it is not surprised
            if x["area"] == layout.HOMES[a["home"]]["area"]:
                self.shade(a, "worry", 14, head[:70])
        elif kind == "crash":
            f = a["inner"]["fears"]
            self.inner(a, fears=dict(f, road=round(min(100, f.get("road", 0) + 7), 1)))
            self.shade(a, "worry", 14, head[:70])
        elif kind == "opening" and x["ref"] in self.s["things"]:
            m["look_at"] = x["ref"]
            self.shade(a, "curiosity", 26, head[:70])
        elif kind in ("wedding", "feast", "match"):
            self.shade(a, "joy", 14, head[:70], odds=.6)
        elif kind == "portrait":
            self.shade(a, "admiration", 18, head[:70], x["who"][0] if x["who"] else None, odds=.6)
        elif kind in ("court", "vote"):
            self.shade(a, "hope", 14, head[:70], odds=.5)

    # --- for the page ---
    def newsroom(self):
        name = lambda q: q and dict(id=q[0] if q[0] in self.s["agents"] else None, name=q[1])
        row = lambda x: dict(id=x["id"], kind=x["kind"], stage=x["stage"], head=x["head"], text=x["text"], by=name(x["by"]), editor=name(x["editor"]), place=layout.PLACES[x["place"]]["name"] if x["place"] else layout.AREA[x["area"]]["name"],
                             x=x["x"], z=x["z"], at=x["at"], real=x.get("real", False))
        ed = self.s["press"]["edition"]
        return dict(paper=PAPER, tv=TV, wire=None if self.wire is None else len(self.wire), wire_why=self.wire_why, now=[row(x) for x in sorted(self.stories("lead", "going", "desk"), key=lambda x: -x["at"])][:6], out=[row(x) for x in sorted(self.stories("out"), key=lambda x: -x["at"])][:14],
                    sagas=self.sagas(), edition=ed and dict(day=ed["day"], heads=[self.s["press"]["stories"][i]["head"] for i in ed["stories"] if i in self.s["press"]["stories"]], sold=ed["sold"], left=sum(ed["left"].values()), stands=len(ed["left"])),
                    staff=[dict(id=a["id"], name=a["name"], job=a["job"]) for j in ("reporter", "editor", "paper seller") for a in self.s["agents"].values() if a["job"] == j and not a.get("hidden")])
