"""Dadar: the flower market, the old cotton mill, Shivaji Park and the busiest station in the city."""
from .shape import BANDS, GREEN, PI, PLATFORM, RAIL, STATION, STREETS, bench, homes, lawn, nooks, spot, table, wall

TABLES = [(-28, 3), (-24.4, 3), (-20.8, 3)]
BENCHES = [(-60, -61.8, PI), (-28, -61.8, PI), (-34, -83.6, PI), (-54, -83.6, PI), (12, -90.2, PI), (22, -90.2, PI), (32, -90.2, PI)]

AREA = dict(
    id="dadar", name="Dadar",
    places={
        "park": dict(name="Shivaji Park", x=-44, z=-76, w=58, d=32, face=0, style="open"),
        "phool": dict(name="Dadar Flower Market", x=-20, z=-38.5, w=32, d=9, face=PI, style="open"),
        "misal": dict(name="Aai's Misal House", x=-24, z=-4.5, w=14, d=10, face=0, style="deco"),
        "theatre": dict(name="Natya Griha Theatre", x=20, z=-4.5, w=24, d=10, face=0, style="deco"),
        "mill": dict(name="The Old Cotton Mill", x=59, z=-22, w=29, d=22, face=0, style="shop"),
        "dadar_beach": dict(name="Dadar Chowpatty", x=-58, z=36, w=36, d=14, face=0, style="open"),
        "dadar_station": dict(name="Dadar Station", x=21, z=-75, w=34, d=13, face=0, style="station"),
    },
    shops={
        "phool": ("marigolds", 2, 30, 70), "misal": ("misal", 4, 18, 70), "theatre": ("play ticket", 4, 30, 70), "dadar_station": ("tiffin", 4, 20, 70),
    },
    visit={
        "park": [s for b in BENCHES[:4] for s in bench(*b)] + [spot(-50, -79.6, .8), spot(-38, -73, -2)],
        "phool": [spot(x, z, f) for x, z, f in ((-32, -42.6, 0), (-27, -42.6, 0), (-22, -42.6, 0), (-15, -42.6, 0), (-9, -42.6, 0), (-24.6, -35.8, PI))],
        "misal": [s for t in TABLES for s in table(*t)],
        "theatre": [spot(13, 2.6, PI), spot(17, 2.9, PI), spot(23, 2.9, PI), spot(27, 2.6, PI)],
        "mill": [spot(41.4, -21.4, PI / 2), spot(41.2, -24.4, PI / 2)],
        "dadar_beach": [spot(-70, 32.4, .3), spot(-63, 37, 0), spot(-56, 32.4, 0), spot(-50, 37, -.2), spot(-44.6, 32.4, -.4)] + wall(-32, 60),
        "dadar_station": [s for b in BENCHES[4:] for s in bench(*b)] + [spot(17, -63.4, PI), spot(25, -63.4, PI)],
    },
    work={
        "park": [spot(-60, -70, 1), spot(-26, -80, -1)], "phool": [spot(-29.4, -40.2, PI), spot(-19.6, -40.2, PI), spot(-10.4, -40.2, PI)], "misal": [spot(-30.4, 1.9, .3), spot(-17.8, 1.9, -.3)],
        "theatre": [spot(20, 1.9, 0), spot(10, 2, .4)], "dadar_station": [spot(12, -63.4, 0), spot(30, -63.4, 0), spot(26.5, -91.2, .5), spot(8, -91.2, -.5)],
    },
    homes=homes([-6 - 4 * i for i in range(8)]),
    plots=lawn((-22, -30, -52, -66), (-22, -30, -44, -52, -62, -70)),
    nooks=nooks((-46, 36, 48, 62), (-26, -12, 10, 26, 48, 62)),
    bridges=[dict(x=-20, z=13, face=0.0, door=[-20, 3.2])], bridge_ends=(4, 26),
    benches=BENCHES, tables=TABLES,
    lines=[a for a in STREETS if a[0][1] != -23] + [((-76, -23), (41, -23))] + RAIL + STATION + GREEN + [((-74, 34.6), (-44, 34.6)), ((-74, 26), (-74, 34.6)), ((-44, 26), (-44, 34.6))],
    bands=BANDS, platform=dict(PLATFORM, name="Dadar"),
)
