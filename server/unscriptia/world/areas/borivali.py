"""The National Park beyond Borivali. (Its id stays "borivali": saved worlds use it. The real Borivali is on the real map.) Old caves in the rock, a lake with a toy train, mangroves and a golden pagoda."""
from .shape import BANDS, PI, PLATFORM, RAIL, STATION, STREETS, bench, homes, lawn, nooks, spot, table

TABLES = [(-22, 3), (-18, 3), (-14, 3)]
BENCHES = [(-48, -61.8, PI), (-34, -87.8, 0), (-22, -87.8, 0), (14, -90.2, PI), (30, -90.2, PI)]

AREA = dict(
    id="borivali", name="National Park",
    places={
        "mangroves": dict(name="Mangrove Walk", x=0, z=40, w=26, d=12, face=0, style="open"),
        "poha": dict(name="Park Poha Corner", x=-18, z=-4.5, w=14, d=10, face=0, style="deco"),
        "pagoda": dict(name="Golden Pagoda", x=20, z=-6, w=26, d=12, face=0, style="deco"),
        "caves": dict(name="Old Caves", x=-60, z=-80, w=28, d=24, face=0, style="open"),
        "lake": dict(name="Lotus Lake", x=-28, z=-78, w=26, d=18, face=0, style="open"),
        "borivali_station": dict(name="National Park Station", x=21, z=-75, w=34, d=13, face=0, style="station"),
    },
    shops={"poha": ("poha", 3, 24, 70), "lake": ("toy train ride", 2, 20, 70)},
    visit={
        "mangroves": [spot(-8, 45.2, 0), spot(-5, 45.2, .2), spot(-2, 45.2, 0), spot(2, 45.2, 0), spot(5, 45.2, -.2), spot(8, 45.2, 0), spot(1.1, 36, PI / 2), spot(-1.1, 33, -PI / 2)],
        "poha": [s for t in TABLES for s in table(*t)],
        "pagoda": [spot(13, 3.4, PI), spot(17, 3.8, PI), spot(21, 3.6, PI), spot(25, 3.8, PI), spot(28, 3.4, PI)],
        "caves": [spot(-66, -68, PI), spot(-62, -67, PI), spot(-58, -67, PI), spot(-54, -68, PI)] + bench(*BENCHES[0]),
        "lake": [s for b in BENCHES[1:3] for s in bench(*b)] + [spot(-28, -87, 0), spot(-15.2, -80, -PI / 2), spot(-15.2, -75, -PI / 2), spot(-42.6, -78, PI / 2)],
        "borivali_station": [s for b in BENCHES[3:] for s in bench(*b)] + [spot(17, -63.4, PI), spot(25, -63.4, PI)],
    },
    work={
        "mangroves": [spot(-8.4, 43.6, -PI / 2), spot(8.4, 43.6, PI / 2)], "poha": [spot(-25, 1.9, .3), spot(-11.2, 1.9, -.3)], "caves": [spot(-51, -66.4, -.6), spot(-68, -66.4, .5)],
        "lake": [spot(-42.6, -82, PI / 2), spot(-15.2, -83, -PI / 2)], "borivali_station": [spot(12, -63.4, 0), spot(30, -63.4, 0)],
    },
    homes=homes([-6 - 4 * i for i in range(8)]),
    plots=lawn((-34, -22), (-22, -30, -38)),
    nooks=nooks((-46, -33, 48, 64), (-62, -30, -12, 14, 34, 62)),
    bridges=[dict(x=-20, z=13, face=0.0, door=[-20, 3.2])], bridge_ends=(4, 26),
    benches=BENCHES, tables=TABLES,
    lines=STREETS + RAIL + STATION + [((-44, -60), (-44, -86)), ((-14, -60), (-14, -86)), ((-44, -86), (-14, -86))] + [((0, 26), (0, 43.6)), ((-8, 43.6), (8, 43.6))],
    bands=BANDS, platform=dict(PLATFORM, name="National Park"),
)
