"""Downloads the OpenStreetMap data of every region, one strip at a time, into .cache/osm/raw/<region>. Run again to continue."""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from regions import REGIONS

OUT = Path(__file__).resolve().parents[2] / ".cache" / "osm" / "raw"
SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
STEP = .037  # degrees of latitude in one request
LAYERS = {
    "buildings": 'way["building"]({b});relation["building"]({b});way["building:part"]({b});',
    "ways": 'way["highway"]({b});way["railway"]({b});way["waterway"]({b});way["natural"~"^(water|coastline|wetland|beach|sand|wood|scrub)$"]({b});'
            'way["landuse"]({b});way["leisure"]({b});way["amenity"]({b});way["aeroway"]({b});way["barrier"~"wall"]({b});',
    "areas": 'relation["natural"]({b});relation["landuse"]({b});relation["leisure"]({b});relation["amenity"]({b});relation["boundary"="national_park"]({b});relation["route"="bus"]({b});',
    "points": 'node["name"]({b});node["highway"~"bus_stop|traffic_signals"]({b});node["natural"="tree"]({b});node["shop"]({b});node["office"]({b});',
}


def region(g):
    out, n = OUT / g["id"], round((g["north"] - g["south"]) / STEP)
    out.mkdir(parents=True, exist_ok=True)
    for layer, body in LAYERS.items():
        for i in range(n):
            f = out / f"{layer}-{i}.json"
            if f.exists():
                continue
            box = f"{g['south'] + i * STEP:.4f},{g['west']},{g['south'] + (i + 1) * STEP:.4f},{g['east']}"
            q = f"[out:json][timeout:170];({body.format(b=box)});out body geom qt;"
            for go in range(8):
                try:
                    r = urllib.request.Request(SERVERS[go % 2 if go > 1 else 0], urllib.parse.urlencode(dict(data=q)).encode(), {"User-Agent": "map-tile-builder/1.0"})
                    text = urllib.request.urlopen(r, timeout=200).read()
                    d = json.loads(text)
                    if "remark" in d:
                        raise ValueError(d["remark"])
                    f.write_bytes(text)
                    print(g["id"], f.name, len(d["elements"]), len(text) // 1024, "kB", flush=True)
                    break
                except Exception as e:
                    print(f.name, "again:", str(e)[:100], flush=True)
                    time.sleep(8 + go * 8)
            else:
                sys.exit(f"{f.name} could not be downloaded")
            time.sleep(1.5)


for g in REGIONS:
    region(g)
