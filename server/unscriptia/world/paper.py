"""The pages of The Lamplight. Once a day, before dawn, everything that a reader wants to know is put together from what really happened in this city and from what is really planned for the day.

Nothing here is made up for the paper: every line is taken from the state of the city, so a quiet day has a thin paper. It is worked out once when it is printed, kept with the edition, and only read out after that.
"""
from . import courts, layout, matches, wards

ROWS, GAMES = 9, 16  # lines in one column at most, and in those about sport
SKY = dict(clear="Clear sky", cloudy="Clouds", rain="Rain", fog="Fog")


def front(x):
    """A story as it stands in the paper. The city forgets a story after some days, the paper does not."""
    head = x["head"].rstrip(".") + ". "
    text = x["text"][len(head):] if x["text"].startswith(head) else x["text"]  # the headline is not said twice
    return dict(id=x["id"], kind=x["kind"], head=x["head"], text=text, by=x["by"], place=layout.PLACES[x["place"]]["name"] if x["place"] else layout.AREA[x["area"]]["name"], x=x["x"], z=x["z"], at=x["at"], who=x["who"], real=x.get("real", False))


class Paper:
    """Mixed into the engine."""

    def make_up(self, stories, last):
        """All pages of one paper. `last` is when the paper before it was printed."""
        end = self.t + ((4 - self.hour) % 24 or 24) * 60 * self.minute  # until the next paper
        columns = [("today", "What is on today", self.col_today(end)), ("results", "Yesterday in the stadiums", self.col_results(last)), ("games", "In the stadiums today", self.col_games(end)), ("people", "Family notices", self.col_people(last)), ("courts", "In court today", self.col_courts(end)),
                   ("wards", "The wards", self.col_wards()), ("serial", "Stories that go on", self.col_serial(last)), ("ads", "Small advertisements", self.col_ads()), ("diary", "From an open diary", self.col_diary())]
        return dict(front=[front(x) for x in stories], columns=[dict(id=i, title=t, rows=r[:GAMES if i in ("results", "games") else ROWS]) for i, t, r in columns if r], sky=self.sky_of_day(), numbers=self.city_count())

    def all_seen(self):
        return [a for a in self.s["agents"].values() if not a.get("hidden")]

    def sky_of_day(self):
        air = self.s["air"]
        word = SKY.get(self.s["weather"], "Clear sky")
        return dict(text=f"{word}, {round(air['temp'])}°" if air else word, real=bool(air))

    def city_count(self):
        """The city in a few numbers, counted when the paper was printed."""
        A, kinds = self.all_seen(), [b["kind"] for b in self.s["bonds"].values()]
        return [[len(A), "people"], [sum(k != "rivals" for k in kinds), "friendships"], [sum(bool((a["family"] or {}).get("partner")) for a in A) // 2, "couples"], [sum(bool(x["item"]) for x in self.s["things"].values()), "shops of their own"], [round(sum(a["money"] for a in A)), "coins in all pockets"]]

    # --- the columns: rows of text, the people in it, where and when ---
    def col_today(self, end):
        out = []
        if self.s["festival"] and self.t < self.s["festival"]["until"]:
            out.append((0, dict(text=f"{self.s['festival']['name']}, all day and everywhere")))
        for m in self.s["meetings"].values():
            if m["kind"] != "stadium" and self.t < m["until"] and m["at"] < end:
                where = m.get("where") or layout.PLACES.get(m.get("place"), {}).get("name", "")  # meetings of an old city do not name their ground
                out.append((m["at"], dict(text=", ".join(q for q in (m["name"] or m["text"], where, f"{m['price']} coins" if m["price"] else "") if q), at=m["at"], **({k: m[k] for k in ("x", "z")} if "x" in m else {}))))
        out += [(end, dict(text=f"In the cinemas: {f['title']}, {f['kind']} by {f['director'][1]}", who=[f["director"][0]])) for f in self.s["films"].values() if f["stage"] == "running"]
        out += [(end, dict(text=f"Actors wanted for {f['title']}, {f['kind']} by {f['director'][1]}. The audition is open to everybody", who=[f["director"][0]], x=f["x"], z=f["z"])) for f in self.s["films"].values() if f["stage"] == "casting"]
        return [r for _, r in sorted(out, key=lambda q: q[0])]

    def col_games(self, end):
        rows = []
        for m in matches.between(self.t, end, self.minute, self.config.start_hour):
            a = matches.STADIUMS[m["stadium"]]
            rows.append(dict(text=f"{a['sport'].capitalize()}, {a['name']}: {m['home']} v {m['away']}", at=round(m["at"], 1), x=a["x"], z=a["z"]))
        return rows

    def col_results(self, last):
        games = [m for m in matches.between(last - 300 * self.minute, self.t, self.minute, self.config.start_hour) if last <= m["until"] < self.t]
        rows = []
        for m in games:
            a = matches.STADIUMS[m["stadium"]]
            rows.append(dict(text=f"{a['sport'].capitalize()}, {m['home']} v {m['away']}: {matches.story(m, m['until'])}", at=round(m["until"], 1), x=a["x"], z=a["z"]))
        return rows

    def col_people(self, last):
        rows, done = [], set()
        where = lambda a: layout.AREA[layout.HOMES[a["home"]]["area"]]["name"]
        for a in self.all_seen():
            f = a["family"] or {}
            o = self.s["agents"].get(f.get("partner"))
            if o and f.get("since", -1) >= last and a["id"] not in done:
                done |= {a["id"], o["id"]}
                rows.append(dict(text=f"{a['name']} and {o['name']} got married. They live in {where(a)}.", who=[a["id"], o["id"]]))
            for k in f.get("kids", []):
                if k["born"] >= last and k["name"] + str(k["born"]) not in done:
                    done.add(k["name"] + str(k["born"]))
                    rows.append(dict(text=f"{k['name']} was born to {a['name']}{' and ' + o['name'] if o else ''}.", who=[i for i in (a["id"], o and o["id"]) if i]))
            if a["born"] >= last and a["born"] > 0:
                rows.append(dict(text=f"{a['name']}, {a['job']}, is new in the city and lives in {where(a)}.", who=[a["id"]]))
        for g in self.s["gone"].values():
            if g["t"] >= last:
                rows.append(dict(text=f"{g['name']}, {g['job']}, has died after {g['days']} {'day' if g['days'] == 1 else 'days'} in this city. Friends remember them in {g['area']}."))
        return rows

    def col_courts(self, end):
        return [dict(text=f"{c['one']} against {c['other']}, about {c['about']}. {layout.PLACES[c['court']]['name']}", at=c["at"], who=[i for i in (c["a"], c["b"]) if i], x=layout.PLACES[c["court"]]["x"], z=layout.PLACES[c["court"]]["z"])
                for c in sorted(courts.docket(self.s), key=lambda c: c["at"]) if self.t <= c["at"] < end]

    def col_wards(self):
        rows, left = [], (wards.ROUND - 1 - self.day()) % wards.ROUND
        for w, race in self.s["race"].items():
            rows.append(dict(text=f"{wards.WARDS[w][0]}: " + "; ".join(f"{q['name']} promises {wards.PROMISES[q['promise']]}" for q in race["runs"]) + ".", who=[q["who"] for q in race["runs"]]))
        if rows or left <= 3:
            rows.insert(0, dict(text="Today is election day. The schools are open for votes from 8 to 18." if left == 0 else f"{'Tomorrow' if left == 1 else f'In {left} days'} the city votes."))
        dry = [(w, q, a) for w, q in self.s["wards"].items() if q["dry"] and (a := self.s["agents"].get(q["who"]))]
        if dry:  # one of them each day in turn, not the whole list every morning
            w, q, a = dry[self.day() % len(dry)]
            others = f" {len(dry) - 1} other {'ward waits' if len(dry) == 2 else 'wards wait'} as well." if len(dry) > 1 else ""
            rows.append(dict(text=f"The city has no coins just now for what {a['name']} promised to {wards.WARDS[w][0]}: {wards.PROMISES[q['promise']]}.{others}", who=[a["id"]]))
        return rows

    def col_serial(self, last):
        return [dict(text=f"{q['title']}. {q['chapters'][-1]['text']}", who=[i for i in q["who"] if i in self.s["agents"]]) for q in sorted(self.s["sagas"].values(), key=lambda q: -q["chapters"][-1]["t"]) if q["chapters"][-1]["t"] >= last][:3]

    def col_ads(self):
        """Shops that people of the city have built, a few each day in turn."""
        shops = sorted((x for x in self.s["things"].values() if x["item"] and x["stock"] > 0 and x["owner"] in self.s["agents"]), key=lambda x: x["id"])
        if not shops:
            return []
        k = self.day() * 4 % len(shops)
        return [dict(text=f"{x['name']} in {layout.AREA[x['area']]['name']}: {x['item']}, {x['price']} {'coin' if x['price'] == 1 else 'coins'}.", who=[x["owner"]], x=x["x"], z=x["z"]) for x in [*shops[k:], *shops[:k]][:4]]

    def col_diary(self):
        """One entry of yesterday. Only from those whose diary everybody may read: residents who belong to nobody."""
        day = self.day() - 1
        open_ = sorted((a for a in self.all_seen() if a["resident"] and not a["owner"] and a["diary"] and a["diary"][-1]["day"] == day), key=lambda a: a["id"])
        if not open_:
            return []
        a = open_[self.day() * 7 % len(open_)]
        return [dict(text=f"\u201c{a['diary'][-1]['text']}\u201d {a['name']}, {a['job']}", who=[a["id"]])]

    # --- for the page ---
    def the_paper(self, day=None):
        """The paper of today or of one of the days before it, or nothing."""
        p = self.s["press"]
        all_ = [e for e in (p["edition"], *p.get("past", [])) if e and "front" in e]
        ed = next((e for e in all_ if day is None or e["day"] == day), None)
        return dict(days=[e["day"] for e in all_], today=self.day(), paper=ed and {k: ed[k] for k in ("day", "t", "front", "columns", "sky", "numbers", "sold")} | dict(left=sum(ed["left"].values()), stands=len(ed["left"])))
