"""Every house of worship that the map knows at its own spot. Three sorts of sources, best first:

outline   a building of the map that is tagged as one, or the largest fitting house on land that is
point     a place with a name and a position: the house that it stands in, if a temple could have that size
shrine    the same, but there is no such house: a small shrine on the nearest free ground, at most 25 m away; without any, the name goes to the nearest house
"""
import math
import random
import re

import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import Point, Polygon, box
from shapely.strtree import STRtree

BIG = re.compile(r"church|cathedral|chapel|masjid|mosque|musjid|dargah|jamat|gurud?wara|basilica|vihar|derasar|jain", re.I)  # halls; most Hindu temples are small


def fits(p, t, h, name, home):
    if "as" in t or home or t.get("name") or t.get("amenity") not in (None, "place_of_worship"):
        return False
    return 9 <= p.area <= (1800 if BIG.search(name) else 650) and h <= (17 if BIG.search(name) else 10.5)


def place(houses, points, ground, roads, blocked, homes, rails, label, at, frame, height, log):
    """Changes and adds to `houses`. `blocked`: shapes where people stand and walk; `homes`: points on the walls of homes."""
    want = [(label(t, 60), p.representative_point(), p, 2) for k, p, t in ground if t.get("landuse") == "religious" and label(t)]
    want += [(label(e["tags"], 60), Point(at(e["lon"], e["lat"])), None, e["tags"].get("sure", 1)) for e in sorted(points.values(), key=lambda e: (-e["tags"].get("sure", 1), e["id"])) if e["tags"].get("amenity") == "place_of_worship" and label(e["tags"])]
    tree = STRtree([p for p, _ in houses])
    ht = STRtree([Point(h) for h in homes])
    is_home = lambda p: len(ht.query(p, "dwithin", distance=.4)) > 0
    lines = [shapely.LineString(r["p"]) for r in roads]
    rt, bt, tt = STRtree(lines), STRtree(blocked) if blocked else None, STRtree(rails)
    word = lambda n: set(re.findall(r"[a-z]{3,}", re.sub(r"\b(shree|shri|sri|temple|mandir|the)\b", "", n.lower())))
    known = [(p.centroid, word(t.get("name:en") or t.get("name") or "")) for p, t in houses if t.get("amenity") == "place_of_worship" or t.get("building") in ("temple", "church", "mosque", "chapel", "cathedral", "monastery", "shrine")]
    kt, done, new, count = STRtree([p for p, _ in known]), [], [], dict(outline=0, point=0, shrine=0, sign=0, known=0)
    taken = set()
    for name, c, area, sure in want:
        if not name or not frame.contains(c):
            continue
        w = word(name)
        if any(known[int(j)][1] & w or not w or not known[int(j)][1] for j in kt.query(c, "dwithin", distance=60)):  # drawn already; an unnamed one next to it is this one
            j = min((int(j) for j in kt.query(c, "dwithin", distance=60)), key=lambda j: known[j][0].distance(c))
            if not known[j][1]:
                k = min((int(k) for k in tree.query(known[j][0], "dwithin", distance=3)), key=lambda k: houses[k][0].centroid.distance(known[j][0]), default=None)
                if k is not None and not houses[k][1].get("name"):
                    houses[k] = (houses[k][0], dict(houses[k][1], name=name, amenity="place_of_worship"))
                    known[j] = (known[j][0], w or {name.lower()})
            count["known"] += 1
            continue
        if any(math.hypot(c.x - x, c.y - z) < 60 and (w & v or not w and not v) for x, z, v in done[-900:]):
            continue
        done.append((c.x, c.y, w))
        near = sorted((houses[int(j)][0].distance(c), int(j)) for j in tree.query(c, "dwithin", distance=30))
        if area is not None:
            near = sorted((-houses[j][0].area, j) for _, j in near if area.contains(houses[j][0].centroid)) or near
        ok = [j for d, j in near if (d <= (6 if houses[j][0].area < 400 else 1) or area is not None) and j not in taken and fits(*houses[j], height(*houses[j]), name, is_home(houses[j][0]))]
        if ok:
            j = ok[0]
            houses[j] = (houses[j][0], dict(houses[j][1], name=name, amenity="place_of_worship"))
            taken.add(j)
            count["outline" if area is not None else "point"] += 1
            continue
        r, spot = random.Random(int(c.x * 100) * 31 + int(c.y * 100)), None
        size = 9 + r.random() * 4 if BIG.search(name) else 4.6 + r.random() * 2.6
        j = rt.nearest(c)
        q = lines[j].interpolate(lines[j].project(c))
        turn = math.degrees(math.atan2(q.y - c.y, q.x - c.x))
        for ring in range(0, 13):
            for s in range(max(1, ring * 6)):
                a, far = s / max(1, ring * 6) * math.tau, ring * 1.9
                x, z = c.x + math.cos(a) * far, c.y + math.sin(a) * far
                b = shapely.affinity.rotate(box(x - size / 2, z - size / 2, x + size / 2, z + size / 2), turn)
                if len(tree.query(b, "dwithin", distance=.8)) or bt is not None and len(bt.query(b, "dwithin", distance=.8)) or len(tt.query(b, "dwithin", distance=4)) or any(math.hypot(x - u.x, z - u.y) < 14 for u, _ in new[-300:]):
                    continue
                if any(lines[int(i)].distance(b) < roads[int(i)]["w"] / 2 + .4 for i in rt.query(b, "dwithin", distance=13)):
                    continue
                spot = b
                break
            if spot:
                break
        if spot is not None:
            new.append((spot.centroid, (spot, dict(name=name, amenity="place_of_worship", shrine=1))))
            count["shrine"] += 1
            continue
        ok = [j for d, j in near if d <= 25 and j not in taken and fits(*houses[j], height(*houses[j]), name, is_home(houses[j][0]))]
        if ok:
            j = ok[0]
            houses[j] = (houses[j][0], dict(houses[j][1], name=name, amenity="place_of_worship"))
            taken.add(j)
            count["point"] += 1
        else:
            count["sign"] += 1  # inside a big house: the board on its wall, see build.py
    log("houses of worship", count)
    return houses + [h for _, h in new]


# --- Indian letters into Latin ones, for names that the map has in Devanagari only ---
SIGN = dict(zip("ािीुूृेैोौंँः", ("a", "i", "i", "u", "u", "ru", "e", "ai", "o", "au", "n", "n", "h")))
VOWEL = dict(zip("अआइईउऊऋएऐओऔ", ("a", "a", "i", "i", "u", "u", "ru", "e", "ai", "o", "au")))
LETTER = dict(zip("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ", "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l v sh sh s h l".split()))


def latin(s):
    out = []
    for word in re.split(r"([^\u0900-\u097f]+)", s):
        o, n = "", len(word)
        for i, c in enumerate(word):
            after = word[i + 1] if i + 1 < n else ""
            if c in LETTER:
                last = i == n - 1
                o += LETTER[c] + ("" if after in SIGN and after not in "ंँः" or after == "्" or last and n > 1 or after == "़" else "a")
            else:
                o += VOWEL.get(c) or SIGN.get(c) or ("" if "\u0900" <= c <= "\u097f" else c)
        out.append(o[:1].upper() + o[1:])
    return re.sub(r"\s+", " ", re.sub(r"\bShrii?\b", "Shri", "".join(out))).strip()
