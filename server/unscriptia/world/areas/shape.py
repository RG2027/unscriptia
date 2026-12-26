"""Small helpers to write down an area: spots, seats and benches."""
import math

PI = math.pi


def spot(x, z, face=0.0, pose="stand"):
    return dict(x=x, z=z, face=round(face, 3), pose=pose)


def table(x, z):
    return [spot(x - .85, z, PI / 2, "sit"), spot(x + .85, z, -PI / 2, "sit")]


def bench(x, z, face):
    c, s = math.cos(face), math.sin(face)
    return [spot(round(x + d * c, 2), round(z - d * s, 2), face, "sit") for d in (-.42, .42)]


def site(x, z, face, out):
    """A place to build. The builder stands at the door, out metres in front."""
    return dict(x=x, z=z, face=face, door=[x, round(z + (out if face == 0 else -out), 2)])


# What every area shares: two roads, a lane, Station Road, and a railway with an island platform.
CROSS = (-76, -40, 0, 40, 76)
BANDS = (-100.9, -97, -94.6, -88.5, -62.9, -57, -46.4, -41, -33, -26.6, -19.3, -12, 1, 6.4, 19.6, 30.4)
PLATFORM = dict(x=20, z=-92.6, face=PI)
STREETS = [((-76, z), (76, z)) for z in (26, 4, -23, -44, -60)] + [((x, 26), (x, -60)) for x in CROSS]
# Platform one, the stairs, the footbridge over the tracks, the stairs down and the island platform.
RAIL = [((-1.5, -92), (54, -92)), ((-10.5, -92), (-1.5, -92)), ((-10.5, -98.8), (-10.5, -92)), ((-10.5, -98.8), (50, -98.8))]
STATION = [((2, -60), (2, -92)), ((40, -60), (40, -92))]  # the ways past a small station


def wall(x0, x1, step=6):
    """Places to sit on the sea wall."""
    return [spot(x + o, 29.55, 0, "sit") for x in range(x0, x1, step) for o in (-.5, .5)]


def homes(xs, rows=(0, 1)):
    both = ((-31, 0.0, -26.9), (-15, PI, -19.1))
    return [dict(x=x, z=both[r][0], face=both[r][1], door=[x, both[r][2]]) for x in xs for r in rows]


def nooks(front, sea=()):
    """Small building sites: in front of the houses, and on the promenade."""
    return [site(x, 23, 0.0, 1.3) for x in sea] + [site(x, 1.8, 0.0, 1.3) for x in front]


def lawn(near, far=()):
    """Building sites on the green beside the station."""
    return [site(x, -67.4, 0.0, 4) for x in near] + [site(x, -92.6, 0.0, 4) for x in far]


GREEN = [((-74, -86), (-14, -86)), ((-74, -60), (-74, -86)), ((-44, -60), (-44, -86)), ((-14, -60), (-14, -86))]
