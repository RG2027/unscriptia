"""World state, and the only function that may change it: apply(event).

The state is plain JSON and is always the sum of the events, so replay and restart are exact.
"""
import copy

from . import layout, move, streets

NEEDS = ("food", "rest", "company", "purpose")
DRAIN = dict(food=100 / 11000, rest=100 / 12000, company=100 / 7000, purpose=100 / 12000)
GAIN = {"sleep": dict(rest=100 / 3600), "sit": dict(rest=100 / 3000), "talk": dict(company=100 / 160), "rough": dict(rest=100 / 7000), "hospital": dict(rest=100 / 3600), "jail": dict(rest=100 / 9000),
        "work": dict(purpose=100 / 1500), "build": dict(purpose=100 / 300)}
MEMORIES, LINES, DIARY = 90, 40, 120


def new_state(older=False):
    """An empty world. Older ones began with the shops of the old town as well."""
    return dict(seq=0, t=0.0, agents={}, things={}, skills={}, offers={}, meetings={}, news=[], bonds={}, dates={}, day=0,
                weather="clear", paused=False,
                shops={k: dict(item=i, price=p, stock=s, till=t) for k, (i, p, s, t) in {**layout.SHOPS, **(move.SHOPS if older else {})}.items()})


def upgrade(s):
    """Adds what older saved worlds do not have yet."""
    s.setdefault("bonds", {})
    s.setdefault("dates", {})
    s.setdefault("day", 0)
    for k, (item, price, stock, till) in layout.SHOPS.items():  # areas that were built later
        s["shops"].setdefault(k, dict(item=item, price=price, stock=stock, till=till))
    for a in s["agents"].values():
        _slow(a)
    return s


def _slow(a):
    a.setdefault("diary", [])
    a.setdefault("project", None)
    a.setdefault("unpaid", 0)
    a.setdefault("plan", "")
    a.setdefault("job_t", a["born"])
    a.setdefault("debt", 0)
    a.setdefault("homeless", False)
    a.setdefault("record", [])
    a.setdefault("ticket", None)
    a.setdefault("kitchen_t", None)
    a.setdefault("empty_since", None)
    a.setdefault("intent", "")
    a.setdefault("stopped", False)


def clamp(v, lo=0.0, hi=100.0):
    return max(lo, min(hi, v))


def needs_at(a, t):
    dt = max(0.0, t - a["needs_t"])
    kind = a["act"]["kind"]
    out = {}
    for n in NEEDS:
        rate = GAIN.get(kind, {}).get(n)
        if rate is None:
            rate = -DRAIN[n] * (.35 if kind in ("sleep", "rough", "hospital", "stopped") else 1)
        out[n] = clamp(a["needs"][n] + rate * dt)
    return out


def pos_at(a, t):
    act = a["act"]
    if act["kind"] == "walk":
        return layout.along(act["path"], streets.distance(act.get("waits"), act["speed"], max(0.0, t - act["t0"])))
    return act["x"], act["z"], act.get("face", 0.0)


def _settle(a, t):
    was, since = a["needs"]["food"], a["needs_t"]
    a["needs"], a["needs_t"] = needs_at(a, t), t
    if a["needs"]["food"] <= 0 and a.get("empty_since") is None:  # when exactly the stomach was empty
        a["empty_since"] = min(t, since + was / DRAIN["food"])


def apply(s, ev):
    """Fold one event into the state. Deterministic: no clock, no random numbers."""
    s["seq"], s["t"] = ev["seq"], max(s["t"], ev["t"])
    d, t, a = ev["data"], ev["t"], s["agents"].get(ev.get("agent"))
    handler = _HANDLERS.get(ev["type"])
    if handler and (a or ev["type"] in _WORLD or ev["type"] == "agent_added"):
        handler(s, a, d, t, ev)


def _agent_added(s, a, d, t, ev):
    s["agents"][ev["agent"]] = copy.deepcopy(d["agent"])
    _slow(s["agents"][ev["agent"]])


def _agent_removed(s, a, d, t, ev):
    s["agents"].pop(ev["agent"], None)
    s["offers"] = {k: o for k, o in s["offers"].items() if ev["agent"] not in (o["from"], o["to"])}
    for other in s["agents"].values():
        other["opinions"].pop(ev["agent"], None)
    s["bonds"] = {k: b for k, b in s["bonds"].items() if ev["agent"] not in k.split("|")}
    s["dates"] = {k: x for k, x in s["dates"].items() if ev["agent"] not in (x["a"], x["b"])}


def _agent_edited(s, a, d, t, ev):
    for k in ("mode", "goal", "hidden"):
        if k in d:
            a[k] = d[k]


def _walk(s, a, d, t, ev):
    _settle(a, t)
    a["act"] = dict(kind="walk", path=d["path"], speed=d["speed"], t0=t, until=d["until"], label=d["label"], place=d.get("place"),
                    next=d.get("next") or [], **{k: d[k] for k in ("waits", "by") if d.get(k)})
    a["queue"] = d.get("queue", [])


def _act(s, a, d, t, ev):
    _settle(a, t)
    a["act"] = {k: d.get(k) for k in ("kind", "x", "z", "face", "pose", "anim", "until", "label", "place", "with", "thing")}
    if d.get("ride"):
        a["act"]["ride"] = d["ride"]
    a["act"]["next"] = d.get("next") or []
    a["act"]["t0"] = t
    a["queue"] = d.get("queue", [])


def _mood(s, a, d, t, ev):
    a["mood"] = d["mood"]


def _say(s, a, d, t, ev):
    a["lines"] = (a["lines"] + [dict(t=t, to=d.get("to"), text=d["text"], ai=d.get("ai", False))])[-LINES:]


def _money(s, a, d, t, ev):
    """Move coins between agents, tills and shops. Nothing is made or lost."""
    n = d["amount"]
    if d.get("why") == "wages" and a:
        a["unpaid"] = 0
    for key, sign in ((d["from"], -1), (d["to"], 1)):
        if key in s["agents"]:
            s["agents"][key]["money"] += sign * n
        elif key in s["shops"]:
            s["shops"][key]["till"] += sign * n


def _item(s, a, d, t, ev):
    n = d.get("qty", 1)
    for key, sign in ((d.get("from"), -1), (d.get("to"), 1)):
        if key in s["agents"]:
            inv = s["agents"][key]["items"]
            inv[d["item"]] = inv.get(d["item"], 0) + sign * n
            if inv[d["item"]] <= 0:
                inv.pop(d["item"])
        elif key in s["shops"]:
            s["shops"][key]["stock"] += sign * n
        elif key in s["things"]:
            s["things"][key]["stock"] += sign * n


def _ate(s, a, d, t, ev):
    _settle(a, t)
    a["needs"]["food"] = clamp(a["needs"]["food"] + d["value"])
    a["empty_since"] = None
    if d.get("free"):
        a["kitchen_t"] = t


def _debt(s, a, d, t, ev):
    a["debt"] = max(0, a["debt"] + d["amount"])


def _room(s, a, d, t, ev):
    a["homeless"] = d["homeless"]


def _ticket(s, a, d, t, ev):
    a["ticket"] = None if d.get("used") else {k: d[k] for k in ("to", "from", "name", "fare")}


def _offence(s, a, d, t, ev):
    a["record"] = (a["record"] + [dict(t=t, what=d["what"], text=d["text"], fine=d["fine"], jail=d["jail"])])[-20:]


def _stopped(s, a, d, t, ev):
    """The people who run the city stopped this agent, or let it go on."""
    a["stopped"] = d["stopped"]


def _boost(s, a, d, t, ev):
    _settle(a, t)
    a["needs"][d["need"]] = clamp(a["needs"][d["need"]] + d["value"])


def _mind(s, a, d, t, ev):
    a["thought"], a["thought_t"] = d.get("thought", ""), t
    a["intent"] = d.get("next", "")
    if d.get("goal"):
        a["goal"], a["goal_from_guide"] = d["goal"], bool(d.get("guided"))


def _memory(s, a, d, t, ev):
    a["memories"].append(dict(t=t, text=d["text"], weight=d.get("weight", 1), guide=d.get("guide", False), **({"quiet": True} if d.get("quiet") else {})))
    if len(a["memories"]) > MEMORIES:
        a["memories"].remove(min(a["memories"][:-15], key=lambda m: (m["weight"], m["t"])))


def _opinion(s, a, d, t, ev):
    o = a["opinions"].setdefault(d["about"], dict(score=0, note="", met=0))
    o["score"] = int(clamp(o["score"] + d["change"], -10, 10))
    o["note"], o["met"], o["t"] = d.get("note") or o["note"], o["met"] + 1, t


def _bond(s, a, d, t, ev):
    k = "|".join(sorted((ev["agent"], d["with"])))
    if d["kind"]:
        s["bonds"][k] = dict(kind=d["kind"], since=t)
    else:
        s["bonds"].pop(k, None)


def _new_day(s, a, d, t, ev):
    s["day"] = d["day"]


def _date(s, a, d, t, ev):
    s["dates"][d["id"]] = dict(d)


def _date_over(s, a, d, t, ev):
    s["dates"].pop(d["id"], None)


def _project(s, a, d, t, ev):
    a["project"] = d["project"]


def _job(s, a, d, t, ev):
    a["job"], a["unpaid"], a["job_t"] = d["job"], 0, t


def _unpaid(s, a, d, t, ev):
    a["unpaid"] += 1


def _diary(s, a, d, t, ev):
    a["diary"] = (a["diary"] + [dict(day=d["day"], text=d["text"])])[-DIARY:]
    a["plan"] = d.get("plan", "")


def _owner_msg(s, a, d, t, ev):
    a["inbox"] = (a["inbox"] + [dict(t=t, who=d["who"], text=d["text"])])[-LINES:]
    if d["who"] == "owner":
        a["command"], a["heard"] = d["text"], False
    else:
        a["heard"] = True


def _command_done(s, a, d, t, ev):
    a["command"] = ""


def _model_reply(s, a, d, t, ev):
    a["calls"] += 1
    a["cost"] = round(a["cost"] + (d.get("cost") or 0), 8)


def _thing_added(s, a, d, t, ev):
    s["things"][d["thing"]["id"]] = copy.deepcopy(d["thing"])


def _thing_changed(s, a, d, t, ev):
    if d["id"] in s["things"]:
        s["things"][d["id"]].update(d["set"])


def _thing_removed(s, a, d, t, ev):
    s["things"].pop(d["id"], None)


def _skill_added(s, a, d, t, ev):
    s["skills"][d["skill"]["id"]] = copy.deepcopy(d["skill"])


def _skill_learned(s, a, d, t, ev):
    if d["id"] not in a["skills"]:
        a["skills"].append(d["id"])


def _offer(s, a, d, t, ev):
    s["offers"][d["id"]] = {"id": d["id"], "from": ev["agent"], "to": d["to"], "text": d["text"], "club": d.get("club"), "state": "open"}


def _offer_answer(s, a, d, t, ev):
    o = s["offers"].get(d["id"])
    if o:
        o["state"] = "agreed" if d["yes"] else "refused"
        club = s["things"].get(o.get("club"))
        if d["yes"] and club and o["to"] not in club["members"]:
            club["members"].append(o["to"])


def _meeting(s, a, d, t, ev):
    s["meetings"][d["id"]] = dict(d, by=ev["agent"])


def _meeting_over(s, a, d, t, ev):
    s["meetings"].pop(d["id"], None)


def _news(s, a, d, t, ev):
    s["news"] = (s["news"] + [dict(t=t, text=d["text"], agent=ev.get("agent"))])[-30:]


def _moved(s, a, d, t, ev):
    """The old town is gone: homes, plots, shops and people now stand on the real map (see move.py)."""
    for k, new in d["agents"].items():
        if k in s["agents"]:
            s["agents"][k].update(copy.deepcopy(new))
    s["things"] = {k: dict(x, **d["things"][k]) for k, x in s["things"].items() if k in d["things"]}
    s["shops"] = {**{k: x for k, x in s["shops"].items() if k not in move.PLACE}, **copy.deepcopy(d["shops"])}
    for name in ("meetings", "dates"):
        for k, new in d[name].items():
            if k in s[name]:
                s[name][k].update(new)
    s["moved"] = t


def _weather(s, a, d, t, ev):
    s["weather"] = d["weather"]


def _paused(s, a, d, t, ev):
    s["paused"] = d["paused"]


_WORLD = {"moved", "weather", "paused", "news", "thing_changed", "thing_removed", "meeting_over", "money", "item", "date", "date_over", "new_day"}
_HANDLERS = {n[1:]: f for n, f in list(globals().items())
             if n.startswith("_") and callable(f) and n not in ("_settle", "_slow")}

# What strangers may see. Anything not listed here is private.
PUBLIC_AGENT = ("id", "name", "sentence", "look", "gait", "house", "home", "job", "dream", "backstory", "traits",
                "mood", "act", "born", "resident", "ai", "skills", "homeless", "stopped")
PUBLIC_EVENTS = {
    "agent_added": ("agent",), "agent_removed": (), "walk": ("path", "speed", "until", "label", "place", "waits", "by", "next"),
    "act": ("kind", "x", "z", "face", "pose", "anim", "until", "label", "place", "with", "thing", "ride", "next"),
    "ticket": ("to", "from", "name", "fare", "used"), "offence": ("what", "text", "fine", "jail", "by"), "room": ("homeless",), "stopped": ("stopped",),
    "say": ("to", "text", "ai"), "mood": ("mood",), "money": ("from", "to", "amount", "why"), "ate": ("item",),
    "item": ("from", "to", "item", "qty"), "thing_added": ("thing",), "thing_changed": ("id", "set"),
    "thing_removed": ("id",), "skill_added": ("skill",), "skill_learned": ("id",), "attempt": ("name", "ok", "reason"),
    "meeting": ("id", "text", "at", "place", "x", "z"), "meeting_over": ("id",), "news": ("text",), "weather": ("weather",),
    "paused": ("paused",), "ai": ("ai",), "bond": ("with", "name", "kind", "was"), "job": ("job", "was"),
}


def _ai(s, a, d, t, ev):
    a["ai"] = d["ai"]


_HANDLERS["ai"] = _ai


def public_agent(a):
    return {k: a[k] for k in PUBLIC_AGENT if k in a}


def public_event(ev):
    """The version of an event that strangers may see, or None."""
    fields = PUBLIC_EVENTS.get(ev["type"])
    if fields is None:
        return None
    d = {k: ev["data"][k] for k in fields if k in ev["data"]}
    if ev["type"] == "agent_added":
        d = dict(agent=public_agent(ev["data"]["agent"]))
    return dict(seq=ev["seq"], t=round(ev["t"], 2), type=ev["type"], agent=ev.get("agent"), data=d)


def public_state(s, t):
    hidden = {k for k, a in s["agents"].items() if a.get("hidden")}
    return dict(seq=s["seq"], t=t, weather=s["weather"], paused=s["paused"], things=s["things"], skills=s["skills"],
                meetings=s["meetings"], shops=s["shops"], news=s["news"][-12:],
                agents={k: public_agent(a) for k, a in s["agents"].items() if k not in hidden})
