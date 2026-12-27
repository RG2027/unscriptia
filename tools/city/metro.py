"""What our map lacks of the metro: the stations of line 3, which runs below the ground, and one station of line 9.

  python tools/city/metro.py <folder of Mumbai-Metro-GTFS>    ->  web/src/scene/metrodata.ts

Feed: github.com/TracksideTransport/Mumbai-Metro-GTFS, data ODbL 1.0 (its DATA_LICENSE.md). The first and last trains and the minutes between them stand in metros.ts.
"""
import csv
import json
import re
import sys
from pathlib import Path

from regions import at

rows = lambda f: list(csv.DictReader(open(Path(sys.argv[1]) / "gtfs" / f, encoding="utf8")))
stops = {s["stop_id"]: s for s in rows("stops.txt")}
point = lambda s: [*(round(v, 1) for v in at(float(s["stop_lon"]), float(s["stop_lat"])))]
clean = lambda n: re.sub(r" (Metro )?Platform No\. \d+$| Metro$", "", n)
trip = next(t["trip_id"] for t in rows("trips.txt") if t["route_id"] == "L3" and t["direction_id"] == "0")
line = [[clean(stops[r["stop_id"]]["stop_name"]), *point(stops[r["stop_id"]])] for r in rows("stop_times.txt") if r["trip_id"] == trip]
more = [[clean(s["stop_name"]), *point(s)] for s in stops.values() if s["stop_name"].startswith("Miragaon")][:1]
Path(__file__).resolve().parents[2].joinpath("web/src/scene/metrodata.ts").write_text(
    "// Stations of the metro that the tiles lack. Made by tools/city/metro.py from Mumbai-Metro-GTFS, ODbL 1.0, with OpenStreetMap contributors: name, x, z.\n"
    f"/** Line 3, below the ground, from the north to the south. */\nexport const LINE_3: [string, number, number][] = {json.dumps(line)}\n/** Beside a viaduct. */\nexport const MORE: [string, number, number][] = {json.dumps(more)}\n", encoding="utf8")
print(len(line), more)
