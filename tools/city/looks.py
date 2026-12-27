"""How a house looks: chosen by where it stands, how big and how high it is, how close its neighbours are, and what the map says about it.

A house in the tiles has one number from 0 to 255 for its look; the paint in web/src/scene/real/materials.ts reads coat, wall, roof and windows from it. So a style is a list of numbers, and choosing one costs the browser nothing.
KNOWN holds facts about well-known buildings: what sort it is, how high, which stone, glass or colour. The outline is that of the map. The rest of the look is ours: none of them is a copy.
"""
import collections
import functools
import math
import random
import re

SMALL, FLATS, TOWER, OFFICE, SHED, PUBLIC, TEMPLE, FRAME = range(8)
# The same five numbers that the paint makes of the seed (materials.ts: s1 to s5).
S = [[(n * k + a) % 1 for k, a in ((.6180339, 0), (.7548776, 0), (.5698402, 0), (.4142135, .2), (.7320508, .4))] for n in range(256)]
COAT = dict(cream=0, sand=1, mint=2, ivory=3, rose=4, sky=5, ochre=6, white=7, brick=8, lilac=9, lime=10, aqua=11, maroon=12, straw=13, teal=14, stone=15)
coat = lambda s: int(s[0] * 15.99)
PALE, LIVELY = {0, 1, 3, 7, 13, 15}, {2, 4, 5, 6, 8, 9, 10, 11, 12, 14}


def old(x):
    """The south of the city is old: 1 up to about Byculla, 0 from Parel on. The same as vOld in materials.ts."""
    t = min(1, max(0, (x + 13600) / 4600))
    return round(t * t * (3 - 2 * t), 2)


def seeds(ok):
    return [n for n, s in enumerate(S) if ok(s)] or list(range(256))


# Of houses of the kind SMALL the first number is the roof (blue plastic, sheets, rusty sheets, clay tiles, concrete), the fourth the wall (brick, blocks, sheets, patched, painted).
STYLE = dict(
    hut=seeds(lambda s: s[0] < .74 and s[3] < .86), hutblue=seeds(lambda s: s[0] < .24 and s[3] < .7), huttin=seeds(lambda s: .24 <= s[0] < .74 and .38 <= s[3] < .7), hutbrick=seeds(lambda s: .24 <= s[0] < .74 and s[3] < .38), hutpaint=seeds(lambda s: s[0] < .74 and s[3] >= .7),
    village=seeds(lambda s: .74 <= s[0] < .86 and s[3] >= .52), bungalow=seeds(lambda s: s[0] >= .74 and s[3] >= .6), gala=seeds(lambda s: s[0] < .74 and s[3] < .7), godown=seeds(lambda s: .7 <= s[0] and s[3] >= .7),
    glass=seeds(lambda s: s[3] < .4), offstone=seeds(lambda s: s[3] > .87), offplain=seeds(lambda s: .62 <= s[3] < .86), chawl=seeds(lambda s: s[4] < .14 and .3 < s[3] < .76), block=seeds(lambda s: .2 < s[3] < .76), mosaic=seeds(lambda s: s[3] >= .76),
    towerpale=seeds(lambda s: coat(s) in PALE and s[3] < .82), tower=seeds(lambda s: s[3] < .97), towerconcrete=seeds(lambda s: .82 < s[3] <= .9), towertile=seeds(lambda s: s[3] > .9))


ANY = lambda s: True
GLAD = lambda s: coat(s) in PALE | {4, 6, 5}
DECO = lambda s: coat(s) in PALE | {4, 6} and s[2] < .5


@functools.lru_cache(20000)
def stone(share):
    return seeds(lambda s: s[3] < share - .01)


@functools.lru_cache(20000)
def wall_of_flats(o, lo, hi, more=ANY):
    """Seeds for FLATS and PUBLIC by what is left of the wall number after the share of stone, which grows towards the old city. lo, hi: 0 to .4 old plaster, .4 to .56 smooth paint, .56 to .7 mossy, .7 to .76 patched, .76 to .88 mosaic, above it tiles."""
    st = o * .42
    return seeds(lambda s: s[3] >= st and lo <= (s[3] - st) / (1 - st) < hi and more(s))


# Where a style of its own rules: latitude, longitude, reach in metres, style. The first that fits wins.
ZONES = [(18.9360, 72.8235, 900, "deco"), (18.9280, 72.8265, 420, "deco"), (19.0275, 72.8385, 620, "deco"), (19.0265, 72.8545, 700, "deco"), (19.0170, 72.8505, 450, "deco"), (18.9320, 72.8350, 700, "fort"), (18.9400, 72.8350, 450, "fort"), (18.9500, 72.8285, 800, "bazaar"), (18.9600, 72.8330, 900, "bazaar"), (18.9560, 72.8200, 700, "bazaar"), (18.9660, 72.8220, 700, "bazaar"),
         (18.9730, 72.8330, 900, "bazaar"), (18.9930, 72.8400, 900, "mills"), (18.9850, 72.8330, 800, "mills"), (19.0040, 72.8330, 800, "mills"), (18.9090, 72.8130, 600, "deco")]


def zone(x, z, at):
    for la, lo, r, name in ZONES:
        a, b = at(lo, la)
        if math.hypot(x - a, z - b) < r:
            return name
    return ""


# Well-known buildings: what the name says, latitude, longitude, kind, height in metres (0: as measured), look, and what is known about it.
KNOWN = [
    (r"high court", 18.9305, 72.8295, PUBLIC, 0, "stone:black", "1878, Gothic, black basalt"), (r"general post office|\bgpo\b", 18.9397, 72.8375, PUBLIC, 0, "stone:black", "1913, black basalt with yellow stone"), (r"elphinstone college", 18.9277, 72.8318, PUBLIC, 0, "stone:gold", "1888, Venetian Gothic"), (r"david sassoon library", 18.9273, 72.8317, PUBLIC, 0, "stone:gold", "1870, yellow Malad stone"),
    (r"esplanade mansion|watson", 18.9282, 72.8317, FLATS, 0, "stone:gold", "1869, cast iron frame"), (r"army (and|&) navy", 18.9279, 72.8321, OFFICE, 0, "offstone", "1890s, stone front"), (r"standard chartered", 18.9322, 72.8327, OFFICE, 0, "offstone", "stone front on MG Road"), (r"reserve bank of india", 18.9327, 72.8369, OFFICE, 100, "white", "1981, white tower"),
    (r"air india building|air india", 18.9270, 72.8215, TOWER, 90, "white", "1974, 23 floors, white"), (r"express towers?", 18.9263, 72.8221, OFFICE, 105, "glass", "1970, 25 floors"), (r"trident.*nariman|the oberoi|oberoi trident", 18.9274, 72.8207, TOWER, 117, "white", "35 floors"), (r"world trade cent", 18.9128, 72.8187, OFFICE, 156, "white", "1970, 35 floors, white concrete"),
    (r"mantralaya", 18.9272, 72.8264, OFFICE, 0, "offplain", "1955, state offices"), (r"vidhan bhavan", 18.9277, 72.8246, PUBLIC, 0, "white", "1981, round hall"), (r"regal cinema|\bregal\b", 18.9243, 72.8323, PUBLIC, 0, "paint:cream", "1933, art deco"), (r"eros", 18.9318, 72.8271, PUBLIC, 0, "paint:cream", "1938, art deco, cream and red sandstone"), (r"liberty cinema|\bliberty\b", 18.9420, 72.8280, PUBLIC, 0, "paint:ivory", "1949, art deco"),
    (r"metro (inox|cinema|big)", 18.9432, 72.8289, PUBLIC, 0, "paint:maroon", "1938, art deco, red front"), (r"new india assurance", 18.9333, 72.8339, OFFICE, 0, "offstone", "1936, art deco in stone"), (r"xavier'?s college", 18.9429, 72.8318, PUBLIC, 0, "stone:black", "1889, Gothic, basalt"), (r"wilson college", 18.9565, 72.8108, PUBLIC, 0, "stone:gold", "1889, Gothic"), (r"royal opera house|opera house", 18.9560, 72.8160, PUBLIC, 0, "paint:cream", "1911, baroque front"),
    (r"cama", 18.9428, 72.8335, PUBLIC, 0, "stone:black", "1886, Gothic"), (r"(gokuldas|g\.? ?t\.?) (tejpal )?hospital", 18.9447, 72.8338, PUBLIC, 0, "stone:gold", "1874"), (r"mumbai university|university of mumbai|convocation", 18.9296, 72.8298, PUBLIC, 0, "stone:gold", "1874, Gothic"), (r"taj president|president", 18.9150, 72.8207, TOWER, 0, "white", "1973 hotel"), (r"bombay hospital", 18.9405, 72.8283, PUBLIC, 0, "paint:white", "large hospital"),
    (r"jaslok", 18.9718, 72.8098, TOWER, 0, "white", "1973, 20 floors"), (r"breach candy hospital", 18.9727, 72.8044, PUBLIC, 0, "paint:white", "hospital by the sea"), (r"imperial tower|the imperial", 18.9706, 72.8129, TOWER, 254, "white", "2010, two towers of 60 floors"), (r"palais royale", 18.9938, 72.8262, TOWER, 320, "white", "320 m"), (r"one avighna|avighna", 18.9916, 72.8375, TOWER, 247, "white", "two towers"),
    (r"phoenix palladium|palladium", 18.9945, 72.8247, OFFICE, 0, "glass", "mall"), (r"st\.? regis", 18.9938, 72.8247, TOWER, 158, "glass", "hotel tower, 2008"), (r"four seasons", 18.9932, 72.8205, TOWER, 157, "glass", "2008, 37 floors"), (r"indiabulls finance|one world cent|one international cent", 19.0100, 72.8385, OFFICE, 0, "glass", "glass offices"), (r"peninsula (business|corporate) park", 18.9985, 72.8260, OFFICE, 0, "glass", "glass offices"),
    (r"itc grand central", 19.0014, 72.8416, TOWER, 0, "paint:sand", "2004 hotel"), (r"kem hospital|king edward", 19.0026, 72.8421, PUBLIC, 0, "stone:gold", "1926, stone"), (r"tata memorial", 19.0047, 72.8435, PUBLIC, 0, "paint:ivory", "cancer hospital"), (r"\bvjti\b|jijabai technological", 19.0222, 72.8562, PUBLIC, 0, "stone:gold", "1923, stone"), (r"hinduja hospital", 19.0333, 72.8384, PUBLIC, 0, "paint:white", "hospital"),
    (r"taj land'?s end", 19.0440, 72.8193, TOWER, 0, "white", "1999 hotel"), (r"lilavati", 19.0511, 72.8290, PUBLIC, 0, "paint:white", "1997 hospital"), (r"mhada|griha nirman bhavan", 19.0560, 72.8478, OFFICE, 0, "offplain", "housing office"), (r"national stock exchange|exchange plaza", 19.0604, 72.8602, OFFICE, 0, "glass", "glass front"), (r"diamond bourse", 19.0651, 72.8648, OFFICE, 0, "glass", "2010, nine towers of nine floors"),
    (r"icici bank tower|icici towers", 19.0672, 72.8686, OFFICE, 0, "glass", "head office"), (r"sofitel", 19.0676, 72.8691, TOWER, 0, "glass", "2012 hotel"), (r"trident", 19.0669, 72.8677, TOWER, 0, "white", "2009 hotel"), (r"jio world (drive|centre|convention)|grand theatre", 19.0632, 72.8657, OFFICE, 0, "glass", "2021"), (r"family court|asian heart", 19.0650, 72.8640, PUBLIC, 0, "paint:white", "hospital"),
    (r"phoenix market ?city", 19.0866, 72.8889, OFFICE, 0, "glass", "2011 mall"), (r"grand hyatt", 19.0770, 72.8514, OFFICE, 0, "offplain", "2004 hotel"), (r"nanavati", 19.0957, 72.8403, PUBLIC, 0, "paint:white", "1950 hospital"), (r"cooper hospital", 19.1076, 72.8363, PUBLIC, 0, "paint:ivory", "city hospital"), (r"j\.?w\.? marriott", 19.1020, 72.8262, OFFICE, 0, "offplain", "hotel on Juhu Beach"),
    (r"the leela|leela mumbai", 19.1086, 72.8744, TOWER, 0, "white", "hotel"), (r"itc maratha", 19.1040, 72.8690, OFFICE, 0, "offstone", "2001 hotel, stone front"), (r"hyatt regency", 19.1035, 72.8720, TOWER, 0, "glass", "hotel"), (r"kokilaben", 19.1312, 72.8252, PUBLIC, 0, "paint:white", "2009, 18 floors"), (r"infini?ti mall", 19.1410, 72.8310, OFFICE, 0, "glass", "mall"), (r"seven ?hills", 19.1178, 72.8790, PUBLIC, 0, "paint:white", "hospital"),
    (r"main building|iit bombay|indian institute of technology", 19.1334, 72.9133, PUBLIC, 0, "paint:ivory", "1960s campus"), (r"renaissance", 19.1323, 72.9010, OFFICE, 0, "offplain", "hotel by Powai Lake"), (r"westin", 19.1290, 72.9095, TOWER, 0, "paint:sand", "hotel by Powai Lake"), (r"(l ?& ?t|larsen).{0,20}(business park|gate)", 19.1235, 72.8930, OFFICE, 0, "glass", "offices"), (r"supreme business park", 19.1165, 72.9095, OFFICE, 0, "glass", "offices"),
    (r"r ?city", 19.0996, 72.9163, OFFICE, 0, "glass", "2009 mall"), (r"oberoi mall", 19.1739, 72.8606, OFFICE, 0, "offplain", "2008 mall"), (r"westin", 19.1722, 72.8604, TOWER, 0, "glass", "2010 hotel"), (r"oberoi commerz|commerz", 19.1725, 72.8608, OFFICE, 0, "glass", "offices"), (r"nirlon", 19.1605, 72.8500, OFFICE, 0, "glass", "offices"), (r"inorbit", 19.1725, 72.8358, OFFICE, 0, "offplain", "2004 mall"), (r"infini?ti", 19.1848, 72.8342, OFFICE, 0, "glass", "2011 mall"),
    (r"raheja (classique|titanium)|mindspace", 19.1755, 72.8340, OFFICE, 0, "glass", "offices"), (r"grow(el|le).{0,12}mall|growel", 19.2020, 72.8610, OFFICE, 0, "offplain", "mall"), (r"bhagwati|shatabdi", 19.2430, 72.8560, PUBLIC, 0, "paint:ivory", "city hospital"), (r"bhabha atomic|\bbarc\b", 19.0080, 72.9190, PUBLIC, 0, "paint:white", "research centre"), (r"r\.? ?k\.? studio", 19.0480, 72.8960, PUBLIC, 0, "paint:maroon", "film studio"),
    (r"viviana|lake ?shore", 19.2089, 72.9716, OFFICE, 0, "glass", "2013 mall"), (r"korum", 19.2020, 72.9650, OFFICE, 0, "offplain", "2009 mall"), (r"jupiter hospital", 19.2085, 72.9720, PUBLIC, 0, "paint:white", "hospital"), (r"gadkari rangayatan", 19.1900, 72.9730, PUBLIC, 0, "paint:ivory", "1978 theatre"), (r"kashinath ghanekar", 19.2290, 72.9720, PUBLIC, 0, "paint:sand", "theatre"),
    (r"inorbit", 19.0655, 73.0010, OFFICE, 0, "offplain", "2008 mall"), (r"raghuleela", 19.0645, 72.9985, OFFICE, 0, "glass", "mall"), (r"vashi (railway )?station (complex|building)|international infotech park", 19.0631, 72.9988, OFFICE, 0, "glass", "offices over the station"), (r"cidco (bhavan|exhibition)", 19.0155, 73.0360, OFFICE, 0, "offplain", "offices"), (r"seawoods grand central|nexus seawoods", 19.0219, 73.0190, OFFICE, 0, "glass", "2017, over the station"),
    (r"navi mumbai municipal corporation|nmmc head", 19.0090, 73.0290, PUBLIC, 0, "paint:white", "2014, white with a dome"), (r"(d\.? ?y\.? patil) (sports )?stadium", 19.0419, 73.0267, PUBLIC, 0, "paint:white", "2008 stadium"), (r"brabourne", 18.9322, 72.8246, PUBLIC, 0, "paint:cream", "1937 stadium"), (r"cooperage", 18.9237, 72.8262, PUBLIC, 0, "paint:white", "football ground"), (r"nesco", 19.1520, 72.8560, OFFICE, 0, "glass", "exhibition halls and offices"),
    (r"yash raj|yrf", 19.1373, 72.8318, PUBLIC, 0, "paint:ivory", "film studio"), (r"sai baba hospital|holy family", 19.0560, 72.8262, PUBLIC, 0, "paint:ivory", "hospital"), (r"holy spirit", 19.1290, 72.8640, PUBLIC, 0, "paint:ivory", "hospital"), (r"fortis", 19.1628, 72.9420, PUBLIC, 0, "paint:white", "hospital"), (r"nirmal lifestyle", 19.1770, 72.9470, OFFICE, 0, "offplain", "mall"), (r"cinemax|r ?mall", 19.1765, 72.9510, OFFICE, 0, "offplain", "mall"),
]


def seed_of(look, kind, x, n):
    """A seed for the words of a look. n: any number that belongs to this house."""
    how, _, colour = look.partition(":")
    o = old(x)
    if how == "stone":  # basalt or yellow Malad stone; only the old part of the city has stone walls in the paint
        st = o * (.75 if kind == PUBLIC else .42)
        l = seeds(lambda s: s[3] < st - .01 and s[2] < .55 and (s[4] < .34 if colour == "black" else .34 <= s[4] < .72)) if st > .06 else wall_of_flats(o, .56, .76, lambda s: coat(s) in (1, 13, 15))
    elif how == "paint":
        l = wall_of_flats(o * (.75 / .42 if kind == PUBLIC else 1), .4, .76, lambda s: coat(s) == COAT[colour] and s[4] < .75) if kind in (FLATS, PUBLIC) else seeds(lambda s: coat(s) == COAT[colour] and s[3] < .82)
    elif how == "white":
        l = STYLE["offplain"] if kind == OFFICE else seeds(lambda s: coat(s) in (3, 7) and s[3] < .82) if kind == TOWER else wall_of_flats(o, .4, .76, lambda s: coat(s) in (3, 7))
    else:
        l = STYLE[how] if kind == OFFICE else seeds(lambda s: coat(s) in (5, 11, 7) and s[3] < .82)
    return l[n % len(l)]


VAGUE = re.compile(r"^(eros|president|trident|.*regal|.*liberty|cama|fortis|nesco|holy|.*main building|westin|renaissance|inorbit|high court|.*stadium|cooperage)")  # words that other houses near by may have, too


def known(houses, points, at, log):
    """Gives the buildings of KNOWN their kind, height and look. houses: [(outline, tags)]. The name must stand on a house near the given spot, or on a place of the source that lies in a house without a name."""
    from shapely.geometry import Point
    from shapely.strtree import STRtree
    tree, done, lost = STRtree([p for p, _ in houses]), 0, []
    spots = [(at(e["lon"], e["lat"]), e["tags"]["name"]) for e in points.values() if e["tags"].get("sure", 0) >= .75 and e["tags"].get("name") and e["tags"].get("amenity") not in ("bank", "atm", "restaurant", "cafe")]
    st = STRtree([Point(q) for q, _ in spots])
    for rx, la, lo, kind, h, look, _ in KNOWN:
        c, r, mine = Point(at(lo, la)), re.compile(rx, re.I), []
        said = lambda j: r.search((houses[j][1].get("name:en") or houses[j][1].get("name") or "") + " | " + " | ".join(houses[j][1].get("also") or ()))
        for reach in (330,) if VAGUE.search(rx) else (330, 1100):
            mine = mine or [int(j) for j in tree.query(c, "dwithin", distance=reach) if houses[int(j)][0].area > 150 and "as" not in houses[int(j)][1] and said(int(j))]
        if not mine:
            for i in sorted(st.query(c, "dwithin", distance=330 if VAGUE.search(rx) else 700), key=lambda i: c.distance(Point(spots[i][0]))):
                if r.search(spots[i][1]) and not re.search(r"parking|canteen|gate|atm\b|restaurant|gym| - |,|gadkari katta", spots[i][1], re.I):
                    j = min((int(j) for j in tree.query(Point(spots[i][0]), "dwithin", distance=30) if houses[int(j)][0].area > 250 and "as" not in houses[int(j)][1]), key=lambda j: houses[j][0].distance(Point(spots[i][0])), default=None)
                    if j is not None:
                        mine = [j]
                        if not houses[j][1].get("name"):
                            houses[j] = (houses[j][0], dict(houses[j][1], name=spots[i][1]))
                        break
        if not mine:
            lost.append(rx)
            continue
        for j in sorted(mine, key=lambda j: houses[j][0].distance(c))[:6]:
            houses[j] = (houses[j][0], dict(houses[j][1], look=(kind, h if h and houses[j][0].area < 6000 else 0, look)))
        done += 1
    log("well-known buildings with a look of their own", done, "of", len(KNOWN), "| not found by name", lost)
    return houses


def crowd(houses):
    """For every house: how many houses stand within about 60 m, and their middle size. Lanes of huts are where many small ones stand close."""
    cells = collections.defaultdict(lambda: [0, 0.0])
    for p, _ in houses:
        c = p.centroid
        q = cells[int(c.x // 40), int(c.y // 40)]
        q[0] += 1
        q[1] += min(p.area, 400)

    def at_(x, z):
        n = a = 0
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                q = cells.get((int(x // 40) + i, int(z // 40) + j))
                if q:
                    n, a = n + q[0], a + q[1]
        return n / 1.44, a / max(1, n)  # houses on a hectare, middle size in m2
    return at_


BLUE = re.compile(r"#0000ff|#00eeee|#2634f2|#65b0c3", re.I)


def choose(t, p, kind, h, x, z, where, thick, land):
    """(kind, seed) for a house. where: its zone; thick: (houses on a hectare, their middle size); land: what the ground is used for."""
    n = random.Random(round(x * 20) * 31 + round(z * 20)).randrange(1 << 20)
    pick = lambda l: l[n % len(l)]
    a, name, r = p.area, (t.get("name") or "").lower(), (n >> 9) % 100 / 100
    o = old(x)
    hut = thick[0] > 62 and thick[1] < 75 or thick[0] > 45 and thick[1] < 52
    if hut and kind == FLATS and h < 8 and a < 190 and not t.get("name"):
        kind = SMALL
    if kind == SMALL:
        if t.get("roofc") and BLUE.search(t["roofc"]):
            return kind, pick(STYLE["hutblue"])
        if t.get("roofm") == "roof_tiles" or re.search(r"\bgaothan\b|\bgaon\b|village|koliwada", name):
            return kind, pick(STYLE["village"])
        if hut:  # tin, blue plastic, bare brick, some paint: as the lanes of Dharavi look from above and from the street
            return kind, pick(STYLE["hutblue" if r < .2 else "huttin" if r < .5 else "hutbrick" if r < .7 else "hutpaint"])
        if thick[0] < 22:
            return kind, pick(STYLE["village" if r < .4 else "bungalow"])
        return kind, pick(STYLE["hut" if r < .55 else "bungalow"])
    if kind == FLATS:
        box_ = p.minimum_rotated_rectangle
        c = list(box_.exterior.coords) if box_.geom_type == "Polygon" else [(0, 0), (1, 0), (1, 1)]
        d = sorted((math.dist(c[0], c[1]), math.dist(c[1], c[2])))
        if re.search(r"chawl|\bbdd\b|\bwadi\b", name) or where in ("mills", "bazaar") and d[1] > 2.7 * d[0] and h < 17 and a > 180:
            return kind, pick(STYLE["chawl"])
        if where == "deco":  # smooth pale plaster with bands along every floor
            return kind, pick(wall_of_flats(o, .4, .7, DECO))
        if where == "fort":
            return kind, pick(stone(o * .42) if r < .62 else wall_of_flats(o, 0, .3))
        if where == "bazaar":  # old plaster, wooden windows, tiled roofs
            return kind, pick(stone(o * .42) if r < .16 else wall_of_flats(o, 0, .3) if r < .72 else wall_of_flats(o, .56, 1.01))
        if h < 9:
            return kind, pick(wall_of_flats(o, 0, .76))
        return kind, pick(wall_of_flats(o, 0, .56) if r < .4 else wall_of_flats(o, .4, .76) if r < .7 else wall_of_flats(o, .76, 1.01))  # societies of four to seven floors: paint of every age, mosaic, tiles
    if kind == TOWER:
        return kind, pick(STYLE["towerpale" if r < .55 else "tower" if r < .85 else "towerconcrete" if r < .93 else "towertile"])
    if kind == OFFICE:
        if where in ("fort", "bazaar") and h < 30:
            return kind, pick(STYLE["offstone" if r < .5 else "offplain"])
        if h > 17 or re.search(r"tech|\bit\b|park|corporate|business|infotech|bkc", name):
            return kind, pick(STYLE["glass"] if r < .8 else STYLE["offplain"])
        return kind, pick(STYLE["offplain" if r < .7 else "glass"])
    if kind == SHED:
        return kind, pick(STYLE["gala" if r < .78 else "godown"])
    if kind == PUBLIC:
        return kind, pick(stone(o * .75) if o > .5 and r < .45 and h < 26 else wall_of_flats(min(1, o * .75 / .42), .4, .76, GLAD))
    return kind, n % 256


def rooms(p, h, x, z):
    """A low outline in lanes of huts is often a whole row that the satellite saw as one. It is drawn as the rooms that such a row is made of, wall to wall, each with a roof of its own: [(outline, height, seed)]. How the row is divided is ours."""
    import numpy as np
    import shapely
    r = p.minimum_rotated_rectangle
    c = np.array(r.exterior.coords)
    u, v = c[1] - c[0], c[2] - c[1]
    L, W = np.hypot(*u), np.hypot(*v)
    if min(L, W) < 5 or p.area < .6 * r.area:
        return None
    rnd = random.Random(round(x * 20) * 7 + round(z * 20))
    nu, nv = max(1, round(L / 7.4)), max(1, round(W / 7.4))
    if nu * nv < 2 or nu * nv > 40:
        return None
    # the lines between the rooms are not quite even
    U = [0, *[(k + rnd.uniform(-.16, .16)) / nu for k in range(1, nu)], 1]
    V = [0, *[(k + rnd.uniform(-.16, .16)) / nv for k in range(1, nv)], 1]
    out = []
    for a in range(nu):
        for b in range(nv):
            q = shapely.Polygon([c[0] + u * s + v * t for s, t in ((U[a], V[b]), (U[a + 1], V[b]), (U[a + 1], V[b + 1]), (U[a], V[b + 1]))]).intersection(p)
            q = max((g for g in shapely.get_parts(q) if g.geom_type == "Polygon"), key=lambda g: g.area, default=None)
            if q is None or q.area < 5:
                continue
            k = rnd.random()
            out.append((q, max(2.6, h + rnd.choice((-1, -.5, 0, 0, .5)) - (2.6 if k < .25 and h > 5.4 else 0)), choose({}, q, SMALL, h, q.centroid.x, q.centroid.y, "", (150, 40), None)[1]))
    return out if len(out) > 1 else None
