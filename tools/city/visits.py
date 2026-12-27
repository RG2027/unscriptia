"""Writes server/tests/visits.json: 300 searches as a visitor would type them, drawn from the raw map with a fixed seed, and the best known places of the city.

  python tools/city/visits.py        reads $OVERTURE (default ../overture); nothing of build.py, tidy.py or the index is used, so the list cannot favour them

[what is typed, kind, lat, lon, reach in metres, words of the true name, where the viewer looks (lat, lon)]
"""
import collections
import json
import os
import random
import re
from pathlib import Path

import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
R = random.Random(2612)
# kind: how many, least confidence, what the name must say
KINDS = dict(temple=(42, .5, r"\b(mandir|temple|devalay)\b"), mosque=(16, .5, r"\b(masjid|mosque|dargah)\b"), church=(14, .5, r"\bchurch\b"), school=(30, .5, r"\b(school|vidyalaya|college)\b"), hospital=(26, .5, r"\bhospital\b"),
             society=(34, .5, r"\b(chs|apartments?|society|heights|residency|towers?)\b"), hotel=(14, .77, r"\bhotel\b"), market=(14, .5, r"\b(mall|market|bazaa?r|plaza|shopping cent(re|er))\b"), park=(16, .5, r"\b(park|garden|udyan|maidan|ground)\b"),
             hall=(10, .5, r"\b(hall|auditorium|sabhagruha?|natya\w*)\b"), shop=(22, .8, r"\b(stores?|jewellers|bakery|sweets|dairy|electronics|collections?|sarees?|opticals?|hardware)\b"), food=(16, .8, r"\b(restaurant|cafe|dhaba|kitchen|snacks)\b"), public=(12, .5, r"\b(police station|post office|fire station|bus depot|fire brigade)\b"))
# The best known places and malls: typed, latitude, longitude, reach, a word of the name. Positions: public maps, to about 100 m.
FAMOUS = [("gateway of india", 18.9220, 72.8347, 250, "gateway"), ("taj mahal palace", 18.9217, 72.8332, 250, "taj"), ("cst station", 18.9400, 72.8354, 400, "csmt|chhatrapati"), ("vt station", 18.9400, 72.8354, 400, "csmt|chhatrapati"), ("marine drive", 18.9430, 72.8230, 2500, "marine|netaji"), ("haji ali", 18.9828, 72.8089, 700, "haji ali"),
          ("siddhivinayak", 19.0169, 72.8304, 300, "siddhi ?vinayak"), ("mahalaxmi temple", 18.9774, 72.8060, 300, "mahala[kx]"), ("mount mary church", 19.0466, 72.8226, 400, "mount mary|basilica"), ("juhu beach", 19.0980, 72.8265, 1800, "juhu"), ("iskcon juhu", 19.1130, 72.8268, 300, "iskcon"), ("wankhede stadium", 18.9389, 72.8258, 300, "wankhede"),
          ("crawford market", 18.9474, 72.8345, 300, "crawford|jyotiba|mahatma"), ("chor bazaar", 18.9600, 72.8270, 600, "chor"), ("dharavi", 19.0400, 72.8540, 1800, "dharavi"), ("dhobi ghat", 18.9829, 72.8252, 500, "dhobi"), ("sanjay gandhi national park", 19.2250, 72.8690, 4500, "national park"), ("kanheri caves", 19.2065, 72.9061, 900, "kanheri"),
          ("powai lake", 19.1270, 72.9050, 1600, "powai lake"), ("iit bombay", 19.1334, 72.9133, 1500, "iit|indian institute"), ("film city goregaon", 19.1600, 72.8850, 2500, "film"), ("global vipassana pagoda", 19.2282, 72.8060, 500, "pagoda"), ("essel world", 19.2310, 72.8060, 900, "essel|water kingdom"), ("aarey colony", 19.1550, 72.8750, 4000, "aarey"),
          ("phoenix palladium", 18.9948, 72.8246, 500, "palladium|phoenix"), ("phoenix marketcity", 19.0866, 72.8890, 500, "phoenix"), ("infiniti mall malad", 19.1845, 72.8345, 500, "infiniti"), ("inorbit malad", 19.1725, 72.8360, 500, "inorbit"), ("oberoi mall", 19.1738, 72.8605, 500, "oberoi"), ("r city mall", 19.0997, 72.9164, 500, "r ?city"),
          ("viviana mall", 19.2088, 72.9717, 500, "viviana|lake shore"), ("korum mall", 19.2020, 72.9650, 600, "korum"), ("inorbit vashi", 19.0650, 73.0010, 600, "inorbit"), ("seawoods grand central", 19.0220, 73.0190, 700, "seawoods|nexus|grand"), ("jio world drive", 19.0620, 72.8650, 900, "jio|maker"), ("growel mall kandivali", 19.2020, 72.8610, 700, "growel"),
          ("lilavati hospital", 19.0510, 72.8290, 400, "lilavati"), ("kokilaben hospital", 19.1312, 72.8250, 400, "kokilaben"), ("kem hospital", 19.0025, 72.8420, 500, "kem|king edward"), ("jj hospital", 18.9630, 72.8340, 500, "j ?j|jamsh"), ("airport terminal 2", 19.0978, 72.8744, 1200, "terminal|airport"), ("jari mari mandir", 19.09176, 72.88248, 200, "jari ?mari"),
          ("jari mari mandir sakinaka", 19.09176, 72.88248, 200, "jari ?mari"), ("andheri kurla road", 19.0980, 72.8830, 3500, "kurla|mathuradas"), ("saki naka", 19.1035, 72.8880, 1300, "saki"), ("vasai fort", 19.3300, 72.8150, 900, "fort"), ("jivdani mandir virar", 19.4664, 72.8275, 900, "jivdani"), ("titwala ganpati mandir", 19.2960, 73.2060, 2500, "gan(pati|esh)|vinayak"), ("upvan lake", 19.2230, 72.9560, 700, "upvan"), ("dy patil stadium", 19.0420, 73.0270, 600, "patil")]


def main():
    tiles = {int(k): v for k, v in json.loads(Path(__file__).with_name("region.json").read_text()).items()}
    x = lambda la, lo: (int((-1000 - (la - 18.88) * 110690) // 500), int((-2494.4 - (lo - 72.85) * 111320 * .94391) // 500))
    built = lambda la, lo: any(a <= x(la, lo)[1] <= b for a, b in tiles.get(x(la, lo)[0], ()))  # what is not built cannot be found
    div = pq.read_table(SAVE / "division.parquet", columns=["subtype", "names", "bbox"]).to_pylist()
    areas = [(r["names"]["primary"], r["bbox"]["ymin"], r["bbox"]["xmin"]) for r in div if r["subtype"] in ("macrohood",) and re.fullmatch(r"[A-Za-z .]{4,24}", r["names"]["primary"] or "")]
    here = lambda la, lo: built(la, lo) and 18.89 < la < 19.47 and 72.76 < lo < 73.12 and min(abs(la - a[1]) + abs(lo - a[2]) for a in areas) < .03
    raw = pq.read_table(SAVE / "place.parquet", columns=["names", "confidence", "addresses", "bbox"], filters=[("confidence", ">=", .5)]).to_pylist()
    rows = [(re.sub(r"\s+", " ", re.split(r"\s*[|(,/]\s*|\s+-\s+", r["names"]["primary"] or "")[0]).strip(), r["confidence"], r["bbox"]["ymin"], r["bbox"]["xmin"]) for r in raw]
    rows = [r for r in rows if re.fullmatch(r"[A-Za-z0-9 .'&-]{6,38}", r[0]) and 2 <= len(r[0].split()) <= 6 and here(*r[2:]) and not re.search(r"\b(dr|mr|mrs|adv|opp|near|best|house of)\b", r[0], re.I)]
    count = collections.Counter(re.sub(r"\W", "", r[0].lower()) for r in rows)
    look = [(a[1], a[2]) for a in areas]
    out = []
    for kind, (n, least, rx) in KINDS.items():
        l = sorted({r for r in rows if r[1] >= least and re.search(rx, r[0], re.I)})
        R.shuffle(l)
        used = collections.Counter()
        for name, _, la, lo in l:
            near = min(areas, key=lambda a: abs(la - a[1]) + abs(lo - a[2]))[0]
            base = re.sub(r"\s+(East|West)$", "", near)
            if used[base] >= 2 or sum(used.values()) >= n:
                continue
            used[base] += 1
            q, many, how = name.lower(), count[re.sub(r"\W", "", name.lower())], R.random()
            if many > 2 or how < .35:
                q = q if base.lower() in q else f"{q} {base.lower()}"
            elif how < .5:  # one letter wrong
                w = max(q.split(), key=len)
                k = R.randrange(1, len(w) - 1)
                q = q.replace(w, R.choice((w[:k] + w[k + 1:], w[:k] + w[k] + w[k:], w[:k - 1] + w[k] + w[k - 1] + w[k + 1:])), 1)
            elif how < .65:  # another word for the same
                for a, b in (("mandir", "temple"), ("temple", "mandir"), ("masjid", "mosque"), ("society", "chs"), ("apartment", "apt"), ("shree ", ""), ("shri ", ""), ("maidan", "ground"), ("udyan", "garden")):
                    if a in q:
                        q = q.replace(a, b, 1).strip()
                        break
            out.append([q, kind, round(la, 5), round(lo, 5), 200 if many <= 2 else 600, name, *(round(v, 4) for v in R.choice(look))])
    small = [(r["names"]["primary"], r["bbox"]["ymin"], r["bbox"]["xmin"]) for r in div if r["subtype"] in ("neighborhood", "microhood") and re.fullmatch(r"[A-Za-z .]{5,24}", r["names"]["primary"] or "") and here(r["bbox"]["ymin"], r["bbox"]["xmin"])]
    once = collections.Counter(a[0].lower() for a in small)
    for name, la, lo in R.sample(sorted(a for a in small if once[a[0].lower()] == 1), 18):
        out.append([name.lower(), "area", round(la, 5), round(lo, 5), 700, name, *(round(v, 4) for v in R.choice(look))])
    road = collections.defaultdict(list)
    for r in pq.read_table(SAVE / "segment.parquet", columns=["names", "class", "subtype", "bbox"]).to_pylist():
        n = (r["names"] or {}).get("primary") or ""
        if r["subtype"] == "road" and r["class"] in ("primary", "secondary", "tertiary", "residential") and re.fullmatch(r"[A-Za-z .]{8,34}(Road|Marg|Lane|Path)", n) and here(r["bbox"]["ymin"], r["bbox"]["xmin"]):
            road[n].append((r["bbox"]["ymin"], r["bbox"]["xmin"]))
    for name in R.sample(sorted(n for n, l in road.items() if len(l) > 2 and max(abs(a[0] - l[0][0]) + abs(a[1] - l[0][1]) for a in l) < .03), 16):
        la, lo = road[name][len(road[name]) // 2]
        out.append([name.lower(), "road", round(la, 5), round(lo, 5), 2500, name, *(round(v, 4) for v in R.choice(look))])
    for q, la, lo, reach, word in FAMOUS:
        out.append([q, "famous", la, lo, reach, word, *(round(v, 4) for v in R.choice(look))])
    (ROOT / "server/tests/visits.json").write_text("[\n" + ",\n".join(json.dumps(o, ensure_ascii=False) for o in out) + "\n]\n", encoding="utf8", newline="\n")
    print(len(out), collections.Counter(o[1] for o in out))


if __name__ == "__main__":
    main()
