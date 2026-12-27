"""The places that one can go into: a few homes and the ground floor of a mall. More of them open by adding a line to HOUSES or MALLS.

  python tools/city/inside.py [folder of tiles]    -> server/unscriptia/world/insides.json and web/public/inside/<version>/<place>.json

Run it after build.py and extra.py. The outline, the place in the city and the number of floors of a building are real, from the map.
What stands inside is our own design: nobody publishes a floor plan with a free licence. All names of shops are invented.
The server gets the ways, the spots where people stand, sit and sleep, and what is sold. The browser gets the walls and the furniture, and only when somebody looks inside.

A plan is drawn in metres: for a home `a` along the front wall from the door and `b` into the house; for a mall `e` to the east and `n` to the north of the middle of the building.
"""
import gzip
import hashlib
import json
import math
import shutil
import sys
import tempfile
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import keep

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
WORLD, OUT = ROOT / "server" / "unscriptia" / "world", ROOT / "web" / "public" / "inside"
PI = math.pi

# Homes: number of the home in suburbs.json, plan, name, what stands there besides, the colours of the walls. Each one has somebody who has lived there from the first day,
# so there is life in it; and each one is another kind of home of this city.
HOUSES = {
    "home_mahim": (286, "two", "Fisherman's house in Mahim Koliwada", ("net", "candle", "trunk"), 0),
    "home_bandra": (298, "long", "Painter's cottage in Bandra", ("easel", "candle", "canvas"), 1),
    "home_goregaon": (36, "flat", "1BHK flat in Goregaon", ("desk", "books", "bean"), 2),
    "home_dadar": (442, "flat", "Old family flat in Dadar", ("swing", "lamp", "flowers"), 3),
    "home_kurla": (478, "two", "Mechanic's house in Kurla", ("bench", "crescent", "tyres"), 4),
    "home_churchgate": (169, "one", "One-room house near Churchgate", ("flowers", "lamp", "trunk"), 5),
}
PLANS = dict(one=(3.8, 5.6), two=(4.4, 6.2), long=(4.2, 9.6), flat=(7.6, 8.2))  # the widest and deepest that a plan may get

# Shops of a mall that are open: name, sort, what is sold (item, price), whose work it is and the words for it.
SHOPS = [
    ("Kaapi Courtyard", "cafe", "coffee", 4, "cook", "pulling filter coffee at {}"), ("Butter Lane Bakery", "bakery", "cake", 5, "cook", "icing cakes at {}"),
    ("Kulfi Junction", "ice", "kulfi", 3, "cook", "serving kulfi at {}"), ("Ras Bar", "juice", "juice", 3, "fruit seller", "pressing oranges at {}"),
    ("Tawa Tales", "food", "dosa", 5, "cook", "turning dosas at {}"), ("Handi House", "food", "biryani", 7, "cook", "stirring the biryani at {}"),
    ("Wood & Basil", "food", "pizza", 6, "cook", "baking pizza at {}"), ("Bun and Bite", "food", "sandwich", 4, "street cook", "toasting sandwiches at {}"),
    ("Mithai Mandal", "sweets", "mithai", 4, "cook", "weighing sweets at {}"), ("Saree Sagar", "cloth", "saree", 14, "tailor", "unfolding sarees at {}"),
    ("Kurta Katha", "cloth", "kurta", 10, "tailor", "measuring a kurta at {}"), ("Neelgai Menswear", "cloth", "shirt", 9, "tailor", "folding shirts at {}"),
    ("Denim Dweep", "cloth", "jeans", 11, "tailor", "shortening jeans at {}"), ("Little Lattoo", "cloth", "children's clothes", 7, "tailor", "sewing buttons at {}"),
    ("Chappal Chowk", "shoes", "chappals", 6, "hotel keeper", "finding the right size at {}"), ("Maidan Sports", "sports", "cricket bat", 12, "gardener", "oiling cricket bats at {}"),
    ("Jhola Jhola", "bags", "bag", 8, "tailor", "mending a strap at {}"), ("Ghadi Ghar", "gems", "watch", 13, "carpenter", "setting watches at {}"),
    ("Zari and Moti", "gems", "bangles", 5, "hotel keeper", "polishing bangles at {}"), ("Chashma Point", "gems", "sunglasses", 7, "clerk", "testing eyes at {}"),
    ("Attar Alley", "beauty", "perfume", 8, "hotel keeper", "mixing attar at {}"), ("Kitab Corner", "books", "book", 6, "bookseller", "sorting new books at {}"),
    ("Khilona Khana", "toys", "toy", 5, "bookseller", "winding up toys at {}"), ("Gizmo Galli", "phones", "headphones", 12, "programmer", "repairing phones at {}"),
    ("Sur Taal Music", "music", "flute", 9, "singer", "tuning instruments at {}"), ("Phool Patti", "flowers", "marigolds", 2, "gardener", "tying bouquets at {}"),
    ("Arcade Adda", "games", "arcade game", 4, "projectionist", "looking after the games at {}"), ("Rozana Hypermarket", "grocery", "fruit", 2, "clerk", "at the till of {}"),
    # The second half of the ground floor.
    ("Chai Verandah", "cafe", "masala chai", 2, "chaiwala", "pouring masala chai at {}"), ("Coorg Cup", "cafe", "cold coffee", 4, "cook", "shaking cold coffee at {}"),
    ("Momo Mandi", "food", "momos", 4, "street cook", "steaming momos at {}"), ("Thali Theatre", "food", "thali", 8, "cook", "filling thalis at {}"),
    ("Tandoor Tola", "food", "naan", 5, "cook", "baking naan at {}"), ("Noodle Nukkad", "food", "noodles", 5, "street cook", "tossing noodles at {}"),
    ("Chaat Chaupal", "food", "sev puri", 3, "bhel seller", "mixing sev puri at {}"), ("Konkan Kitchen", "food", "fish curry", 8, "cook", "frying fish at {}"),
    ("Paratha Parlour", "food", "paratha", 4, "cook", "rolling parathas at {}"), ("Lassi Lane", "juice", "lassi", 3, "fruit seller", "churning lassi at {}"),
    ("Falooda Fort", "ice", "falooda", 4, "cook", "filling glasses of falooda at {}"), ("Nankhatai House", "bakery", "nankhatai", 3, "cook", "baking nankhatai at {}"),
    ("Khadi Kiran", "cloth", "khadi shirt", 9, "tailor", "ironing khadi at {}"), ("Lehenga Lounge", "cloth", "lehenga", 16, "tailor", "sewing sequins at {}"),
    ("Dupatta Dreams", "cloth", "dupatta", 6, "tailor", "dyeing dupattas at {}"), ("Monsoon Wear", "cloth", "raincoat", 8, "tailor", "sealing seams at {}"),
    ("Sherwani Studio", "cloth", "sherwani", 18, "tailor", "fitting a sherwani at {}"), ("Woolly Himal", "cloth", "shawl", 11, "tailor", "folding shawls at {}"),
    ("Nightingale Sleepwear", "cloth", "pyjamas", 7, "tailor", "hemming pyjamas at {}"), ("Teen Taal Tees", "cloth", "T-shirt", 5, "tailor", "printing T-shirts at {}"),
    ("Mojari Mahal", "shoes", "mojaris", 9, "hotel keeper", "stitching mojaris at {}"), ("Sprint Shoes", "shoes", "running shoes", 13, "hotel keeper", "lacing running shoes at {}"),
    ("Baby Steps", "shoes", "baby shoes", 5, "hotel keeper", "measuring small feet at {}"), ("Safar Luggage", "bags", "suitcase", 14, "tailor", "testing zips at {}"),
    ("Patta Leatherworks", "bags", "belt", 6, "tailor", "punching belts at {}"), ("Silver Champa", "gems", "silver ring", 9, "carpenter", "polishing silver at {}"),
    ("Navratna Jewels", "gems", "earrings", 16, "carpenter", "setting stones at {}"), ("Bindi Bazaar", "gems", "bindis", 2, "hotel keeper", "laying out bindis at {}"),
    ("Sandal and Rose", "beauty", "soap", 3, "hotel keeper", "wrapping soap at {}"), ("Mehndi Mohalla", "salon", "mehndi", 5, "hotel keeper", "drawing mehndi at {}"),
    ("Kesh Kala Salon", "salon", "haircut", 6, "hotel keeper", "cutting hair at {}"), ("Ustra Barbers", "salon", "shave", 4, "hotel keeper", "sharpening a razor at {}"),
    ("Champi Corner", "salon", "head massage", 5, "hotel keeper", "warming coconut oil at {}"), ("Sehat Pharmacy", "pharmacy", "medicine", 4, "nurse", "reading a prescription at {}"),
    ("Tulsi Ayurveda", "pharmacy", "herbal tea", 4, "nurse", "grinding herbs at {}"), ("Drishti Opticals", "pharmacy", "reading glasses", 8, "clerk", "grinding lenses at {}"),
    ("Gadda Ghar", "living", "cushion", 5, "carpenter", "stuffing mattresses at {}"), ("Sheesham Stories", "living", "wooden stool", 12, "carpenter", "waxing a table at {}"),
    ("Aangan Living", "living", "table lamp", 9, "carpenter", "arranging sofas at {}"), ("Kaleen Gallery", "carpets", "rug", 15, "tailor", "unrolling rugs at {}"),
    ("Parda Palace", "carpets", "curtain", 9, "tailor", "measuring curtains at {}"), ("Bartan Bhandar", "kitchenware", "steel tiffin", 6, "clerk", "stacking tiffins at {}"),
    ("Masala Dabba", "spices", "spices", 3, "fruit seller", "weighing spices at {}"), ("Dry Fruit Darbar", "spices", "almonds", 6, "fruit seller", "roasting almonds at {}"),
    ("Achaar Aangan", "spices", "pickle", 3, "fruit seller", "filling jars of pickle at {}"), ("Chai Patti Company", "spices", "tea leaves", 4, "fruit seller", "blending tea at {}"),
    ("Bijli Electronics", "electro", "radio", 14, "programmer", "tuning a radio at {}"), ("Thandak Appliances", "electro", "table fan", 12, "programmer", "testing fans at {}"),
    ("Camera Kona", "phones", "camera film", 7, "film extra", "cleaning lenses at {}"), ("Pixel Pakoda Games", "games", "video game", 9, "projectionist", "setting up a game at {}"),
    ("Udaan Kites", "toys", "kite", 2, "bookseller", "gluing kites at {}"), ("Dhamaal Play Zone", "play", "play zone ticket", 4, "student", "helping children down the slide at {}"),
    ("Syahi Stationers", "books", "fountain pen", 5, "bookseller", "filling ink pots at {}"), ("Rangrez Art Supplies", "art", "paint box", 6, "street painter", "mixing colours at {}"),
    ("Chitra Gallery", "art", "print", 10, "street painter", "hanging pictures at {}"), ("Machli Ghar", "pets", "goldfish", 4, "fisher", "feeding the fish at {}"),
    ("Pedal Pushers", "cycles", "bicycle bell", 5, "carpenter", "truing a wheel at {}"), ("Safarnama Travels", "desk", "train guide", 3, "clerk", "planning a journey at {}"),
    ("Paisa Vasool Bank", "desk", "coin box", 2, "clerk", "counting notes at {}"), ("Dak Corner", "desk", "stamps", 1, "clerk", "sorting parcels at {}"),
    ("Photo Khazana", "studio", "portrait", 6, "film extra", "setting the lights at {}"), ("Gul Mohar Gifts", "toys", "gift box", 5, "bookseller", "tying ribbons at {}"),
    ("Mausam Garden Shop", "flowers", "tulsi plant", 3, "gardener", "watering seedlings at {}"), ("Dhol Tasha House", "music", "drum", 15, "singer", "tightening a drum at {}"),
    ("Yoga Chatai", "sports", "yoga mat", 6, "gardener", "rolling up mats at {}"), ("Carrom Club", "sports", "carrom board", 9, "gardener", "powdering a carrom board at {}"),
    ("Topi Tamasha", "bags", "hat", 4, "tailor", "steaming hats at {}"), ("Chhata Company", "bags", "umbrella", 5, "tailor", "mending umbrellas at {}"),
]
SMALL = ("gems", "beauty", "phones", "spices", "pharmacy", "shoes", "books", "art")  # what fits into a shop of six metres
FEEDS = ("cafe", "bakery", "ice", "juice", "food", "sweets")
# A mall: name, a point in it, the station it belongs to, the corridors (corners in metres east and north, width), the round halls (middle, radius), the doors (outside, inside corner), shops that need more room.
MALLS = {
    "phoenix": dict(
        name="Phoenix Marketcity", at=(-23857, -6599), area="vidyavihar", floors=4,
        ways=[([(-58, -38), (-26, -24), (38, 2), (88, 6), (138, 16)], 9), ([(-62, 46), (-6, 46), (38, 46), (88, 45), (138, 44)], 9), ([(-58, -38), (-62, 6), (-62, 46)], 9), ([(38, 2), (38, 46)], 9),
              ([(138, 16), (138, 30), (138, 44)], 9), ([(-58, -38), (-78, -64), (-130, -98), (-196, -121)], 8)],
        halls=[(-58, -38, 13), (38, 2, 12), (138, 30, 14), (-62, 46, 11), (38, 46, 11.5), (-130, -98, 9.5)],
        doors=[((-7, -56), (-10.2, -50.4), (-26, -24), 11), ((-219, -127.6), (-213.6, -126), (-196, -121), 6.5)],
        big={"Rozana Hypermarket": (88, 56, 36, 20)}),
}


def way(x, z):
    return math.atan2(x, z)


class Plan:
    """What the browser draws. All numbers are metres from the middle of the plan, in the axes of the city."""

    def __init__(self, x, z):
        self.x, self.z = x, z
        self.items, self.walls, self.floors, self.shops, self.marks = [], [], [], [], []

    def at(self, x, z):
        return round(x - self.x, 2), round(z - self.z, 2)


class Frame:
    """A piece of a plan with its own directions: `a` to the right hand of whoever comes out of the door, `b` inwards."""

    def __init__(self, plan, x, z, face):
        self.p, self.x, self.z, self.f = plan, x, z, face
        self.side, self.inn = (math.cos(face), -math.sin(face)), (-math.sin(face), -math.cos(face))

    def out(self, a, b):
        return self.x + self.side[0] * a + self.inn[0] * b, self.z + self.side[1] * a + self.inn[1] * b

    def put(self, kind, a, b, turn=0.0, w=0.0, d=0.0, tone=0):
        """turn: 0 looks at the door, PI/2 along a, PI inwards."""
        self.p.items.append([kind, *self.p.at(*self.out(a, b)), round((self.f + turn) % math.tau, 3), round(w, 2), round(d, 2), tone])

    def wall(self, a0, b0, a1, b1, h, sort=0, y=0.0):
        self.p.walls.append([*self.p.at(*self.out(a0, b0)), *self.p.at(*self.out(a1, b1)), y, h, sort])

    def floor(self, sort, *corners):
        self.p.floors.append([sort, *(v for c in corners for v in self.p.at(*self.out(*c)))])

    def spot(self, a, b, turn=0.0, pose="stand"):
        x, z = self.out(a, b)
        f = (self.f + turn + PI) % math.tau - PI
        return dict(x=round(x, 2), z=round(z, 2), face=round(f, 3), pose=pose)


# --- homes ---
def fit(house, home, most):
    """The front wall of a house, and the largest room behind it that the outline allows: the frame, metres left and right of the door, and the depth."""
    r = list(house.exterior.coords)[:-1]
    if Polygon(r).exterior.is_ccw:
        r = r[::-1]
    best = None
    for p, q in zip(r, r[1:] + r[:1]):
        d = math.dist(p, q)
        if d < 3 or min(math.dist(p, (home["x"], home["z"])), math.dist(q, (home["x"], home["z"])), LineString([p, q]).distance(Point(home["x"], home["z"]))) > .6:
            continue
        ux, uz = (q[0] - p[0]) / d, (q[1] - p[1]) / d
        f = way(-uz, ux) if not house.contains(Point((p[0] + q[0]) / 2 - uz * .3, (p[1] + q[1]) / 2 + ux * .3)) else way(uz, -ux)
        off = abs(math.atan2(math.sin(f - home["face"]), math.cos(f - home["face"])))
        if off < 1.1 and (best is None or off < best[0]):
            best = off, p, q, d, f
    _, p, q, d, f = best
    k = 1 if math.dist(p, (home["x"], home["z"])) < math.dist(q, (home["x"], home["z"])) else -1
    start, end = (p, q) if k > 0 else (q, p)
    near = max(1.5, min(d - 1.5, LineString([start, end]).project(Point(home["x"], home["z"]))))  # not in the corner of the house
    x, z = (start[i] + (end[i] - start[i]) / d * near for i in (0, 1))
    F, room = Frame(None, x, z, f), None
    big = house.buffer(.12, join_style=2)
    steps = lambda lo, hi: [lo + i * .2 for i in range(int((hi - lo) / .2 + 1.001))]
    for depth in steps(4.0, most[1]):
        for left in steps(1.0, most[0] - 1):
            for right in steps(1.0, most[0] - left):
                if left + right < 3 or room and (left + right) * depth <= room[0]:
                    continue
                if big.contains(Polygon([F.out(-left, .1), F.out(right, .1), F.out(right, depth), F.out(-left, depth)])):
                    room = (left + right) * depth, round(left, 2), round(right, 2), round(depth, 2)
    return x, z, f, *room[1:]


def home(key, houses, layout_homes):
    number, sort, name, extra, tone = HOUSES[key]
    h = layout_homes[number]
    house = min((b for b in houses if b.distance(Point(h["x"], h["z"])) < 1), key=lambda b: b.distance(Point(h["x"] - math.sin(h["face"]) * .6, h["z"] - math.cos(h["face"]) * .6)))
    x, z, f, left, right, deep = fit(house, h, PLANS[sort])
    p = Plan(x, z)
    F = Frame(p, x, z, f)
    if right < left:  # the wider side of the door is always at +a
        F.side, left, right = (-F.side[0], -F.side[1]), right, left
        turn = lambda t: -t
    else:
        turn = lambda t: t
    put = lambda kind, a, b, t=0.0, w=0.0, d=0.0, tn=0: F.put(kind, a, b, turn(t), w, d, tn)
    spot = lambda a, b, t=0.0, pose="stand": F.spot(a, b, turn(t), pose)
    H, L, R, D = 2.9, -left, right, deep
    F.floor(1 if sort == "flat" else 0, (L, 0), (R, 0), (R, D), (L, D))
    # The front wall with the door and a window, then the other three.
    F.wall(L, 0, -.55, 0, H)
    F.wall(-.55, 0, .55, 0, H, y=2.15)
    w0, w1 = max(.95, (R + .55) / 2 - .6), min(R - .3, (R + .55) / 2 + .6)
    F.wall(.55, 0, w0, 0, H)
    F.wall(w0, 0, w1, 0, .95)
    F.wall(w0, 0, w1, 0, H, y=2.15)
    F.wall(w1, 0, R, 0, H)
    put("window", (w0 + w1) / 2, 0, 0, w1 - w0, 1.2)
    F.wall(R, 0, R, D, H)
    F.wall(R, D, L, D, H)
    F.wall(L, D, L, 0, H)
    put("doorway", 0, 0, 0, 1.1, 2.15, tone)
    beds, sit, stand, ways, stove = [], [], [], [[(0, -.9), (0, .8)]], None
    more = list(extra)

    def kitchen(a0, a1, b, side=PI):
        """Along a back wall: a stone top with a stove, a sink and pots; and the wash corner beside it."""
        put("kitchen", (a0 + a1) / 2, b - .3, 0, a1 - a0, .6, tone)
        return spot((a0 + a1) / 2, b - 1.0, side)

    def bed(a, b, t, w=1.3, long=1.95):
        put("bed", a, b, t, w, long, tone)
        beds.append(spot(a, b, t, "lie"))
    if sort == "one":
        bed(R - .75, D - 2.55 if D > 5 else D - 2.2, 0)
        stove = kitchen(L + .1, R - 1.5, D)
        put("mori", R - .62, D - .55, 0, 1.1, 1.0)
        put("mat", L + 1.1, 1.9, 0, 1.6, 1.2, tone)
        put("cupboard", L + .32, 3.0 if D > 5 else 2.6, PI / 2, 1.1, .5, tone)
        put("chair", R - .5, 1.1, -PI / 2)
        put("tv", L + .25, 1.3, PI / 2, .9, .4)
        sit += [spot(R - .5, 1.1, -PI / 2, "sit")]
        stand += [spot(.3, 2.2, 0), spot(-.2, 3.2, PI / 2)]
        ways += [[(0, .8), (0, 2.6), (0, D - 1.3)]]
    elif sort in ("two", "long"):
        m = D * (.52 if sort == "two" else .44)
        F.wall(L, m, -.5, m, H, 1)
        F.wall(-.5, m, .5, m, H, 1, 2.1)
        F.wall(.5, m, R, m, H, 1)
        put("curtain", 0, m, 0, 1.0, 2.1, tone)
        put("sofa", R - .5, m / 2 + .2, -PI / 2, 1.5, .75, tone)
        put("table", R - 1.45, m / 2 + .2, 0, .5, .8, 1)
        put("tv", L + .25, m / 2, PI / 2, 1.0, .4)
        put("mat", 0, m / 2, 0, 1.4, 1.0, tone + 1)
        sit += [spot(R - .5, m / 2 - .15, -PI / 2, "sit"), spot(R - .5, m / 2 + .55, -PI / 2, "sit")]
        stand += [spot(.2, m / 2, 0)]
        stove = kitchen(L + .1, R - 1.3 if sort == "two" else R - .1, D)
        if sort == "two":
            put("mori", R - .6, D - .55, 0, 1.1, 1.0)
            bed(R - .72, m + 1.12, 0, 1.2, 1.9)
            put("cupboard", L + .32, m + 1.0, PI / 2, 1.1, .5, tone)
        else:
            bed(R - .8, m + 1.2, 0, 1.4)
            put("cupboard", L + .32, m + 1.2, PI / 2, 1.2, .5, tone)
            put("table", L + .75, D - 2.0, 0, .8, .8, 0)
            put("chair", L + .75, D - 2.75, PI)
            sit += [spot(L + .75, D - 2.75, PI, "sit")]
        ways += [[(0, .8), (0, m / 2), (0, m + .7), (0, D - 1.3)]]
    else:  # a flat: the living room in front, the kitchen and the bedroom behind it, the bath between them
        m, k = D * .5, L + (R - L) * .44
        put("sofa", R - .55, m / 2 + .1, -PI / 2, 2.0, .85, tone)
        put("table", R - 1.7, m / 2 + .1, 0, .6, 1.0, 1)
        put("tv", L + .3, m / 2 + .1, PI / 2, 1.6, .4, 1)
        put("mat", R - 1.8, m / 2 + .1, 0, 2.2, 1.8, tone)
        put("plant", R - .4, m - .45, 0, 0, 0, 1)
        sit += [spot(R - .55, m / 2 - .45, -PI / 2, "sit"), spot(R - .55, m / 2 + .6, -PI / 2, "sit")]
        stand += [spot(0, m / 2, 0), spot(L + 1.2, m / 2 + .8, -PI / 2)]
        F.wall(L, m, -1.05, m, H, 1)  # the way to the kitchen is open, the bedroom has a door
        F.wall(-1.05, m, -.05, m, H, 1, 2.1)
        F.wall(-.05, m, k + .25, m, H, 1)
        F.wall(k + .25, m, k + 1.1, m, H, 1, 2.1)
        F.wall(k + 1.1, m, R, m, H, 1)
        F.wall(k, m, k, D - 1.75, H, 1)
        F.wall(k, D - 1.75, k, D, H, 1)
        put("curtain", k + .68, m, 0, .85, 2.1, tone)
        stove = kitchen(L + .1, k - .1, D)
        put("fridge", L + .4, D - 1.2, PI / 2, .7, .65)
        put("table", k - .65, m + 1.35, 0, .7, 1.0, 0)
        put("chair", k - .65, m + .62, 0)
        sit += [spot(k - .65, m + .62, 0, "sit")]
        table = [(-.55, m + .6), (k - .65, m + .6)]
        bed(R - .98, D - 1.05, 0, 1.6, 2.0)
        put("cupboard", k + .34, D - 1.1, PI / 2, 1.5, .55, tone)
        put("mirror", R - .06, m + .9, -PI / 2, .6, 1.2)
        mid = max(-.55, L + 1.15)  # past the cupboard with the television
        ways += [[(0, .8), (mid, m / 2), (-.55, m - .4), (-.55, m + .6), (-.55, D - 1.4)], [(mid, m / 2), (k + .68, m - .7), (k + .68, m + .7), (k + 1.0, D - 2.3)], table]
        beds.append(spot(R - 1.4, D - 1.05, 0, "lie"))
        beds[0] = spot(R - .6, D - 1.05, 0, "lie")
    # What belongs to whoever lives here.
    corner = [(L + .4, .45), (R - .4, .45)]
    for e in more:
        if e in ("candle", "lamp", "crescent"):
            put("niche", L + .09, D * .5 - .75 if sort != "one" else 2.0, PI / 2, .5, .5, ("candle", "lamp", "crescent").index(e))
        elif e == "desk":
            put("desk", L + .45, .85, PI / 2, 1.2, .6, 1)
            put("chair", L + 1.05, .85, -PI / 2)
            sit.append(spot(L + 1.05, .85, -PI / 2, "sit"))
        elif e == "swing":
            put("swing", R - 1.7, .75, PI, 1.3, .5)
            sit.append(spot(R - 1.7, .75, PI, "sit"))
        elif e == "easel":
            put("easel", L + .62, .7, PI / 2, .8, 1.5, 3)
        elif e == "bench":
            put("bench", L + .45, .95, PI / 2, 1.2, .5)
        else:
            a, b = corner.pop()
            put(e, a, b, 0, .5, .5, tone)
    put("fan", 0 if sort != "flat" else (L + R) / 2, D * .27, 0, 1.2)
    if sort != "one":
        put("fan", R - 1.2, D * .75, 0, 1.2)
    put("tube", R - .06, D * .3, -PI / 2, 1.1)
    put("tube", L + .06, D * .8, PI / 2, 1.1)
    plan = dict(name=name, kind="home", x=round(x, 2), z=round(z, 2), h=H, outline=[v for c in ((L, 0), (R, 0), (R, D), (L, D)) for v in p.at(*F.out(*c))], floors=p.floors, walls=p.walls, items=p.items, shops=[], ways=[], halls=[])
    links = [[tuple(round(v, 2) for v in F.out(*c)) for c in w] for w in ways]
    world = dict(home=number, name=name, area=h["area"], kind="home", outline=[round(v, 2) for c in ((L, 0), (R, 0), (R, D), (L, D)) for v in F.out(*c)], x=round(x, 2), z=round(z, 2), face=round(f, 3), door=[round(v, 2) for v in F.out(0, -.75)], beds=beds, stove=stove, visit=sit + stand, work=[],
                 r=round(max(-L, R, D), 1), links=[dict(hw=5, p=w) for w in links])
    return world, plan


# --- malls ---
def split(ways):
    """The same ways with a corner wherever one crosses or meets another."""
    lines, out = [LineString(w) for w in ways], []
    for i, w in enumerate(ways):
        cuts = {c: lines[i].project(Point(c)) for c in w}
        for j, q in enumerate(lines):
            if i != j and lines[i].distance(q) < .05:
                near = lines[i].intersection(q) if lines[i].intersects(q) else lines[i].interpolate(lines[i].project(min((Point(c) for c in ways[j]), key=lines[i].distance)))
                for g in getattr(near, "geoms", [near]):
                    if g.geom_type == "Point":
                        c = next((tuple(v) for v in (*w, *ways[j]) if math.dist(v, (g.x, g.y)) < .06), (round(g.x, 2), round(g.y, 2)))
                        cuts[c] = lines[i].project(Point(c))
        q = [c for c, _ in sorted(cuts.items(), key=lambda v: v[1])]
        out.append([a for n, a in enumerate(q) if not n or math.dist(a, q[n - 1]) > .02])
    return [q for q in out if len(q) > 1]


SPECIAL = ("salon", "living", "play", "desk", "studio")  # rooms where people sit or lie down, not shelves


def special(F, sort, w, d, tone):
    """A salon, a room full of furniture, a play zone, a counter hall and a photo studio."""
    A, buy, work = w / 2, [], []
    put, spot = F.put, F.spot
    last = d - 1.1
    mid = [(0, 0), (0, 1.0), (0, last - .9)]
    links = [mid]
    if sort == "salon":
        n = max(1, int((d - 3.4) / 1.9))
        for s in (-1, 1):
            for i in range(n):
                b = 2.4 + i * 1.9
                put("station", s * (A - .3), b, -s * PI / 2, 1.5, .5, tone + i)
                buy.append(spot(s * (A - 1.35), b, s * PI / 2, "sit"))
                links.append([(0, b), (s * (A - 2.0), b)])
                if i % 2 == 0:
                    work.append(spot(s * (A - 2.0), b + .1, s * PI / 2))
        put("sofa", 0, d - .55, 0, min(w - 3, 2.4), .85, tone)
        buy += [spot(-.5, d - .62, 0, "sit"), spot(.5, d - .62, 0, "sit")]
        links.append([(-.5, last - .9), (0, last - .9), (.5, last - .9)])
        return buy, work, links
    if sort == "living":
        n = max(1, int((d - 3.2) / 3.4))
        for s in (-1, 1):
            for i in range(n):
                b = 2.7 + i * 3.4
                if (i + (s > 0)) % 2:
                    put("bed", s * (A - 1.35), b, -s * PI / 2, 1.7, 2.1, tone + i)
                    put("lampstand", s * (A - .4), b + 1.25, 0, 0, 0, tone + i)
                else:
                    put("sofa", s * (A - .7), b, -s * PI / 2, 2.0, .9, tone + i)
                    put("table", s * (A - 1.75), b, -s * PI / 2, 1.0, .55, 1)
                    buy += [spot(s * (A - .75), b - .45, -s * PI / 2, "sit"), spot(s * (A - .75), b + .45, -s * PI / 2, "sit")]
                    links.append([(0, b + 1.0), (s * (A - 1.3), b + 1.0), (s * (A - 1.3), b + .45)])
                    links.append([(0, b - 1.0), (s * (A - 1.3), b - 1.0), (s * (A - 1.3), b - .45)])
                buy.append(spot(s * .5, b, s * PI / 2))
        put("cupboard", -1.2, d - .35, 0, 1.6, .55, tone)
        put("cupboard", 1.2, d - .35, 0, 1.6, .55, tone + 2)
        work += [spot(0, last - .2), spot(.5, 1.6, -PI / 2)]
        return buy, work, [[(0, 0), (0, 1.0), (0, last - .2)], *links[1:]]
    if sort == "play":
        put("slide", -A + 2.0, d - 3.2, 0, 2.4, 4.4, tone)
        put("ballpit", A - 2.0, d - 2.2, 0, 3.2, 3.2, tone)
        for i in range(3):
            put("blocks", (-1) ** i * (A - 1.2), 2.0 + i * 1.3, 0, 1.2, 1.0, tone + i)
        put("matting", 0, d / 2 + .4, 0, w - .8, d - 1.6, tone)
        buy += [spot(.0, 2.6), spot(-.6, 4.2, PI / 2), spot(.7, 5.6, -PI / 2), spot(-.3, last - 1.0, PI)]
        work += [spot(.4, 1.6, -PI / 2), spot(0, last - .9)]
        return buy, work, links
    if sort == "desk":
        c = d - 2.2
        put("counter", 0, c, 0, w - 2.4, .8, 7)
        put("board", 0, d - .1, 0, min(w - 1.4, 7), 1.1, tone)
        for a in (-A + 2.4, 0.8, A - 1.9):
            work.append(spot(a, c + .95))
            buy.append(spot(a, c - 1.0, PI))
        links = [[(0, 0), (0, 1.0), (0, c - 1.0)], [(-A + 1.0, c - 1.0), (0, c - 1.0), (A - .6, c - 1.0), (A - .6, c + .95), (-A + 1.6, c + .95)]]
        for i in range(max(1, int((c - 3.0) / 1.8))):
            for s in (-1, 1):
                b = 2.4 + i * 1.8
                if b > c - 2:
                    continue
                put("seat", s * (A / 2 + .3), b, 0, min(A - 1.6, 2.4), .7, tone)
                buy += [spot(s * (A / 2 + .3) + q, b - .1, PI, "sit") for q in (-.4, .4)]
                links.append([(0, b - .9), (s * (A / 2 + .3), b - .9)])
        return buy, work, links
    put("backdrop", 0, d - .5, 0, min(w - 2, 4), 2.6, tone)  # the studio
    put("stool", 0, d - 1.7, 0)
    buy.append(spot(0, d - 1.7, 0, "sit"))
    for s in (-1, 1):
        put("softbox", s * min(A - .8, 2.2), d - 2.9, PI + s * .5, 0, 0, tone)
    put("tripod", 1.0, d - 4.6, PI, 0, 0, tone)
    work += [spot(.35, d - 5.4, PI), spot(-A + 1.6, 1.9, PI / 2)]
    for s in (-1, 1):
        put("frames", s * (A - .1), 1.4 + (d - 6) / 2, -s * PI / 2, d - 6, .2, tone + s)
        buy.append(spot(s * (A - 1.3), 2.6, s * PI / 2))
        links.append([(0, 2.6), (s * (A - 1.3), 2.6)])
    return buy, work, [[(0, 0), (0, 1.0), (0, d - 2.6)], *links[1:], [(0, 1.9), (-A + 1.6, 1.9)]]


def furnish(F, sort, w, d, tone):
    """What stands in one shop: sets the furniture and returns the spots of those who buy, those who sit and those who sell."""
    A, buy, work = w / 2, [], []
    put, spot = F.put, F.spot
    if sort in FEEDS:
        c = d - 2.6  # the counter, with the kitchen behind it
        put("counter", 0, c, 0, min(w - 1.6, 8), .8, 6 if sort in ("food", "cafe") else 7)
        put("board", 0, d - .1, 0, min(w - 1.4, 7), 1.1, tone)
        put("oven", -A + 1.1, d - .5, 0, 1.6, .7)
        put("shelf", A - 1.4, d - .3, 0, 2.2, .4, 8)
        work += [spot(-.8, c + .95), spot(1.2, c + .95)]
        buy += [spot(-1.4, c - 1.0, PI), spot(.6, c - 1.0, PI)]
        rows, cols = max(1, int((c - 3.2) / 2.5)), max(2, int((w - 1.2) / 2.7))
        # The ways: straight to the counter, along between the rows of tables, and round the end of the counter for those who work there.
        links = [[(0, 0), (0, 1.0), (0, c - 1.0)], [(0, c - 1.0), (A - .42, c - 1.0), (A - .42, c + 1.0), (-1.2, c + 1.0)]]
        links += [[(-A + .9, b), (0, b), (A - .9, b)] for b in [1.0, *(3.45 + i * 2.5 for i in range(rows))] if b < c - 1.2]
        for i in range(rows):
            for j in range(cols):
                a, b = (j + .5) / cols * (w - 1) - A + .5, 2.2 + i * 2.5
                if abs(a) < 1.15:
                    continue
                put("tableset", a, b, 0, .75, .75, tone)
                buy += [spot(a - .72, b, PI / 2, "sit"), spot(a + .72, b, -PI / 2, "sit")]
        return buy, work, links
    if sort in SPECIAL:
        return special(F, sort, w, d, tone)
    put("till", -A + 1.6 if w < 14 else 0, d - 1.5, 0, 1.8, .6, tone)
    work += [spot(-A + 1.6 if w < 14 else 0, d - .75), spot(A - 1.6, d * .45, -PI / 2)]
    wall, stand_ = dict(cloth=("rack", "rail"), shoes=("shoes", "low"), sports=("sports", "low"), bags=("bags", "low"), gems=("shelf", "case"), beauty=("shelf", "case"), books=("books", "bookrow"), toys=("toys", "low"),
                        phones=("shelf", "case"), pharmacy=("shelf", "case"), carpets=("drapes", "rolls"), kitchenware=("pots", "potstand"), spices=("jars", "sacks"), electro=("tvwall", "appliance"), art=("frames", "easels"), pets=("tanks", "tankstand"), cycles=("cyclewall", "cycle"), music=("music", "low"), flowers=("flowerwall", "buckets"), games=("", "game"), grocery=("shelf", "gondola"))[sort]
    if wall:
        long = d - 3.4
        for s in (-1, 1):
            put(wall, s * (A - .25), 1.4 + long / 2, -s * PI / 2, long, .45, tone)
        put(wall, .8 if w < 14 else A / 2 + .6, d - .28, 0, (w - 4.6) if w < 14 else A - 2.4, .45, tone + 1)
    cols, rows = max(1, int((w - 3.6) / (2.9 if sort != "grocery" else 3.2))), max(1, int((d - 5) / (2.6 if stand_ != "gondola" else 7)))
    for i in range(rows):
        for j in range(cols):
            a, b = (j + .5) / cols * (w - 3) - A + 1.5, 2.9 + (i + .5) / rows * (d - 5.6)
            if cols == 1 and rows > 1 and i == rows - 1 and w < 9:
                continue
            put(stand_, a, b, 0 if stand_ != "gondola" else PI / 2, 1.5 if stand_ != "gondola" else 5.2, .8, tone + i + j)
            buy.append(spot(a, b - 1.05 if stand_ != "gondola" else b - 3.3, PI))
            if len(buy) < 7 and a + 1.4 < A - 1.1:
                buy.append(spot(a + 1.35, b, -PI / 2))
    # The ways: along the front, down every aisle, along the front of each row, and round the till.
    aisles, last = [j / cols * (w - 3) - A + 1.5 for j in range(cols + 1)], d - 2.35
    links = [[(0, 0), (0, 1.35)], [(aisles[0], 1.35), (0, 1.35), (aisles[-1], 1.35)]] + [[(a, 1.35), (a, last)] for a in aisles] + [[(aisles[0], last), (aisles[-1], last)]]
    t = -A + 3.0 if w < 14 else 1.4
    links += [[(max(aisles[0], min(aisles[-1], t)), last), (t, last), (t, d - .8), (t - 1.0, d - .8)]]
    if stand_ != "gondola":
        links += [[(aisles[0], b), (aisles[-1], b)] for i in range(rows) for b in [2.9 + (i + .5) / rows * (d - 5.6) - 1.05] if 1.6 < b < last]
    if sort == "cloth":
        for s in (-1, 1):
            put("figure", s * (A - 1.0), .75, 0, 0, 0, tone + s)
    if sort in ("shoes", "beauty", "gems") and w > 8:
        put("stool", A - 1.5, d - 2.2, 0)
        buy.append(spot(A - 1.5, d - 2.2, 0, "sit"))
    return buy, work, links


def mall(key, houses):
    m = MALLS[key]
    X, Z = m["at"]
    house = next(b for b in houses if b.contains(Point(X, Z)))
    ew = lambda e, n: (X - n, Z - e)
    back = lambda x, z: (Z - z, X - x)
    shape = Polygon([back(*c) for c in house.exterior.coords])
    p = Plan(X, Z)
    line = lambda pts, w: LineString(pts).buffer(w / 2, cap_style=2, join_style=2)
    ways = [(pts, w) for pts, w in m["ways"]] + [([edge, corner], w) for _, edge, corner, w in m["doors"]]
    halls = [Point(e, n).buffer(r, quad_segs=6) for e, n, r in m["halls"]]
    walk = unary_union([line(*w) for w in ways] + halls + [Point(c).buffer(w * .5, quad_segs=2) for pts, w in m["ways"] for c in pts]).intersection(shape.buffer(-.05)).simplify(.12)
    free = shape.buffer(-.7, join_style=2).difference(walk.buffer(.12, join_style=2))
    taken = []

    def unit(a, b, n, deep, least=6):
        """The deepest rectangle behind a piece of shop front that touches nothing else."""
        for k in range(int((deep - least) * 2) + 1):
            d = deep - k / 2
            q = Polygon([a, b, (b[0] + n[0] * d, b[1] + n[1] * d), (a[0] + n[0] * d, a[1] + n[1] * d)])
            if free.buffer(.25).contains(q) and all(q.intersection(t).area < .15 for t in taken):
                return d, q
        return None

    units = []  # middle of the front, direction inwards, width, depth
    for name, (e, n, w, d) in m["big"].items():
        front = min((walk.boundary.interpolate(walk.boundary.project(Point(e, n))),), key=lambda q: 0)
        dx, dy = e - front.x, n - front.y
        k = math.hypot(dx, dy)
        u = (dx / k, dy / k)
        a, b = (front.x + u[1] * w / 2 + u[0] * .15, front.y - u[0] * w / 2 + u[1] * .15), (front.x - u[1] * w / 2 + u[0] * .15, front.y + u[0] * w / 2 + u[1] * .15)
        got = unit(a, b, u, d)
        assert got, name
        taken.append(got[1])
        units.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, u, w, got[0], name))
    widths = [11, 9.5, 12.5, 10, 13, 9]
    count = 0
    for ring in [walk.exterior, *walk.interiors] if walk.geom_type == "Polygon" else [g.exterior for g in walk.geoms]:
        pts = list(ring.coords)
        for a, b in zip(pts, pts[1:]):
            L = math.dist(a, b)
            if L < 6.5:
                continue
            u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
            n = (-u[1], u[0])
            if walk.contains(Point((a[0] + b[0]) / 2 + n[0] * .4, (a[1] + b[1]) / 2 + n[1] * .4)):
                n = (u[1], -u[0])
            s = .3
            while s < L - 5.5:
                w = min(widths[count % len(widths)], L - .3 - s)
                rest = L - .3 - s - w
                if 0 < rest < 5.5:
                    w = min(w + rest, 14) if w + rest <= 14 else (w + rest) / 2
                c, e = ((a[0] + u[0] * k + n[0] * .15, a[1] + u[1] * k + n[1] * .15) for k in (s + .1, s + w - .1))
                got = unit(c, e, n, 17)
                if got:
                    taken.append(got[1])
                    units.append(((c[0] + e[0]) / 2, (c[1] + e[1]) / 2, n, w - .2, got[0], None))
                    count += 1
                    s += w
                else:
                    s += 1
    # The shops that are open lie along the way from the main door; the ones that are not open yet have their shutters down or their windows lit.
    start = m["doors"][0][1]
    order = sorted((u for u in units if not u[5] and u[3] >= 7.5 and u[4] >= 7.5), key=lambda u: math.dist(u[:2], start))
    names = [s for s in SHOPS if s[0] not in m["big"]]
    feeds, others = [s for s in names if s[1] in FEEDS], [s for s in names if s[1] not in FEEDS]
    mix = []
    while feeds or others:
        mix += [q.pop(0) for q in (others, others, others, feeds) if q]
    # The first 27 names keep the shops they had, so nobody of the city has to look for another one.
    first = [s for s in SHOPS[:28] if s[0] not in m["big"]]
    feeds, others, old = [s for s in first if s[1] in FEEDS], [s for s in first if s[1] not in FEEDS], []
    while feeds or others:
        old += [q.pop(0) for q in (others, others, feeds) if q]
    mix = old + [s for s in mix if s not in old]
    given = {id(u): s for u, s in zip(order, old)}
    later = [s for s in mix if s not in old]

    def suits(s, u):
        if u[3] < 7.5 or u[4] < 7.5:
            return s[1] in SMALL
        return u[3] >= 8.4 and u[4] >= (9 if s[1] == "desk" else 12) if s[1] in (*SPECIAL, *FEEDS, "cycles") else True
    for u in sorted((u for u in units if not u[5] and id(u) not in given), key=lambda u: (u[3] >= 7.5 and u[4] >= 7.5, u[4] >= 12, math.dist(u[:2], start))):
        s = next((s for s in later if suits(s, u)), None)
        if s:
            given[id(u)] = s
            later.remove(s)
    given |= {id(u): next(s for s in SHOPS if s[0] == u[5]) for u in units if u[5]}
    world_shops, doors_in, shop_ways = {}, [], []
    for i, u in enumerate(sorted(units, key=lambda u: math.dist(u[:2], start))):
        x, z = ew(u[0], u[1])
        inwards = ew(u[0] + u[2][0], u[1] + u[2][1])
        F = Frame(p, x, z, way(x - inwards[0], z - inwards[1]))
        s, w, d = given.get(id(u)), u[3], u[4]
        F.floor(2 if s and s[1] in (*FEEDS, "grocery") else 3, (-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d))
        for a0, b0, a1, b1 in ((w / 2, 0, w / 2, d), (w / 2, d, -w / 2, d), (-w / 2, d, -w / 2, 0)):
            F.wall(a0, b0, a1, b1, 4.6, 2)
            p.walls[-1].append(i * 2 + (b0 == b1))  # each shop has a colour, its back wall a stronger one
        F.wall(-w / 2, 0, w / 2, 0, 4.6, 5, 3.0)
        p.shops.append([s[0] if s else "", s[1] if s else "", *p.at(x, z), round(F.f % math.tau, 3), round(w, 2), round(d, 2), i, f"{key}_{SHOPS.index(s) + 1}" if s else ""])
        if not s:
            F.wall(-w / 2, 0, w / 2, 0, 3.0, 6 if i % 3 else 7)
            continue
        gap = 1.5 if w < 16 else 3
        F.wall(-w / 2, 0, -gap, 0, 3.0, 4)
        F.wall(gap, 0, w / 2, 0, 3.0, 4)
        buy, work, more = furnish(F, s[1], w, d, i)
        shop_ways += [[tuple(round(v, 2) for v in F.out(*c)) for c in q] for q in more]
        world_shops[f"{key}_{SHOPS.index(s) + 1}"] = dict(name=s[0], sort=s[1], x=round(x, 2), z=round(z, 2), w=round(w, 1), d=round(d, 1), face=round((F.f + PI) % math.tau - PI, 3), item=s[2], price=s[3], job=s[4], words=s[5].format(s[0]), visit=buy, work=work, **({} if SHOPS.index(s) < 28 else {"more": 1}))
        doors_in.append(((u[0], u[1]), (u[0] + u[2][0], u[1] + u[2][1])))
    # The walls of the halls and corridors where no shop is, the outer wall, and the floor.
    fronts = unary_union([LineString([(u[0] - u[2][1] * u[3] / 2, u[1] + u[2][0] * u[3] / 2), (u[0] + u[2][1] * u[3] / 2, u[1] - u[2][0] * u[3] / 2)]).buffer(.5, cap_style=2) for u in units])
    mouths = unary_union([Point(edge).buffer(w / 2 + .1) for _, edge, _, w in m["doors"]])
    for g in getattr(walk.boundary.difference(fronts).difference(mouths), "geoms", []):
        c = list(g.coords)
        for a, b in zip(c, c[1:]):
            if math.dist(a, b) > .15:
                p.walls.append([*p.at(*ew(*a)), *p.at(*ew(*b)), 0, 4.8, 3])
    ring = lambda q: [v for c in list(q.exterior.coords)[:-1] for v in p.at(*ew(*c))]
    p.floors.insert(0, [4, *ring(walk)] if not walk.interiors else [4, *ring(walk)])
    holes = [ring(Polygon(i)) for i in walk.interiors]
    # The ways: along the middle of every corridor, with a turning to every shop.
    nodes = {}
    for pts, w in [(pts, w) for pts, w in m["ways"]] + [([out, edge, corner], w) for out, edge, corner, w in m["doors"]]:
        L = LineString(pts)
        nodes[tuple(pts)] = [L, w, [(L.project(Point(c)), tuple(c)) for c in pts]]
    turns = []
    for front, _ in doors_in:
        best = min(nodes.values(), key=lambda q: q[0].distance(Point(front)))
        s = best[0].project(Point(front))
        c = best[0].interpolate(s)
        near = min(best[2], key=lambda q: abs(q[0] - s))
        corner = near[1] if abs(near[0] - s) < 1.2 else (round(c.x, 2), round(c.y, 2))
        best[2].append((s, corner))
        turns.append([corner, front])
    # Furniture of the corridors: benches, plants and small stands in the middle, where nobody walks; pillars between the shops; moving stairs in the halls.
    benches, stands, look, looks = [], [], [], []
    corridors = [LineString([ew(*c) for c in q]) for q, _ in [*ways, *((q, 1) for q in looks)]]
    clear = lambda x, z, far: all(LineString([ew(*c) for c in t]).distance(Point(x, z)) > far for t in turns)
    for e, n, r in m["halls"]:
        x, z = ew(e, n)
        # The corridors leave a hall in some directions. The moving stairs stand in the widest gap between them, the palms in the others.
        out_ = sorted(way(*(q - c for q, c in zip(ew(*b), (x, z)))) % math.tau for pts, _ in ways for s in zip(pts, pts[1:]) if LineString(s).distance(Point(e, n)) < 1 for b in s if math.dist(b, (e, n)) > 2)
        gaps = sorted(((b - a) % math.tau or math.tau, a) for a, b in zip(out_, out_[1:] + out_[:1]))[::-1]
        L, away = (9.6, r * .5) if r > 11 else (8, r * .48)
        bar = lambda t: LineString([(x + math.sin(t) * away + math.sin(t + PI / 2) * q, z + math.cos(t) * away + math.cos(t + PI / 2) * q) for q in (-L / 2, L / 2)])
        big, t0 = max(((g, a + g * f) for g, a in gaps for f in (.5, .4, .6, .3, .7)), key=lambda q: (min([LineString([ew(*c) for c in t]).distance(bar(q[1])) for t in turns] + [2.0]) >= 1.9, q[0]))
        p.items.append(["stairs", *p.at(x + math.sin(t0) * away, z + math.cos(t0) * away), round((t0 + PI / 2) % math.tau, 3), L, 1.1, 0])
        for t in (out_[0] + .62, out_[-1] - .62):  # where people stop and look around
            c = x + math.sin(t) * (r - 2.6), z + math.cos(t) * (r - 2.6)
            if LineString([(x, z), c]).distance(bar(t0)) > 1.6:
                look.append(dict(x=round(c[0], 2), z=round(c[1], 2), face=round((t + 2 * PI) % math.tau - PI, 3), pose="stand"))
                looks.append([(e, n), tuple(round(v, 2) for v in back(*c))])
        palms = []
        for t in (q * math.tau / 40 for q in range(40)):
            c = Point(x + math.sin(t) * (r - 3.4), z + math.cos(t) * (r - 3.4))
            way_ = min(abs((t - o + PI) % math.tau - PI) for o in out_) * (r - 3.4)
            if way_ > 3.9 and clear(c.x, c.y, 1.7) and bar(t0).distance(c) > 2.2 and all(LineString([ew(*c_) for c_ in q]).distance(c) > 1.4 for q in looks) and all(abs((t - o + PI) % math.tau - PI) * (r - 3.4) > 4.6 for o in palms) and len(palms) < 4:
                palms.append(t)
        for k, t in enumerate(palms):
            px, pz = x + math.sin(t) * (r - 3.4), z + math.cos(t) * (r - 3.4)
            p.items.append(["palm", *p.at(px, pz), round(t, 3), 1.5, 4.6 + (k * 7 % 5) * .3, k])
            for s in (-1, 1):
                f = t + PI + s * .75
                b = Point(px + math.sin(f) * 1.25, pz + math.cos(f) * 1.25)
                near = min((q.interpolate(q.project(b)) for q in corridors), key=b.distance)
                if LineString([near, b]).distance(bar(t0)) < 1.0 or LineString([near, b]).distance(Point(px, pz)) < .85:
                    continue
                benches.append(dict(x=round(px + math.sin(f) * 1.25, 2), z=round(pz + math.cos(f) * 1.25, 2), face=round((f + PI) % math.tau - PI, 3), pose="sit"))
    for pts, w in m["ways"]:
        for a, b in zip(pts, pts[1:]):
            L, i = math.dist(a, b), 0
            s = 9.0
            while s < L - 8:
                c = (a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L)
                if all(math.dist(c, h[:2]) > h[2] + 3.4 for h in m["halls"]) and all(math.dist(c, LineString([a, b]).interpolate(LineString([a, b]).project(Point(q[0]))).coords[0]) > 2.6 for q in doors_in) and all(LineString([edge, corner]).distance(Point(c)) > w + 1 for _, edge, corner, w in m["doors"]):
                    x, z = ew(*c)
                    f = way(-(b[1] - a[1]), -(b[0] - a[0]))
                    kind = ("seat", "planter", "kiosk")[i % 3]
                    p.items.append([kind, *p.at(x, z), round(f % math.tau, 3), 2.2, 1.0, i])
                    if kind == "seat":
                        for k in (-.55, .55):
                            for q in (1, -1):
                                g = f + PI / 2 * q
                                benches.append(dict(x=round(x + math.sin(f) * k + math.sin(g) * .28, 2), z=round(z + math.cos(f) * k + math.cos(g) * .28, 2), face=round((g + PI) % math.tau - PI, 3), pose="sit"))
                    i += 1
                    s += 11
                else:
                    s += 1
    for (oe, on), edge, corner, w in m["doors"]:
        x, z = ew(*edge)
        o = ew(oe, on)
        f = way(o[0] - x, o[1] - z)
        p.items.append(["gate", *p.at(x, z), round(f % math.tau, 3), w, 4.2, 0])
        p.items.append(["desk2", *p.at(*ew(edge[0] + (corner[0] - edge[0]) * .3, edge[1] + (corner[1] - edge[1]) * .3)), round(f % math.tau, 3), 2.0, .8, 0])
        if not stands:  # two who watch the main door
            stands += [dict(x=round(x + s * math.cos(f) * (w / 2 - 1.2) - math.sin(f) * 1.4, 2), z=round(z - s * math.sin(f) * (w / 2 - 1.2) - math.cos(f) * 1.4, 2), face=round(f, 3), pose="stand") for s in (1, -1)]
            looks += [[edge, tuple(round(v, 2) for v in back(s["x"], s["z"]))] for s in stands]
    links = [dict(hw=round(w * 5 - 11), p=[tuple(round(v, 2) for v in ew(*c)) for _, c in sorted(set(q))]) for _, w, q in nodes.values()] + [dict(hw=9, p=[tuple(round(v, 2) for v in ew(*c)) for c in t]) for t in turns + looks] + [dict(hw=2, p=q) for q in split(shop_ways)]
    out = ew(*m["doors"][0][0])
    ex, ez = ew(*m["doors"][0][1])
    crowd = [[*p.at(s["x"], s["z"]), s["face"], int(s["pose"] == "sit")] for s in [*benches, *look, *(s for q in world_shops.values() for s in q["visit"])]] + [[*p.at(s["x"], s["z"]), s["face"], 2] for q in world_shops.values() if "more" in q for s in q["work"][:2]]  # 1 sits, 2 works there
    open_ = unary_union([Point(e, n).buffer(r - .5, quad_segs=6) for e, n, r in m["halls"]])
    roof = walk.difference(open_)
    roof = [[ring(g), *(ring(Polygon(i)) for i in g.interiors)] for g in getattr(roof, "geoms", [roof]) if g.area > 2]
    plan = dict(name=m["name"], kind="mall", x=X, z=Z, h=4.8, folk=crowd, roof=roof, floors_up=m["floors"], outline=[v for c in list(shape.exterior.coords)[:-1] for v in p.at(*ew(*c))], floors=p.floors, holes=holes, walls=p.walls, items=p.items, shops=p.shops,
                ways=[[round(w, 1), *(v for c in pts for v in p.at(*ew(*c)))] for pts, w in ways], halls=[[*p.at(*ew(e, n)), r] for e, n, r in m["halls"]])
    world = dict(name=m["name"], area=m["area"], kind="mall", outline=[round(v, 1) for c in list(house.exterior.coords)[:-1] for v in c], x=round(ex, 2), z=round(ez, 2), face=round(way(out[0] - ex, out[1] - ez), 3), door=[round(v, 2) for v in out], doors=[[round(v, 2) for v in (*ew(*edge), *ew(*o))] for o, edge, _, _ in m["doors"]],
                 visit=benches + look, work=stands, r=round(max(math.dist(c, (0, 0)) for c in shape.exterior.coords)), links=links, shops=world_shops, seats=[])
    return world, plan


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else next((ROOT / "web" / "public" / "city").iterdir())
    suburbs = json.loads((WORLD / "suburbs.json").read_text(encoding="utf8"))
    homes = [dict(h, area=a["id"]) for a in suburbs["areas"] for h in a["homes"]]
    points = {k: (homes[v[0]]["x"], homes[v[0]]["z"]) for k, v in HOUSES.items()} | {k: m["at"] for k, m in MALLS.items()}
    with tempfile.TemporaryDirectory() as t:
        for x, z in points.values():
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    f = folder / f"{int(x // keep.TILE) + i}_{int(z // keep.TILE) + j}.bin"
                    if f.exists():
                        shutil.copy(f, t)
        houses = [Polygon(b[2][0]) for tile in keep.read(t).values() for b in tile["b"]]
    near = lambda q, far: [b if b.is_valid else b.buffer(0) for b in houses if b.distance(Point(q)) < far]
    world, plans = {}, {}
    for k in HOUSES:
        world[k], plans[k] = home(k, near(points[k], 3), homes)
    for k in MALLS:
        world[k], plans[k] = mall(k, near(points[k], 3))
    text = {k: json.dumps(v, separators=(",", ":"), ensure_ascii=False) for k, v in plans.items()}
    v = hashlib.sha1("".join(text.values()).encode()).hexdigest()[:10]
    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / v).mkdir(parents=True)
    for k, s in text.items():
        (OUT / v / f"{k}.json").write_bytes(gzip.compress(s.encode(), 9, mtime=0))
    (WORLD / "insides.json").write_text(json.dumps(dict(v=v, places=world), separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    for k, w in world.items():
        q = plans[k]
        print(k, w["area"], w["name"], "walls", len(q["walls"]), "things", len(q["items"]), "shops", len(w.get("shops", ())), "of", len(q["shops"]), "spots", len(w["visit"]), "size", len(text[k]) // 1000, "kB")
    print(v)


if __name__ == "__main__":
    main()
