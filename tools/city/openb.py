"""What satellites have seen, from Google Open Buildings (CC BY 4.0, https://sites.research.google/open-buildings): footprints that Overture left out, and the measured height of every building in 2023.

  python tools/city/openb.py fetch     -> $OPENB/footprints.parquet and $OPENB/heights/*.npz (default ../openbuildings), about 5 minutes; needs duckdb and rasterio besides
overture.py convert adds both to the map. Without these files the map is built as before: fewer houses, and guessed heights.

A height picture is cut to 2 m: h in half metres (99 m is the most that it can show), p how sure it is that a building stands there, in steps of 1/200.
"""
import concurrent.futures as cf
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OPENB", ROOT.parent / "openbuildings"))
BASE, CELL, PARTS = "https://storage.googleapis.com/", "3bf", ("3be74", "3be7c")  # the cells of the globe that hold Mumbai
BOX = (72.74, 18.86, 73.36, 19.49)


def fetch():
    import duckdb
    import rasterio
    from rasterio.warp import transform_bounds
    (SAVE / "heights").mkdir(parents=True, exist_ok=True)
    big, out = SAVE / f"{CELL}.csv.gz", SAVE / "footprints.parquet"
    if not out.exists():
        urllib.request.urlretrieve(f"{BASE}open-buildings-data/v3/polygons_s2_level_4_gzip/{CELL}_buildings.csv.gz", big)
        duckdb.sql(f"copy (select confidence c, geometry g from read_csv('{big}') where latitude between {BOX[1]} and {BOX[3]} and longitude between {BOX[0]} and {BOX[2]}) to '{out}' (format parquet, compression zstd)")
        big.unlink()
    keys = []
    for c in PARTS:
        t = urllib.request.urlopen(BASE + "open-buildings-temporal-data?" + urllib.parse.urlencode(dict(prefix=f"v1/geotiffs/{c}_2023_06_30/"))).read().decode()
        keys += re.findall(r"<Key>([^<]*tif)", t)

    def one(k):
        f = SAVE / "heights" / (k.split("/")[-1][:-4] + ".npz")
        if f.exists():
            return
        with rasterio.open(f"/vsicurl/{BASE}open-buildings-temporal-data/{k}") as d:
            b = transform_bounds(d.crs, "EPSG:4326", *d.bounds)
            if b[0] < BOX[2] and b[2] > BOX[0] and b[1] < BOX[3] and b[3] > BOX[1]:
                a, t = d.read([2, 3], out_shape=(2, 6250, 6250)), d.transform
                np.savez_compressed(f, h=np.clip(a[0] * 2, 0, 255).astype("u1"), p=np.clip(a[1] * 200, 0, 255).astype("u1"), x0=t.c, y0=t.f, s=2.0)
    with cf.ThreadPoolExecutor(6) as e:
        list(e.map(one, keys))


def utm(lon, lat):
    """East and north in zone 43 (WGS 84)."""
    a, f, k0 = 6378137.0, 1 / 298.257223563, .9996
    e2, lo, la = f * (2 - f), np.radians(np.asarray(lon) - 75), np.radians(np.asarray(lat))
    ep, s, c, t = e2 / (1 - e2), np.sin(la), np.cos(la), np.tan(la)
    n, T, C, A = a / np.sqrt(1 - e2 * s * s), t * t, ep * c * c, lo * c
    m = a * ((1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * la - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * np.sin(2 * la) + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * np.sin(4 * la) - 35 * e2**3 / 3072 * np.sin(6 * la))
    return k0 * n * (A + (1 - T + C) * A**3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * A**5 / 120) + 5e5, k0 * (m + n * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A**4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * A**6 / 720))


def read(folder, lon, lat):
    """Height in metres and certainty (0 to 1) at points. One picture at a time, or the memory would not do."""
    e, n = utm(lon, lat)
    h, p = np.zeros(len(e), "f4"), np.zeros(len(e), "f4")
    for f in sorted(Path(folder).glob("*.npz")):
        d = np.load(f)
        i, j = ((float(d["y0"]) - n) / 2).astype("i4"), ((e - float(d["x0"])) / 2).astype("i4")
        k = np.where((i >= 0) & (i < 6250) & (j >= 0) & (j < 6250))[0]
        if len(k):
            h[k], p[k] = np.maximum(h[k], d["h"][i[k], j[k]] / 2), np.maximum(p[k], d["p"][i[k], j[k]] / 200)
    return h, p


def measure(geo, n=6):
    """For every polygon (degrees): the height that three quarters of its spots stay below, the middle one, and the mean certainty."""
    import shapely
    out, order = [], np.argsort(shapely.bounds(geo)[:, 0]) if len(geo) else []  # from west to east, so that each step needs few pictures
    for at in range(0, len(geo), 60000):
        g = geo[order[at:at + 60000]]
        b = shapely.bounds(g)
        i = np.tile(np.arange(len(g)), n * n)
        u, v = (np.repeat(a.ravel(), len(g)) for a in np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n))
        x, y = b[i, 0] + u * (b[i, 2] - b[i, 0]), b[i, 1] + v * (b[i, 3] - b[i, 1])
        shapely.prepare(g)
        k = shapely.contains_xy(g[i], x, y)
        c = shapely.get_coordinates(shapely.point_on_surface(g))
        i, x, y = np.concatenate([i[k], np.arange(len(g))]), np.concatenate([x[k], c[:, 0]]), np.concatenate([y[k], c[:, 1]])
        h, p = read(SAVE / "heights", x, y)
        o = np.lexsort((h, i))
        i, h, p = i[o], h[o], p[o]
        s = np.searchsorted(i, np.arange(len(g) + 1))
        m = np.diff(s)
        out.append(np.stack([h[s[:-1] + (m * .75).astype(int)], h[s[:-1] + m // 2], np.add.reduceat(p, s[:-1]) / m], 1))
    if not out:
        return np.zeros((0, 3))
    back = np.empty((len(geo), 3))
    back[order] = np.concatenate(out)
    return back


def from_utm(e, n):
    """Longitude and latitude of points in zone 43, the way back of utm(): three steps are exact to a millimetre."""
    lon, lat = 75 + (np.asarray(e, float) - 5e5) / 105000, np.asarray(n, float) / 110700
    for _ in range(5):
        x, y = utm(lon, lat)
        lon, lat = lon + (e - x) / 105000, lat + (n - y) / 110700
    return lon, lat


def unseen(have, here):
    """Houses that nobody has drawn, neither people nor machines, where the picture of 2023 surely shows some: [(polygon in degrees, how sure)]. have: every footprint so far, in degrees.

    The picture has spots of 2 m, so an outline from it is rough. A low dense patch is cut into houses of 6 by 8 m or so, because that is what stands in such lanes; a high one stays one house."""
    import shapely
    from shapely.strtree import STRtree
    out = []
    ll = shapely.get_coordinates(have)
    drawn = shapely.set_coordinates(have.copy(), np.stack(utm(ll[:, 0], ll[:, 1]), 1))
    ll = shapely.get_coordinates(here)
    land = shapely.set_coordinates(shapely.from_wkb(shapely.to_wkb(here)), np.stack(utm(ll[:, 0], ll[:, 1]), 1))
    shapely.prepare(land)
    tree = STRtree(drawn)
    done = None
    for f in sorted((SAVE / "heights").glob("*.npz")):
        d = np.load(f)
        x0, y0, h, p = float(d["x0"]), float(d["y0"]), d["h"], d["p"]
        m = (p > 110) & (h > 5)  # 55 % sure, over 2.5 m
        thick = m.copy()  # only what is at least 6 m wide on both sides
        for a, b in ((0, 1), (0, -1), (1, 1), (1, -1)):
            thick &= np.roll(m, b, a)
        i, j = np.where(thick)
        x, y = x0 + j * 2 + 1, y0 - i * 2 - 1
        k = shapely.contains_xy(land, x, y)
        if done is not None:
            k &= ~shapely.contains_xy(done, x, y)
        i, j, x, y = i[k], j[k], x[k], y[k]
        free = np.ones(len(i), bool)
        for a in range(0, len(i), 400000):
            free[a + np.unique(tree.query(shapely.points(x[a:a + 400000], y[a:a + 400000]), "dwithin", distance=2.6)[0])] = False
        core = np.zeros(m.shape, bool)
        core[i[free], j[free]] = True
        body = core.copy()
        for a, b in ((0, 1), (0, -1), (1, 1), (1, -1)):
            body |= np.roll(core, b, a)
        body &= m
        i, j = np.where(body)
        tile = shapely.box(x0, y0 - h.shape[0] * 2, x0 + h.shape[1] * 2, y0)
        done = tile if done is None else done.union(tile)
        shapely.prepare(done)
        if not len(i):
            continue
        # spots of a row that touch become one bar, bars become patches
        cut = np.concatenate([[True], (np.diff(i) != 0) | (np.diff(j) != 1)])
        a, b = np.where(cut)[0], np.concatenate([np.where(cut)[0][1:], [len(i)]]) - 1
        bars = shapely.box(x0 + j[a] * 2 - .01, y0 - i[a] * 2 - 2.01, x0 + j[b] * 2 + 2.01, y0 - i[a] * 2 + .01)
        for g in shapely.get_parts(shapely.union_all(bars)):
            if g.area < 40:
                continue
            near = tree.query(g, "dwithin", distance=.7)
            if len(near):
                g = max((v for v in shapely.get_parts(g.difference(shapely.union_all(drawn[near]).buffer(.6, join_style="mitre"))) if v.geom_type == "Polygon"), key=lambda v: v.area, default=None)
                if g is None or g.area < 30:
                    continue
            r = g.minimum_rotated_rectangle
            c = np.array(r.exterior.coords)
            u, v = c[1] - c[0], c[2] - c[1]
            if np.hypot(*u) < np.hypot(*v):
                u, v = v, u
            L, W = np.hypot(*u), np.hypot(*v)
            if W < 5:
                continue
            u, v = u / L, v / W
            q = shapely.get_coordinates(g)
            ii, jj = ((y0 - q[:, 1]) / 2).astype(int).clip(0, h.shape[0] - 1), ((q[:, 0] - x0) / 2).astype(int).clip(0, h.shape[1] - 1)
            mc = g.representative_point()
            tall = max(np.median(h[ii, jj]) / 2, h[int((y0 - mc.y) / 2), int((mc.x - x0) / 2)] / 2)
            whole = tall > 8.5 or g.area < 110
            if whole:
                q = r.buffer(-.3, join_style="mitre") if g.area > .74 * r.area else shapely.simplify(g.buffer(1.2, join_style="mitre").buffer(-1.5, join_style="mitre"), 2.1)
                pieces = [w for w in shapely.get_parts(q) if w.geom_type == "Polygon" and w.area > 28]
            else:
                o, nu, nv = c[:4].min(0), max(1, round(L / 7.6)), max(1, round(W / 6.2))
                corner = c[int(np.argmin((c[:4] @ u) + (c[:4] @ v)))]
                pieces = []
                for a in range(nu):
                    for b in range(nv):
                        gap = .35 if a % 2 else .75  # every second row leaves a lane that a person fits through
                        s0, s1, t0, t1 = a * L / nu + gap, (a + 1) * L / nu - .1, b * W / nv + .1, (b + 1) * W / nv - .12
                        cell = shapely.Polygon([corner + u * s + v * t for s, t in ((s0, t0), (s1, t0), (s1, t1), (s0, t1))])
                        w = cell.intersection(g)
                        if w.area > .62 * cell.area:
                            pieces.append(cell if w.area > .85 * cell.area else max(shapely.get_parts(shapely.simplify(w, 1)), key=lambda e: e.area))
            for w in pieces:
                if w.geom_type != "Polygon" or w.area < 14:
                    continue
                q = np.array(w.exterior.coords)
                out.append((shapely.Polygon(np.stack(from_utm(q[:, 0], q[:, 1]), 1)), .62))
    print("houses that only the height picture shows", len(out), flush=True)
    return out


def missing(have, here):
    """Footprints (degrees) that touch none of `have` by more than an eighth, where the picture of 2023 agrees that something stands: [(polygon, confidence)], the surest first."""
    import pyarrow.parquet as pq
    import shapely
    from shapely.strtree import STRtree
    flat = lambda g: shapely.transform(g, lambda q: q * (105100, 110690))  # near enough to metres
    t = pq.read_table(SAVE / "footprints.parquet", filters=[("c", ">=", .65)])
    g, c = shapely.from_wkt(np.array(t["g"].to_pylist(), dtype=object)), np.array(t["c"])
    k = shapely.contains(here, shapely.centroid(g)) & (shapely.get_type_id(g) == 3)
    g, c = g[k], c[k]
    old, new = flat(have), flat(g)
    old, new = np.where(shapely.is_valid(old), old, shapely.buffer(old, 0)), np.where(shapely.is_valid(new), new, shapely.buffer(new, 0))
    size, over = shapely.area(new), np.zeros(len(new))
    k = np.where((size > 9) & (shapely.get_type_id(new) == 3))[0]
    i, j = STRtree(old).query(new[k], "intersects")
    np.add.at(over, k[i], shapely.area(shapely.intersection(new[k][i], old[j])))
    # a house of which one wing is drawn: the rest of it
    part = k[(over[k] >= size[k] * .12) & (over[k] < size[k] * .8) & (size[k] > 50)]
    tree, rest = STRtree(old), []
    for n in part:
        q = new[n].difference(shapely.union_all(old[tree.query(new[n], "intersects")]).buffer(.4, join_style="mitre"))
        for v in shapely.get_parts(q):
            if v.geom_type != "Polygon" or v.area < 28:
                continue
            for v in shapely.get_parts(v.buffer(-1.9, join_style="mitre").buffer(1.9, join_style="mitre")):  # no thin strip along a wall: two drawings of one house never fit exactly
                v = shapely.simplify(v, .4)
                if v.geom_type == "Polygon" and not v.interiors and v.area > 28:
                    q = v.minimum_rotated_rectangle.exterior.coords
                    if min(np.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), np.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) > 4.4:
                        rest.append((n, v))
    unflat = lambda v: shapely.transform(v, lambda q: q / (105100, 110690))
    k = k[over[k] < size[k] * .12]
    m = measure(g[k])
    # What is sure enough. Measured where people have drawn nearly every house (880 cells of 200 m, 54,000 outlines): of the outlines taken here, at least 7 in 10 of every sort are houses there, and 9 in 10 of all.
    z, v = size[k], c[k]
    least = np.where(z >= 90, np.select([v >= .8, v >= .75, v >= .7], [0, .1, .2], .3), np.where(z >= 45, np.select([v >= .8, v >= .7], [.1, .2], .3), .3))
    ok = m[:, 2] > np.where(over[k] > z * .02, np.maximum(least, .4), least)
    print("free footprints under 25 m2 taken", int((ok & (size[k] < 25)).sum()), "left out because fewer than 7 in 10 like them are houses", int((~ok & (size[k] < 25)).sum()), "| larger ones", int((ok & (size[k] >= 25)).sum()), int((~ok & (size[k] >= 25)).sum()), flush=True)
    k = k[ok]
    if rest:
        q = unflat(np.array([v for _, v in rest], dtype=object))
        m = measure(q)
        ok = np.where((m[:, 2] > .55) & (m[:, 0] > 2.5))[0]
        g, c, new, size = np.concatenate([g, q[ok]]), np.concatenate([c, c[[rest[n][0] for n in ok]] - .3]), np.concatenate([new, flat(q[ok])]), np.concatenate([size, shapely.area(flat(q[ok]))])
        k = np.concatenate([k, np.arange(len(g) - len(ok), len(g))])
        print("wings that were missing", len(ok), flush=True)
    k = k[np.argsort(-c[k], kind="stable")]
    rank, out = STRtree(new[k]), np.ones(len(k), bool)
    i, j = rank.query(new[k], "intersects")
    for a, b in sorted(zip(i.tolist(), j.tolist())):  # of two that overlap, the surer one
        if b < a and out[a] and out[b] and new[k[a]].intersection(new[k[b]]).area > .1 * size[k[a]]:
            out[a] = False
    print("footprints that were missing", int(out.sum()), "of", len(g), flush=True)
    return [(g[n], float(c[n])) for n in k[out]]


if __name__ == "__main__":
    fetch()
