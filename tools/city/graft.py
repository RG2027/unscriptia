"""Adds the new tiles of a build to the city that is live, and leaves every tile, line and place that stands as it is: browsers need not load them again, and nobody who lives there moves.

  python tools/city/build.py --try .cache/try        with the larger region.json
  python tools/city/graft.py .cache/try --town=Bhiwandi:Kalher,Mankoli,Bhadvad     -> web/public/city/<new version>, suburbs.json     (then trades.py, busy.py, outline.mjs, centres.mjs and centres.py)

The search index gets the areas, streets and places of the new tiles, all of which belong to `--town`; a street that goes on into them is drawn as far as it goes now.
"""
import collections
import gzip
import hashlib
import json
import math
import sys
from pathlib import Path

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


def main():
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    city, src = server["city"], Path(sys.argv[1]) / "city"
    folder, src = keep.CITY / city["v"], next(p for p in src.iterdir() if p.is_dir())
    sea = set(city.get("sea", "").split())
    have = set(city["has"].split()) - sea
    add = {f.stem: f.read_bytes() for f in src.glob("*_*.bin") if f.stem not in have}
    fresh = lambda x, z: f"{math.floor(x / TILE)}_{math.floor(z / TILE)}" in add
    lines, find = folder / "lines.json", load(folder / "find.json")
    before = [len(find[k]) for k in ("areas", "roads", "items")]
    join(find, load(src / "find.json"), fresh, next((v[7:] for v in sys.argv if v.startswith("--town=")), ""))
    blobs = {f.stem: f.read_bytes() for f in folder.glob("*_*.bin")} | add
    index, extra = pack(find), lines.read_bytes()
    version = hashlib.sha256(b"".join(blobs[k] for k in sorted(blobs)) + extra + index).hexdigest()[:10]
    out = keep.CITY / version
    folder.rename(out)
    for k, b in add.items():
        (out / f"{k}.bin").write_bytes(b)
    (out / "find.json").write_bytes(index)
    city["v"], city["has"] = version, " ".join(sorted(blobs, key=lambda k: tuple(map(int, k.split("_")))))
    if sea:
        city["sea"] = " ".join(sorted(sea - set(add)))
    X, Z = zip(*(map(int, k.split("_")) for k in blobs))
    print("bounds before", {k: city[k] for k in ("x0", "x1", "z0", "z1")}, "tiles now", min(X) * TILE, max(X) * TILE + TILE, min(Z) * TILE, max(Z) * TILE + TILE)
    keep.SERVER.write_text(json.dumps(server, separators=(",", ":"), ensure_ascii=False), encoding="utf8", newline="\n")
    print("new tiles", len(add), sum(map(len, add.values())) // 1024, "kB; areas, roads, items", before, "->", [len(find[k]) for k in ("areas", "roads", "items")], len(index) // 1024, "kB; version", version)


if __name__ == "__main__":
    main()
