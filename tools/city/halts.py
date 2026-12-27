"""The bus stops for the server, from the routes that the page shows (buses.py): python tools/city/halts.py
Writes server/unscriptia/world/halts.json: name, x, z. Where people of the city wait for a bus."""
import gzip
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
from unscriptia.world import layout, streets  # noqa: E402
halts = set()
for f in sorted((ROOT / "web/public/bus").glob("*/*.json")):
    raw = f.read_bytes()
    for name, x, z, *_ in json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)["s"]:
        halts.add((name.replace(" Or ", " / ").strip(" /"), round(x, 1), round(z, 1)))
near = lambda h: any(abs(a["platform"]["x"] - h[1]) < 9000 and (n := layout.STREETS[a["id"]].nearest(h[1:], streets.BUS, 2)) and n[0] < 16 for a in layout.AREAS)
halts = {h for h in halts if near(h)}  # beside a road of the city that a bus can use
out = ROOT / "server/unscriptia/world/halts.json"
out.write_text("[" + ",\n".join(json.dumps(h, ensure_ascii=False, separators=(",", ":")) for h in sorted(halts, key=lambda h: h[1:])) + "]\n")
print(len(halts), "stops,", out.stat().st_size, "bytes")
