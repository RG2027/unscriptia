"""Bandra: the rocks and the Sea Link, painted lanes, cafés, and the church on its hill."""
from .shape import BANDS, GREEN, PI, PLATFORM, RAIL, STATION, STREETS, bench, homes, lawn, nooks, spot, table, wall

TABLES = [(12.4, 3), (16, 3), (19.6, 3)]
BENCHES = [(-26, -61.8, PI), (-34, -83.6, PI), (-24, -83.6, PI), (14, -90.2, PI), (30, -90.2, PI)]

AREA = dict(
    id="bandra", name="Bandra",
    places={
        "bandstand": dict(name="Bandstand", x=0, z=25, w=150, d=10, face=0, style="open"),
        "kettle": dict(name="The Blue Kettle", x=16, z=-4.5, w=14, d=10, face=0, style="deco"),
        "walls": dict(name="The Painted Lane", x=-20, z=-15, w=34, d=6, face=PI, style="open"),
        "bazaar": dict(name="Hill Road Bazaar", x=20, z=-38.5, w=28, d=9, face=PI, style="open"),
        "steps": dict(name="The Church Steps", x=-60, z=-76, w=26, d=26, face=0, style="open"),
        "bandra_station": dict(name="Bandra Station", x=21, z=-75, w=34, d=13, face=0, style="station"),
    },
    shops={
        "bandstand": ("coconut water", 2, 24, 70), "kettle": ("coffee", 4, 18, 70), "walls": ("print", 5, 16, 70), "bazaar": ("samosa", 2, 24, 70),
    },
    visit={
        "bandstand": wall(-70, 74, 8) + [spot(x, 28.2, 0) for x in (-30, 14, 46)],
        "kettle": [s for t in TABLES for s in table(*t)],
        "walls": [spot(-33, -20.6, 0), spot(-27, -20.8, 0), spot(-19, -20.6, 0), spot(-9, -20.8, 0)],
        "bazaar": [spot(x, z, f) for x, z, f in ((11, -42.6, 0), (14.5, -42.6, 0), (20, -42.6, 0), (25, -42.6, 0), (29.5, -42.6, 0), (17.5, -35.8, PI))],
        "steps": [spot(-64, -61.9, 0, "sit"), spot(-61.4, -61.9, 0, "sit"), spot(-58, -61.9, 0, "sit"), spot(-55.4, -61.9, 0, "sit")] + [s for b in BENCHES[:3] for s in bench(*b)],
        "bandra_station": [s for b in BENCHES[3:] for s in bench(*b)] + [spot(17, -63.4, PI), spot(25, -63.4, PI)],
    },
    work={
        "bandstand": [spot(-7, 24.4, PI), spot(31, 24.4, PI)], "kettle": [spot(9.4, 1.9, .3), spot(22.6, 1.9, -.3)], "walls": [spot(-30, -18.9, 0), spot(-23, -18.9, 0), spot(-13, -18.9, 0)],
        "bazaar": [spot(12.8, -40.2, PI), spot(22.4, -40.2, PI)], "bandra_station": [spot(12, -63.4, 0), spot(30, -63.4, 0)], "steps": [spot(-46.4, -64, 1)],
    },
    homes=homes([6 + 4 * i for i in range(8)]) + homes([-6 - 4 * i for i in range(8)], (0,)),
    plots=lawn((-22, -30, -38), (-22, -30, -38)),
    nooks=nooks((-46, 33, 48, 64), (-60, -46, -24, 12, 48, 62)),
    bridges=[dict(x=30, z=13, face=0.0, door=[30, 3.2])], bridge_ends=(4, 26),
    benches=BENCHES, tables=TABLES,
    lines=STREETS + RAIL + STATION + [((-44, -60), (-44, -86)), ((-14, -60), (-14, -86)), ((-44, -86), (-14, -86))],
    bands=BANDS, platform=dict(PLATFORM, name="Bandra"),
)
