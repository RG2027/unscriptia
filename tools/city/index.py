"""The search index of the city, from the tiles that are there: python tools/city/index.py

Reads   web/public/city/<version>/*.bin and lines.json, server/unscriptia/world/suburbs.json
Writes  web/public/city/<version>/find.json (gzip bytes, like the tiles); the browser loads it when the search opens
Needs nothing but Python. build.py knows more (road names, postcodes) and may write the same file itself:
{ v, kinds, areas: [[name, x, z, pin]], roads: [[name, area, side, [[x, z], ... up to 4]]],
  items: [[name, kind, x, z, area, side (0 none, 1 East, 2 West), road or -1, pin, house number]] }
"""
import gzip
import json
import math
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KINDS = ["station", "area", "road", "building", "flats", "office", "shop", "food", "school", "hospital", "temple", "park", "hotel", "bank", "mall", "bus", "site", "other"]
# What a name says about a place. The first line that fits wins.
WORDS = [("bus", r"bus (station|depot|stop|stand|terminus)|\bdepot$"), ("hospital", r"hospital|clinic|nursing|matern|dental|blood|health|diagnos|patholog|\beye\b|dispensary|orthop|surgical|sonograph|ayurved"),
         ("school", r"school|college|vidya|institut|academy|classes|universit|kinder|play ?group|nursery|shala\b|jr\.? ?college|tut(or|ion)|\bcoaching"),
         ("bank", r"\bbank\b|\batm\b|credit society|sahakari bank"), ("mall", r"\bmall\b|\bd-?mart\b|shopping (cent|comp)|\bmarket\b|big bazaar|super ?market|hypermarket"),
         ("food", r"restaurant|caf[eé]|coffee|dhaba|pizza|sweets|baker|chinese|kitchen|biryani|mcdonald|domino|burger|starbucks|\bbar\b|juice|ice ?-?cream|chaayos|\bkfc\b|subway|darbar|snack|vada ?pav|\btea\b|chai|punjab(i)? |family garden|misal|dosa|curry|food|foodcourt|barbeque|tandoor"),
         ("hotel", r"\bhotel\b|\blodge\b|\binn\b|guest ?house|\bresort\b|residency club|marriott|novotel|ibis"), ("temple", r"mandir|temple|church|masjid|mosque|gurud?wara|derasar|chapel|\bmath\b|cathedral|dargah|ashram|upashray"),
         ("park", r"\bpark$|garden$|udyan|maidan|playground|\bground$|beach|chowpatty|\blake$"), ("office", r"industrial|\bestate\b|office|\bltd\b|\bpvt\b|\bllp\b|it park|commerc|chambers|business|corporate|techno|\bpolice\b|court|post office|fire station|ward|\bcent(er|re)\b")]
OF = {0: "building", 1: "flats", 2: "flats", 3: "shop", 4: "office", 5: "other", 6: "temple", 11: "park", 12: "park", 13: "park", 14: "park", 15: "park", 18: "site"}  # kind of board, when the name tells nothing


def kind(code, name):
    n = name.lower()
    if code == 18:
        return "other" if re.search(r"landfill|quarry|dump", n) else "site"
    for k, w in WORDS:
        if (code in (1, 2) and k in ("park", "food", "office", "school", "temple")) or (code in (6, 11, 12, 14, 15) and k != OF[code]):
            continue  # "Garden View" is a house, and a sports ground of a school is a ground
        if re.search(w, n):
            return k
    return OF.get(code, "other")


def boards(path):
    """Every name board of one tile, in metres of the city."""
    b, (ix, iz) = gzip.decompress(path.read_bytes()), map(int, path.stem.split("_"))
    size = struct.unpack_from("<I", b, 12)[0]
    return [(ix * 500 + 250 + q[0], iz * 500 + 250 + q[2], q[5], q[6].strip()) for q in json.loads(b[-size:])] if size else []


def main():
    data = json.loads((ROOT / "server/unscriptia/world/suburbs.json").read_text(encoding="utf8"))
    out = ROOT / "web/public/city" / data["city"]["v"]
    tracks, areas = json.loads(gzip.decompress((out / "lines.json").read_bytes()))["tracks"], data["areas"]

    def rail(x):  # the middle of the four tracks at this x
        k = max(0, min(len(tracks["z"][0]) - 1, round((tracks["x0"] - x) / tracks["step"])))
        return sum(t[k] for t in tracks["z"]) / 40

    side = lambda x, z: 2 if z > rail(x) else 1
    near = lambda x, z: min((i for i, a in enumerate(areas) if a["id"] != "rammandir"), key=lambda i: abs(areas[i]["x"] - x) + .15 * abs(areas[i]["z"] - z))  # the suburbs lie like bands across the line; Ram Mandir is a station, in addresses the land around it is Goregaon or Jogeshwari
    items, roads, been = [], [], {}

    def put(name, k, x, z, apart=80):
        key = re.sub(r"\W", "", name.lower())
        if len(key) < 2 or any(math.dist(p, (x, z)) < apart for p in been.get(key, ())):
            return
        been.setdefault(key, []).append((x, z))
        items.append([name, KINDS.index(k), round(x, 1), round(z, 1), near(x, z), side(x, z) if k != "station" else 0, -1, "", ""])

    for a in areas:
        for key, p in a["places"].items():
            what = key.rsplit("_", 1)[1]
            if what == "street":
                roads.append([p["name"], near(p["x"], p["z"]), side(p["x"], p["z"]), [[round(p["x"], 1), round(p["z"], 1)]]])
            elif what in ("station", "chai", "food", "police"):
                put(p["name"], dict(station="station", police="office").get(what, "food"), p["x"], p["z"])
    stations = {p["name"].lower() for p in areas}
    for f in sorted(out.glob("*.bin")):
        for x, z, code, name in boards(f):
            if name.lower() not in stations:
                put(name, kind(code, name), x, z)
    for a in areas:  # the grounds and offices that people visit: their boards may have been left out
        for key, p in a["places"].items():
            if (what := key.rsplit("_", 1)[1]) in ("office", "mall", "school", "clinic", "temple", "park"):
                put(p["name"], dict(office="office", clinic="hospital").get(what) or kind(6 if what == "temple" else 11 if what == "park" else 3, p["name"]), p["x"], p["z"], 260)
    d = dict(v=1, kinds=KINDS, areas=[[a["name"], a["x"], a["z"], ""] for a in areas], roads=roads, items=items)
    b = gzip.compress(json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    (out / "find.json").write_bytes(b)
    print(len(items), "places,", len(roads), "roads,", len(b) // 1024, "kB", {k: sum(KINDS[i[1]] == k for i in items) for k in KINDS})


if __name__ == "__main__":
    main()
