"""World state, and the only function that may change it: apply(event).

The state is plain JSON and is always the sum of the events, so replay and restart are exact.
"""
import copy

from . import feelings, habits, layout, move, prices, streets

NEEDS = ("food", "rest", "company", "purpose")
DRAIN = dict(food=100 / 11000, rest=100 / 12000, company=100 / 7000, purpose=100 / 12000)
GAIN = {"sleep": dict(rest=100 / 3600), "sit": dict(rest=100 / 3000), "talk": dict(company=100 / 160), "along": dict(company=100 / 600), "rough": dict(rest=100 / 7000), "hospital": dict(rest=100 / 3600), "jail": dict(rest=100 / 9000),
        "work": dict(purpose=100 / 1500), "build": dict(purpose=100 / 300)}
MEMORIES, LINES, DIARY = 90, 40, 120
PAPERS = 6  # so many papers of the days before can still be read


def new_state(older=False, coins=False):
    """An empty world. Older ones began with the shops of the old town as well, and counted in coins: see _rupees."""
    less = prices.COIN if coins else 1
    return dict(seq=0, t=0.0, agents={}, things={}, skills={}, offers={}, meetings={}, news=[], bonds={}, dates={}, day=0,
                life=None, festival=None, land={}, gone={}, wards={}, race={}, cases={}, troubles={}, late={}, press=dict(stories={}, edition=None), sagas={}, films={}, rupees=None if coins else 0,
                weather="clear", air=None, paused=False,
                shops={**{k: dict(item=i, price=p, stock=s, till=t // less) for k, (i, p, s, t) in layout.SHOPS.items()}, **({k: dict(item=i, price=p, stock=s, till=t) for k, (i, p, s, t) in move.SHOPS.items()} if older else {})})


def upgrade(s):
    """Adds what older saved worlds do not have yet."""
    s.setdefault("bonds", {})
    s.setdefault("dates", {})
    s.setdefault("day", 0)
    for k, v in (("life", None), ("festival", None), ("land", {}), ("gone", {}), ("air", None), ("wards", {}), ("race", {}), ("cases", {}), ("troubles", {}), ("late", {}), ("press", dict(stories={}, edition=None)), ("sagas", {}), ("films", {}), ("rupees", None)):
        s.setdefault(k, v)
    for m in s["meetings"].values():
        _planned(m)
    for k, (item, price, stock, till) in layout.SHOPS.items():  # areas that were built later
        s["shops"].setdefault(k, dict(item=item, price=price, stock=stock, till=till if s["rupees"] is not None else till // prices.COIN))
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
    a.setdefault("wins", 0)
    a.setdefault("ticket", None)
    a.setdefault("kitchen_t", None)
    a.setdefault("empty_since", None)
    a.setdefault("intent", "")
    a.setdefault("stopped", False)
    a.setdefault("health", 100.0)
    a.setdefault("safe", 0.0)
    a.setdefault("hurts", [])
    a.setdefault("certs", [])
    a.setdefault("study", None)
    a.setdefault("flat", None)
    a.setdefault("family", None)
    a.setdefault("tasks", [])
    a.setdefault("heart", dict(v={}, keep=[]))  # what they feel (heart.py): strength, since when, why; and the hurts they carry
    a["inner"] = {**feelings.inner(), **a.get("inner", {})}
    a.setdefault("rank", 0)  # how far up in their trade (career.py)
    a.setdefault("rank_t", 0.0)
    a.setdefault("title", "")
    a["screen"] = {**dict(small=0, big=0, lead=0, fame=0), **a.get("screen", {})}  # the roles they have played, and how well known that made them (bolly.py)
    a["read"] = {**dict(paper=None, tv=None, seen=[], kind=None), **a.get("read", {})}  # which paper and which news they saw last, and what stayed (press.py)
    a.setdefault("why", "")
    a.setdefault("boss", 60)
    a.setdefault("shift", None)
    a.setdefault("ill", None)  # what they have (body.py), since when, until when, and if a doctor has seen it
    a.setdefault("fit", 45.0)
    a.setdefault("loan", None)  # from the bank (bank.py)
    a.setdefault("car", None)
    a.setdefault("short", 0)  # short nights in a row
    if "habits" not in a:
        a["habits"] = habits.born_with(a)


def _planned(m):
    """What older meetings do not have yet."""
    m.setdefault("name", "")
    m.setdefault("kind", "gathering")
    m.setdefault("until", m["at"] + 400)
    m.setdefault("price", 0)
    m.setdefault("guests", [])
    m.setdefault("players", [])


def step_of(a):
    """What somebody was asked to do and is doing now: the newest open task and its present step, or two times None."""
    k = next((k for k in reversed(a["tasks"]) if k["state"] == "open"), None)
    return (k, k["steps"][k["at"]]) if k else (None, None)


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
    s["land"] = {k: x for k, x in s["land"].items() if x["owner"] != ev["agent"]}
    for other in s["agents"].values():  # nobody stays married to somebody who left
        if other["family"] and other["family"]["partner"] == ev["agent"]:
            other["family"] = dict(other["family"], partner=None)
    for m in s["meetings"].values():
        m["guests"], m["players"] = ([g for g in m[k] if g != ev["agent"]] for k in ("guests", "players"))


def _agent_edited(s, a, d, t, ev):
    for k in ("mode", "goal", "hidden"):
        if k in d:
            a[k] = d[k]


def _walk(s, a, d, t, ev):
    _settle(a, t)
    a["act"] = dict(kind="walk", path=d["path"], speed=d["speed"], t0=t, until=d["until"], label=d["label"], place=d.get("place"),
                    next=d.get("next") or [], **{k: d[k] for k in ("waits", "by", "lead") if d.get(k)})
    a["queue"] = d.get("queue", [])


def _act(s, a, d, t, ev):
    _settle(a, t)
    a["act"] = {k: d.get(k) for k in ("kind", "x", "z", "face", "pose", "anim", "until", "label", "place", "with", "thing")}
    if d.get("up"):  # the height of a platform above the street
        a["act"]["up"] = d["up"]
    if d.get("ride"):
        a["act"]["ride"] = d["ride"]
    a["act"]["next"] = d.get("next") or []
    a["act"]["t0"] = t
    a["queue"] = d.get("queue", [])


def _mood(s, a, d, t, ev):
    a["mood"], a["why"] = d["mood"], d.get("why", "")


def _race(s, a, d, t, ev):
    if d["runs"]:
        s["race"][d["ward"]] = dict(runs=d["runs"], at=d["at"], votes={})
    else:
        s["race"].pop(d["ward"], None)


def _vote(s, a, d, t, ev):
    s["race"][d["ward"]]["votes"][a["id"]] = d["for"]


def _elected(s, a, d, t, ev):
    race = s["race"].pop(d["ward"])
    s["wards"][d["ward"]] = dict(who=d["who"], promise=d["promise"], day=d["day"], tally=d["tally"], of=d["of"], votes=race["votes"], dry=False, broken=False)


def _ward(s, a, d, t, ev):
    s["wards"][d["ward"]].update({k: d[k] for k in ("dry", "broken") if k in d})


def _body(s, a, d, t, ev):
    a.update({k: d[k] for k in ("fit", "short") if k in d})


def _ill(s, a, d, t, ev):
    a["ill"] = d["ill"]


def _loan(s, a, d, t, ev):
    a["loan"] = d["loan"]


def _car(s, a, d, t, ev):
    a["car"] = d["car"]


def _habits(s, a, d, t, ev):
    a["habits"] = d["habits"]


def _heart(s, a, d, t, ev):
    h = a["heart"]
    h["v"][d["feel"]] = [round(clamp(feelings.level(h, d["feel"], t) + d["by"]), 1), t, d["why"] or h["v"].get(d["feel"], (0, 0, ""))[2]]
    if drop := d.get("drop"):
        h["keep"] = [k for k in h["keep"] if k["kind"] != drop or k["who"] != d["who"]]
    if d.get("keep"):
        h["keep"] = [*(k for k in h["keep"] if k["kind"] != d["keep"] or k["who"] != d["who"]), dict(kind=d["keep"], text=d["text"], who=d["who"], t=t)][-feelings.KEEPS:]
    h["v"] = {f: v for f, v in h["v"].items() if feelings.level(h, f, t) >= 1}  # what has faded is gone
    h["keep"] = [k for k in h["keep"] if t - k["t"] < feelings.DAYS[k["kind"]] * 24 * feelings.HOUR]


def _inner(s, a, d, t, ev):
    a["inner"].update(d["set"])


def _became(s, a, d, t, ev):
    """Somebody has slowly changed: another trait, and the old one is remembered."""
    a["traits"] = d["traits"]
    a["inner"].update(changed=d["day"], was=dict(was=d["was"], now=d["now"], t=round(t)), lean={})


def _shift(s, a, d, t, ev):
    a["shift"], a["boss"] = d["day"], d.get("boss", a["boss"])


def _say(s, a, d, t, ev):
    a["lines"] = (a["lines"] + [dict(t=t, to=d.get("to"), text=d["text"], ai=d.get("ai", False))])[-LINES:]
    o = s["agents"].get(d.get("to"))
    q = o and step_of(o)[1]  # somebody answered: they have met
    if q and q["kind"] in ("meet", "friend"):
        q["met"] = a["id"]


def _money(s, a, d, t, ev):
    """Move money between agents, tills and shops. Nothing is made or lost."""
    n = d["amount"]
    why = d.get("why") or ""
    if why == "wages" and a:
        a["unpaid"] = 0
    if d["to"] in s["agents"] and (q := step_of(s["agents"][d["to"]])[1]):
        if q["kind"] in ("earn", "save") and why.startswith(("wages", "bought", "customers", "prize", "tickets")):
            q["got"] = q.get("got", 0) + n
        if q["kind"] == "work" and why == "wages":
            q["got"] = q.get("got", 0) + 1
    if d["from"] in s["agents"] and why == "a gift" and (q := step_of(s["agents"][d["from"]])[1]) and q["kind"] == "give" and d["to"] == q["target"]:
        q["got"] = q.get("got", 0) + n
    for key, sign in ((d["from"], -1), (d["to"], 1)):
        if key in s["agents"]:
            s["agents"][key]["money"] += sign * n
        elif key in s["shops"]:
            s["shops"][key]["till"] += sign * n


def _item(s, a, d, t, ev):
    n = d.get("qty", 1)
    if d.get("to") in s["agents"] and (q := step_of(s["agents"][d["to"]])[1]) and q["kind"] == "buy" and q["target"] in ("", d["item"], d.get("from")):
        q["got"] = q.get("got", 0) + n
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
    q = step_of(a)[1]
    if q and q["kind"] == "eat" and d["item"] != "hospital food":
        q["got"] = 1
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


def _case(s, a, d, t, ev):
    """A case at a court, as it stands now. Without one: it is so old that the city forgets it."""
    if d["case"]:
        s["cases"][d["case"]["id"]] = d["case"]
    else:
        s["cases"].pop(d["id"], None)


def _cleared(s, a, d, t, ev):
    """The court found somebody not guilty: the entry stays, and says so."""
    for r in reversed(a["record"]):
        if r["what"] == d["what"] and "cleared" not in r:
            r["cleared"] = True
            r["text"] += ", but the court found them not guilty"
            return


def _fair(s, a, d, t, ev):
    a["unpaid"] = 0


def _bar(s, a, d, t, ev):
    a["wins"] = d["wins"]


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
    a["rank"], a["title"] = 0, ""


def _rank(s, a, d, t, ev):
    a["rank"], a["rank_t"], a["title"] = d["rank"], t, d.get("title", "")


def _screen(s, a, d, t, ev):
    a["screen"], a["title"] = d["screen"], d["title"]


def _movie(s, a, d, t, ev):
    """A film of this city as it stands now, or none when it is too old to be kept."""
    if d["film"]:
        s["films"][d["film"]["id"]] = d["film"]
    else:
        s["films"].pop(d["id"], None)


def _saga(s, a, d, t, ev):
    """A long story as it stands now, or none when it is too old to be kept."""
    if d["saga"]:
        s["sagas"][d["saga"]["id"]] = d["saga"]
    else:
        s["sagas"].pop(d["id"], None)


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
    q = a and step_of(a)[1]
    if q and q["kind"] == "build" and d["thing"]["kind"] == q["target"]:
        q["made"] = d["thing"]["id"]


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
    s["offers"][d["id"]] = {"id": d["id"], "from": ev["agent"], "to": d["to"], "text": d["text"], "club": d.get("club"), "state": "open", **({"kind": d["kind"]} if d.get("kind") else {})}
    q = a and step_of(a)[1]
    if q and q["kind"] == "agree":
        q["asked"] = d["id"]


def _offer_answer(s, a, d, t, ev):
    o = s["offers"].get(d["id"])
    if o:
        o["state"] = "agreed" if d["yes"] else "refused"
        club = s["things"].get(o.get("club"))
        if d["yes"] and club and o["to"] not in club["members"]:
            club["members"].append(o["to"])


def _meeting(s, a, d, t, ev):
    s["meetings"][d["id"]] = dict(d, by=ev["agent"], guests=[])
    _planned(s["meetings"][d["id"]])
    q = a and step_of(a)[1]
    if q and q["kind"] == "host":
        q["made"] = d["id"]


def _guest(s, a, d, t, ev):
    """Somebody came to an event."""
    m = s["meetings"].get(d["id"])
    if m and a["id"] not in m["guests"]:
        m["guests"].append(a["id"])
    if m and d.get("play", m["kind"] in ("cricket", "tournament")) and a["id"] not in m["players"]:  # older events do not say it: everybody who came played
        m["players"].append(a["id"])
    q = step_of(a)[1]
    if q and q["kind"] == "attend" and (q["target"] in ("", d["id"], d.get("kind")) or q["target"] in d.get("name", "").lower()):  # another event on the way there does not count
        q["got"] = 1


def _meeting_over(s, a, d, t, ev):
    s["meetings"].pop(d["id"], None)


def _festival(s, a, d, t, ev):
    s["festival"] = {k: d[k] for k in ("id", "name", "from", "until", "stage") if k in d} if d.get("id") else None


# --- a whole life (life.py) ---
def _life(s, a, d, t, ev):
    """The day when these rules began to hold."""
    s["life"] = t
    for k, x in d["agents"].items():
        if k in s["agents"]:
            s["agents"][k].update(certs=list(x["certs"]), money=x["money"], safe=x["safe"], health=100.0)


def _health(s, a, d, t, ev):
    if d["value"] < a["health"]:
        a["hurts"] = (a["hurts"] + [dict(t=t, why=d["why"], left=d["value"])])[-12:]
    a["health"] = d["value"]


def _died(s, a, d, t, ev):
    s["gone"][ev["agent"]] = copy.deepcopy(d["gone"])
    while len(s["gone"]) > 60:
        s["gone"].pop(next(iter(s["gone"])))


def _forgotten(s, a, d, t, ev):
    """The owner does not want to keep what is left of somebody who died."""
    s["gone"].pop(d["id"], None)


def _study(s, a, d, t, ev):
    a["study"] = d["study"]


def _cert(s, a, d, t, ev):
    if d["id"] not in a["certs"]:
        a["certs"].append(d["id"])


def _flat(s, a, d, t, ev):
    a["flat"] = d["flat"]
    a["home"] = d.get("home", a["home"])


def _home(s, a, d, t, ev):
    a["home"] = d["home"]


def _land(s, a, d, t, ev):
    s["land"].pop(str(d["plot"]), None)
    if d["owner"]:
        s["land"][str(d["plot"])] = dict(owner=d["owner"], price=d["price"], t=t)


def _family(s, a, d, t, ev):
    a["family"] = copy.deepcopy(d["family"])


# --- what somebody was asked to do (tasks.py) ---
def _task(s, a, d, t, ev):
    """A new task, or the new state of one that is known."""
    k = copy.deepcopy(d["task"])
    if any(x["id"] == k["id"] for x in a["tasks"]):
        a["tasks"] = [k if x["id"] == k["id"] else x for x in a["tasks"]]
    else:
        a["tasks"] = (a["tasks"] + [k])[-12:]


def _attempt(s, a, d, t, ev):
    q = step_of(a)[1]
    if q and q["kind"] == "try" and d["ok"]:
        q["made"] = True


def _trouble(s, a, d, t, ev):
    s["troubles"][d["trouble"]["id"]] = d["trouble"]
    if key := d["trouble"].get("key"):  # so that one thing in the real Mumbai happens here once
        s["press"]["real"] = [*s["press"].get("real", []), key][-60:]


def _trouble_over(s, a, d, t, ev):
    s["troubles"].pop(d["id"], None)


def _late(s, a, d, t, ev):
    """The trains of a line run late (railway.lateness). It is kept for some hours after they are on time again: trains that started late are still on their way."""
    if d["late"].get("gone"):
        s["late"].pop(d["late"]["id"], None)
    else:
        s["late"][d["late"]["id"]] = d["late"]


def _story(s, a, d, t, ev):
    """A story as it stands now: on its way, on the desk or out. Without one: it is so old that nobody looks for it."""
    if d["story"]:
        s["press"]["stories"][d["story"]["id"]] = d["story"]
    else:
        s["press"]["stories"].pop(d["id"], None)


def _edition(s, a, d, t, ev):
    p, old = s["press"], s["press"]["edition"]
    if old and "front" in old and old["day"] != d["edition"]["day"]:  # the papers of some days before can still be read
        p["past"] = [{**old, "left": {}, "stories": []}, *p.get("past", [])][:PAPERS]
    p["edition"] = d["edition"]


def _read(s, a, d, t, ev):
    """Somebody read the paper or saw the news. With an area: it was the paper of that stand."""
    r, ed = a["read"], s["press"]["edition"]
    r.update({d["how"]: d["day"]}, seen=[*r["seen"], *d["seen"]][-30:], kind=d["kind"] or r["kind"])
    if d.get("area") and ed and ed["left"].get(d["area"]):
        ed["left"][d["area"]] -= 1
        ed["sold"] += 1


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


def _rupees(s, a, d, t, ev):
    """The city goes over from coins to rupees. Everybody keeps what it was worth: a coin is a hundred rupees, in every pocket, till, debt and plan. What is sold gets the price of today."""
    n = prices.COIN
    for a in s["agents"].values():
        a["money"] *= n
        a["debt"] *= n
        if a["loan"]:
            a["loan"] = dict(a["loan"], total=a["loan"]["total"] * n, left=a["loan"]["left"] * n)
        if a["flat"]:
            a["flat"] = dict(a["flat"], price=a["flat"]["price"] * n)
        if a["project"]:
            a["project"] = dict(a["project"], coins=a["project"]["coins"] * n)
        if w := a["inner"].get("wish"):
            a["inner"]["wish"] = dict(w, cost=w["cost"] * n, saved=w["saved"] * n)
        for k in a["tasks"]:
            for x in k["steps"]:
                if x["kind"] in ("earn", "save", "give", "host"):
                    x["amount"] *= n if x["kind"] != "host" else d["entry"]
                    x["got"] = x.get("got", 0) * n
        a["queue"] = prices.worth(a["queue"])
        for k in ("memories", "diary", "lines", "plan", "goal", "thought", "intent", "why", "act", "project", "tasks", "heart", "inner"):
            if k in a:
                a[k] = prices.retold(a[k])
    for x in s["gone"].values():
        x.update(money=x["money"] * n, debt=x["debt"] * n)
    for k, x in s["shops"].items():
        x.update(till=x["till"] * n, price=d["shops"].get(k, x["price"]))
    for k, x in s["things"].items():
        x["price"] = d["things"].get(k, x["price"])
    for x in s["land"].values():
        x["price"] *= n
    for m in s["meetings"].values():
        m["price"] = m.get("price", 0) * d["entry"]
    for c in s["cases"].values():
        c["claim"] *= n
    for q in s["sagas"].values():
        if q["kind"] in ("feet", "wish"):
            q["mark"] *= n
    for k in ("news", "press", "sagas", "cases", "offers"):
        s[k] = prices.retold(s[k])
    s["rupees"] = ev["seq"]


def _weather(s, a, d, t, ev):
    s["weather"] = d["weather"]
    s["air"] = {k: d[k] for k in ("much", "temp", "wind")} if "temp" in d else None  # only the real weather has them


def _paused(s, a, d, t, ev):
    s["paused"] = d["paused"]


_WORLD = {"rupees", "movie", "saga", "story", "edition", "trouble", "trouble_over", "late", "case", "race", "elected", "ward", "moved", "weather", "paused", "news", "thing_changed", "thing_removed", "meeting_over", "money", "item", "date", "date_over", "new_day", "festival", "life", "land", "forgotten", "meeting"}
_HANDLERS = {n[1:]: f for n, f in list(globals().items())
             if n.startswith("_") and callable(f) and n not in ("_settle", "_slow", "_planned")}

# What strangers may see. Anything not listed here is private.
PUBLIC_AGENT = ("id", "name", "sentence", "look", "gait", "house", "home", "job", "dream", "backstory", "traits",
                "title", "mood", "why", "ill", "act", "born", "resident", "ai", "skills", "homeless", "stopped", "certs", "family", "flat")
PUBLIC_EVENTS = {
    "agent_added": ("agent",), "agent_removed": (), "walk": ("path", "speed", "until", "label", "place", "waits", "by", "lead", "next"),
    "act": ("kind", "x", "z", "face", "pose", "anim", "until", "label", "place", "with", "thing", "ride", "up", "next"),
    "ticket": ("to", "from", "name", "fare", "used"), "offence": ("what", "text", "fine", "jail", "by"), "room": ("homeless",), "stopped": ("stopped",),
    "say": ("to", "text", "ai"), "mood": ("mood", "why"), "ill": ("ill",), "money": ("from", "to", "amount", "why"), "ate": ("item",),
    "item": ("from", "to", "item", "qty"), "thing_added": ("thing",), "thing_changed": ("id", "set"),
    "thing_removed": ("id",), "skill_added": ("skill",), "skill_learned": ("id",), "attempt": ("name", "ok", "reason"),
    "meeting": ("id", "text", "name", "kind", "at", "until", "price", "place", "where", "x", "z"), "guest": ("id", "name", "kind", "play"), "festival": ("id", "name", "from", "until", "stage"),
    "cert": ("id", "name"), "flat": ("flat", "home"), "home": ("home",), "land": ("plot", "owner"), "family": ("family",), "meeting_over": ("id",), "trouble": ("trouble",), "trouble_over": ("id",), "late": ("late",), "news": ("text",), "edition": ("paper",), "weather": ("weather", "much", "temp", "wind"),
    "paused": ("paused",), "ai": ("ai",), "bond": ("with", "name", "kind", "was"), "job": ("job", "was"), "rank": ("rank", "title", "was"), "weighed": ("kind", "about", "choice", "why", "model"), "screen": ("title", "was"), "became": ("traits", "was", "now"),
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


def cover(ed):
    """The day of the paper and its largest headline, or None."""
    return ed and "front" in ed and dict(day=ed["day"], head=ed["front"][0]["head"] if ed["front"] else "") or None


def public_state(s, t):
    hidden = {k for k, a in s["agents"].items() if a.get("hidden")}
    return dict(seq=s["seq"], t=t, weather=s["weather"], air=s["air"], paused=s["paused"], things=s["things"], skills=s["skills"],
                meetings=s["meetings"], festival=s["festival"], troubles=s["troubles"], late=s["late"], paper=cover(s["press"]["edition"]), land={k: x["owner"] for k, x in s["land"].items()}, shops=s["shops"], news=s["news"][-12:],
                agents={k: public_agent(a) for k, a in s["agents"].items() if k not in hidden})
