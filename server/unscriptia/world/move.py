"""The move to the real map. Worlds saved before December 2026 also had six areas drawn by hand ("the old town"); now every place stands where it really is.

plan() reads such a world and returns one event with the new homes, sites, tills and positions. state.apply() puts it in force, so the log still adds up to
the world, and a restart half way finds either the whole move or none of it.
"""
from . import layout

HOMES, PLOTS, NOOKS = 120, 54, 70  # how many of each the old town had: its numbers came first, the real ones went on from there
EDGE = -1050  # everything south of this x was the old town
AREA = dict(fort="churchgate", colaba="churchgate", dadar="dadar2", bandra="bandra2", juhu="vileparle", borivali="borivali2")
# Places that are gone, and what is there today. All others keep their id and stand at their true position (see extra.json).
PLACE = dict(station="churchgate_station", colaba_station="churchgate_station", dadar_station="dadar2_station", bandra_station="bandra2_station", juhu_station="vileparle_station", borivali_station="borivali2_station",
             mill="dadar2_street", mehfil="juhu", grove="juhu", mangroves="forest", pagoda="forest", caves="forest", lake="forest")
# The old shops as they first opened: item, price, stock, till. Only a world without any snapshot needs them.
SHOPS = dict(stall=("vada pav", 3, 16, 60), cafe=("bun maska", 4, 12, 60), chai=("chai", 1, 20, 40), hotel=("thali", 6, 12, 60), beach=("bhel", 3, 14, 50), market=("mango", 2, 20, 60), workshop=("wood", 3, 24, 60), books=("book", 6, 10, 60),
             cinema=("film ticket", 4, 30, 60), station=("platform tea", 2, 12, 50), hall=("", 0, 0, 400), gateway=("boat ride", 5, 24, 70), samrat=("cake", 6, 14, 70), albatross=("coffee", 3, 18, 70), causeway=("bangles", 4, 24, 70), dock=("fish", 3, 18, 70),
             phool=("marigolds", 2, 30, 70), misal=("misal", 4, 18, 70), theatre=("play ticket", 4, 30, 70), dadar_station=("tiffin", 4, 20, 70), bandstand=("coconut water", 2, 24, 70), kettle=("coffee", 4, 18, 70), walls=("print", 5, 16, 70), bazaar=("samosa", 2, 24, 70),
             juhu=("kulfi", 2, 26, 70), pavbhaji=("pav bhaji", 5, 18, 70), studio=("signed photo", 4, 20, 70), grove=("coconut water", 2, 20, 70), poha=("poha", 3, 24, 70), lake=("toy train ride", 2, 20, 70))
BUSINESS = ("caught", "fined", "freed", "discharge", "ambulance")  # police and hospital go on after the move


def old(x):
    return x > EDGE


def _area(x):
    """The old area around a point."""
    return min((("fort", 0), ("colaba", 160), ("dadar", -160), ("bandra", -320), ("juhu", -480), ("borivali", -640)), key=lambda a: abs(a[1] - x))[0]


def _nearest(area, free):
    """The free number closest to an area: in it, or in the next one that has room."""
    a = layout.AREA[area]
    far = lambda q: (0, 0) if q["area"] == area else (1, (q["x"] - a["x"]) ** 2 + (q["z"] - a["platform"]["z"]) ** 2)
    return min(free, key=lambda iq: (far(iq[1]), iq[0]), default=(None, None))


def plan(s, t):
    """What changes, as the data of one event. The world itself is not touched."""
    out = dict(agents={}, things={}, shops={}, meetings={}, dates={})
    # Homes. The people of the real map keep theirs, only its number is another one.
    used = {a["home"] - HOMES for a in s["agents"].values() if a["home"] >= HOMES}
    homes, spots = {}, {}
    for aid, a in sorted(s["agents"].items(), key=lambda q: (q[1]["born"], q[0])):
        if a["home"] >= HOMES:
            homes[aid] = a["home"] - HOMES
            continue
        area = AREA[_old_home(a["home"])]
        i, _ = _nearest(area, [(i, h) for i, h in enumerate(layout.HOMES) if i not in used])
        homes[aid] = i if i is not None else next(i for i, h in enumerate(layout.HOMES) if h["area"] == area)
        used.add(homes[aid])
    # What people have built, with its owner, its shelves and its name.
    taken = {(x["site"], x["spot"] - (PLOTS if x["site"] == "plot" else NOOKS)) for x in s["things"].values() if not old(x["x"])}
    for k, x in sorted(s["things"].items(), key=lambda q: (q[1]["t"], q[0])):
        first = PLOTS if x["site"] == "plot" else NOOKS
        if not old(x["x"]):
            out["things"][k] = dict(spot=x["spot"] - first)
            continue
        site = "plot" if x["site"] == "bridge" else x["site"]
        i, p = _nearest(AREA[x.get("area") or _area(x["x"])], [(i, p) for i, p in enumerate(layout.SITES[site]) if (site, i) not in taken])
        if p is None:
            continue  # no room in all of Mumbai: it is taken down, see state.apply
        taken.add((site, i))
        out["things"][k] = dict(site=site, spot=i, **{f: p[f] for f in ("x", "z", "face", "door", "area")}, **(dict(kind="pavilion") if x["kind"] == "bridge" else {}))  # no footbridge stands on a building plot
    # Tills and shelves of shops that are gone go to the shop that is there now.
    for k, x in s["shops"].items():
        to = PLACE.get(k)
        if to:
            to = to if to in layout.SHOPS else f"{layout.PLACES[to]['area']}_station"
            q = out["shops"].setdefault(to, dict(s["shops"].get(to) or dict(zip(("item", "price", "stock", "till"), layout.SHOPS[to]))))
            q["till"] += x["till"]
    for name in ("meetings", "dates"):
        for k, m in s[name].items():
            p = PLACE.get(m["place"], m["place"])
            out[name][k] = dict(place=p, **(dict(x=layout.VISIT[p][0]["x"], z=layout.VISIT[p][0]["z"]) if name == "meetings" else {}))
    # People: who is on the way, on a train or in the old town now stands at the station of the new one.
    for aid, a in s["agents"].items():
        new, act = dict(home=homes[aid]), a["act"]
        x, z = act["path"][-1][:2] if act["kind"] == "walk" else (act["x"], act["z"])
        ticket, gone = a["ticket"], _names_old(a["queue"])
        if (a.get("project") or {}).get("kind") == "bridge":
            new["project"] = dict(a["project"], kind="pavilion")
        if ticket and (act["kind"] == "ride" or ticket["to"] in AREA or ticket["from"] in AREA):
            new["ticket"] = None
        if not (old(x) or gone or act["kind"] == "ride" or "ticket" in new or act["kind"] == "walk" and act["path"][0][0] > EDGE):
            out["agents"][aid] = new
            continue
        area = AREA[_area(x)] if old(x) else layout.area_at(x, z)["id"]
        kind, rest = act["kind"], [q for q in a["queue"] if q["do"] in BUSINESS and not q.get("then")]
        if kind == "sleep":
            d = layout.HOMES[homes[aid]]
            place, spot = "home", dict(x=d["door"][0], z=d["door"][1], face=d["face"], pose="stand")
        else:
            place = {"jail": layout.POLICE, "caught": layout.POLICE, "hospital": layout.CLINIC, "faint": layout.CLINIC}.get(kind, {}).get(area) or f"{area}_station"
            n = spots[place] = spots.get(place, -1) + 1
            stand = [q for q in layout.VISIT[place] if q["pose"] == "stand"] or layout.VISIT[place]
            spot = stand[n % len(stand)]
            if kind == "rough":
                spot = next((q for q in layout.VISIT[place] if q["pose"] == "sit"), spot)
        stay = kind in ("sleep", "rough", "jail", "hospital", "stopped")
        new.update(queue=rest if stay else [], act=dict(kind=kind if stay else "look", **spot, anim=None, until=act["until"] if stay else round(t + 3 + (hash_of(aid) % 70) / 10, 2),
                                                       label=act["label"] if stay else "looking around", place=place, thing=None, next=[], t0=act["t0"] if stay else t, **{"with": None}))
        out["agents"][aid] = new
    return out


def hash_of(aid):
    return sum(map(ord, aid))


def _old_home(i):
    """Whose rooms these numbers were."""
    return next(a for a, n in (("fort", 32), ("colaba", 48), ("dadar", 64), ("bandra", 88), ("juhu", 104), ("borivali", 120)) if i < n)


def _names_old(q):
    """True if a plan leads to the old town, or was made in it."""
    if isinstance(q, dict):
        spot = q.get("x")
        return (isinstance(spot, (int, float)) and "z" in q and old(spot)) or q.get("place") in PLACE or q.get("to") in AREA or any(_names_old(v) for v in q.values() if isinstance(v, (dict, list)))
    return any(_names_old(v) for v in q) if isinstance(q, list) else False
