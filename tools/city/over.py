"""Where the metro has to climb: over the flyovers on its road. The viaducts and stations come from the page's own code (metros.ts), the heights of the roads from the tiles.
Writes OVER and STAIRS in web/src/scene/metrodata.ts. python tools/city/over.py, after every new map."""
import collections
import json
import math
import re
import subprocess
from pathlib import Path

import keep

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
# Free height over a deck, the viaduct below its track, the beams below a platform, and the hall of a station with its floor. TOP: no road by the metro goes higher (tile.worker.ts).
FREE, UNDER, BEAMS, HALL, TOP = 4.7, 1.9, 2.6, 6.0, 6.9
ASK = """
import fs from 'node:fs'; import zlib from 'node:zlib'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'
const web = process.argv.at(-2), { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href)
const out = await build({ input: web + '/src/scene/metros.ts', write: false, logLevel: 'silent' }), T = await import('data:text/javascript,' + encodeURIComponent(out.output[0].code))
const raw = fs.readFileSync(process.argv.at(-1)), all = JSON.parse(raw[0] === 31 ? zlib.gunzipSync(raw) : raw), t = T.tidy(all.metro), [ways, halts] = T.served(t, T.halts(all, t)); console.log(JSON.stringify({ ways, halts }))
"""


def decks(city):
    """Points of all roads that lie over the ground: x, z, height, half the width."""
    grid = collections.defaultdict(list)
    for t in keep.read(city).values():
        for r in t["r"]:
            if not r[4] or r[0] >= 6:
                continue
            for i, (a, b) in enumerate(zip(r[3], r[3][1:])):
                n = max(1, int(math.dist(a, b) // 3))
                for k in range(n + 1):
                    y = r[4][i] + (r[4][i + 1] - r[4][i]) * k / n
                    if y > .7:
                        x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
                        grid[int(x // 25), int(z // 25)].append((x, z, min(y, TOP), r[2] / 2))
    return lambda x, z: (q for u in (-1, 0, 1) for v in (-1, 0, 1) for q in grid.get((int(x // 25) + u, int(z // 25) + v), ()))


def main():
    city = next((WEB / "public" / "city").iterdir())
    d = json.loads(subprocess.run(["node", "--input-type=module", "-", str(WEB), str(city / "lines.json")], input=ASK, capture_output=True, text=True, check=True).stdout)
    near, over, stairs = decks(city), [], []
    for w in d["ways"]:
        run = None
        for a, b in zip(w, w[1:]):
            n = math.ceil(math.dist(a[:2], b[:2]) / 5)
            for k in range(n):
                x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
                need = max((y + FREE + UNDER for px, pz, y, h in near(x, z) if math.hypot(px - x, pz - z) < h + 4.5), default=0)
                if need > 11.6:
                    if run and math.dist(run[2:4], (x, z)) < 60:
                        run[2:] = x, z, max(run[4], need)
                    else:
                        run = [x, z, x, z, need]
                        over.append(run)
    for h in d["halts"]:
        if h["way"] < 0 or h.get("twin"):
            continue
        s, c, need, wide = math.sin(h["turn"]), math.cos(h["turn"]), 0, [0, 0]
        for v in range(-68, 69, 4):
            for u in (-6, 0, 6):
                x, z = h["x"] + u * c + v * s, h["z"] - u * s + v * c
                for px, pz, y, half in near(x, z):
                    e = (px - h["x"]) * c - (pz - h["z"]) * s
                    if math.hypot(px - x, pz - z) < half + 3:
                        need = max(need, y + FREE + (HALL if abs(v) < 27 else BEAMS))
        for v in range(-48, 49, 4):
            for u in range(-20, 21, 5):
                x, z = h["x"] + u * c + v * s, h["z"] - u * s + v * c
                for px, pz, y, half in near(x, z):
                    e = (px - h["x"]) * c - (pz - h["z"]) * s
                    if y > 1.5 and math.hypot(px - x, pz - z) < 5 and abs(e) + half < 28:
                        wide[0 if e > 0 else 1] = max(wide[0 if e > 0 else 1], abs(e) + half)
        if need > 11.6:
            over.append([h["x"] - 70 * s, h["z"] - 70 * c, h["x"] + 70 * s, h["z"] + 70 * c, need])
            if max(wide) > 7:
                stairs.append([h["x"], h["z"], *wide])
        if need:
            print(h["name"], round(need, 1), [round(q, 1) for q in wide])
    f = WEB / "src" / "scene" / "metrodata.ts"
    text = re.sub(r"\n/\*\* Where the metro climbs.*", "", f.read_text(), flags=re.S).rstrip() + "\n"
    row = lambda q, n: "[" + ", ".join(str(round(v)) for v in q[:n]) + "".join(f", {round(v, 1):g}" for v in q[n:]) + "]"
    text += "/** Where the metro climbs over a flyover: from x, z to x, z, and the height that its track needs there. Made by tools/city/over.py. */\nexport const OVER: [number, number, number, number, number][] = [" + ", ".join(row(q, 4) for q in over) + "]\n"
    text += "/** Stations with a flyover below: x, z, and how far the road reaches on both sides. Their stairs stand beyond it. */\nexport const STAIRS: [number, number, number, number][] = [" + ", ".join(row(q, 2) for q in stairs) + "]\n"
    f.write_text(text)
    print(len(over), "climbs,", len(stairs), "stations over a flyover")


if __name__ == "__main__":
    main()
