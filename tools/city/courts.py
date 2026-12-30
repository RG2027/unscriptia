"""Where people play and swim: the courts, pitches, swimming pools and playgrounds of the map, at their real place, size and direction.

  OVERTURE=<folder with Bombay.osm.pbf> python tools/city/courts.py [report]     -> web/src/scene/real/courtdata.ts      (needs osmium, shapely)

Everything comes from OpenStreetMap: the kind of sport, and the outline. The lines on a court have the size of the rules; a court whose outline is too small for them gets smaller ones, and an outline with room for more than one gets as many as fit.
What stands under a house of our map is left out, unless the house is low and carries it on its roof.
"""
import collections
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(Path(__file__).parent)]
import keep  # noqa: E402
from regions import at  # noqa: E402

OUT = ROOT / "web" / "src" / "scene" / "real" / "courtdata.ts"
# letter: (width and length of the lines, room that is needed around them on the sides and behind the ends)
RULES = {"t": (10.97, 23.77, 2.6, 4.2), "b": (6.1, 13.4, .7, 1.1), "k": (15, 28, 1, 1), "v": (9, 18, 2, 2.5), "p": (10, 20, .1, .1), "q": (6.1, 13.4, 1.2, 1.4), "f": (45, 90, 1.5, 1.5), "h": (55, 91.4, 1.5, 1.5)}
LEAST = {"t": .74, "b": .8, "k": .45, "v": .6, "p": .8, "q": .7, "f": .16, "h": .5}  # how much smaller than that a court may be
APRON = {"t": (.9, 1.4), "b": (.25, .45), "k": (.4, .4), "v": (.7, .9)}  # the painted ground round the lines of a court on a roof: half of that on the ground (courts.ts)
SPORT = [("t", "tennis"), ("b", "badminton"), ("k", "basketball"), ("v", "volleyball"), ("p", "padel"), ("q", "pickleball"), ("h", "field_hockey"), ("f", "soccer"), ("f", "football"), ("c", "cricket"), ("s", "skateboard"), ("k", "multi")]
# landmarks with a field or a pool of their own: every stadium (arenalist.ts), and one of landmarks.ts. Nothing is laid there a second time; server/tests/courts.mjs finds what is forgotten.
OWN = [(-5637, -680)] + [(float(x), float(z)) for x, z in re.findall(r'"sport":"[a-z]+","x":([-0-9.]+),"z":([-0-9.]+)', (ROOT / "web" / "src" / "scene" / "real" / "arenalist.ts").read_text(encoding="utf8"))]
# Azad Maidan has 22 pitches, which the map does not draw: as many as fit side by side into its outline, along north and south. The place of each is ours.
AZAD = [[-7692, -458], [-7692, -422], [-7638, -620], [-7638, -584], [-7638, -548], [-7638, -512], [-7638, -476], [-7638, -440], [-7584, -638], [-7584, -602], [-7584, -566], [-7584, -530], [-7584, -458], [-7530, -656], [-7530, -620], [-7530, -584], [-7530, -548], [-7530, -512], [-7530, -476], [-7530, -440]]


def sources(folder):
    import osmium
    from shapely.geometry import Point, Polygon
    for o in osmium.FileProcessor(str(folder / "Bombay.osm.pbf")).with_locations().with_filter(osmium.filter.KeyFilter("leisure")):
        what = o.tags.get("leisure")
        if what not in ("pitch", "swimming_pool", "playground", "fitness_station") or o.is_relation() or o.tags.get("indoor") == "yes":
            continue
        try:
            pts = [at(o.location.lon, o.location.lat)] if o.is_node() else [at(n.location.lon, n.location.lat) for n in o.nodes]
        except Exception:
            continue
        shape = Point(pts[0]) if len(pts) < 4 else Polygon(pts).buffer(0)
        if shape.is_empty or shape.geom_type == "MultiPolygon":
            continue
        sport = (o.tags.get("sport") or "").replace("table_tennis", "").split(";")
        letter = "w" if what == "swimming_pool" else "g" if what == "playground" else "e" if what == "fitness_station" else next((a for a, s in SPORT if s in sport), None)
        if letter:
            yield letter, shape, o.tags.get("name") or "", o.tags.get("surface") or "", o.tags.get("location") or ""


def lie(shape):
    """The box around an outline: middle, direction of its long side as a turn of our world (long side along local z), width, length."""
    c = list(shape.minimum_rotated_rectangle.exterior.coords)[:4]
    a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
    d = (c[1][0] - c[0][0], c[1][1] - c[0][1]) if a >= b else (c[2][0] - c[1][0], c[2][1] - c[1][1])
    return sum(p[0] for p in c) / 4, sum(p[1] for p in c) / 4, math.atan2(*d), min(a, b), max(a, b)


def courts(k, w, l):
    """How many courts lie in a box and how: [(across, along, turned, scale across, scale along)]."""
    W, L, s, e = RULES[k]
    if k in "fh":
        a, b = (w - 2 * s) / W, (l - 2 * e) / L
        return [(0, 0, 0, min(1.3, a), min(1.2, b, a * 1.35))] if min(a, b) >= LEAST[k] else []
    best = []
    for turned in (0, 1):
        A, B = (l, w) if turned else (w, l)
        n, m = max(1, math.floor((A + s) / (W + s * 1.6))), max(1, math.floor((B + e) / (L + e * 1.6)))
        q = min(1, (A + .9) / W, (B + 1.6) / L) if n * m == 1 else min(1, (A / n - s * .8) / W, (B / m - e * .8) / L)  # one alone may be drawn along its own lines
        if q < LEAST[k] or n * m > 8 or k == "k" and q < 1 and A * B < 60:
            continue
        cells = [((i - (n - 1) / 2) * A / n, (j - (m - 1) / 2) * B / m) for i in range(n) for j in range(m)]
        cells = [(y, x) if turned else (x, y) for x, y in cells]
        got = [(x, y, turned, q, q) for x, y in cells]
        if len(got) * q > sum(g[3] for g in best):
            best = got
    return best


def settle(k, body, room, roof, others, least=.6):
    """A court that sticks out over the edge of its roof, or into a house beside it, moves a few metres or gets a little smaller until it lies there whole: (dx, dz, scale), or None if there is no room.
    `room` is what it may lie on, or for a court on the ground what it must keep clear of."""
    from shapely import affinity
    far = 8 if roof else 3
    steps = sorted((q for a in range(-16, 17) for b in range(-16, 17) if math.hypot(*(q := (a / 2, b / 2))) <= far), key=lambda q: math.hypot(*q))
    for scale in (1, .95, .9, .85, .8, .75, .7, .65, .6):
        if scale < least:
            break
        small = affinity.scale(body, scale, scale, origin="centroid")
        for dx, dz in steps:
            q = affinity.translate(small, dx, dz)
            if (room.contains(q) if roof else room.distance(q) > .3) and all(q.distance(o) > .2 for o in others):
                return dx, dz, scale
    return None


def main():
    from shapely.geometry import Point, Polygon, box
    from shapely import affinity
    from shapely.ops import unary_union
    from shapely.strtree import STRtree
    report = len(sys.argv) > 1
    server = json.loads(keep.SERVER.read_text(encoding="utf8"))
    live, size, tiles = keep.CITY / server["city"]["v"], keep.TILE, {}
    feast = STRtree([Point(g["x"], g["z"]).buffer(g["r"]) for v in json.loads(keep.SERVER.with_name("grounds.json").read_text(encoding="utf8")).values() for g in v])

    def tile(i, j):
        if (i, j) not in tiles:
            f = live / f"{i}_{j}.bin"
            T = keep.read_tile(f) if f.exists() else None
            tiles[i, j] = T and ([(Polygon(r[0]).buffer(0), h - .7 if k in (1, 2, 3, 5) and h > 5 else h) for k, h, r in T["b"]]  # a flat roof lies below its parapet (tile.worker.ts)
                              , [(p, w, fl) for _, fl, w, p, _ in T["r"] if len(p) > 1])
        return tiles[i, j]
    out, why, taken = collections.defaultdict(list), collections.Counter(), []
    alls = sorted(sources(Path(os.environ["OVERTURE"])), key=lambda q: (q[0] in "gc", -q[1].area))
    for k, shape, name, surface, where in alls:
        x, z = shape.centroid.x, shape.centroid.y
        i, j = math.floor(x / size), math.floor(z / size)
        R = math.sqrt(shape.area) + 60
        around = [T for a in range(math.floor((x - R) / size), math.floor((x + R) / size) + 1) for b in range(math.floor((z - R) / size), math.floor((z + R) / size) + 1) if (T := tile(a, b))]
        if not tile(i, j):
            why[k + " outside"] += 1
            continue
        houses = [(p, h) for T in around for p, h in T[0] if p.distance(shape) < 3]
        y = 0
        if shape.area:
            full = [h for p, h in houses if p.intersection(shape).area > .8 * shape.area]
            if full and max(full) <= 26:
                y, houses = max(full), []
            elif full:
                why[k + " under a high house"] += 1
                continue
        solid = [p for p, _ in houses]
        if k in "ge":
            box_ = lie(shape) if shape.area else (x, z, 0, 14, 14)
            q = [box_]
            if shape.area and shape.area < 40:
                q = [(x, z, box_[2], 9, 9)]
        elif not shape.area:
            why[k + " only a point"] += 1
            continue
        elif k in "wsc":
            q = [lie(shape)]
        else:
            m = lie(shape)
            if shape.area < .7 * m[3] * m[4]:
                why[k + " not a box"] += 1
                continue
            got = courts(k, m[3], m[4])
            if not got:
                why[k + " too small"] += 1
                if report:
                    print("small", k, round(m[3], 1), round(m[4], 1))
                continue
            c, s = math.cos(m[2]), math.sin(m[2])
            q = [(m[0] + a * c + b * s, m[1] - a * s + b * c, m[2] + (math.pi / 2 if t else 0), RULES[k][0] * sa, RULES[k][1] * sb) for a, b, t, sa, sb in got]
        for cx, cz, turn, w, l in q:
            turn = (turn + math.pi) % (2 * math.pi) - math.pi
            rect = affinity.translate(affinity.rotate(box(-w / 2, -l / 2, w / 2, l / 2), -math.degrees(turn), origin=(0, 0)), cx, cz)
            body = shape if k == "w" else rect
            if any(math.dist((cx, cz), o) < 25 for o in OWN):
                why[k + " part of a landmark"] += 1
                continue
            if k in "gec":
                pass
            elif sum(p.intersection(body).area for p in solid) > .02 * body.area:
                why[k + " in a house"] += 1
                continue
            if any(body.intersects(t) for t in taken) if k not in "gc" else False:
                why[k + " twice"] += 1
                continue
            if k in "tbkvpqse" and len(feast.query(rect, "intersects")):
                why[k + " where the city holds its fairs"] += 1
                continue
            taken.append(body)
            i, j = math.floor(cx / size), math.floor(cz / size)
            row = [k, round(cx - i * size - size / 2, 1), round(cz - j * size - size / 2, 1), round(turn, 3), round(w, 1), round(l, 1), round(y, 1)]
            if k == "w":
                ring = shape.simplify(.12).exterior.coords[:-1]
                row.append([v for p in ring for v in (round(p[0] - i * size - size / 2, 1), round(p[1] - j * size - size / 2, 1))] if shape.area < .97 * w * l else 0)
            out[f"{i}_{j}"].append(row)
            why[k + " ok"] += 1
    for cx, cz in AZAD:
        i, j = math.floor(cx / size), math.floor(cz / size)
        out[f"{i}_{j}"].append(["c", round(cx - i * size - size / 2, 1), round(cz - j * size - size / 2, 1), 1.571, 24.0, 30.0, 0])
    # Whole on their roof, and out of the houses.
    for key, rows in out.items():
        i, j = map(int, key.split("_"))
        X, Z = i * size + size / 2, j * size + size / 2

        def lies(q, wide=True):
            rim = .6 * (2 if q[5] >= 19 and q[4] >= 7 and not q[7] else .7 if q[4] * q[5] < 45 else 1.3) if q[0] == "w" and q[6] and wide else 0  # the tiles round a pool
            if q[0] == "w" and q[7]:
                return affinity.translate(Polygon(list(zip(q[7][::2], q[7][1::2]))), X, Z).buffer(rim, join_style="mitre")
            a, b = APRON.get(q[0], (0, 0)) if q[6] and wide else (rim, rim)
            return affinity.translate(affinity.rotate(box(-q[4] / 2 - a, -q[5] / 2 - b, q[4] / 2 + a, q[5] / 2 + b), -math.degrees(q[3]), origin=(0, 0)), X + q[1], Z + q[2])
        for q in list(rows):
            y, body = q[6], lies(q)
            if q[0] in "gef" or not y and q[0] == "w" or q[0] == "c" and not y:  # a large field ends at the wall, and round a pool there is a rim
                continue
            near = [(p, h) for a in (i - 1, i, i + 1) for b in (j - 1, j, j + 1) if (T := tile(a, b)) for p, h in T[0] if p.distance(body) < 30]
            room = unary_union([p for p, h in near if abs(h - y) < .4]).difference(unary_union([p for p, h in near if h > y + 1])).buffer(-.35) if y else unary_union([p for p, _ in near])
            if room.is_empty or (room.buffer(.36).contains(body) if y else room.intersection(body).area < .4):
                continue
            got = settle(q[0], body, room, bool(y), [lies(o, False) for o in rows if o is not q and o[0] not in "gce" and o[6] == y], LEAST[q[0]] * RULES[q[0]][0] / q[4] if q[0] in LEAST else .6)
            if got:
                why[q[0] + " moved a little"] += 1
                q[1], q[2], q[4], q[5] = round(q[1] + got[0], 1), round(q[2] + got[1], 1), round(q[4] * got[2], 1), round(q[5] * got[2], 1)
                if len(q) > 7 and q[7]:
                    mid = body.centroid.x - X, body.centroid.y - Z
                    q[7] = [round(mid[n % 2] + (v - mid[n % 2]) * got[2] + got[n % 2], 1) for n, v in enumerate(q[7])]
            elif y:
                why[q[0] + " without room on its roof"] += 1
                rows.remove(q)
            else:
                why[q[0] + " still in a house"] += 1
    text = ",".join(f'"{key}":{json.dumps(v, separators=(",", ":"))}' for key, v in sorted(out.items()) if v)
    OUT.write_text("// Written by tools/city/courts.py from OpenStreetMap: tile -> [kind, x and z from the middle of the tile, turn, width, length, height of the roof it lies on, for a pool that is no plain box its outline].\n"
                   f"export const COURTS: Record<string, (string | number | number[])[][]> = {{{text}}}\n", encoding="utf8")
    print(len(alls), sum(map(len, out.values())), OUT.stat().st_size)
    for a, b in sorted(why.items()):
        print(b, a)


if __name__ == "__main__":
    main()
