"""Small corrections to the files that are built, without building the map again. The version folder keeps its name. Run it after build.py, too: every step may run twice."""
import gzip
import json
import re
from pathlib import Path

import tidy

ROOT = Path(__file__).parents[2] / "web/public/city"
LOUD = re.compile(r"near me|\bbest\b.*\b(in|near)\b", re.I)
# Where the way to the street goes on from the foot of a footbridge, in the frame of the station: Sandhurst Road (Harbour) stands on a viaduct between two railways, and its eastern stairs come down in the yard.
WALK = {"sandhursth": [111.98, 5.25]}


def edit(path, change):
    d = json.loads(gzip.decompress(path.read_bytes())); n = change(d)
    if n:
        path.write_bytes(gzip.compress(json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0))
    print(path.name, n, "changed")


def names(d):
    n = 0
    for i in d["items"]:
        if LOUD.search(i[0]) and (new := tidy.better_name(i[0])) and new != i[0]:
            print("  ", i[0], "->", new); i[0] = new; n += 1
    return n


def walks(d):
    n = 0
    for s in d["stations"]:
        if s["id"] in WALK and s["bridge"].get("walk") != WALK[s["id"]]:
            s["bridge"]["walk"] = WALK[s["id"]]; n += 1
    return n


if __name__ == "__main__":
    for folder in (p for p in ROOT.iterdir() if p.is_dir()):
        edit(folder / "find.json", names); edit(folder / "lines.json", walks)
