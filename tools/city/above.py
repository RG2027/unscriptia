"""The city as one sees it from an aircraft: pictures of the built tiles from straight above, for what lies farther away than the houses are drawn.

  python tools/city/above.py [folder of the tiles]      needs numpy, Pillow; writes web/public/above/<version>/<x>_<z>.webp

One picture shows 4 km by 4 km, 4 m to a dot. The browser loads the few around an aircraft, and only while somebody rides in it (web/src/scene/real/above.ts).
Colours are those of scene/real/materials.ts, a little calmer. A square of nothing but sea gets no picture.
"""
import hashlib
import math
import random
import re
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import keep

ROOT = Path(__file__).resolve().parents[2]
SIDE, DOT, FINE, NEAR = 4000, 4, 2, 13500
LAND, SEA = (168, 151, 124), (74, 108, 112)
GROUND = [SEA, (133, 151, 92), (92, 116, 66), (104, 122, 88), (196, 180, 142), (126, 152, 86), (158, 150, 138), (190, 186, 178), (170, 144, 110), (164, 150, 128), (172, 146, 116)]
ROOFS = [(150, 137, 122), (168, 158, 144), (142, 128, 112), (184, 176, 164), (160, 142, 124)]
TIN = [(122, 104, 94), (142, 138, 132), (128, 116, 106), (112, 122, 128), (150, 120, 98)]
ROAD = [(98, 96, 92), (100, 98, 94), (104, 102, 97), (110, 107, 101), (118, 113, 106), (126, 120, 111), (150, 140, 126), (156, 138, 112)]


def runways():
    """The strips of Juhu and of the airport, as landmarks.ts has them; the third is the main one."""
    s = (ROOT / "web/src/scene/real/landmarks.ts").read_text(encoding="utf8")
    s = s[s.index("RUNWAYS"):]
    return [[float(v) for v in q.split(",")] for q in re.findall(r"\[(-?\d[\d.]*(?:, ?-?\d[\d.]*){3,4})\]", s[:s.index("\n")])]


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else next(p for p in (ROOT / "web/public/city").iterdir() if p.is_dir())
    tiles, out, strips = keep.read(folder), ROOT / "web/public/above" / "new", runways()
    mx, mz = (strips[2][0] + strips[2][2]) / 2, (strips[2][1] + strips[2][3]) / 2
    shutil.rmtree(out.parent, ignore_errors=True)
    out.mkdir(parents=True)
    names, size, step = [], SIDE // DOT, DOT / FINE
    for a in range(math.floor((mx - NEAR) / SIDE), math.floor((mx + NEAR) / SIDE) + 1):
        for b in range(math.floor((mz - NEAR) / SIDE), math.floor((mz + NEAR) / SIDE) + 1):
            X, Z = a * SIDE, b * SIDE
            if math.hypot(max(0, abs(X + SIDE / 2 - mx) - SIDE / 2), max(0, abs(Z + SIDE / 2 - mz) - SIDE / 2)) > NEAR:
                continue
            here = [T for (i, j), T in sorted(tiles.items()) if X - 500 <= i * 500 < X + SIDE + 500 and Z - 500 <= j * 500 < Z + SIDE + 500]
            if not here:
                continue
            img = Image.new("RGB", (size * FINE, size * FINE), SEA)
            d = ImageDraw.Draw(img)

            def at(p, dx=0., dz=0.):
                return [((x + dx - X) / step, (z + dz - Z) / step) for x, z in p]
            for (i, j) in tiles:
                x, z = i * 500, j * 500
                if X - 500 <= x < X + SIDE and Z - 500 <= z < Z + SIDE:
                    d.rectangle([(x - X) / step, (z - Z) / step, (x + 500 - X) / step, (z + 500 - Z) / step], LAND)
            for T in here:
                for k, rings in T["g"]:
                    if len(rings[0]) > 2:
                        d.polygon(at(rings[0]), GROUND[k])
                        # an island in the water, a clearing in the wood: what is under it shows again, as a rule bare ground
                        for r in rings[1:]:
                            if len(r) > 2:
                                d.polygon(at(r), LAND)
            for x0, z0, x1, z1, *w in strips:
                d.line(at([(x0, z0), (x1, z1)]), (92, 92, 92), round((w[0] if w else 60) / step))
            for want in (range(4, 8), range(4)):
                for T in here:
                    for c, _, w, p, _y in T["r"]:
                        if c in want and len(p) > 1:
                            d.line(at(p), ROAD[c], max(1, round(w / step)), "curve")
            for T in here:  # the shadows of the houses first
                for k, h, rings in T["b"]:
                    if len(rings[0]) > 2 and h > 5:
                        far = min(h, 90) * .42
                        for q in (far * .5, far):
                            d.polygon(at(rings[0], q * .8, q * .6), (92, 84, 76))
            for T in here:
                for k, h, rings in T["b"]:
                    if len(rings[0]) > 2:
                        r = random.Random(f"{rings[0][0][0]:.1f}{rings[0][0][1]:.1f}")
                        d.polygon(at(rings[0]), r.choice(TIN if k in (0, 4) else ROOFS))
                for k, v, x, z in T["p"]:
                    if k < 2:
                        s = (2.2 + v / 256 * 1.4) / step
                        u, w = at([(x, z)])[0]
                        d.ellipse([u - s, w - s, u + s, w + s], (88 + v % 22, 112 + v % 18, 58))
            img = img.resize((size, size), Image.LANCZOS)
            grain = np.random.default_rng([a % 1000, b % 1000]).normal(0, 1, (size // 8, size // 8))
            grain = np.asarray(Image.fromarray(grain.astype("float32")).resize((size, size), Image.BICUBIC))[..., None]
            img = Image.fromarray(np.clip(np.asarray(img, "float32") * (1 + grain * .025), 0, 255).astype("uint8")).filter(ImageFilter.UnsharpMask(1, 60, 2))
            img.save(out / f"{a}_{b}.webp", quality=52, method=6)
            names.append(f"{a}_{b}")
            print(names[-1], (out / f"{names[-1]}.webp").stat().st_size // 1024, "KB", flush=True)
    v = hashlib.sha256(b"".join(p.read_bytes() for p in sorted(out.iterdir()))).hexdigest()[:10]
    out.rename(out.parent / v)
    # which pictures there are, for the browser
    (ROOT / "web/src/scene/real/abovelist.ts").write_text("// Written by tools/city/above.py: the squares of 4 km that have a picture from above, and the folder of the pictures.\nexport const PICTURES = '/above/" + v + "'\nexport const SHEETS = '" + " ".join(names) + "'.split(' ')\n", encoding="utf8")


if __name__ == "__main__":
    main()
