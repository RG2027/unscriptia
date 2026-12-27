"""The gates of the stadiums: where the people of the city go in, at the lane that comes nearest to the stands.

  node tools/city/seats.mjs && python tools/city/gates.py      -> server/unscriptia/world/stadiums.json

Run it with the packages of the server.
"""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT / "server"))
from unscriptia.world import layout  # noqa: E402

file = ROOT / "server/unscriptia/world/stadiums.json"
data = json.loads(file.read_text())
shapes = {a["id"]: a for a in json.loads(re.search(r"ARENAS[^=]*= (\[.*\])", (ROOT / "web/src/scene/real/arenalist.ts").read_text(), re.S)[1].replace("},\n]", "}]"))}
for s in data["stadiums"]:
    a = shapes[s["id"]]
    pts = [(math.atan2(x, z), math.hypot(x, z)) for q in (a["field"], *(t["b"] for t in a["stands"])) for x, z in zip(q[::2], q[1::2])]
    wall = lambda w: max((r for v, r in pts if abs(math.atan2(math.sin(v - w), math.cos(v - w))) < .3), default=max(a["long"], a["wide"]) / 2)
    best = None
    for area in sorted(layout.AREAS, key=lambda q: math.hypot(q["platform"]["x"] - s["x"], q["platform"]["z"] - s["z"]))[:4]:
        streets = layout.STREETS[area["id"]]
        for i, (p, q) in enumerate(streets.edges):
            if min(p, q) < streets.rail:
                continue
            (ax, az), (bx, bz) = streets.p[p], streets.p[q]
            if math.dist((ax, az), (s["x"], s["z"])) > 420:
                continue
            for k in range(11):
                x, z = ax + (bx - ax) * k / 10, az + (bz - az) * k / 10
                dx, dz = x - s["x"], z - s["z"]
                gap = math.hypot(dx, dz) - wall(math.atan2(dx, dz)) if dx or dz else -1
                if gap > 2.5 and (best is None or gap < best[0]) and layout.area_at(x, z) is area and layout.covers(area, x, z):
                    best = gap, area["id"], round(x, 2), round(z, 2)
    if not best or best[0] > 60:
        s.update(area=None, gate=None)  # no lane of the city leads there: nobody can go
        print(s["id"], "has no way in")
        continue
    gap, area, x, z = best
    s.update(area=area, gate=[x, z, round(math.atan2(s["x"] - x, s["z"] - z), 3)])
    station = layout.AREA[area]["platform"]
    print(s["id"], area, "gate", x, z, f"{gap:.0f} m from the stand,", f"{layout.length(layout.path_between((station['x'], station['z']), (x, z), area=layout.AREA[area])[0]):.0f} m from the station")
file.write_text(json.dumps(data, separators=(",", ":")) + "\n")
