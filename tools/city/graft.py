"""Adds the new tiles of a build to the city that is live, and leaves every tile, line and place that stands as it is: browsers need not load them again, and nobody who lives there moves.

  python tools/city/build.py --try .cache/try        with the larger region.json
  python tools/city/graft.py .cache/try --town=Bhiwandi:Kalher,Mankoli,Bhadvad     -> web/public/city/<new version>, suburbs.json     (then trades.py, busy.py, outline.mjs, centres.mjs and centres.py)

  --only=<region.json>     takes only the tiles of that region, when the build holds more
  --towns="Badlapur:Belavali,Katrap;Ambernath:Ambernath"     the town of single areas, where the addresses name another one
  --line=K                 a new line of corridors.py with its stations: their areas, the platforms of the stations where it meets another line, its tracks, and the tiles that it runs through; TVU takes three at once
  --leave="-33_-41"       tiles that stay although the new line runs through them: at Seawoods the door of a police station would turn to another street

The search index gets the areas, streets and places of the new tiles, all of which belong to `--town`; a street that goes on into them is drawn as far as it goes now.
"""
import collections
import gzip
import hashlib
import json
import math
import sys
from pathlib import Path

import shapely

import keep

TILE = keep.TILE
pack = lambda d: gzip.compress(json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
load = lambda f: json.loads(gzip.decompress(f.read_bytes()))


def join(old, new, fresh, town=""):
    """One index out of two. `fresh(x, z)` says whether a point lies in a new tile."""
    areas, at_ = old["areas"], {}
    here = collections.defaultdict(list)
    for i, a in enumerate(areas):
        here[a[0]].append(i)

    def area(i):
        if i is None or i < 0:
            return i
        if i not in at_:
            a = new["areas"][i]
            j = min(here[a[0]], key=lambda j: math.hypot(areas[j][1] - a[1], areas[j][2] - a[2]), default=None)
            if j is None or math.hypot(areas[j][1] - a[1], areas[j][2] - a[2]) > 4000:
                j = len(areas)
                areas.append(a)
                here[a[0]].append(j)
            at_[i] = j
        return at_[i]
    streets, road_ = collections.defaultdict(list), {}
    for i, r in enumerate(old["roads"]):
        streets[r[0]].append(i)
    touch = lambda p, q: any(math.hypot(a[0] - b[0], a[1] - b[1]) < 400 for a in p for b in q)

    def road(i):
        if i is None or i < 0:
            return -1
        if i not in road_:
            r = new["roads"][i]
            j = next((j for j in streets[r[0]] if touch(old["roads"][j][3], r[3])), None)
            if j is None:
                j = len(old["roads"])
                old["roads"].append([r[0], area(r[1]), *r[2:]])
                streets[r[0]].append(j)
            elif len(r[3]) > len(old["roads"][j][3]):
                old["roads"][j][3] = r[3]
            road_[i] = j
        return road_[i]
    n = 0
    for i, r in enumerate(new["roads"]):
        if any(fresh(*p) for p in r[3]):
            road(i)
    for i, a in enumerate(new["areas"]):
        if fresh(a[1], a[2]):
            area(i)
    assert new["kinds"] == old["kinds"]
    for q in new["items"]:
        if fresh(q[2], q[3]) and q[1] != 0:
            old["items"].append([*q[:4], area(q[4]), q[5], road(q[6]), *q[7:]])
            n += 1
    # Out here many write the name of the next big city in their address: a place belongs to an area that is really near, and an area to its own town.
    town, _, more = town.partition(":")  # with the names of those of its areas whose middle stood on the map before
    own = [i for i, a in enumerate(areas) if fresh(a[1], a[2]) or a[0] in more.split(",")]
    far = lambda q, i: math.hypot(areas[i][1] - q[2], areas[i][2] - q[3])
    for q in old["items"][-n:] if n and own else ():
        d = far(q, q[4]) if q[4] is not None and q[4] >= 0 else 1e9
        if d > (6000 if q[4] in own else 2500):
            i = min(own, key=lambda i: far(q, i))
            if far(q, i) < min(d, 9000):
                q[4], q[5] = i, 0
    if town:
        for i in own:
            areas[i][5] = town
    return n


def beside(a, s, k, mine):
    """Station `s` of area `a`, which stands already, gets the trains of line k: at the platform beside each of its two tracks people wait, and one gets there over the footbridge."""
    import numpy as np
    from shapely.geometry import LineString, Polygon
    co, si, r2 = math.cos(s["ang"]), math.sin(s["ang"]), lambda v: round(float(v), 2)
    into = lambda x, z: ((x - s["x"]) * co - (z - s["z"]) * si, (x - s["x"]) * si + (z - s["z"]) * co)
    out = lambda x, z: (r2(s["x"] + x * co + z * si), r2(s["z"] - x * si + z * co))
    stop, plats, bridge, half, g = float(mine.where(s["x"], s["z"])[0]), [Polygon(p).buffer(0) for p in s["plats"]], s["bridge"], s["half"], a["graph"]
    fx, turn = bridge["x"] - 14, mine.ang(stop) - s["ang"]

    def band(p, x):
        q = p.intersection(LineString([(x, -9e3), (x, 9e3)]))
        return None if q.is_empty else (q.bounds[1], q.bounds[3])
    p_, old, now, links = [tuple(g["n"][i:i + 2]) for i in range(0, len(g["n"]), 2)], g["road"], [], []
    deck = {round(into(*q)[1], 1): i for i, q in enumerate(p_[:old]) if abs(into(*q)[0] - bridge["x"]) < .1}  # what stands on the footbridge

    def add(q):
        now.append(q)
        return -len(now)  # its number comes when all are known

    def walk(j):
        """The middle of a platform that nobody walked on until now, its stairs, and its place on the footbridge."""
        c = band(plats[j], fx) or band(plats[j], 0)
        z = (c[0] + c[1]) / 2
        if any(abs(z - f) < 1.5 for f in bridge["feet"]):
            return
        up, last = add(out(bridge["x"], z)), add(out(fx, z))
        links.append((up, last))
        for x in np.arange(fx - 14, -half, -14):
            if c := band(plats[j], x):
                n = add(out(x, (c[0] + c[1]) / 2))
                links.append((last, n))
                last = n
        for z2 in (max((q for q in deck if q < z), default=None), min((q for q in deck if q > z), default=None)):
            if z2 is None:
                raise SystemExit(f"the footbridge of {a['id']} does not reach that platform")
            links.append((up, deck[z2]))
        deck[round(z, 1)] = up
        bridge["feet"].append(r2(z))
    for t in (0, 1):
        at_ = sorted(into(*mine.at(v, mine.off(t, v))) for v in np.clip(np.arange(stop - 200, stop + 201, 12.5), 0, mine.end))
        track = lambda x: float(np.interp(x, *zip(*at_)))
        d, j, side = min((min(abs(b[0] - track(0)), abs(b[1] - track(0))), j, 1 if b[0] + b[1] > 2 * track(0) else -1) for j, p in enumerate(plats) if (b := band(p, 0)))
        if d > 4:
            raise SystemExit(f"no platform beside track {k}{t} at {a['id']}: {d:.1f} m")
        walk(j)
        row = []
        for m in range(17, -18, -1):  # the doors of a train of twelve coaches that stops in the middle
            x = 6.9 * (m + .5)
            if -half + 2 < x < fx - 4 and (c := band(plats[j], x)) and min(abs(c[0] - track(x)), abs(c[1] - track(x))) < 4:
                face = round(math.remainder(s["ang"] + (math.pi if side > 0 else 0.0), math.tau), 3)
                row.append(dict(zip("xz", out(x, c[0] + .75 if side > 0 else c[1] - .75)), face=face, pose="stand"))
        if len(row) < 8:
            raise SystemExit(f"{a['id']}: a train of {k}{t} has only {len(row)} doors beside a platform")
        a["doors"][f"{k}{t}"] = row[:16]
    n, no = len(now), lambda i: old - i - 1 if i < 0 else i if i < old else i + len(now)  # the new ones stand behind those of the station, before the lanes
    g["e"] = [v for i in range(0, len(g["e"]), 3) for v in (no(g["e"][i]), no(g["e"][i + 1]), g["e"][i + 2])] + [v for p, q in links for v in (no(p), no(q), 0)]
    g["n"], g["road"], g["j"] = [v for q in p_[:old] + now + p_[old:] for v in q], old + n, [v if i % 2 else no(v) for i, v in enumerate(g["j"])]
    a["s"][k] = round(stop, 1)
    print("  ", a["id"], "at", a["s"][k], "new points", n, "doors", [len(a["doors"][f"{k}{t}"]) for t in (0, 1)], "turn", round(turn, 2))


def rail(k, server, new, lines, fresh):
    """The new line k: its tracks, its stations in both files, and the squares near it."""
    import numpy as np
    from corridors import BRANCH, HUBS, Curve
    curve = lambda c: Curve(dict(c, o=np.array(c["o"]) / 10))
    lines["corridors"][k] = new["lines"]["corridors"][k]
    mine = curve(lines["corridors"][k])
    have = {a["id"] for a in server["areas"]}
    more = [a for a in new["server"]["areas"] if a.get("corr") == k and a["id"] not in have]
    server["areas"] += more
    of = {a["id"]: a for a in server["areas"]}
    first = [q for q in lines["stations"] if "area" not in q]
    second = lines["stations"][len(first):]
    first += [q for q in new["lines"]["stations"] if q.get("corr") == k and "area" not in q]
    stands, also = {q["id"]: q for q in first}, []
    if k in BRANCH:
        on = BRANCH[k][0]
        base = curve(lines["corridors"][on])
        a = min((a for a in server["areas"] if on in (a.get("s") or {})), key=lambda a: math.dist(base.at(a["s"][on]), BRANCH[k][1]))
        a["s"][k] = round(float(mine.where(*base.at(a["s"][on]))[0]), 1)
        own = "" if a["corr"] == on else on
        a["doors"].update({f"{k}{t}": v for t, v in list(a["doors"].items()) if t[:-1] == own})  # the same trains on the same tracks
        also.append((a, base.at(a["s"][on])))
    for sid in HUBS.get(k, ()):
        beside(of[sid], stands[sid], k, mine)
        also.append((of[sid], mine.at(of[sid]["s"][k])))
    for a, (x, z) in also:
        s = stands[a["id"]]
        second.append(dict(id=f"{a['id']}_{k.lower()}", area=a["id"], name=s["name"], x=round(float(x), 2), z=round(float(z), 2), corr=k, s=a["s"][k], ang=round(mine.ang(a["s"][k]), 4), half=s["half"], plats=[], booths=[]))
    lines["stations"] = first + second
    at = {q["id"]: i for i, q in enumerate(first)}
    names = [q["id"] for q in new["server"]["areas"]]
    lines["buses"] += [dict(b, at=at[names[b["at"]]]) for b in new["lines"]["buses"] if names[b["at"]] in {a["id"] for a in more}]
    lines["sidings"] = [s for s in new["lines"]["sidings"] if fresh(*s[0]) or fresh(*s[-1]) or s in lines["sidings"] or mine.L.distance(shapely.Point(*s[0])) < 200]
    path = mine.L.buffer(160)
    print(k, "stations", [q["id"] for q in more], "stops too at", {a["id"]: a["s"][k] for a, _ in also}, "buses", len(lines["buses"]), "sidings", len(lines["sidings"]))
    return {f"{i}_{j}" for i in range(int(path.bounds[0] // TILE), int(path.bounds[2] // TILE) + 1) for j in range(int(path.bounds[1] // TILE), int(path.bounds[3] // TILE) + 1) if path.intersects(shapely.box(i * TILE, j * TILE, i * TILE + TILE, j * TILE + TILE))}

def main():
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    city, src = server["city"], Path(sys.argv[1]) / "city"
    folder, src = keep.CITY / city["v"], next(p for p in src.iterdir() if p.is_dir())
    sea = set(city.get("sea", "").split())
    have = set(city["has"].split()) - sea
    option = lambda name: next((v[len(name) + 3:] for v in sys.argv if v.startswith(f"--{name}=")), "")
    inside = json.loads(Path(option("only")).read_text()) if option("only") else None
    inside = inside and {f"{i}_{z}" for i, runs in inside.items() for a, b in runs for z in range(a, b + 1)}
    add = {f.stem: f.read_bytes() for f in src.glob("*_*.bin") if f.stem not in have and (inside is None or f.stem in inside)}
    land = set(add)
    fresh = lambda x, z: f"{math.floor(x / TILE)}_{math.floor(z / TILE)}" in land
    lines, find = load(folder / "lines.json"), load(folder / "find.json")
    before_ = json.dumps(lines)
    for k in option("line"):
        near = rail(k, server, dict(server=json.loads((src.parents[1] / "suburbs.json").read_text(encoding="utf8")), lines=load(src / "lines.json")), lines, fresh)
        add |= {t: (src / f"{t}.bin").read_bytes() for t in near if t in have and t not in option("leave").split() and (src / f"{t}.bin").exists()}
    before = [len(find[k]) for k in ("areas", "roads", "items")]
    join(find, load(src / "find.json"), fresh, option("town"))
    for part in filter(None, option("towns").split(";")):  # areas whose addresses name the next big city
        town, _, names = part.partition(":")
        for a in find["areas"]:
            if a[0] in names.split(",") and any(fresh(a[1] + i * TILE, a[2] + j * TILE) for i in range(-6, 7) for j in range(-6, 7)):
                a[5] = town
    blobs = {f.stem: f.read_bytes() for f in folder.glob("*_*.bin")} | add
    index, extra = pack(find), (folder / "lines.json").read_bytes() if json.dumps(lines) == before_ else pack(lines)
    version = hashlib.sha256(b"".join(blobs[k] for k in sorted(blobs)) + extra + index).hexdigest()[:10]
    out = keep.CITY / version
    folder.rename(out)
    for k, b in add.items():
        (out / f"{k}.bin").write_bytes(b)
    (out / "find.json").write_bytes(index)
    (out / "lines.json").write_bytes(extra)
    city["v"], city["has"] = version, " ".join(sorted(blobs, key=lambda k: tuple(map(int, k.split("_")))))
    if sea:
        city["sea"] = " ".join(sorted(sea - set(add)))
    X, Z = zip(*(map(int, k.split("_")) for k in blobs))
    print("bounds before", {k: city[k] for k in ("x0", "x1", "z0", "z1")}, "tiles now", min(X) * TILE, max(X) * TILE + TILE, min(Z) * TILE, max(Z) * TILE + TILE)
    city.update(x0=max(city["x0"], max(X) * TILE + TILE), x1=min(city["x1"], min(X) * TILE), z0=min(city["z0"], min(Z) * TILE), z1=max(city["z1"], max(Z) * TILE + TILE))  # x0 is the south
    keep.SERVER.write_text(json.dumps(server, separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    print("new tiles", len(add), sum(map(len, add.values())) // 1024, "kB; areas, roads, items", before, "->", [len(find[k]) for k in ("areas", "roads", "items")], len(index) // 1024, "kB; version", version)


if __name__ == "__main__":
    main()
