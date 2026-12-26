"""Colaba: the Gateway on its quay, the domed hotel, the Causeway stalls and the fishing dock."""
from .shape import BANDS, GREEN, PI, PLATFORM, RAIL, STATION, STREETS, bench, homes, lawn, nooks, spot, table, wall

TABLES = [(10.4, 3), (14, 3), (17.6, 3)]
BENCHES = [(-58, -61.8, PI), (-30, -61.8, PI), (-36, -83.6, PI), (-52, -83.6, PI), (14, -90.2, PI), (30, -90.2, PI)]

AREA = dict(
    id="colaba", name="Colaba & the Gateway",
    places={
        "gateway": dict(name="The Gateway", x=10, z=39, w=48, d=18, face=0, style="open"),
        "samrat": dict(name="The Samrat Hotel", x=-20, z=-4.5, w=33, d=10, face=0, style="deco"),
        "albatross": dict(name="Café Albatross", x=14, z=-4.5, w=15, d=10, face=0, style="deco"),
        "causeway": dict(name="Colaba Causeway", x=-20, z=-38.5, w=28, d=9, face=PI, style="open"),
        "dock": dict(name="Koli Dock", x=60, z=35, w=30, d=14, face=0, style="open"),
        "cooperage": dict(name="Bandstand Garden", x=-44, z=-76, w=58, d=32, face=0, style="open"),
        "colaba_station": dict(name="Colaba Station", x=21, z=-75, w=34, d=13, face=0, style="station"),
    },
    shops={
        "gateway": ("boat ride", 5, 24, 70), "samrat": ("cake", 6, 14, 70), "albatross": ("coffee", 3, 18, 70), "causeway": ("bangles", 4, 24, 70), "dock": ("fish", 3, 18, 70),
    },
    visit={
        "gateway": [spot(-7, 34, .4), spot(-1, 45, 0), spot(4, 46, 0), spot(16, 46, 0), spot(22, 45, 0), spot(27, 34, -.4), spot(18, 32.6, -.7), spot(2, 32.6, .7), spot(10, 46.2, 0)],
        "samrat": [spot(-26, 2.6, PI), spot(-22, 3, PI), spot(-16.6, 3, PI), spot(-13, 2.6, PI)],
        "albatross": [s for t in TABLES for s in table(*t)],
        "causeway": [spot(x, z, f) for x, z, f in ((-29, -42.6, 0), (-25.5, -42.6, 0), (-20, -42.6, 0), (-15, -42.6, 0), (-10.5, -42.6, 0), (-22.5, -35.8, PI))],
        "dock": [spot(50, 31.8, .3), spot(55, 41.6, 0), spot(62, 41.6, 0), spot(68, 31.8, -.3)] + wall(38, 46),
        "cooperage": [s for b in BENCHES[:4] for s in bench(*b)] + [spot(-49, -76, PI / 2), spot(-39, -78, -PI / 2)],
        "colaba_station": [s for b in BENCHES[4:] for s in bench(*b)] + [spot(17, -63.4, PI), spot(25, -63.4, PI)],
    },
    work={
        "gateway": [spot(6, 46.4, .3), spot(14, 46.4, -.3)], "samrat": [spot(-19.6, 1.7, 0), spot(-29, 1.7, .3)], "albatross": [spot(7.4, 1.9, .3), spot(20.8, 1.9, -.3)],
        "causeway": [spot(-27.2, -40.2, PI), spot(-17.6, -40.2, PI)], "dock": [spot(52, 41.6, 0), spot(58.6, 41.6, 0), spot(65, 41.6, 0)],
        "cooperage": [spot(-60, -70, 1), spot(-28, -80, -1)], "colaba_station": [spot(12, -63.4, 0), spot(30, -63.4, 0)],
    },
    homes=homes([6 + 4 * i for i in range(8)]),
    plots=lawn((-22, -30, -58, -66), (-22, -30, -38, -52, -60, -68)),
    nooks=nooks((-46, 33, 52, 66), (-60, -48, -34, -22, 46, 60)),
    bridges=[dict(x=30, z=13, face=0.0, door=[30, 3.2])], bridge_ends=(4, 26),
    benches=BENCHES, tables=TABLES,
    lines=STREETS + RAIL + STATION + GREEN + [
        ((-10, 33), (30, 33)), ((-10, 33), (-10, 45)), ((30, 33), (30, 45)), ((-10, 45), (30, 45)), ((10, 33), (10, 45)), ((0, 26), (0, 33)), ((20, 26), (20, 33)),
        ((48, 32), (72, 32)), ((60, 26), (60, 41)), ((50, 41), (70, 41))],
    bands=BANDS + (36, 42), platform=dict(PLATFORM, name="Colaba"),
)
