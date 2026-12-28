"""How full each station is, worked out from what the map and the timetable already know. We found no free table of passengers for each station.

  python tools/city/busy.py      -> web/src/scene/real/busydata.ts

Run it after build.py and buses.py, and after a change in server/unscriptia/world/service.py. Needs numpy; reads the finished tiles, find.json and stops.json.

1. Homes and jobs. The floor space of every house of the map, by its kind, and the named shops, offices and banks. Each belongs to its nearest station; the further away, the fewer take the train.
2. Trips. In the morning people go from the homes to the jobs, more often to near ones than to far ones, and take the quickest way by the trains of layout.trains, with the wait and the walk of every change.
   The evening is the same the other way round.
3. Counting. Who gets in, who gets out, who changes, and how many stand in a train between two stops; set against how many trains an hour stop there. Dadar counts both of its stations, and so does everybody with a footbridge between them.
4. What each tile of 500 m is made of: flats, offices, workshops and halls, and lanes of small houses.
The figures are shares of the fullest one, not passengers. How they become a crowd at an hour is in web/src/scene/real/busy.ts.
"""
import collections
import gzip
import heapq
import json
import math
import sys

import numpy as np

import keep

sys.path.insert(0, str(keep.ROOT / "server"))
OUT = keep.ROOT / "web/src/scene/real/busydata.ts"
SMALL, FLATS, TOWER, OFFICE, SHED, PUBLIC = range(6)
FLOOR = 2.9
ROOM = {SMALL: 7, FLATS: 16, TOWER: 28}  # square metres of a house for one person: ours
DESK = {OFFICE: 14, SHED: 45, PUBLIC: 30}  # and for one who works there
STAFF = dict(office=15, bank=12, shop=5, food=7, hospital=12, hotel=12, market=25, mall=250, school=20)
TRADE, BLOCK = {"office", "bank", "shop", "food", "hotel"}, 300
HOME, WORK = 1500, 1200  # metres over which the number of those who take the train falls to a third
CHANGE = 480  # seconds that a change feels like, besides the wait
FAR = 2400  # seconds in the train over which the number of trips falls to a third


def houses(tiles):
    out = []
    for t in tiles.values():
        for kind, h, rings in t["b"]:
            q = np.array(rings[0])
            x, z = q[:, 0], q[:, 1]
            out.append((x.mean(), z.mean(), kind, max(1, round(h / FLOOR)) * abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1))) / 2))
    return np.array(out)


def share(points, much, stations, reach):
    """Gives each point to its nearest station and adds them up."""
    out = np.zeros(len(stations))
    for i in range(0, len(points), 20000):
        d = np.hypot(points[i:i + 20000, None, 0] - stations[None, :, 0], points[i:i + 20000, None, 1] - stations[None, :, 1])
        d = np.where(d < d.min(1)[:, None] + 60, d, 1e9)  # two stations side by side share
        w = np.where(d < 1e8, 1.0, 0)
        w /= w.sum(1)[:, None]
        out += (w * np.exp(-np.minimum(d, 9e4) / reach) * much[i:i + 20000, None]).sum(0)
    return out


def ways(rows, walks, start, scale):
    """The quickest way from a station to every other one: [(seconds, node before)] over the nodes (station, row or -1 for the street and the bridge)."""
    best, before, heap = {(start, -1): 0}, {}, [(0, (start, -1))]
    while heap:
        d, n = heapq.heappop(heap)
        if d > best[n]:
            continue
        s, r = n
        if r < 0:
            nxt = [((s, i), row["gap"] / 2 * scale + (CHANGE * scale if d else 0)) for i, row in enumerate(rows) if s in row["at"] and row["at"][s] < len(row["stops"]) - 1] + [((o, -1), 300) for o in walks.get(s, ())]
        else:
            k, stops = rows[r]["at"][s], rows[r]["stops"]
            # a train of a branch is one of the main line that goes on: nobody changes, but only some of those go there
            nxt = [((s, i), max(0, row["gap"] - rows[r]["gap"]) / 2 * scale) for i, row in enumerate(rows) if {row["corr"], rows[r]["corr"]} in ({"C", "K"}, {"T", "V"}) and row["track"] == rows[r]["track"] and s in row["at"] and (k == len(stops) - 1 or row["at"][s] == 0 and rows[r]["corr"] not in "KV")]
            nxt += [((s, -1), 0)] + ([((stops[k + 1][0], r), stops[k + 1][2] - stops[k][2])] if k < len(stops) - 1 else [])
        for m, c in nxt:
            if d + c < best.get(m, 1e9):
                best[m], before[m] = d + c, n
                heapq.heappush(heap, (d + c, m))
    return best, before


def main():
    from unscriptia.world import layout
    folder = keep.CITY / layout.CITY["v"]
    data = layout.for_browser()
    areas, rows = data["areas"], [dict(r, at={s[0]: i for i, s in enumerate(r["stops"])}) for r in data["trains"]["rows"]]
    ids = [a["id"] for a in areas]
    P = np.array([(a["x"], a["platform"]["z"]) for a in areas])
    B = houses(keep.read(folder))
    f = json.loads(gzip.decompress((folder / "find.json").read_bytes()))
    items = [(f["kinds"][i[1]], i[0], i[2], i[3]) for i in f["items"]]
    kind = B[:, 2].astype(int)
    # Above the shops of the old city many flats are offices: the more names of shops, offices and banks a block has for its floor space, the more of it is at work.
    cell = lambda x, z: (np.asarray(x) // BLOCK).astype(int) * 100000 + (np.asarray(z) // BLOCK).astype(int)
    names, space = collections.Counter(cell([q[2] for q in items if q[0] in TRADE], [q[3] for q in items if q[0] in TRADE]).tolist()), collections.Counter()
    for c, v in zip(cell(B[:, 0], B[:, 1])[kind == FLATS].tolist(), B[kind == FLATS, 3]):
        space[c] += v
    used = np.array([min(.8, names[c] / (space[c] / 1e4 + 1) / 12) if k == FLATS else 0 for c, k in zip(cell(B[:, 0], B[:, 1]).tolist(), kind)])
    homes = share(B, np.array([1 / ROOM.get(k, 1e9) for k in kind]) * B[:, 3] * (1 - used), P, HOME)
    staff = np.array([(x, z, STAFF[k]) for k, _, x, z in items if k in STAFF])
    jobs = share(B, (np.array([1 / DESK.get(k, 1e9) for k in kind]) + used / DESK[OFFICE]) * B[:, 3], P, WORK) + share(staff, staff[:, 2], P, WORK)
    metro = [sum(k == "metro" and "mono" not in name.lower() and math.hypot(x - p[0], z - p[1]) < 420 for k, name, x, z in items) for p in P]
    stops = json.loads((keep.ROOT / "tools/city/stops.json").read_text(encoding="utf8"))
    bus = [len({n for _, x, z, l in stops if math.hypot(x - p[0], z - p[1]) < 330 for n in l}) for p in P]

    # What a tile is made of, a digit for each.
    tile, ground = {}, []
    for (x, z, k, a), u in zip(B, used):
        q = tile.setdefault((int(x // keep.TILE), int(z // keep.TILE)), [0, 0, 0, 0])
        if k in (FLATS, TOWER):
            q[0] += a * (1 - u) / ROOM[k]
            q[1] += a * u / DESK[OFFICE]
        elif k in (OFFICE, PUBLIC):
            q[1] += a / DESK[k]
        elif k == SHED:
            q[2] += a / DESK[k]
        elif k == SMALL:
            q[3] += a / ROOM[k]
    most = [np.percentile([q[k] for q in tile.values() if q[k] > 60], 97) for k in range(4)]
    if "--show" in sys.argv:
        print("a full tile has", [round(m) for m in most])
    for k in range(4):
        rows_ = []
        for ix in sorted({i for i, _ in tile}):
            zs = [j for i, j in tile if i == ix and tile[i, j][k] / most[k] > .015]
            if zs:
                rows_.append(f"{ix}:{min(zs)}:" + "".join(str(min(9, round(9 * math.sqrt(tile.get((ix, j), [0] * 4)[k] / most[k])))) for j in range(min(zs), max(zs) + 1)))
        ground.append(" ".join(rows_))

    walks = {}
    for a, b, _ in data["trains"]["changes"]:
        walks.setdefault(a, []).append(b)
        walks.setdefault(b, []).append(a)
    n, no = len(ids), {s: i for i, s in enumerate(ids)}
    get_in, get_out, change, minutes = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
    load = [np.zeros(len(r["stops"])) for r in rows]
    for scale in (.6, 1, 1.7):  # some hate to wait and to change, some do not mind
        for i, s in enumerate(ids):
            best, before = ways(rows, walks, s, scale)
            t = np.array([best.get((o, -1), 1e9) for o in ids])
            near = np.hypot(*(P - P[i]).T)
            w = jobs * np.exp(-t / FAR)
            stay = w[near < 1100].sum()  # they walk to work
            w[near < 1100] = 0
            go = homes[i] * w / (w.sum() + stay) / 3
            minutes[i] += (go * t).sum()
            for j in np.nonzero(go > 0)[0]:
                m = (ids[j], -1)
                while m in before:
                    o = before[m]
                    if o[1] >= 0 and o[1] == m[1]:
                        load[o[1]][rows[o[1]]["at"][o[0]]] += go[j]
                    if m[1] >= 0 > o[1]:  # gets in at o
                        (get_in if o[0] == s and (o not in before or before[o][1] < 0) else change)[no[o[0]]] += go[j]
                    m = o
                get_out[j] += go[j]
    for way in (1, -1):  # on the branch the fast and the slow ones stop at the same stations: half of the people take the one that comes first
        two = [i for i, r in enumerate(rows) if r["corr"] == "K" and r["way"] == way]
        both, often = sum(load[i] for i in two), sum(1 / rows[i]["gap"] for i in two)
        for i in two:
            load[i] = (load[i] + both / rows[i]["gap"] / often) / 2
    ride = minutes / np.maximum(1, get_in) / 60
    for i in range(n):  # who comes by metro and by bus to the station
        k = 1 + .1 * min(2, metro[i]) + .1 * min(1, bus[i] / 60)
        get_in[i] *= k
        get_out[i] *= k
    per = [l * r["gap"] / 3600 for l, r in zip(load, rows)]  # people in one train at the rush hour
    top = max(p.max() for p, r in zip(per, rows) if r["corr"] not in "KTVU")  # few trains go to Badlapur, Vashi and Uran, and none can be fuller than full
    per = [np.minimum(p, top) for p in per]
    twin = lambda v: np.array([v[i] + sum(v[no[o]] for o in walks.get(s, ())) for i, s in enumerate(ids)])
    full = (twin(get_in) + twin(get_out) + twin(change)).max()
    # The model knows little: how many trains the railway really lets stop there says as much. The two count the same.
    trains = twin(np.array([sum(3600 / r["gap"] for r in rows if s in r["at"]) for s in ids]))
    fair = np.sqrt(trains / trains.max() / ((twin(get_in) + twin(get_out) + twin(change)) / full))
    get_in, get_out, change = get_in * fair, get_out * fair, change * fair
    full = (twin(get_in) + twin(get_out) + twin(change)).max()
    order = sorted(range(n), key=lambda i: -(twin(get_in) + twin(get_out) + twin(change))[i])
    if "--show" in sys.argv:
        for i in order:
            print(f"{ids[i]:14} homes {homes[i]/1e3:6.0f} jobs {jobs[i]/1e3:6.0f} in {get_in[i]/full:.3f} out {get_out[i]/full:.3f} change {change[i]/full:.3f} ride {ride[i]:3.0f} min, metro {metro[i]} bus {bus[i]}, trains {trains[i]:.0f}, all {(twin(get_in)+twin(get_out)+twin(change))[i]/full:.3f}")
        for r, p in zip(rows, per):
            print(r["corr"], r["way"], r["track"], " ".join(f"{s[0][:6]}:{v/top:.2f}" for s, v in zip(r["stops"], p)))
    line = lambda i: f"{ids[i]}: [{round(get_in[i] / full * 1000)}, {round(get_out[i] / full * 1000)}, {round(change[i] / full * 1000)}, {round(ride[i])}, {min(99, bus[i])}]"
    text = "// How full each station and each train is on a weekday morning. Made by tools/city/busy.py from the map and the timetable, not from counted passengers.\n"
    text += "/** Who gets in, who gets out, who changes: thousandths of the fullest station. Then minutes in the train of those who get in, and bus routes at the door. */\nexport const STATION: Record<string, [number, number, number, number, number]> = {\n  " + ",\n  ".join(", ".join(line(i) for i in range(k, min(n, k + 5))) for k in range(0, n, 5)) + ",\n}\n"
    text += "/** How full a train leaves each stop of a track, in hundredths of the fullest one. The tracks are those of layout.trains.rows. */\nexport const TRAIN: Record<string, number[]> = { " + ", ".join(f"{r['corr']}{r['track']}: [{', '.join(str(round(v / top * 100)) for v in p)}]" for r, p in zip(rows, per)) + " }\n"
    text += "/** Stations with a bridge between them count as one. */\nexport const TWIN: Record<string, string[]> = " + json.dumps(walks).replace('"', "'") + "\n"
    text += "/** What each tile is made of, 0 to 9, the root of its share of a full one: homes in flats, offices, workshops and halls, lanes of small houses. `x:z:` and then one digit for every tile towards the west. */\nexport const GROUND = [\n  " + ",\n  ".join("'" + g + "'" for g in ground) + ",\n]\n"
    OUT.write_text(text, encoding="utf8")
    print(OUT.name, len(text), "bytes")


if __name__ == "__main__":
    main()
