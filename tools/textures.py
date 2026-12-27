"""Makes the photo layers of walls and grounds (web/public/tex) from Poly Haven files (CC0, see docs/ASSETS.md).
Run: python tools/textures.py            (needs pillow and numpy; downloads what is missing into .cache/textures)
     python tools/textures.py fine sky   (only some parts: photos, fine, sky)

Every layer is stored as "brighter or darker, redder or greener than its own mean": the mean is 128 in each channel, and the
shaders multiply it with the colour that they want. So one stone gives black basalt and yellow Malad stone, and a layer that
has not arrived yet is simply grey. Four layers stand below each other in one file. `-n`: bumps, x left and y right. `-s`: small, for phones.
`rough*`: only for high quality, how rough a spot is on the left, and how much light reaches it (ambient occlusion) on the right.
`sky*`: the upper half of a real sky without its sun, turned so that the sun stood in the middle. It says in steps of powers of two
(8 of them, 0.5 is the mean) how much brighter a spot is than the mean of its height above the horizon; the page gives the colours."""
import io, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT, SIZE = ROOT / ".cache" / "textures", ROOT / "web" / "public" / "tex", 512
# id: (colour kept 0..1, contrast, how much of the slow light and dark is taken out). The order is the number of the layer: keep it like WALLS and GROUNDS in photos.ts.
WALLS = dict(blue_plaster_weathered=(.15, 1.7, .5), worn_plaster_wall=(.4, 1.0, .5), damaged_plaster=(1, 1.0, .5), worn_mossy_plasterwall=(.6, .85, .4),
             brick_wall_006=(1, 1.0, .5), concrete_block_wall=(.3, 1.2, .5), rounded_square_tiled_wall=(.7, 1.0, .5), long_white_tiles=(.6, 1.0, .5),
             sandstone_blocks_05=(.8, 1.0, .4), medieval_blocks_03=(.8, 1.1, .4), concrete_layers_02=(.4, 1.3, .3), rusty_corrugated_iron=(.6, .8, .5),
             worn_corrugated_iron=(.8, .9, .5), clay_roof_tiles_03=(.8, 1.0, .5), painted_metal_shutter=(.4, 1.2, .5), wood_shutter=(.6, 1.0, .4))
GROUNDS = dict(asphalt_01=(.3, 1.3, .5), asphalt_02=(.3, 1.0, .5), worn_asphalt=(.3, .8, .6), concrete_pavement_02=(.5, 1.0, .3),
               concrete_pavers=(.6, 1.0, .5), pavement_01=(.6, 1.0, .5), granite_tile_03=(.4, 1.0, .5), grass_ground=(1, 1.1, .5),
               grass_path_2=(1, 1.0, .5), leafy_grass=(.8, .9, .6), brown_mud_dry=(.7, .9, .6), rocks_ground_01=(.6, .85, .6))
SKIES = dict(day="kloofendal_48d_partly_cloudy_puresky", gold="belfast_sunset_puresky", grey="overcast_soil_puresky", night="kloppenheim_07_puresky")


def raw(name, kind):
    f = RAW / f"{name}_{kind}_1k.jpg"
    if not f.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        f.write_bytes(urllib.request.urlopen(f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{f.name}", timeout=60).read())
    return Image.open(f).convert("RGB")


def slow(a, r):
    """Blurred over the edges, as the picture repeats."""
    f = np.exp(-2 * (np.pi * r) ** 2 * (np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.fftfreq(a.shape[1])[None] ** 2))
    return np.stack([np.fft.ifft2(np.fft.fft2(a[..., c]) * f).real for c in range(a.shape[2])], -1)


def look(name, colour, contrast, flat):
    a = np.asarray(raw(name, "diff").resize((SIZE, SIZE), Image.LANCZOS), np.float64) + 1
    a /= slow(a, 70).clip(1) ** flat
    a /= a.mean((0, 1))
    l = a @ [.35, .5, .15]
    a = (l[..., None] ** contrast) * (1 + (a / l[..., None] - 1) * colour)
    for _ in range(4):  # the few brightest spots are cut off, so the mean is set again
        a = (a / a.mean((0, 1))).clip(0, 1.99)
    return a * 127.5


def bumps(name):
    a = np.asarray(raw(name, "nor_gl").resize((SIZE, SIZE), Image.LANCZOS), np.float64)
    return np.repeat(np.concatenate([a[..., :1], a[..., 1:2]], 1), 3, 2)


def fine(name):
    """Contact shadows of a few flat photos hardly say anything: every layer is spread, so that its deepest hundredth is dark."""
    a, o = (np.asarray(raw(name, k).convert("L").resize((SIZE, SIZE), Image.LANCZOS), np.float64) for k in ("rough", "ao"))
    lo, hi = np.percentile(o, 1), np.percentile(o, 90)
    return np.repeat(np.concatenate([a, 255 * (1 - (hi - o).clip(0) / max(hi - lo, 30) * .6)], 1)[..., None], 3, 2)


def sky(name):
    f = RAW / f"{name}_1k.hdr"
    if not f.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        f.write_bytes(urllib.request.urlopen(f"https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/{f.name}", timeout=60).read())
    b = f.read_bytes()
    at = b.index(b"\n", b.index(b"\n\n") + 2) + 1
    a, rows = np.frombuffer(b, np.uint8), np.zeros((512, 4, 1024), np.uint8)
    for y in range(512):  # every line: four bytes, then red, green, blue and the exponent, each packed by itself
        at += 4
        for c in range(4):
            x = 0
            while x < 1024:
                n = int(a[at])
                if n > 128:
                    rows[y, c, x:x + n - 128], x, at = a[at + 1], x + n - 128, at + 2
                else:
                    rows[y, c, x:x + n], x, at = a[at + 1:at + 1 + n], x + n, at + 1 + n
    p = (rows[:, :3].astype(np.float64) * np.exp2(rows[:, 3:].astype(np.float64) - 136)).transpose(0, 2, 1)[:256]
    l = p @ [.2, .7, .1]
    p = np.roll(p, 512 - int(np.unravel_index(l.argmax(), l.shape)[1]), 1)
    l = p @ [.2, .7, .1]
    p *= (np.minimum(l, 12 * np.median(l)) / l.clip(1e-9))[..., None]  # the sun itself is a lamp of its own in the page
    p = p.reshape(128, 2, 512, 2, 3).mean((1, 3))
    mean = p.mean(1)  # the colour of each height, smoothed from height to height
    k = np.exp(-.5 * (np.arange(-24, 25) / 8) ** 2)
    mean = np.stack([np.convolve(np.pad(mean[:, c], 24, "edge"), k / k.sum(), "valid") for c in range(3)], 1)
    r = p / mean[:, None]
    g = (r @ [.2, .7, .1])[..., None]
    return ((np.log2((g * (r / g) ** .8).clip(1 / 16, 16)) + 4) / 8 * 255)


def save(name, rows, q):
    im = Image.fromarray(np.concatenate(rows).round().clip(0, 255).astype(np.uint8))
    im.save(OUT / name, "WEBP", quality=q, method=6)
    return (OUT / name).stat().st_size


if __name__ == "__main__":
    parts, sums = set(sys.argv[1:]) or {"photos", "fine", "sky"}, {}
    kinds = [k for part, ks in (("photos", ("diff", "nor_gl")), ("fine", ("rough", "ao"))) if part in parts for k in ks]
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda a: raw(*a), [(n, k) for n in [*WALLS, *GROUNDS] for k in kinds]))
    for set_, name in ((WALLS, "wall"), (GROUNDS, "ground")):
        ids = list(set_)
        for i in range(0, len(ids), 4):
            part, letter = ids[i:i + 4], "abcdefgh"[i // 4]
            if "photos" in parts:
                rows = [look(n, *set_[n]) for n in part]
                small = [np.asarray(Image.fromarray(r.round().astype(np.uint8)).resize((SIZE // 2, SIZE // 2), Image.BOX), np.float64) for r in rows]
                for kind, n in (("big", save(f"{name}{letter}.webp", rows, 72)), ("small", save(f"{name}{letter}-s.webp", small, 70)), ("bumps", save(f"{name}{letter}-n.webp", [bumps(n) for n in part], 60))):
                    sums[kind] = sums.get(kind, 0) + n
            if "fine" in parts:
                sums["fine"] = sums.get("fine", 0) + save(f"rough{name}{letter}.webp", [fine(n) for n in part], 45)
    if "sky" in parts:
        for k, n in SKIES.items():
            sums["sky " + k] = save(f"sky{k}.webp", [sky(n)], 80)
    print({k: f"{v / 1048576:.3f} MB" for k, v in sums.items()})
