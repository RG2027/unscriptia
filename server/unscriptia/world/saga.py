"""Stories that go on for weeks: somebody wants something, and nobody knows yet how it ends.

Nothing in them is made up and nothing is pushed. The city looks at a few of its people, and every evening a chapter says what really came nearer or went away.
Only people who have no owner are followed: what the agents of others think and do in private is nobody's business.
"""
from . import career, courts, layout, life, social
from .prices import rs

RUNNING, KEPT, LONG = 3, 10, 30  # stories at a time, finished ones that are kept, and the days after which a story ends open
CHAPTERS = 24
BASE = 1440


def theirs(name):
    return name.replace("of my own", "of their own")


def pair(s, q):
    return [s["agents"].get(i) for i in q["who"]]


class Sagas:
    """Mixed into the engine."""

    def followed(self, a):
        return bool(a) and not a["owner"] and not a["ai"] and not a.get("hidden") and life.adult(a) and not a["stopped"]

    def saga(self, q, text=None, over=False, **new):
        q = {**q, **new, "chapters": [*q["chapters"], *([dict(t=round(self.t, 1), text=text)] if text else [])][-CHAPTERS:], "over": round(self.t, 1) if over else None}
        self.emit("saga", None, dict(saga=q))
        return q

    def tell_on(self):
        """Every morning: what came of yesterday, in every story, and a new story when one has ended."""
        live = [q for q in self.s["sagas"].values() if not q["over"]]
        for q in live:
            getattr(self, "saga_" + q["kind"])(q)
        done = sorted((q for q in self.s["sagas"].values() if q["over"]), key=lambda q: q["over"])
        for q in done[:-KEPT]:
            self.emit("saga", None, dict(saga=None, id=q["id"]))
        live = [q for q in self.s["sagas"].values() if not q["over"]]
        if len(live) < RUNNING and (new := self.next_saga({i for q in live for i in q["who"]}, {q["kind"] for q in live}, {i for q in done[-4:] for i in q["who"]})):
            kind, who, name, text, mark = new
            self.saga(dict(id=self.new_id("q"), kind=kind, who=[a["id"] for a in who], title=name, began=round(self.t, 1), mark=mark, chapters=[]), text)

    def next_saga(self, taken, kinds, lately):
        """Something open that is worth following, of a kind that is not told already."""
        folk = [a for a in self.s["agents"].values() if self.followed(a) and a["id"] not in taken and a["id"] not in lately]
        found = []
        for a in folk:
            f = social.first(a)
            if c := self.case_of(a):
                if c["over"] is None and a["id"] in (c["a"], c["b"]):
                    found.append(("law", [a], f"{courts.title(c)}", f"{courts.title(c)}, about {c['about']}. {c['law'][1]} has taken the case, and nobody knows how it ends.", c["id"]))
            if a["homeless"] or a["debt"] >= 600:
                found.append(("feet", [a], f"{f} starts again", f"{f} {'has no room any more' if a['homeless'] else 'owes ' + rs(a['debt'])} and has {rs(a['money'])}. {f} says: this is not how it ends.", a["money"]))
            if (p := a["project"]) and p["coins"] - a["money"] >= 1200:  # what is nearly there is no long story
                found.append(("wish", [a], f"{f} and {theirs(p['name'])}", f"{f} wants one thing: {theirs(p['name'])}. It costs {rs(p['coins'])}, and there is {rs(a['money'])}.", a["money"]))
            if a["job"] in career.RANKS and a["rank"] < 2 and a["boss"] >= 66 and (self.t - a["job_t"]) / BASE / self.minute > 5:
                goal = career.RANKS[a["job"]][a["rank"]]
                found.append(("rise", [a], f"{f} wants to be {goal}", f"{f}, {career.title(a) or a['job']}, comes in time every day and counts. One day they will have to say {goal}.", a["boss"]))
            for i, x in a["opinions"].items():
                o = self.s["agents"].get(i)
                if not self.followed(o) or o["id"] in taken | lately or a["id"] > o["id"]:
                    continue
                low, high = sorted((x["score"], social.score(o, a)))
                if low >= 5 and not self.partner(a) and not self.partner(o):
                    found.append(("love", [a, o], f"{f} and {social.first(o)}", f"{f} and {social.first(o)} are seen together more and more. Friends, they say. The neighbours smile.", low + high))
                if low <= -3:
                    found.append(("feud", [a, o], f"{f} against {social.first(o)}", f"{f} and {social.first(o)} do not greet each other. {f} says it was {social.first(o)}, and {social.first(o)} says it was {f}.", low + high))
        fresh = [q for q in found if q[0] not in kinds] or found
        return self.r.choice(sorted(fresh, key=lambda q: (q[0], q[2]))) if fresh else None

    def old(self, q):
        return (self.t - q["began"]) / BASE / self.minute >= LONG

    def left(self, q, folk):
        """Somebody of the story is not here any more."""
        if all(folk):
            return False
        self.saga(q, "Here the story breaks off. One of them does not live in the city any more.", True)
        return True

    # --- the kinds of stories: one chapter, if something changed ---
    def saga_wish(self, q):
        a, = folk = pair(self.s, q)
        if self.left(q, folk):
            return
        f, p, was, now = social.first(a), a["project"], q["mark"], a["money"]
        if not p:
            made = next((x for x in self.s["things"].values() if x["owner"] == a["id"] and x["name"] in q["title"]), None)
            return self.saga(q, f"There it is: {made['name']}. {f} walked round it three times and told nobody how long it took." if made else f"{f} has let go of it. Some wishes become others.", True)
        if self.old(q):
            return self.saga(q, f"{f} still saves. {rs(p['coins'] - now if p['coins'] > now else 0)} to go. We leave {f} here, and look in again one day.", True)
        if abs(now - was) >= 4:
            self.saga(q, f"{rs(now - was)} more than last time. {rs(max(0, p['coins'] - now))} to go." if now > was else f"A bad day: {rs(was - now)} less. {rs(p['coins'] - now)} to go, and {f} counts again.", mark=now)

    def saga_love(self, q):
        folk = a, o = pair(self.s, q)
        if self.left(q, folk):
            return
        f, g, both = social.first(a), social.first(o), social.score(a, o) + social.score(o, a)
        if self.partner(a) is o:
            return self.saga(q, f"{f} and {g} are getting married. The neighbours say they always knew.", True)
        if self.partner(a) or self.partner(o):
            return self.saga(q, f"{f if self.partner(a) else g} married somebody else. {g if self.partner(a) else f} went to the wedding and smiled.", True)
        if min(social.score(a, o), social.score(o, a)) < 1:
            return self.saga(q, f"It is over before it began. {f} and {g} take different ways home now.", True)
        if self.old(q):
            return self.saga(q, f"{f} and {g} are friends, the best there are. Perhaps that is the whole story.", True)
        if abs(both - q["mark"]) >= 2:
            self.saga(q, self.r.choice((f"They laughed so loudly that the whole platform turned round.", f"{f} waited for {g} for half an hour and did not say so.", f"{g} knows by now how {f} takes tea.")) if both > q["mark"]
                      else self.r.choice((f"A wrong word. {f} looked at the sea, {g} looked at the clock.", f"Today they talked about the weather. That is a bad sign.")), mark=both)

    def saga_feud(self, q):
        folk = a, o = pair(self.s, q)
        if self.left(q, folk):
            return
        f, g, both = social.first(a), social.first(o), social.score(a, o) + social.score(o, a)
        if min(social.score(a, o), social.score(o, a)) >= 0:
            return self.saga(q, f"{f} and {g} drank tea together. Nobody asked who had begun.", True)
        if self.old(q):
            return self.saga(q, f"{f} and {g} still cross the street when they see each other. Some stories have no end, only a street.", True)
        if abs(both - q["mark"]) >= 2:
            self.saga(q, f"Something has moved: {f} nodded, and {g} nearly did." if both > q["mark"] else f"It has got worse. {g} told somebody, and somebody told {f}.", mark=both)

    def saga_rise(self, q):
        a, = folk = pair(self.s, q)
        if self.left(q, folk):
            return
        f, goal = social.first(a), q["title"].split(" wants to be ")[-1]
        if career.title(a) == goal:
            return self.saga(q, f"It is on the door since this morning: {goal}. {f} was there before everybody, as always.", True)
        if goal not in career.RANKS.get(a["job"], ()):
            return self.saga(q, f"{f} has other work now: {a['job']}. The old door has another name on it.", True)
        if self.old(q):
            return self.saga(q, f"Another month, and no word from above. {f} comes in time all the same.", True)
        if abs(a["boss"] - q["mark"]) >= 6:
            self.saga(q, self.r.choice((f"The boss said a good word, and {f} pretended not to hear it.", f"{f} opened the door before the boss did, for the third time.", f"Somebody was ill, and {f} did the work of two.")) if a["boss"] > q["mark"] else f"{f} came late, and the boss looked at the clock for a long time.", mark=a["boss"])

    def saga_feet(self, q):
        a, = folk = pair(self.s, q)
        if self.left(q, folk):
            return
        f, was, now = social.first(a), q["mark"], a["money"]
        if not a["homeless"] and a["debt"] < 300 and now >= 1500:
            return self.saga(q, f"{f} has a room, no debts and {rs(now)}. The first night {f} slept with the window open.", True)
        if self.old(q):
            return self.saga(q, f"{f} is still on the way. It is longer than anybody said.", True)
        if abs(now - was) >= 4:
            self.saga(q, f"A day's work, {rs(now)} in the pocket{', and still no room' if a['homeless'] else f', {a_debt(a)}'}." if now > was else f"Down to {rs(now)}. {f} walks instead of taking the train.", mark=now)

    def saga_law(self, q):
        a, = folk = pair(self.s, q)
        if self.left(q, folk):
            return
        c, f = self.s["cases"].get(q["mark"]), social.first(a)
        if not c:
            return self.saga(q, "The file is closed.", True)
        if c["over"]:
            return self.saga(q, f"{c['judge'][1]} has decided: {c['over']['text']}. {f} stood on the steps for a while before going home.", True)
        if c["put_off"] > q.get("put_off", 0):
            self.saga(q, f"Put off. The next hearing is at the {layout.PLACES[c['court']]['name']}, and {f} has learnt the way there by heart.", put_off=c["put_off"])

    def sagas(self):
        """For the page: the running ones first, the last chapter on top."""
        name = lambda i: dict(id=i if i in self.s["agents"] else None, name=self.s["agents"][i]["name"] if i in self.s["agents"] else "somebody who left")
        rows = sorted(self.s["sagas"].values(), key=lambda q: (q["over"] is not None, -(q["over"] or q["began"])))
        return [dict(id=q["id"], title=q["title"], who=[name(i) for i in q["who"]], began=q["began"], days=int(((q["over"] or self.t) - q["began"]) / BASE / self.minute) + 1, over=q["over"], chapters=list(reversed(q["chapters"]))) for q in rows][:8]


def a_debt(a):
    return f"and {rs(a['debt'])} of it belongs to somebody else" if a["debt"] else "and no debts any more"
