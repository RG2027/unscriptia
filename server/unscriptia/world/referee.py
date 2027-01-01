"""Turns a Referee plan into events. The code decides; the plan is only a proposal.

A plan is applied completely or not at all.
"""
import math

from . import feasts, kit, layout, prices
from .prices import rs

PLACE_WORDS = set(layout.PLACES)
DEAREST = 5000  # so much may a thing cost in a shop of one's own


class Refused(Exception):
    pass


def key(words):
    """The same wish in other words finds the same skill."""
    skip = {"a", "an", "the", "my", "our", "called", "named", "to", "in", "on", "of", "for", "new", "own", "small", "little", "up", "that", "says", "with"}
    text = words.lower().split(" called ")[0].split(" named ")[0].split(" that says ")[0]
    return " ".join(w for w in "".join(c if c.isalnum() else " " for c in text).split() if w not in skip)


def find_skill(s, a, words):
    k = key(words)
    for sid in a["skills"]:
        sk = s["skills"].get(sid)
        if sk and (sk["key"] == k or key(sk["name"]) == k):
            return sk
    return None


def find_agent(s, name, exclude=None):
    n = name.strip().lower()
    if not n:
        return None
    people = [a for a in s["agents"].values() if a["id"] != exclude and not a.get("hidden")]
    return (next((a for a in people if a["id"] == name or a["name"].lower() == n), None)
            or next((a for a in people if a["name"].lower().split()[0] == n.split()[0]), None))


class SpotTaken(Refused):
    pass


def own_land(s, me):
    """Plots that somebody owns and has not built on."""
    used = {x["spot"] for x in s["things"].values() if x["site"] == "plot"}
    return [int(i) for i, x in s["land"].items() if x["owner"] == me and int(i) not in used]


def free_site(s, site, near, wanted=None, me=None):
    used = {(x["site"], x["spot"]) for x in s["things"].values()}
    if site == "plot":  # land that belongs to somebody is theirs alone, and they build on it first
        mine = own_land(s, me)
        if mine and wanted is None:
            i = min(mine, key=lambda i: math.dist(layout.PLOTS[i]["door"], near[:2]))
            return i, layout.PLOTS[i]
        used |= {("plot", int(i)) for i, x in s["land"].items() if x["owner"] != me}
    free = [(i, p) for i, p in enumerate(layout.SITES[site]) if (site, i) not in used]
    if not free:
        raise Refused("There is no free place left for that in the city.")
    if wanted is not None:
        if (site, wanted) in used:
            raise SpotTaken("Someone else built there first.")
        return wanted, layout.SITES[site][wanted]
    if site == "plot":  # fill the plots of the nearest area in order
        at = lambda k: (layout.AREA[k]["x"], layout.AREA[k]["platform"]["z"])
        home = at(layout.area_at(*near[:2])["id"])
        return min(free, key=lambda ip: (math.dist(at(ip[1]["area"]), home), ip[0]))
    return min(free, key=lambda ip: (ip[1]["x"] - near[0]) ** 2 + (ip[1]["z"] - near[1]) ** 2)


def outline(plan):
    """Check the shape. Returns clean steps or raises Refused."""
    if not plan["possible"]:
        raise Refused(plan["reason"] or "That is not possible here.")
    steps = [x for x in plan["steps"][:4] if x["op"] != "none"]
    if not steps:
        raise Refused("Nobody could tell what that would change.")
    if sum(x["op"] == "create" for x in steps) > 1:
        raise Refused("One thing at a time.")
    for x in steps:
        if x["op"] == "create" and x["kind"] not in kit.KIT:
            raise Refused("Nobody in the city knows how to build that.")
    return steps


def needs(steps, knows, land=()):
    """Rupees, wood and minutes for a plan. A known skill halves the time. On land of one's own there is no city fee."""
    money = wood = 0
    minutes = 4
    for x in steps:
        if x["op"] == "create":
            site, c, w, m, _ = kit.KIT[x["kind"]]
            c -= c // 2 if land and site == "plot" else 0
            money, wood, minutes = money + c, wood + w, minutes + (m // 2 if knows else m)
        elif x["op"] == "pay":
            money += x["amount"]
    return money, wood, minutes


def check(s, a, steps, pos, new_id, pos_of, minute, spot_index=None):
    """Every rule, tested against the world as it is right now. Returns (type, agent, data, private) events."""
    me, out = a["id"], []
    land = own_land(s, me)
    money, wood, _ = needs(steps, False, land)
    if a["money"] < money:
        raise Refused(f"It costs {rs(money)} and {a['name'].split()[0]} has {rs(a['money'])}.")
    own_wood = min(wood, a["items"].get("wood", 0))
    if s["shops"]["workshop"]["stock"] < wood - own_wood:
        raise Refused(f"It needs {wood} wood and the workshop is short.")

    def nearby(name, reach=6):
        o = find_agent(s, name, me)
        if not o:
            raise Refused("That person is not in the city.")
        x, z = pos_of(o)[:2]
        if (x - pos[0]) ** 2 + (z - pos[1]) ** 2 > reach ** 2:
            raise Refused(f"{o['name'].split()[0]} is too far away.")
        return o

    def mine(target):
        x = s["things"].get(target) or next((x for x in s["things"].values() if x["name"].lower() == target.lower() and x["owner"] == me), None)
        if not x:
            raise Refused("There is no such thing in the city.")
        if x["owner"] != me:
            raise Refused("It belongs to someone else.")
        return x

    made = None
    for x in steps:
        op = x["op"]
        if op == "create":
            site, c, w, _, sells = kit.KIT[x["kind"]]
            i, spot = free_site(s, site, pos, spot_index, me)
            if (spot["door"][0] - pos[0]) ** 2 + (spot["door"][1] - pos[1]) ** 2 > 36:
                raise Refused("Too far from the building place.")
            first = a["name"].split()[0]
            item = (x["item"].lower().split() or [""])[0] if sells else ""
            made = dict(id=new_id("x"), kind=x["kind"], name=x["name"] or f"{first}'s {x['kind']}", owner=me, maker=a["name"], text=x["text"][:80],
                        color=kit.COLORS.get(x["color"].lower(), a["house"]["door"]), site=site, spot=i, x=spot["x"], z=spot["z"], face=spot["face"],
                        door=spot["door"], area=spot["area"], item=item, price=max(1, min(DEAREST, x["amount"] or prices.of(item))) if item else 0, stock=6 if item else 0, members=[me], t=s["t"])
            half = c // 2
            if site == "plot" and i in land:
                c, half = c - half, 0
            if c:
                out += [("money", me, {"from": me, "to": "workshop", "amount": c - half, "why": f"built {made['name']}"}, False)]
                out += [("money", me, {"from": me, "to": "hall", "amount": half, "why": f"city fee for {made['name']}"}, False)] if half else []
            if own_wood:
                out.append(("item", me, {"from": me, "item": "wood", "qty": own_wood}, False))
            if w - own_wood > 0:
                out.append(("item", me, {"from": "workshop", "item": "wood", "qty": w - own_wood}, False))
            out += [("thing_added", me, dict(thing=made), False), ("boost", me, dict(need="purpose", value=40), True),
                    ("news", me, dict(text=f"{a['name']} built {made['name']}."), False)]
        elif op == "change":
            t, new = mine(x["target"]), {}
            if x["name"]:
                new["name"] = x["name"]
            if x["text"]:
                new["text"] = x["text"][:80]
            if x["color"].lower() in kit.COLORS:
                new["color"] = kit.COLORS[x["color"].lower()]
            if x["amount"] and t["item"]:
                new["price"] = max(1, min(DEAREST, x["amount"]))
            if not new:
                raise Refused("Nothing would change.")
            out.append(("thing_changed", me, dict(id=t["id"], set=new), False))
        elif op == "own":
            t, o = mine(x["target"]), nearby(x["person"])
            out += [("thing_changed", me, dict(id=t["id"], set=dict(owner=o["id"])), False),
                    ("news", me, dict(text=f"{a['name']} gave {t['name']} to {o['name']}."), False)]
        elif op == "pay":
            if x["amount"] <= 0:
                raise Refused("A payment needs an amount.")
            o = nearby(x["person"])
            out.append(("money", me, {"from": me, "to": o["id"], "amount": x["amount"], "why": "a payment"}, False))
        elif op == "teach":
            o, sk = nearby(x["person"]), next((s["skills"][k] for k in a["skills"] if key(s["skills"][k]["name"]) == key(x["text"])), None)
            if not sk:
                raise Refused("You cannot teach what you do not know.")
            out.append(("skill_learned", o["id"], dict(id=sk["id"]), False))
        elif op == "agree":
            if x["person"]:
                others = [nearby(x["person"])]
            else:
                others = [o for o in s["agents"].values() if o["id"] != me and not o.get("hidden")
                          and (pos_of(o)[0] - pos[0]) ** 2 + (pos_of(o)[1] - pos[1]) ** 2 < 900][:4]
            club = made["id"] if made and made["kind"] == "club" else None
            if not others and not club:
                raise Refused("There is nobody near to agree with.")
            out += [("offer", me, dict(id=new_id("o"), to=o["id"], text=x["text"] or "an agreement", club=club), True) for o in others]
        elif op == "schedule":
            place = x["target"] if x["target"] in PLACE_WORDS else "maidan"
            spot = feasts.ground_at(place) or feasts.middle(place)
            if sum(bool(s["agents"].get(m["by"], {}).get("owner")) for m in s["meetings"].values()) >= 8:
                raise Refused("The town already has enough planned.")
            at = round(s["t"] + max(20, min(720, x["minutes"])) * minute, 1)
            out += [("meeting", me, dict(id=new_id("m"), text=x["text"] or "a gathering", name=x["name"], kind=feasts.kind_of(f"{x['name']} {x['text']}"), price=min(2000, x["amount"]), at=at, until=round(at + 180 * minute, 1),
                                         place=place, x=spot["x"], z=spot["z"]), False),
                    ("news", me, dict(text=f"{a['name']} announced: {x['text'] or 'a gathering'} at {layout.PLACES[place]['name']}."), False)]
        elif op == "move" and x["target"] not in PLACE_WORDS:
            raise Refused("There is no such place.")
    return out
