"""All the other malls of the city that inside.py opens: their names and places from the map, and a plan made from each real outline.

The outline and the place are real. Corridors, halls, doors and shops are our own design, laid out by rule: a loop of corridors as deep in the building as a shop needs,
halls where corridors meet, doors where a road is near and nothing stands in the way. The number of floors comes from the height on the map. All names of shops are invented.
"""
import math
import random

from shapely import affinity
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

# key, name, a point in the building. A name on the map says only that a mall stands there, not how its shops lie or whether all of them are let.
CITY = [
    ("infinitimalad", "Infiniti Mall, Malad", -34760, -747), ("inorbitmalad", "Inorbit Mall, Malad", -33424, -1013), ("rcity", "R City Mall", -25376, -9496), ("rcitytwo", "R City Mall, second building", -25313, -9532),
    ("viviana", "Viviana Mall", -37376, -15237), ("seawoodsnexus", "Nexus Seawoods", -16674, -20178), ("skycity", "Oberoi Sky City Mall", -39027, -3915), ("magnet", "Neptune Magnet Mall", -29972, -11040),
    ("palladium", "Phoenix Palladium", -13624, 211), ("growels", "Growel's 101 Mall", -36776, -3534), ("jiodrive", "Jio World Drive", -20227, -2594), ("metrojunction", "Metro Junction Mall", -39689, -31215),
    ("kohinoor", "Kohinoor Mall", -23310, -6322), ("korum", "Korum Mall", -36750, -14616), ("outletmall", "Outlet Mall of India", -43454, -25886), ("oberoimall", "Oberoi Mall", -33522, -3607),
    ("expresszone", "Express Zone Mall", -33793, -3344), ("rmallmulund", "R Mall, Mulund", -34641, -13136), ("xperia", "Xperia Mall", -32621, -26162), ("capitalmall", "The Capital Mall", -59320, 435),
    ("palmbeach", "Palm Beach Galleria Mall", -23694, -19065), ("highstreet", "High Street Mall", -38322, -16253), ("eazezone", "Eaze Zone Mall", -33568, -1592), ("citycentre", "City Centre Mall", -23593, -19009),
    ("inorbitvashi", "Inorbit Mall, Vashi", -21567, -18356), ("raghuleela", "Raghuleela Mega Mall", -37894, -2402), ("infinitiandheri", "Infiniti Mall, Andheri", -29949, -462), ("galleria", "Galleria Shopping Mall", -27511, -8977),
    ("rmallthane", "R Mall, Thane", -39790, -15855), ("thakurmall", "Thakur Mall", -43403, -5090), ("centurion", "Haware's Centurion Mall", -17015, -20580), ("raghuleelavashi", "Raghuleela Mall, Vashi", -21378, -17939),
    ("littleworld", "Little World Mall", -17677, -25234), ("maxus", "Maxus Mall", -47046, -2352), ("lakecity", "Lake City Mall", -38313, -16080), ("glomax", "Glomax Mall", -17680, -25147), ("megamall", "Mega Mall", -31051, -868),
    ("atria", "Atria Mall", -13273, 1256), ("milanmall", "Milan Mall", -24278, -1397), ("centerone", "Center One Mall", -21721, -18118), ("citymall", "City Mall", -22449, -19543), ("orionmall", "Orion Mall", -13521, -30437),
    ("harmony", "Harmony Mall", -31716, -878), ("dattani", "Dattani Square Mall", -54067, 1469),
]
ORDINAL = {1: "first", 2: "second", 3: "third"}

# Shops that no other mall has: two words, and what is sold there.
FIRST_WORDS = ("Champa", "Mogra", "Parijat", "Gulmohar", "Kadamb", "Amaltas", "Koyal", "Bulbul", "Mor Pankh", "Titli", "Jugnu", "Gilhari", "Kachhua", "Bagula", "Barkha", "Savan", "Badal", "Lehar", "Samudra", "Naav", "Patang", "Lattu", "Kanche", "Genda", "Imli", "Jamun", "Karonda", "Sitaphal", "Ambiya",
               "Chand Raat", "Subah Savere", "Teen Batti", "Do Bhai", "Paanch Behne", "Nani Ka", "Dada Ji", "Aapla", "Apna Wala", "Zor Se", "Dheere Dheere", "Neela Gagan", "Peela Phool", "Lal Pari", "Hara Bhara", "Chhota Hathi", "Bada Bhai", "Khatta Meetha", "Rangeela", "Mastana", "Albela", "Sat Rangi", "Sunehri", "Ghungroo", "Bansuri", "Dholak")
SECOND_WORDS = {
    "cloth": (("Sarees", "saree", 13), ("Kurtas", "kurta", 9), ("Shirts", "shirt", 8), ("Tailors", "waistcoat", 12), ("Textiles", "cloth by the metre", 4), ("Kidswear", "children's clothes", 6)), "shoes": (("Footwear", "sandals", 6), ("Chappals", "chappals", 4)), "gems": (("Jewels", "earrings", 14), ("Watches", "watch", 12), ("Bangles", "bangles", 4)),
    "bags": (("Bags", "bag", 7), ("Luggage", "suitcase", 13)), "beauty": (("Attars", "perfume", 7), ("Herbals", "soap", 3)), "books": (("Books", "book", 5), ("Stationers", "notebook", 2)), "toys": (("Toys", "toy", 5), ("Gifts", "gift box", 5)), "phones": (("Mobiles", "phone cover", 4), ("Gadgets", "headphones", 11)),
    "electro": (("Electronics", "radio", 12), ("Appliances", "table fan", 11)), "living": (("Furniture", "wooden stool", 11), ("Interiors", "table lamp", 8)), "kitchenware": (("Bartan", "steel tiffin", 5),), "spices": (("Masale", "spices", 3), ("Dry Fruits", "almonds", 6)), "salon": (("Salon", "haircut", 6),), "sports": (("Sports", "cricket ball", 3),),
    "art": (("Art House", "print", 9),), "music": (("Music", "flute", 8),), "flowers": (("Florist", "marigolds", 2),), "pharmacy": (("Chemist", "medicine", 4),), "carpets": (("Furnishings", "curtain", 9),), "games": (("Games Room", "arcade game", 4),), "studio": (("Photo Studio", "portrait", 6),),
    "food": (("Bhojanalaya", "thali", 6), ("Kitchen", "biryani", 7), ("Snacks", "samosa", 2), ("Dosa House", "dosa", 4)), "cafe": (("Chai House", "masala chai", 2), ("Coffee Bar", "coffee", 4)), "sweets": (("Mithai", "mithai", 4),), "ice": (("Kulfi", "kulfi", 3),), "juice": (("Juice Bar", "juice", 3),), "bakery": (("Bakery", "cake", 5),),
}
FEEDS = ("cafe", "bakery", "ice", "juice", "food", "sweets")
FUN = ("games", "play", "music", "studio", "books", "toys", "salon", "sports", "art", "pets")
MOST = dict(shoes=6, music=3, spices=4, sports=4, flowers=3, games=4, pets=2, kitchenware=3, toys=6, electro=5, art=3, play=2, salon=7, studio=3, pharmacy=3)  # on one floor: a mall is no street of shoe shops
biggest = lambda g: max(getattr(g, "geoms", [g]), key=lambda q: (q.area, q.length))


def _pin(ways, p):
    """Makes a point on a way a corner of it."""
    k = min(range(len(ways)), key=lambda i: LineString(ways[i][0]).distance(Point(p)))
    pts, w = ways[k]
    if any(math.dist(p, c) < 2 for c in pts):
        return min(pts, key=lambda c: math.dist(p, c))
    i = min(range(len(pts) - 1), key=lambda i: LineString(pts[i:i + 2]).distance(Point(p)))
    c = LineString(pts[i:i + 2]).interpolate(LineString(pts[i:i + 2]).project(Point(p)))
    c = round(c.x, 2), round(c.y, 2)
    ways[k] = pts[:i + 1] + [c] + pts[i + 1:], w
    return c


def corridors(s):
    """The ways and the halls of a mall with this outline, in metres east and north of its middle. The first two ways are the loop, the others lead across."""
    A = s.area
    W = 8 if A > 15000 else 7 if A > 7000 else 6
    R = 12 if A > 22000 else 11 if A > 12000 else 10 if A > 6500 else 9.2
    ring, thin = None, None
    for D in (15, 13, 11.5, 10, 9):
        if D > 13 and A < 12000:
            continue
        r = s.buffer(-(D + W / 2 + .8 + 6), join_style=2, mitre_limit=2).buffer(6, join_style=2, mitre_limit=2)  # without bays that lead nowhere
        if r.is_empty:
            continue
        r = biggest(r)
        r = biggest(r.simplify(5).buffer(0))
        inner = r.buffer(-W / 2)
        if r.area < 420 or inner.is_empty or inner.geom_type != "Polygon" or not s.buffer(-(D * .6 + W / 2)).contains(r):
            continue
        if not inner.buffer(-6.5).is_empty and r.buffer(-W / 2 - 6.5).area > .1 * r.area:
            ring = r
            break
        if thin is None and not inner.buffer(-3.6).is_empty:
            thin = r
    ring = ring or thin
    ways = []
    if ring is not None:
        c = []
        for q in list(ring.exterior.coords)[:-1]:
            q = round(q[0], 1), round(q[1], 1)
            if not c or math.dist(q, c[-1]) > 8:
                c.append(q)
        if math.dist(c[0], c[-1]) <= 8:
            c.pop()
        n = len(c)
        i0 = max(range(n), key=lambda i: math.dist(c[i], c[(i + 1) % n]))
        c = c[i0:] + c[:i0]
        h = max(2, n // 2) if n > 3 else 2
        ways = [(c[:h + 1], W), (c[h:] + c[:1], W)]
        loop = Polygon(c)
        q = list(ring.minimum_rotated_rectangle.exterior.coords)
        a, b, a2, b2 = (q[0], q[1], q[3], q[2]) if math.dist(q[0], q[1]) > math.dist(q[1], q[2]) else (q[1], q[2], q[0], q[3])
        long, wide = math.dist(a, b), math.dist(a, a2)
        for j in range(1, 1 + (max(1, min(4, round(long / 70) - (long < 130))) if wide > 30 and long > 62 else 0)):
            f = j / (1 + max(1, min(4, round(long / 70) - (long < 130))))
            cut = affinity.scale(LineString([(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), (a2[0] + (b2[0] - a2[0]) * f, a2[1] + (b2[1] - a2[1]) * f)]), 1.4, 1.4).intersection(loop)
            g = biggest(cut)
            if g.length > 24:
                e = [_pin(ways, p) for p in g.coords]
                if e[0] != e[-1]:
                    ways.append(([e[0], e[-1]], W - 1))
    else:  # a narrow building has one corridor, along the middle of what lies across it
        q = list(s.minimum_rotated_rectangle.exterior.coords)
        m = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        axis = LineString([m(q[1], q[2]), m(q[3], q[0])]) if math.dist(q[0], q[1]) > math.dist(q[1], q[2]) else LineString([m(q[0], q[1]), m(q[2], q[3])])
        ux, uy = (axis.coords[1][0] - axis.coords[0][0]) / axis.length, (axis.coords[1][1] - axis.coords[0][1]) / axis.length
        room, pts = s.buffer(-(W / 2 + 1.5)), []
        k = max(2, int(axis.length / 18))
        for j in range(k + 1):
            p = axis.interpolate((.5 + j) / (k + 1) * axis.length)
            x = LineString([(p.x - uy * 90, p.y + ux * 90), (p.x + uy * 90, p.y - ux * 90)]).intersection(s)
            if x.is_empty:
                continue
            mid = biggest(x).interpolate(.5, normalized=True)
            if room.contains(mid):
                pts.append((mid.x, mid.y))
        line = LineString(pts).simplify(2.5)
        ways = [([(round(x, 1), round(y, 1)) for x, y in line.coords], W)]
    lines = [LineString(p) for p, _ in ways]
    crossing = lambda p: sum(l.distance(Point(p)) < .5 for l in lines)
    turns = sorted({p for w, _ in ways for p in w}, key=lambda p: -crossing(p))
    mids = [tuple(round(v, 1) for v in l.interpolate(.5, normalized=True).coords[0]) for l in lines]
    most = 6 if A > 25000 else 5 if A > 18000 else 4 if A > 11000 else 3 if A > 5500 else 2
    halls = []
    for r in (R, R * .9, 8.4):
        for p in turns + mids:
            if len(halls) < most and s.buffer(-(r + .8)).contains(Point(p)) and all(math.dist(p, h[:2]) > max(40, r * 4.4) for h in halls):
                halls.append((*_pin(ways, p), round(r, 1)))
        if len(halls) >= 2:
            break
    return ways, halls, W


def doors(shape, ways, halls, W, roads, others):
    """One or two doors: a point outside, the edge, a corner of a corridor, and how wide. roads and others (the houses around) are in the same metres."""
    s, w, found = shape, W if W < 8 else 9, []
    lines, ring = unary_union([LineString(p) for p, _ in ways]), list(shape.exterior.coords)
    for a, b in zip(ring, ring[1:]):
        L = math.dist(a, b)
        if L < 12.5:
            continue
        u = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        n = (-u[1], u[0])
        if s.contains(Point((a[0] + b[0]) / 2 + n[0] * .5, (a[1] + b[1]) / 2 + n[1] * .5)):
            n = (u[1], -u[0])
        k = 6.2
        while k < L - 6.2:
            e = a[0] + u[0] * k, a[1] + u[1] * k
            k += 2.5
            ray = LineString([e, (e[0] - n[0] * 45, e[1] - n[1] * 45)]).intersection(lines)
            if ray.is_empty:
                continue
            c = min((q.coords[0] for q in getattr(ray, "geoms", [ray])), key=lambda q: math.dist(q, e))
            if any(h[2] - 2 < math.dist(c, h[:2]) < h[2] + 5 or math.dist(c, h[:2]) <= h[2] - 2 for h in halls) or not s.contains(LineString([(e[0] - n[0] * .3, e[1] - n[1] * .3), c]).buffer(w / 2 - .5, cap_style=2)):
                continue
            free = LineString([(e[0] + n[0] * .4, e[1] + n[1] * .4), (e[0] + n[0] * 7, e[1] + n[1] * 7)]).buffer(4, cap_style=2)
            if others.intersects(free) or s.buffer(-.3).intersects(free):
                continue
            road = roads.distance(Point(e)) if not roads.is_empty else 99
            q = roads.interpolate(roads.project(Point(e))) if road < 90 else None
            sight = q is not None and not others.intersects(LineString([(e[0] + n[0], e[1] + n[1]), q]))
            found.append((road + (0 if sight else 60) + math.dist(c, e) * .3, (round(e[0] + n[0] * 6.4, 2), round(e[1] + n[1] * 6.4, 2)), (round(e[0], 2), round(e[1], 2)), (round(c[0], 2), round(c[1], 2)), w))
    found.sort()
    out = found[:1]
    out += [f for f in found if out and math.dist(f[2], out[0][2]) > max(45, s.length * .2) and f[0] < found[0][0] + 80][:1]
    return [((*f[1],), f[2], _pin(ways, f[3]), f[4]) for f in out]


def design(key, name, house, at, height, roads, others, pool):
    """Everything that inside.mall() has to know. house and others are in the axes of the city, at is the middle of the plan."""
    X, Z = at
    turn = lambda g: affinity.affine_transform(g, [0, -1, -1, 0, Z, X])
    s = turn(house)
    r = random.Random(key)
    ways, halls, W = corridors(s)
    gates = doors(s, ways, halls, W, turn(roads), turn(others))
    floors = min(4, max(2, round(height / 4.8)))
    A = s.area
    # What is let on which floor: clothes below, the house and the children in the middle, food and films on top. Each mall takes its own hand of names.
    pool = [q for q in pool if q[1] not in ("dept", "court", "lobby", "screen", "bowl", "grocery")]
    r.shuffle(pool)
    firsts, made = list(FIRST_WORDS), []
    for kind, goods in SECOND_WORDS.items():
        r.shuffle(firsts)
        made += [(f"{firsts[i % len(firsts)]} {g[0]}", kind, g[1], g[2], "hotel keeper", "looking after {}") for i, g in enumerate(goods * (16 if kind == "cloth" else 8 if kind in ("food", "gems", "bags", "beauty", "books", "living") else 3))]
    r.shuffle(made)
    pool = [x for q in zip(pool, made + pool) for x in q]
    seen, all_ = set(), []
    for q in pool:
        if q[0] not in seen:
            seen.add(q[0])
            all_.append(q)
    short = name.split(",")[0].replace(" Mall", "").replace("Growel's 101", "Growel's")
    shop = lambda n, kind, item, price: (n, kind, item, price, "hotel keeper", "looking after {}")
    hyper, court, films, screens = shop(r.choice(("Rozana Hypermarket", "Bada Bazaar Basket", "Ghar Ka Rashan", "Sabzi and Sons Hypermarket")), "grocery", "fruit", 2), shop(r.choice(("Pet Puja Food Court", "Sab Ka Khana Food Court", "Swaad Sabha Food Court", "Bhookh Laagi Food Court")), "court", "thali", 6), None, []
    big = [{} for _ in range(floors)]
    listed = [[] for _ in range(floors)]
    if A > 6000:
        listed[0].append(hyper)
        big[0][hyper[0]] = (30, 17) if A > 12000 else (22, 14)
    top = floors - 1
    listed[top].append(court)
    big[top][court[0]] = (44, 20) if A > 20000 else (32, 17) if A > 9000 else (24, 14)
    if A > 9000:
        n = 6 if A > 24000 else 5 if A > 14000 else 4
        films = shop(r.choice(("Teesri Ghanti Cinemas", "Interval Cinemas", "Parda and Popcorn", "Housefull Talkies")), "lobby", "film ticket", 5)
        listed[top].append(films)
        big[top][films[0]] = (32, 14)
        for i in range(n):
            listed[top].append(shop(f"{films[0].replace(' Cinemas', '')} Screen {i + 1}", "screen", "samosa", 2))
            big[top][listed[top][-1][0]] = (17, 23)
    if floors > 2 and A > 6500:
        q = shop(r.choice(("Rang Mahal Department Store", "Poora Parivar Store", "Naya Zamana Department Store")), "dept", "bedsheet", 9)
        listed[1].append(q)
        big[1][q[0]] = (34, 19) if A > 12000 else (24, 15)
    if A > 14000:
        q = shop(r.choice(("Girti Pins Bowling", "Strike Wala Bowling")), "bowl", "bowling game", 6)
        listed[top].append(q)
        big[top][q[0]] = (28, 18)
    likes = [("cloth", "shoes", "gems", "bags", "beauty"), ("living", "carpets", "kitchenware", "electro", "phones", "toys", "books", "cloth"), (*FEEDS, *FUN)]
    for k in range(floors):
        mine = likes[2] if k == top else likes[min(k, 1)]
        want = min(150, int(A / 95) + 14)
        most = {True: want * (.62 if k != top else .7), False: want * .4}
        got, sorts = {True: 0, False: 0}, {}
        for q in list(all_):
            like = q[1] in mine
            if got[like] < most[like] and sorts.get(q[1], 0) < (MOST.get(q[1], 99) if like or q[1] in ("cloth", *FEEDS) else min(2, MOST.get(q[1], 2))):
                got[like] += 1
                sorts[q[1]] = sorts.get(q[1], 0) + 1
                listed[k].append(q)
                all_.remove(q)
    widths = [[r.choice((9, 9.5, 10, 11, 11.5, 12, 12.5, 13, 14)) + (k == top) for _ in range(7)] for k in range(floors)]
    look = CITY.index(next(c for c in CITY if c[0] == key)) % 5 + 1
    return dict(name=name, at=at, area="", floors=floors, ways=ways, halls=halls, doors=gates, big=big[0], shops=listed[0], widths=widths[0], house=house, look=look, tone=r.randrange(18),
                levels=[dict(k=k, name=f"{name.replace(', second building', '')}, {ORDINAL[k]} floor" if "second building" not in name else f"{name}, {ORDINAL[k]} floor", shops=listed[k], widths=widths[k], big=big[k]) for k in range(1, floors)]), s
