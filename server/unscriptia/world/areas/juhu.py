"""Juhu: the widest beach, the film studio, the star's bungalow and pav bhaji on a hot iron plate."""
from .shape import BANDS, GREEN, PI, PLATFORM, RAIL, STATION, STREETS, bench, homes, lawn, nooks, spot, table

TABLES = [(-22, 3), (-18, 3), (-14, 3)]
BENCHES = [(-24, -61.8, PI), (-30, -83.6, PI), (-20, -83.6, PI), (14, -90.2, PI), (30, -90.2, PI)]

AREA = dict(
    id="juhu", name="Juhu",
    places={
        "juhu": dict(name="Juhu Beach", x=0, z=38, w=150, d=18, face=0, style="open"),
        "pavbhaji": dict(name="Juhu Pav Bhaji", x=-18, z=-4.5, w=14, d=10, face=0, style="deco"),
        "mehfil": dict(name="Mehfil Bungalow", x=22, z=-5.5, w=26, d=12, face=0, style="deco"),
        "studio": dict(name="Chandni Film Studio", x=-60, z=-77, w=28, d=26, face=0, style="shop"),
        "grove": dict(name="Coconut Grove", x=-28, z=-76, w=28, d=30, face=0, style="open"),
        "juhu_station": dict(name="Juhu Station", x=21, z=-75, w=34, d=13, face=0, style="station"),
    },
    shops={
        "juhu": ("kulfi", 2, 26, 70), "pavbhaji": ("pav bhaji", 5, 18, 70), "studio": ("signed photo", 4, 20, 70), "grove": ("coconut water", 2, 20, 70),
    },
    visit={
        "juhu": [spot(-66, 32, .2), spot(-52, 38, 0), spot(-38, 32, 0), spot(-24, 41, 0), spot(-10, 38, .2), spot(4, 32, 0), spot(18, 41, 0), spot(30, 38, -.2), spot(44, 32, 0), spot(58, 38, 0), spot(70, 32, -.3)],
        "pavbhaji": [s for t in TABLES for s in table(*t)],
        "mehfil": [spot(16, 3.4, PI), spot(20, 3.6, PI), spot(24, 3.4, PI), spot(28, 3.6, PI)],
        "studio": [spot(-66, -61.8, PI), spot(-60, -62.2, PI), spot(-54, -61.8, PI)],
        "grove": [s for b in BENCHES[:3] for s in bench(*b)] + [spot(-36, -72, 1), spot(-20, -78, -1)],
        "juhu_station": [s for b in BENCHES[3:] for s in bench(*b)] + [spot(17, -63.4, PI), spot(25, -63.4, PI)],
    },
    work={
        "juhu": [spot(-59.3, 34.7, PI), spot(-3.3, 34.7, PI), spot(50.7, 34.7, PI)], "pavbhaji": [spot(-25, 1.9, .3), spot(-11.2, 1.9, -.3)], "studio": [spot(-63, -62.6, .2), spot(-57, -62.6, -.2), spot(-50, -63, -.5)],
        "grove": [spot(-26, -72, .6), spot(-34, -80, 2)], "juhu_station": [spot(12, -63.4, 0), spot(30, -63.4, 0)],
    },
    homes=homes([-6 - 4 * i for i in range(8)]),
    plots=lawn((-34, -22), (-22, -30, -38)),
    nooks=nooks((-46, -33, 48, 64), (-62, -30, -12, 14, 34, 62)),
    bridges=[dict(x=-20, z=13, face=0.0, door=[-20, 3.2])], bridge_ends=(4, 26),
    benches=BENCHES, tables=TABLES,
    lines=STREETS + RAIL + STATION + [((-42, -60), (-42, -86)), ((-14, -60), (-14, -86)), ((-42, -86), (-14, -86))]
    + [((-74, 36.5), (74, 36.5))] + [((x, 26), (x, 36.5)) for x in (-74, -40, 0, 40, 74)],
    bands=BANDS, platform=dict(PLATFORM, name="Juhu"),
)
