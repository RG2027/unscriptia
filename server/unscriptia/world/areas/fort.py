"""Marine Drive and CST. x runs south along the coast, z runs west to the sea.

From the sea inland: promenade, Marine Drive, the Art Deco row, the chawl lane, Station Road, CST
and the Maidan. The real distances are pressed together so that everything is a short walk.
"""
from .shape import BANDS, PI, PLATFORM, RAIL, STREETS, bench, site, spot, table

CAFE_TABLES = [(-33.6, 3), (-29.4, 3), (-25.2, 3)]
HOTEL_TABLES = [(56.6, 3), (63.4, 3)]
BENCHES = [(-52, -61.8, PI), (-34, -61.8, PI), (-18, -61.8, PI), (6, -58.7, PI), (38, -58.7, PI), (-56, -83.6, PI), (-28, -83.6, PI),
           (11, -90.2, PI), (22, -90.2, PI), (33, -90.2, PI)]
WALL = [(x, 29.55) for x in range(-34, 74, 6)]  # the long sea wall where Mumbai sits in the evening

AREA = dict(
    id="fort", name="Marine Drive & CST",
    places={
        "promenade": dict(name="Marine Drive", x=18, z=25, w=112, d=10, face=0, style="open"),
        "beach": dict(name="Chowpatty Beach", x=-60, z=36, w=30, d=16, face=0, style="open"),
        "cafe": dict(name="Gulmohar Irani Café", x=-29, z=-4.5, w=13, d=10, face=0, style="deco"),
        "cinema": dict(name="Samudra Talkies", x=20, z=-4.5, w=17, d=10, face=0, style="deco"),
        "hotel": dict(name="Hotel Sagarika", x=60, z=-4.5, w=18, d=10, face=0, style="deco"),
        "books": dict(name="Second Page Books", x=-28, z=-38, w=11, d=7, face=PI, style="shop"),
        "stall": dict(name="Kaka's Vada Pav", x=-9.5, z=-40.6, w=5, d=2.6, face=PI, style="shop"),
        "hall": dict(name="Ward Office", x=20, z=-38, w=19, d=7, face=PI, style="shop"),
        "workshop": dict(name="Teak & Tool Works", x=60, z=-38, w=13, d=7, face=PI, style="shop"),
        "market": dict(name="Phool Galli Market", x=-59, z=-38.5, w=28, d=9, face=PI, style="open"),
        "chai": dict(name="Cutting Chai Corner", x=43.8, z=-45.4, w=2.6, d=2, face=0, style="open"),
        "station": dict(name="CST Station", x=21, z=-75, w=62, d=17, face=0, style="station"),
        "maidan": dict(name="The Maidan", x=-43, z=-78, w=58, d=36, face=0, style="open"),
    },
    shops={  # item, price, first stock, first till
        "stall": ("vada pav", 3, 16, 60), "cafe": ("bun maska", 4, 12, 60), "chai": ("chai", 1, 20, 40), "hotel": ("thali", 6, 12, 60),
        "beach": ("bhel", 3, 14, 50), "market": ("mango", 2, 20, 60), "workshop": ("wood", 3, 24, 60), "books": ("book", 6, 10, 60),
        "cinema": ("film ticket", 4, 30, 60), "station": ("platform tea", 2, 12, 50), "hall": ("", 0, 0, 400),
    },
    visit={
        "promenade": [s for x, z in WALL for s in (spot(x - .5, z, 0, "sit"), spot(x + .5, z, 0, "sit"))] + [spot(x, 28.2, 0) for x in (-19, 11, 41)],
        "beach": [spot(-66, 31.8, .5), spot(-61.4, 32.4, 0), spot(-55, 31.8, -.4), spot(-68, 38, 0), spot(-58.5, 39.4, .3), spot(-50.5, 38, 0), spot(-63.2, 41, 0)],
        "cafe": [s for t in CAFE_TABLES for s in table(*t)],
        "cinema": [spot(14.4, 2.4, PI), spot(17.2, 2.7, PI), spot(23.2, 2.6, PI), spot(26, 2.4, PI)],
        "hotel": [s for t in HOTEL_TABLES for s in table(*t)],
        "books": [spot(-31, -43, 0), spot(-28.6, -43.2, 0), spot(-25.6, -43, 0)],
        "stall": [spot(-11.4, -43.2, .2), spot(-9.8, -43.5, 0), spot(-8, -43.2, -.2), spot(-6.6, -42.6, -.9)],
        "hall": [spot(14.6, -43, 0), spot(25.4, -43, 0), spot(28, -43.2, 0)],
        "workshop": [spot(55.4, -43, 0), spot(63.6, -43, 0)],
        "market": [spot(x, z, f) for x, z, f in ((-68, -42.6, 0), (-64.5, -42.6, 0), (-59, -42.6, 0), (-54, -42.6, 0), (-49.5, -42.6, 0), (-61.5, -35.8, PI))],
        "chai": [spot(40.5, -45.2, 0, "sit"), spot(41.3, -45.2, 0, "sit"), spot(42.7, -43.7, PI - .3), spot(43.9, -43.6, PI), spot(45.1, -43.7, PI + .3)],
        "station": [s for b in BENCHES[3:5] + BENCHES[7:] for s in bench(*b)] + [spot(16, -61.6, PI), spot(21, -62.2, PI), spot(26.5, -61.6, PI)],
        "maidan": [s for b in BENCHES[:3] + BENCHES[5:7] for s in bench(*b)] + [spot(-47.6, -76.4, 1.2), spot(-36.6, -78.6, -1.4)],
    },
    work={
        "cafe": [spot(-35.8, 1.9, .3), spot(-23, 1.9, -.3)], "stall": [spot(-9.4, -41.9, PI)], "chai": [spot(46, -45.3, -PI / 2)],
        "hotel": [spot(53.4, 1.7, .3), spot(66.6, 1.7, -.3)], "beach": [spot(-64.3, 34.9, PI), spot(-55.7, 34.9, PI)],
        "market": [spot(-66.2, -40.2, PI), spot(-56.6, -40.2, PI)], "workshop": [spot(57.5, -43.4, PI), spot(66, -43.2, PI)],
        "books": [spot(-33, -42.6, PI - .3), spot(-23.4, -42.6, PI + .3)], "hall": [spot(12, -42.8, PI), spot(20, -43.2, PI)],
        "cinema": [spot(20, 1.9, 0), spot(12.4, 2, .4)], "station": [spot(10.5, -62, 0), spot(31.8, -62, 0), spot(27.5, -91.4, .5), spot(16.4, -91.4, -.5)],
        "maidan": [spot(-49, -73, -PI / 2), spot(-35, -82, PI / 2), spot(-60, -62.6, 1)], "promenade": [spot(-7, 27.4, 0), spot(29, 27.4, 0), spot(52.6, 27.4, 0)],
        "road": [spot(3, -57.9, 0), spot(43, -57.9, 0), spot(46.2, -57.9, 0)],
    },
    # The chawl lane: 32 homes, filled from the middle so that a small town does not look empty.
    homes=sorted([dict(x=s * (6 + 4 * i), z=z, face=f, door=[s * (6 + 4 * i), dz]) for z, f, dz in ((-31, 0.0, -26.9), (-15, PI, -19.1)) for s in (-1, 1) for i in range(8)],
                 key=lambda h: (abs(h["x"]), h["z"], h["x"])),
    plots=[site(x, -67.4, 0.0, 4) for x in (-38, -30, -46, -22, -54, -62, -70)] + [site(x, -92.6, 0.0, 4) for x in (-38, -46, -30, -54, -22, -62, -70)]
    + [site(x, -79, PI, 4.2) for x in (-22, -62, -30, -54)],
    nooks=[site(x, z, f, 1.3) for x, z, f in (
        (-14, 23, 0.0), (7, 23, 0.0), (17, 23, 0.0), (47, 23, 0.0), (-26, 23, 0.0), (61, 23, 0.0), (35, 23, 0.0), (-6.4, 1.8, 0.0), (6.4, 1.8, 0.0), (33, 1.8, 0.0),
        (-46, 2, 0.0), (71, 2, 0.0), (-19.5, -42.7, PI), (8, -42.6, PI), (48.6, -42.6, PI), (71, -42.6, PI), (-8, -64, 0.0), (49, -63.4, 0.0), (-71, 34, 0.0), (-48.6, 34, 0.0))],
    bridges=[dict(x=-20, z=13, face=0.0, door=[-20, 3.2]), dict(x=30, z=13, face=0.0, door=[30, 3.2])],
    bridge_ends=(4, 26),
    benches=BENCHES, tables=CAFE_TABLES + HOTEL_TABLES,
    lines=STREETS + RAIL + [((-74, -86), (0, -86)), ((0, -86), (0, -92)), ((-12, -60), (-12, -86)), ((54, -60), (54, -92)), ((-74, -60), (-74, -86)),
                            ((-42, -60), (-42, -72)), ((-74, 37), (-46, 37)), ((-74, 26), (-74, 37)), ((-46, 26), (-46, 37))],
    bands=BANDS, platform=dict(PLATFORM, name="CST"),
)
