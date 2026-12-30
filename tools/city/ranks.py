"""The stands of auto-rickshaws and taxis that people have put on OpenStreetMap (amenity=taxi): where they stand and what they are called.

  python tools/city/ranks.py     needs osmium, and $OVERTURE/Bombay.osm.pbf as bbbike.py fetch saves it (ODbL)
Writes web/src/scene/real/ranklist.ts for the page and server/unscriptia/world/ranks.json for the people of the city. A stand that nobody has mapped is not there: none is made up.
"""
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
NOT = re.compile(r"drop ?off|travels|pune taxi", re.I)  # no stand: where one gets out, and the counters of coach companies


def read():
    import osmium

    class Stands(osmium.SimpleHandler):
        out = []

        def add(self, tags, lat, lon):
            if tags.get("amenity") == "taxi" and tags.get("access") not in ("private", "delivery") and not NOT.search(tags.get("name", "")):
                self.out.append((tags.get("name:en") or tags.get("name", ""), tags.get("taxi_vehicle", ""), tags.get("description", ""), lat, lon))

        def node(self, n):
            self.add(n.tags, n.location.lat, n.location.lon)

        def area(self, a):
            if a.tags.get("amenity") == "taxi":
                r = [(p.lat, p.lon) for ring in a.outer_rings() for p in ring]
                self.add(a.tags, sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))

    s = Stands()
    s.apply_file(str(SAVE / "Bombay.osm.pbf"), locations=True)
    return s.out


def main():
    sys.path.insert(0, str(ROOT / "server"))
    from unscriptia.world import layout
    from regions import LAT0, LON0, MX, MY
    out = []
    for name, vehicle, more, lat, lon in read():
        x, z = -1000 - (lat - LAT0) * MY, -2494.4 - (lon - LON0) * MX
        cab = layout.cab(x, z) == "taxi" or vehicle == "motorcar" or (re.search(r"\btaxi\b", name, re.I) and not re.search(r"rick?sh|auto", name, re.I))
        name = re.sub(r"\s+", " ", re.sub(r"rikshaw|riksha\b|autorickshaw|auto rickshaw", "rickshaw", name, flags=re.I)).strip()
        name = " ".join(w if w.isupper() or w[:1].isupper() else w.capitalize() if len(w) > 3 else w for w in name.split())
        name = name[:1].upper() + name[1:]
        if re.fullmatch(r"(auto |rickshaw |taxi )?stand", name, re.I) or not name:
            name = ""
        if any(math.dist((x, z), (q[1], q[2])) < 22 for q in out):  # both ends of one line
            continue
        out.append([name, round(x, 1), round(z, 1), int(bool(cab)), int(bool(re.search(r"share", name + more, re.I) or "per seat" in more))])
    out.sort(key=lambda q: (-q[1], q[2]))
    inside = [q for q in out if layout.area_at(q[1], q[2])]
    print(len(out), "stands,", len(inside), "in the city,", sum(q[3] for q in inside), "of taxis,", sum(bool(q[0]) for q in inside), "with a name,", sum(q[4] for q in inside), "shared")
    (ROOT / "server/unscriptia/world/ranks.json").write_text("[\n" + ",\n".join(json.dumps(q, ensure_ascii=False) for q in inside) + "\n]\n", encoding="utf-8")
    (ROOT / "web/src/scene/real/ranklist.ts").write_text("// Made by tools/city/ranks.py from OpenStreetMap (ODbL): the stands of auto-rickshaws and taxis. Name if it has one, x, z, 1 for taxis, 1 for shared rickshaws.\nexport type Rank = [name: string, x: number, z: number, taxi: 0 | 1, share: 0 | 1]\nexport const RANKS: Rank[] = " + json.dumps(inside, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n  [") + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
