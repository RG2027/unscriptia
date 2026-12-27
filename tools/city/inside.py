"""The places that one can go into: a few homes, and the malls of the city. More of them open by adding a line to HOUSES here or to CITY in malls.py.

  python tools/city/inside.py [folder of tiles]    -> server/unscriptia/world/insides.json and web/public/inside/<version>/<place>.json

Run it after build.py and extra.py. The outline, the place in the city and the number of floors of a building are real, from the map.
What stands inside is our own design: nobody publishes a floor plan with a free licence. All names of shops are invented.
The server gets the ways, the spots where people stand, sit and sleep, and what is sold. The browser gets the walls and the furniture, and only when somebody looks inside.

A plan is drawn in metres: for a home `a` along the front wall from the door and `b` into the house; for a mall `e` to the east and `n` to the north of the middle of the building.
"""
import collections
import functools
import gzip
import hashlib
import heapq
import json
import math
import multiprocessing
import shutil
import sys
import tempfile
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import keep
import malls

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
WALKWAY = 4.3  # how wide the floor is that goes round an open hall upstairs


def _more(sort, *shops):
    """Shops upstairs: name, what is sold, price."""
    return [(name, sort, item, price, "hotel keeper", "looking after {}") for name, item, price in shops]


FIRST = [
    *_more("dept", ("Rang Mahal Department Store", "bedsheet", 9)),
    *_more("cloth", ("Indigo Jharokha", "indigo kurta", 11), ("Banarasi Baithak", "silk saree", 19), ("Cotton Kahani", "cotton shirt", 7), ("Jodhpur Tailors", "jodhpuri suit", 20), ("Barsaat Jackets", "jacket", 13),
           ("Chikan Chowkhat", "chikan kurta", 12), ("Shaadi Saaj", "wedding turban", 15), ("Patola Pathshala", "patola saree", 18), ("Bandhani Bagh", "bandhani dupatta", 7), ("Kala Kothi", "black dress", 14),
           ("Safed Poshak", "white shirt", 8), ("Gamcha Garage", "gamcha", 2), ("Nanhe Miyan", "baby clothes", 5), ("Dor and Dhaga", "linen trousers", 10), ("Kanjivaram Katta", "temple border saree", 19)),
    *_more("shoes", ("Paduka Point", "sandals", 6), ("Juta Junction", "leather shoes", 14), ("Ghungroo Heels", "heels", 11), ("Pahadi Boots", "boots", 15)),
    *_more("gems", ("Kundan Kona", "kundan necklace", 18), ("Payal Pavilion", "anklet", 8), ("Moti Mandap", "pearl string", 15), ("Time Tamasha", "wall clock", 9), ("Dhoop Chashma", "sun hat", 5)),
    *_more("bags", ("Batua Bagh", "purse", 7), ("Musafir Trunks", "travel bag", 12)),
    *_more("beauty", ("Kajal Kutir", "kajal", 2), ("Chandan Counter", "sandalwood paste", 4), ("Gulab Jal Company", "rose water", 3)),
    *_more("living", ("Charpai and Co", "woven stool", 8), ("Diwan Dukaan", "bolster", 6)), *_more("carpets", ("Dhurrie Darwaza", "dhurrie", 12),), *_more("kitchenware", ("Tamba Pital", "copper jug", 7), ("Kulhad Kala", "clay cups", 3)),
    *_more("sports", ("Akhada Fitness Store", "skipping rope", 3), ("Shuttle and Bat", "shuttlecocks", 3)), *_more("toys", ("Kathputli Theatre Toys", "string puppet", 6), ("Chor Police Games", "board game", 7)),
    *_more("books", ("Panna Palat Books", "novel", 6),), *_more("phones", ("Charger Chacha", "charger", 5), ("Tring Tring Mobiles", "phone cover", 4)), *_more("electro", ("Awaaz Audio", "speaker", 13),),
    *_more("salon", ("Resham Hair Room", "hair wash", 5), ("Nakhun Nail Bar", "nail paint", 3)), *_more("pharmacy", ("Swasthya Corner", "vitamins", 5),), *_more("cafe", ("Balcony Coffee House", "cappuccino", 5), ("Cutting Chai Counter", "cutting chai", 1)),
    *_more("juice", ("Nimbu Paani Point", "nimbu paani", 2),), *_more("ice", ("Matka Ice Cream", "ice cream", 4),), *_more("sweets", ("Jalebi Jharokha", "jalebi", 3),), *_more("flowers", ("Gajra Gali", "gajra", 1),), *_more("art", ("Warli Walls", "warli painting", 11),),
    *_more("cloth", ("Mulmul Mandli", "mulmul kurti", 6), ("Paithani Peti", "paithani saree", 20), ("Achkan Adda", "achkan", 16), ("Salwar Sangam", "salwar suit", 9), ("Kolhapur Knits", "sweater", 10), ("Phulkari Phatak", "phulkari shawl", 12), ("Lungi Lagaan", "lungi", 3), ("Block Print Bari", "printed skirt", 8),
           ("Dhoti Dalan", "dhoti", 5), ("Rainbow Rassi", "tie-dye top", 5), ("Maroon Mor", "evening gown", 17)),
    *_more("shoes", ("Tip Top Tillewale", "embroidered juttis", 8), ("School Bell Shoes", "school shoes", 7)), *_more("gems", ("Nathni Nook", "nose ring", 6), ("Sona Sandook", "gold chain", 20)), *_more("bags", ("Potli Pitara", "potli", 4), ("Backpack Basti", "backpack", 9)),
    *_more("beauty", ("Neem and Haldi", "face pack", 3),), *_more("living", ("Jhoola House", "swing cushion", 6), ("Razai Raja", "quilt", 10)), *_more("art", ("Mandala Mahal", "clay lamp", 2),), *_more("toys", ("Gudiya Gaon", "rag doll", 4),), *_more("music", ("Sitar Sadan", "sitar strings", 5),),
    *_more("books", ("Notebook Nagar", "notebook", 2),), *_more("cafe", ("Mezzanine Mocha", "iced latte", 5),), *_more("flowers", ("Kamal Kunj", "lotus", 3),), *_more("sports", ("Kabaddi Kit", "knee pads", 4),), *_more("carpets", ("Chatai Chowk", "reed mat", 5),), *_more("salon", ("Threading Thikana", "threading", 1),),
]
SECOND = [
    *_more("court", ("Sab Ka Khana Food Court", "thali", 6)),
    *_more("food", ("Dum Dum Biryani", "dum biryani", 7), ("Pav Bhaji Paltan", "pav bhaji", 4), ("Malabar Leaf", "appam", 5), ("Wok and Roll", "fried rice", 5), ("Amritsari Angan", "chole kulche", 5), ("Bengal Bhoj", "fish thali", 9), ("Puran Poli Pangat", "puran poli", 3), ("Litti Chokha Lounge", "litti chokha", 4),
          ("Tawa Pulao House", "tawa pulao", 4), ("Sizzling Sigdi", "sizzler", 9), ("Dosa Darbar", "masala dosa", 4)),
    *_more("cafe", ("Upar Wali Chai", "ginger chai", 2), ("Monsoon Mocha", "mocha", 5)), *_more("bakery", ("Pav Wala Bakers", "fresh pav", 1), ("Khari Biscuit Company", "khari", 2)), *_more("ice", ("Barf Gola Bar", "barf gola", 2),), *_more("juice", ("Ganna Ras", "sugarcane juice", 2),), *_more("sweets", ("Laddoo Lane", "laddoo", 2),),
    *_more("electro", ("Digital Duniya", "keyboard", 10), ("Cool Coolers", "air cooler", 17)), *_more("phones", ("Selfie Stop", "tripod", 5),), *_more("games", ("Joystick Junglee", "game controller", 8), ("Coin and Lever", "arcade coins", 2)),
    *_more("cloth", ("Metre Mein Kapda", "cloth by the metre", 4), ("Kids Kabila", "school uniform", 6), ("Jogger Junction", "joggers", 7), ("Office Office", "formal shirt", 9), ("Taupe and Tussar", "tussar stole", 9)),
    *_more("shoes", ("Barefoot Bhai", "slippers", 3),), *_more("books", ("Exam Express", "guide book", 5), ("Comic Katta", "comic", 2)), *_more("toys", ("Lagori Land", "lagori set", 3), ("Bhopu Balloons", "balloon", 1)), *_more("music", ("Tabla Tarang", "tabla", 16),), *_more("cycles", ("Do Pahiya", "bicycle lamp", 6),),
    *_more("living", ("Nivaas Interiors", "photo frame", 4),), *_more("kitchenware", ("Pressure Cooker Palace", "pressure cooker", 9),), *_more("spices", ("Kesar Cupboard", "saffron", 12), ("Papad Parade", "papad", 2)), *_more("salon", ("Moustache Manzil", "beard trim", 4),), *_more("pharmacy", ("Dant Dost Dental Shop", "toothbrush", 1),),
    *_more("studio", ("Passport Photo Palace", "passport photo", 2),), *_more("desk", ("Yatra Desk", "bus ticket guide", 2), ("Mobile Recharge Mandal", "recharge card", 3)), *_more("pets", ("Moti Pet Supplies", "dog biscuits", 2),), *_more("art", ("Kaagaz Craft", "origami paper", 2),), *_more("flowers", ("Bonsai Baba", "bonsai", 8),), *_more("play", ("Chhota Circus", "soft play ticket", 4),),
    *_more("food", ("Misal Mandir", "misal pav", 3), ("Goan Gully", "vindaloo", 8), ("Hyderabadi Haveli", "mirchi ka salan", 6), ("Schezwan Station", "schezwan rice", 4), ("Undhiyu Utsav", "undhiyu", 5), ("Kathi Roll Kotha", "kathi roll", 3), ("Frankie Farishta", "frankie", 3), ("Vada Pav Vatika", "vada pav", 1)),
    *_more("cafe", ("Brun Maska Balcony", "brun maska", 2),), *_more("ice", ("Rabdi Rink", "rabdi", 3),), *_more("sweets", ("Modak Mahal", "modak", 2),), *_more("juice", ("Amla Aam", "mango panna", 2),),
    *_more("electro", ("Pankha Palace", "ceiling fan", 11), ("Remote Control Ram", "remote control", 3)), *_more("phones", ("Number One Network", "SIM card", 2),), *_more("cloth", ("Raincoat Rani", "gumboots", 6), ("Sabse Sasta Sweaters", "muffler", 3), ("Night Queen Nighties", "nightdress", 5), ("Chaddi Buddy", "shorts", 3)),
    *_more("shoes", ("Studs and Spikes", "football boots", 12),), *_more("books", ("Sangeet and Stories", "poetry book", 5), ("Atlas Aur Globe", "globe", 7)), *_more("toys", ("Train Set Tiwari", "toy train", 9), ("Rubik Ramesh", "puzzle cube", 3)), *_more("living", ("Study Table Sabha", "desk lamp", 7), ("Bunk Bed Bungalow", "pillow", 4)),
    *_more("kitchenware", ("Mixer Mausi", "mixer jar", 6), ("Dabba and Dibba", "lunch box", 4)), *_more("spices", ("Haldi Mirchi", "chilli powder", 2),), *_more("carpets", ("Darzi Depot", "sewing thread", 1),), *_more("sports", ("Chess Chaturanga", "chess set", 6),), *_more("bags", ("Dabbawala Bags", "lunch bag", 4),), *_more("gems", ("Alarm Clock Aunty", "alarm clock", 4),), *_more("beauty", ("Itra Express", "deodorant", 3),),
]
THIRD = [
    *_more("lobby", ("Teesri Ghanti Cinemas", "film ticket", 5),), *_more("screen", *((f"Teesri Ghanti Screen {i}", "samosa", 2) for i in range(1, 7))),
    *_more("bowl", ("Girti Pins Bowling", "bowling game", 6),), *_more("court", ("Chhat Par Dining Hall", "buffet dinner", 10),),
    *_more("food", ("Nizam Ki Handi", "haleem", 8), ("Coastal Katta", "prawn curry", 10), ("Pind Pangat", "sarson ka saag", 7), ("Udupi Upstairs", "idli", 3), ("Naga Smokehouse", "smoked pork", 10), ("Persian Pastry Room", "berry pulao", 9), ("Pizza Pehelwan", "paneer pizza", 7), ("Midnight Maggi", "noodles", 3)),
    *_more("cafe", ("Interval Coffee", "espresso", 4), ("Rooftop Irani", "irani chai", 2)), *_more("ice", ("Sitaphal Scoops", "sitaphal ice cream", 4),), *_more("juice", ("Kokum Cooler", "kokum sherbet", 2),), *_more("sweets", ("Shrikhand Shrine", "shrikhand", 3),), *_more("bakery", ("Mawa Cake Mansion", "mawa cake", 4),),
    *_more("games", ("Token Tower", "game tokens", 3), ("Laser Lathi", "laser game", 5), ("Racing Rickshaws", "racing game", 4)), *_more("play", ("Uchhal Kood Trampolines", "trampoline ticket", 5),), *_more("music", ("Karaoke Kothri", "karaoke hour", 6),), *_more("sports", ("Snooker Sabha", "snooker cue", 8),),
    *_more("salon", ("Foot Massage Mandal", "foot massage", 6),), *_more("studio", ("Purani Filmi Photos", "costume photo", 5),), *_more("books", ("Filmi Posters and Books", "film poster", 4),), *_more("toys", ("Popcorn Toys", "film toy", 5),), *_more("cloth", ("Fan Club Tees", "star T-shirt", 6),), *_more("desk", ("Party Plot Planners", "birthday card", 2),),
    *_more("food", ("Kebab Katha", "seekh kebab", 6), ("Awadhi Aangan", "galouti kebab", 9), ("Chettinad Chimney", "pepper chicken", 8), ("Kashmiri Kahwa House", "rogan josh", 10), ("Rajwadi Rasoi", "dal baati", 7), ("Sindhi Sagar", "dal pakwan", 4), ("Bamboo Shoot Bistro", "thukpa", 5), ("Kerala Kayal", "karimeen", 9), ("Jain Jalpaan", "farsan", 3), ("Soup Sarai", "tomato soup", 3),
          ("Tiffin Terrace", "poha", 2), ("Barbecue Baraat", "grilled corn", 3)), *_more("cafe", ("Last Show Coffee", "black coffee", 3), ("Board Game Baithak", "hot chocolate", 4)), *_more("ice", ("Paan Kulfi Paradise", "paan kulfi", 3),), *_more("sweets", ("Gulab Jamun Junction", "gulab jamun", 2),), *_more("bakery", ("Eggless Ekta", "eggless pastry", 3),), *_more("juice", ("Solkadhi Sky Bar", "solkadhi", 2),),
    *_more("games", ("Pinball Pandit", "pinball game", 3), ("Virtual Vahan", "driving game", 5), ("Air Hockey Akhada", "air hockey game", 3)), *_more("play", ("Ballpit Bachpan", "ball pit ticket", 3), ("Bhool Bhulaiya Maze", "maze ticket", 4)), *_more("music", ("Dance Floor Dhamaka", "dance class", 5), ("Open Mic Manch", "open mic ticket", 3)),
    *_more("salon", ("Oil and Steam Ashram", "steam bath", 7),), *_more("books", ("Reading Room Rahat", "magazine", 2),), *_more("sports", ("Table Tennis Toli", "table tennis hour", 3), ("Dumbbell Dangal Gym", "gym pass", 8)), *_more("art", ("Pottery Wheel Pathshala", "clay pot", 4), ("Rangoli Room", "rangoli colours", 2)), *_more("studio", ("Shaadi Shoot Studio", "couple portrait", 7),), *_more("gems", ("Trophy Tower", "trophy", 6),), *_more("beauty", ("Makeup Manch", "stage make-up", 5),),
    *_more("spices", ("Supari Stop", "sweet supari", 1), ("Popcorn Masala Mart", "popcorn masala", 2)), *_more("phones", ("Ticket Printer Tinku", "phone charger", 4),), *_more("beauty", ("Attar After Dark", "night perfume", 7),), *_more("shoes", ("Dancing Shoes Dada", "dancing shoes", 9),),
]
LEVELS = {
    "phoenix": [
        dict(k=1, name="Phoenix Marketcity, first floor", shops=FIRST, widths=[14, 12, 16, 11, 13, 17], big={"Rang Mahal Department Store": (88, 56, 38, 22)}),
        dict(k=2, name="Phoenix Marketcity, second floor", shops=SECOND, widths=[12, 15, 11, 13.5, 17, 12], big={"Sab Ka Khana Food Court": (-14, 56, 62, 24)}),
        dict(k=3, name="Phoenix Marketcity, third floor", shops=THIRD, widths=[17, 14, 19, 15, 17, 16],
             big={"Teesri Ghanti Cinemas": (-11, 36, 48, 17), **{f"Teesri Ghanti Screen {i + 1}": (e, 56, 18, 26) for i, e in enumerate((-41, -21, -1, 72, 92, 112))}, "Girti Pins Bowling": (75, -8, 34, 20), "Chhat Par Dining Hall": (-112, -72, 26, 16)}),
    ],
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


def hall(F, sort, w, d, tone):
    """The large rooms upstairs: a department store, a food court, the foyer and the screens of a cinema, a bowling alley."""
    A, buy, work, put, spot = w / 2, [], [], F.put, F.spot
    links = [[(0, 0), (0, 1.35)]]
    if sort == "dept":  # clothes in front, beds and lamps on one side behind, pots and carpets on the other
        rows = [(3.2, "rail"), (5.8, "rail"), (8.4, "case"), (11.0, "low"), (13.6, "potstand"), (16.2, "rolls")]
        xs = [-A + 3 + i * 3.1 for i in range(int((w - 5) / 3.1))]
        for b, kind in rows:
            if b > d - 4:
                break
            for i, a in enumerate(xs):
                if abs(a) < 1.4:
                    continue
                put(kind, a, b, 0, 1.6, .8, tone + i)
                if i % 3 == 0:
                    buy.append(spot(a, b - 1.05, PI))
            links.append([(xs[0], b - 1.3), (0, b - 1.3), (xs[-1], b - 1.3)])
        for s_ in (-1, 1):
            put(("drapes", "sports")[s_ > 0], s_ * (A - .25), d / 2, -s_ * PI / 2, d - 4, .45, tone)
        put("shelf", 0, d - .28, 0, w - 9, .45, 3)
        put("till", 0, 1.9 + d * .72, 0, 2.4, .6, tone)
        work += [spot(0, 1.9 + d * .72 + .75)]
        put("figure", -3.4, .8, 0, 0, 0, tone)
        put("figure", 3.4, .8, 0, 0, 0, tone + 1)
        return buy, work, links + [[(0, 1.35), (0, 1.9 + d * .72 - 1)], [(0, 1.9 + d * .72 - 1), (2.2, 1.9 + d * .72 - 1), (2.2, 1.9 + d * .72 + .75), (0, 1.9 + d * .72 + .75)]]
    if sort == "court":  # counters along the back, long tables and small ones in front
        c, n = d - 2.7, max(2, int((w - 3) / 5.2))
        for i in range(n):
            a = (i + .5) / n * (w - 2) - A + 1
            put("counter", a, c, 0, 4.4, .8, 6 if i % 3 else 7)
            put("stallsign", a, c - .1, 0, 4.4, .9, tone + i)
            put("oven" if i % 2 else "shelf", a - .8, d - .4, 0, 1.6 if i % 2 else 2.2, .6 if i % 2 else .4, 8)
            work.append(spot(a, c + .95))
            buy.append(spot(a - .8, c - 1.0, PI))
            if i:
                put("divider", a - (w - 2) / n / 2, d - 1.3, 0, .12, 2.6, tone)
        links += [[(-A + 1.2, c - 1.0), (0, c - 1.0), (A - .7, c - 1.0)], [(A - .7, c - 1.0), (A - .7, c + .95), (-A + 1.4, c + .95)], [(0, 1.35), (0, c - 1.0)]]
        rows, cols = max(1, int((c - 3.4) / 2.7)), max(2, int((w - 2) / 3.0))
        for i in range(rows):
            b = 2.6 + i * 2.7
            links.append([(-A + 1.0, b + 1.35), (0, b + 1.35), (A - 1.0, b + 1.35)])
            for j in range(cols):
                a = (j + .5) / cols * (w - 1.6) - A + .8
                if abs(a) < 1.6:
                    continue
                put("tableset", a, b, 0, .75, .75, tone + i)
                buy += [spot(a - .72, b, PI / 2, "sit"), spot(a + .72, b, -PI / 2, "sit")]
        return buy, work, links + [[(-A + 1.0, 1.35), (0, 1.35), (A - 1.0, 1.35)]]
    if sort == "lobby":  # tickets on one side, popcorn on the other, posters all round
        for s_ in (-1, 1):
            put("counter", s_ * (A / 2 + 1), d - 2.6, 0, A - 5, .8, 7 if s_ < 0 else 6)
            put("board", s_ * (A / 2 + 1), d - .1, 0, A - 5, 1.1, tone + s_)
            for k in range(3):
                a = s_ * (A / 2 + 1) + (k - 1) * 3.4
                work.append(spot(a, d - 1.65))
                buy.append(spot(a, d - 3.7, PI))
            put("frames", s_ * (A - .1), d / 2, -s_ * PI / 2, d - 5, .2, tone + s_)
        put("popcorn", A / 2 + 4.6, d - 2.5, 0, 0, 0, tone)
        put("popcorn", A / 2 - 2.6, d - 2.5, 0, 0, 0, tone)
        put("star", 0, d - .15, 0, 4.4, 3.0, tone)
        for s_ in (-1, 1):
            for k in range(3):
                a = s_ * (4.6 + k * 4.4)
                put("roundsofa", a, 5.4, 0, 1.5, 0, tone + k)
                buy += [spot(a + math.sin(t) * 1.0, 5.4 + math.cos(t) * -1.0, t, "sit") for t in (0, PI / 2, -PI / 2)]
        put("queue", -A / 2 - 1, d - 5.6, 0, 7, 1.6, tone)
        return buy, work, links + [[(0, 1.35), (0, 3.3), (0, d - 3.7)], [(-A + 1.4, 3.3), (0, 3.3), (A - 1.4, 3.3)], [(-A + 1.4, 7.4), (0, 7.4), (A - 1.4, 7.4)], [(-A + 1.4, 3.3), (-A + 1.4, d - 3.7), (0, d - 3.7), (A - 1.4, d - 3.7), (A - 1.4, 3.3)],
                                   [(-A + 1.4, d - 3.7), (-A + 1.4, d - 1.65), (-3.6, d - 1.65)], [(A - 1.4, d - 3.7), (A - 1.4, d - 1.65), (3.6, d - 1.65)]]
    if sort == "screen":  # one comes in at the back, the rows go down to the screen
        put("screen", 0, d - .5, 0, w - 2.6, 5.0, tone)
        rows = int((d - 7.5) / 1.25)
        for i in range(rows):  # 0 is the front row
            b = d - 5.2 - i * 1.25
            for s_ in (-1, 1):
                n = int((A - 1.9) / .62)
                put("seats", s_ * (.75 + n * .31), b, PI, n * .62, .9, i)
                f0 = (F.f + PI) % math.tau
                for k in range(n):  # who sits here is only seen, for the higher rows are no place for the people of the city
                    if i > 1 and (k * 7 + i * 5 + s_) % 4 < 2:
                        F.p.marks.append([*F.p.at(*F.out(s_ * (.75 + .31 + k * .62), b)), round(f0, 3), 1, round(i * .03 + .02, 2)])
                if i < 2:
                    buy += [spot(s_ * (.75 + .31 + k * .62), b, PI, "sit") for k in range(0, n, 2)]
        put("steps", 0, d - 5.2 - (rows - 1) * .625, 0, 1.4, rows * 1.25, rows)
        put("velvet", -A + .12, d / 2 + 1, PI / 2, d - 3, .2, 0)
        put("velvet", A - .12, d / 2 + 1, -PI / 2, d - 3, .2, 0)
        work.append(spot(.9, 1.1, -PI / 2))
        return buy, work, links + [[(0, 1.35), (A - .75, 1.35), (A - .75, d - 4.3), (0, d - 4.3), (-A + .75, d - 4.3)]]
    # Bowling: lanes to the back wall, seats and a counter in front.
    n = int((w - 9) / 2.1)
    for i in range(n):
        a = -A + 1.6 + i * 2.1
        put("lane", a, (d + 5.6) / 2, 0, 1.25, d - 6.0, i)
        if i % 2 == 0:
            put("balls", a + 1.05, 5.0, 0, .7, 1.2, tone + i)
            put("seat", a + .5, 3.0, 0, 1.8, .7, tone)
            buy += [spot(a + .1, 3.0 - .1, PI, "sit"), spot(a + .9, 3.0 - .1, PI, "sit"), spot(a, 5.2, PI)]
    put("counter", A - 3.2, d - 4.0, 0, 5, .8, 7)
    put("board", A - 3.2, d - .1, 0, 5, 1.1, tone)
    put("shoes", A - .25, 3.0 + (d - 9) / 2, -PI / 2, d - 9, .45, tone)
    work.append(spot(A - 3.2, d - 3.05))
    buy.append(spot(A - 3.2, d - 5.0, PI))
    return buy, work, links + [[(-A + 1.0, 1.35), (0, 1.35), (A - 3.2, 1.35), (A - 3.2, d - 5.0), (A - .5, d - 5.0), (A - .5, d - 3.05), (A - 3.2, d - 3.05)], [(-A + 1.0, 4.1), (0, 4.1), (A - 3.2, 4.1)]]


HALLS = ("dept", "court", "lobby", "screen", "bowl")
LEAST = dict(dept=(17, 10), court=(15, 10), lobby=(24, 11), screen=(11.5, 13), bowl=(18, 14), grocery=(14, 10))  # smaller than this, a large room makes no sense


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
    if sort in HALLS:
        return hall(F, sort, w, d, tone)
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


def mall(key, houses, lv=None):
    """The ground floor of a mall, or with lv one of its other floors: the same corridors and halls, but open in the middle of each hall, and with moving stairs instead of doors to the street."""
    m, up = MALLS[key], lv is not None
    SHOPS, street, me = (lv["shops"], [], f"{key}_f{lv['k']}") if up else (m.get("shops") or globals()["SHOPS"], m["doors"], key)
    own, tone, along_ = "house" not in m, m.get("tone", 0), (lv or {}).get("ways") or m["ways"]  # Phoenix is drawn by hand, the others by malls.py
    large = lv["big"] if up else m["big"]
    X, Z = m["at"]
    house = m.get("house") or next(b for b in houses if b.contains(Point(X, Z)))
    ew = lambda e, n: (X - n, Z - e)
    back = lambda x, z: (Z - z, X - x)
    shape = Polygon([back(*c) for c in house.exterior.coords])
    p = Plan(X, Z)
    line = lambda pts, w: LineString(pts).buffer(w / 2, cap_style=2, join_style=2)
    ways = [(pts, w) for pts, w in along_] + [([edge, corner], w) for _, edge, corner, w in street]
    halls = [Point(e, n).buffer(r, quad_segs=6) for e, n, r in m["halls"]]
    walk = unary_union([line(*w) for w in ways] + halls + [Point(c).buffer(w * .5, quad_segs=2) for pts, w in along_ for c in pts]).intersection(shape.buffer(-.05)).simplify(.12)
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
    kinds, films = {q[0]: q[1] for q in SHOPS}, None
    for name, (w, d) in (() if own else large.items()):  # the large rooms go where they fit best, the screens of a cinema close to its foyer
        fits, (w1, d1) = [], LEAST[kinds[name]]
        for f in (1, .88, .76, .64, .5):
            w_, d_ = max(w1, w * f), max(d1, d * f)
            for ring in [walk.exterior, *walk.interiors] if walk.geom_type == "Polygon" else [g.exterior for g in walk.geoms]:
                c = list(ring.coords)
                for a, b in zip(c, c[1:]):
                    L = math.dist(a, b)
                    if L < w_ + .6:
                        continue
                    u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
                    n = (-u[1], u[0])
                    if walk.contains(Point((a[0] + b[0]) / 2 + n[0] * .4, (a[1] + b[1]) / 2 + n[1] * .4)):
                        n = (u[1], -u[0])
                    for i in range(int((L - w_ - .6) / 2) + 1):
                        q, e = ((a[0] + u[0] * k + n[0] * .15, a[1] + u[1] * k + n[1] * .15) for k in (.3 + i * 2, .3 + i * 2 + w_))
                        got = unit(q, e, n, d_, max(d1, d_ * .85))
                        if got:
                            mid = (q[0] + e[0]) / 2, (q[1] + e[1]) / 2
                            fits.append((got[0] * 3 - (math.dist(mid, films) * .3 if films else 0) - min(i * 2, L - w_ - .6 - i * 2) * .05, mid, n, w_, got))
            if fits:
                break
        if not fits:
            continue
        _, mid, n, w_, got = max(fits, key=lambda q: q[0])
        taken.append(got[1])
        units.append((*mid, n, round(w_ - .2, 2), got[0], name))
        films = mid if kinds[name] == "lobby" else films
    for name, (e, n, w, d) in large.items() if own else ():
        front = min((walk.boundary.interpolate(walk.boundary.project(Point(e, n))),), key=lambda q: 0)
        dx, dy = e - front.x, n - front.y
        k = math.hypot(dx, dy)
        u = (dx / k, dy / k)
        a, b = (front.x + u[1] * w / 2 + u[0] * .15, front.y - u[0] * w / 2 + u[1] * .15), (front.x - u[1] * w / 2 + u[0] * .15, front.y + u[0] * w / 2 + u[1] * .15)
        got = unit(a, b, u, d)
        assert got, name
        taken.append(got[1])
        units.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, u, w, got[0], name))
    widths = lv["widths"] if up else m.get("widths") or [11, 9.5, 12.5, 10, 13, 9]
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
    start = m["doors"][0][1] if not up else m["halls"][min(1, len(m["halls"]) - 1)][:2]
    order = sorted((u for u in units if not u[5] and u[3] >= 7.5 and u[4] >= 7.5), key=lambda u: math.dist(u[:2], start))
    names = [s for s in SHOPS if s[0] not in large]
    feeds, others = [s for s in names if s[1] in FEEDS], [s for s in names if s[1] not in FEEDS]
    mix = []
    while feeds or others:
        mix += [q.pop(0) for q in (others, others, others, feeds) if q]
    # The first 27 names keep the shops they had, so nobody of the city has to look for another one.
    first = [s for s in ([] if up or not own else SHOPS[:28]) if s[0] not in large]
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
    if up or not own:  # upstairs many shops are small: whatever is left fits where no table or bed has to
        for u in units:
            if not u[5] and id(u) not in given and later and u[4] >= 6:
                s = next((s for s in later if s[1] in SMALL or s[1] in ("cloth", "bags", "flowers", "toys", "kitchenware")), None)
                if s:
                    given[id(u)] = s
                    later.remove(s)
    given |= {id(u): next(s for s in SHOPS if s[0] == u[5]) for u in units if u[5]}
    world_shops, doors_in, shop_ways, all_seats = {}, [], [], []
    for i, u in enumerate(sorted(units, key=lambda u: math.dist(u[:2], start))):
        x, z = ew(u[0], u[1])
        inwards = ew(u[0] + u[2][0], u[1] + u[2][1])
        F = Frame(p, x, z, way(x - inwards[0], z - inwards[1]))
        i += tone
        s, w, d = given.get(id(u)), u[3], u[4]
        F.floor(2 if s and s[1] in (*FEEDS, "grocery") else 3, (-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d))
        for a0, b0, a1, b1 in ((w / 2, 0, w / 2, d), (w / 2, d, -w / 2, d), (-w / 2, d, -w / 2, 0)):
            F.wall(a0, b0, a1, b1, 4.6, 2)
            p.walls[-1].append(i * 2 + (b0 == b1))  # each shop has a colour, its back wall a stronger one
        F.wall(-w / 2, 0, w / 2, 0, 4.6, 5, 3.0)
        p.shops.append([s[0] if s else "", s[1] if s else "", *p.at(x, z), round(F.f % math.tau, 3), round(w, 2), round(d, 2), i, f"{me}_{SHOPS.index(s) + 1}" if s else ""])
        if not s:
            F.wall(-w / 2, 0, w / 2, 0, 3.0, 6 if i % 3 else 7)
            continue
        gap = 1.5 if w < 16 else 3
        F.wall(-w / 2, 0, -gap, 0, 3.0, 4)
        F.wall(gap, 0, w / 2, 0, 3.0, 4)
        buy, work, more = furnish(F, s[1], w, d, i)
        shop_ways += [[tuple(round(v, 2) for v in F.out(*c)) for c in q] for q in more]
        world_shops[f"{me}_{SHOPS.index(s) + 1}"] = dict(name=s[0], sort=s[1], x=round(x, 2), z=round(z, 2), w=round(w, 1), d=round(d, 1), face=round((F.f + PI) % math.tau - PI, 3), item=s[2], price=s[3], job=s[4], words=s[5].format(s[0]), visit=buy[:12] if up else buy, work=work, **({} if own and SHOPS.index(s) < 28 else {"more": 1}))
        doors_in.append(((u[0], u[1]), (u[0] + u[2][0], u[1] + u[2][1])))
        all_seats += buy
    # The walls of the halls and corridors where no shop is, the outer wall, and the floor.
    fronts = unary_union([LineString([(u[0] - u[2][1] * u[3] / 2, u[1] + u[2][0] * u[3] / 2), (u[0] + u[2][1] * u[3] / 2, u[1] - u[2][0] * u[3] / 2)]).buffer(.5, cap_style=2) for u in units])
    mouths = unary_union([Point(edge).buffer(w / 2 + .1) for _, edge, _, w in street] or [Point(9e5, 0)])
    for g in getattr(walk.boundary.difference(fronts).difference(mouths), "geoms", []):
        c = list(g.coords)
        for a, b in zip(c, c[1:]):
            if math.dist(a, b) > .15:
                p.walls.append([*p.at(*ew(*a)), *p.at(*ew(*b)), 0, 4.8, 3])
    ring = lambda q: [v for c in list(q.exterior.coords)[:-1] for v in p.at(*ew(*c))]
    p.floors.insert(0, [4, *ring(walk)] if not walk.interiors else [4, *ring(walk)])
    holes = [ring(Polygon(i)) for i in walk.interiors]
    # The ways: along the middle of every corridor, with a turning to every shop.
    nodes, holes_in = {}, [Point(e, n).buffer(r - WALKWAY / 2, quad_segs=32) for e, n, r in m["halls"]] if up else []
    lines = []
    for pts, w in along_:
        if not up:
            lines.append((pts, w))
            continue
        rest = LineString(pts).difference(unary_union(holes_in))
        lines += [([tuple(round(v, 2) for v in c) for c in g.coords], w) for g in getattr(rest, "geoms", [rest]) if g.length > .5]
    for e, n, r in m["halls"] if up else []:  # two halves of a ring, so that each has a beginning and an end
        c = [(round(e + math.sin(t * PI / 12) * (r - WALKWAY / 2), 2), round(n + math.cos(t * PI / 12) * (r - WALKWAY / 2), 2)) for t in range(25)]
        lines += [(c[:13], WALKWAY), (c[12:24] + c[:1], WALKWAY)]
    for pts, w in lines + [([out, edge, corner], w) for out, edge, corner, w in street]:
        L = LineString(pts)
        nodes[tuple(pts)] = [L, w, [(L.project(Point(c)), tuple(c)) for c in pts]]
    turns = []

    def join(front, among=None):
        """The point where the way to a door leaves the corridor."""
        best = min(among or nodes.values(), key=lambda q: q[0].distance(Point(front)))
        s = best[0].project(Point(front))
        c = best[0].interpolate(s)
        near = min(best[2], key=lambda q: abs(q[0] - s))
        corner = near[1] if abs(near[0] - s) < 1.2 else (round(c.x, 2), round(c.y, 2))
        best[2].append((s, corner))
        return corner
    if up:  # where the corridors reach the rings
        rings = list(nodes.values())[len(lines) - 2 * len(m["halls"]):]
        for pts, w in lines[:len(lines) - 2 * len(m["halls"])]:
            for c in (pts[0], pts[-1]):
                q = min(rings, key=lambda q: q[0].distance(Point(c)))
                if q[0].distance(Point(c)) < .3:
                    q[2].append((q[0].project(Point(c)), c))
    for front, _ in doors_in:
        turns.append([join(front), front])
    # Furniture of the corridors: benches, plants and small stands in the middle, where nobody walks; pillars between the shops; moving stairs in the halls.
    benches, stands, look, looks, lifts, wells, open_wells = [], [], [], [], [], [], []
    corridors = [LineString([ew(*c) for c in q]) for q, _ in [*ways, *((q, 1) for q in looks)]]
    clear = lambda x, z, far: all(LineString([ew(*c) for c in t]).distance(Point(x, z)) > far for t in turns)
    for e, n, r in m["halls"]:
        x, z = ew(e, n)
        # The corridors leave a hall in some directions. The moving stairs stand in the widest gap between them, the palms in the others.
        out_ = sorted(way(*(q - c for q, c in zip(ew(*b), (x, z)))) % math.tau for pts, _ in (ways if own else m["ways"]) for s in zip(pts, pts[1:]) if LineString(s).distance(Point(e, n)) < 1 for b in s if math.dist(b, (e, n)) > 2)
        gaps = sorted(((b - a) % math.tau or math.tau, a) for a, b in zip(out_, out_[1:] + out_[:1]))[::-1]
        L, away = (9.6, r * .5) if r > 11 else (8, r * .48)
        bar = lambda t: LineString([(x + math.sin(t) * away + math.sin(t + PI / 2) * q, z + math.cos(t) * away + math.cos(t + PI / 2) * q) for q in (-L / 2, L / 2)])
        big, t0 = max(((g, a + g * f) for g, a in gaps for f in (.5, .4, .6, .3, .7)), key=lambda q: (min([LineString([ew(*c) for c in t]).distance(bar(q[1])) for t in turns] + [2.0]) >= 1.9, q[0]))
        if not own:  # on every floor in the same place
            t0 = m.setdefault("turn", {}).setdefault((e, n), t0)
        bx, bz, along = x + math.sin(t0) * away, z + math.cos(t0) * away, t0 + PI / 2
        if not up or lv["k"] < m["floors"] - 1:
            p.items.append(["stairs", *p.at(bx, bz), round(along % math.tau, 3), L, 1.1, 0])
        foot = bx + math.sin(along) * (L / 2 + 1.5), bz + math.cos(along) * (L / 2 + 1.5)
        lifts.append(dict(x=round(foot[0], 2), z=round(foot[1], 2), face=round((along + 2 * PI) % math.tau - PI, 3), pose="stand"))
        here = tuple(round(v, 2) for v in back(*foot))
        if up:
            looks.append([join(here, [q for q in nodes.values() if q[0].distance(Point(e, n)) < r]), here])
            # The hall is open down to the ground floor, but for the bridge that carries the moving stairs. The stairs from the floor below come up beside it.
            strip = LineString([(bx + math.sin(along) * q, bz + math.cos(along) * q) for q in (-r, r)]).buffer(1.9, cap_style=2)
            inner = away - 3.6
            dx, dz = x + math.sin(t0) * inner, z + math.cos(t0) * inner
            half = math.sqrt((r - WALKWAY) ** 2 - inner ** 2)
            landing = LineString([(dx - math.sin(along) * q, dz - math.cos(along) * q) for q in (L / 2 - .1, half + .6)]).buffer(1.6, cap_style=2)
            well = Point(x, z).buffer(r - WALKWAY, quad_segs=8).difference(strip).difference(landing)
            for g in getattr(well, "geoms", [well]):
                if g.area > 6:
                    c = [p.at(*q) for q in list(g.exterior.coords)[:-1]]
                    holes.append([v for q in c for v in q])
                    open_wells.append(holes[-1])
                    p.walls += [[*a, *b, 0, 1.12, 8] for a, b in zip(c, c[1:] + c[:1])]
            p.items.append(["stairs", *p.at(dx, dz), round(along % math.tau, 3), L, 1.1, 1])
            wells.append([*p.at(x, z), r - WALKWAY, lv["k"]])
            for f in (0.5, PI - .5):  # leaning on the rail, looking down
                t = t0 + PI + f - PI / 2
                c = x + math.sin(t) * (r - WALKWAY + .55), z + math.cos(t) * (r - WALKWAY + .55)
                look.append(dict(x=round(c[0], 2), z=round(c[1], 2), face=round((t + 2 * PI) % math.tau - PI, 3), pose="stand"))
                q = tuple(round(v, 2) for v in back(*c))
                looks.append([join(q, [o for o in nodes.values() if o[0].distance(Point(e, n)) < r]), q])
            continue
        looks.append([(e, n), here])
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
    for pts, w in along_:
        for a, b in zip(pts, pts[1:]):
            L, i = math.dist(a, b), 0
            s = 9.0
            while s < L - 8:
                c = (a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L)
                if all(math.dist(c, h[:2]) > h[2] + 3.4 for h in m["halls"]) and all(math.dist(c, LineString([a, b]).interpolate(LineString([a, b]).project(Point(q[0]))).coords[0]) > (4.4 if up else 2.6) for q in doors_in) and all(LineString([edge, corner]).distance(Point(c)) > w + 1 for _, edge, corner, w in m["doors"]):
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
    for (oe, on), edge, corner, w in street:
        x, z = ew(*edge)
        o = ew(oe, on)
        f = way(o[0] - x, o[1] - z)
        p.items.append(["gate", *p.at(x, z), round(f % math.tau, 3), w, 4.2, 0])
        p.items.append(["desk2", *p.at(*ew(edge[0] + (corner[0] - edge[0]) * .3, edge[1] + (corner[1] - edge[1]) * .3)), round(f % math.tau, 3), 2.0, .8, 0])
        if not stands:  # two who watch the main door
            stands += [dict(x=round(x + s * math.cos(f) * (w / 2 - 1.2) - math.sin(f) * 1.4, 2), z=round(z - s * math.sin(f) * (w / 2 - 1.2) - math.cos(f) * 1.4, 2), face=round(f, 3), pose="stand") for s in (1, -1)]
            looks += [[edge, tuple(round(v, 2) for v in back(s["x"], s["z"]))] for s in stands]
    links = [dict(hw=round(w * 5 - 11), p=[tuple(round(v, 2) for v in ew(*c)) for _, c in sorted(set(q))]) for _, w, q in nodes.values()] + [dict(hw=9, p=[tuple(round(v, 2) for v in ew(*c)) for c in t]) for t in turns + looks] + [dict(hw=2, p=q) for q in split(shop_ways)]
    out = ew(*m["doors"][0][0]) if not up else (lifts[len(lifts) > 1]["x"], lifts[len(lifts) > 1]["z"])
    ex, ez = ew(*m["doors"][0][1]) if not up else out
    crowd = [[*p.at(s["x"], s["z"]), s["face"], int(s["pose"] == "sit")] for s in [*benches, *look, *all_seats]] + p.marks + [[*p.at(s["x"], s["z"]), s["face"], 2] for q in world_shops.values() if "more" in q for s in q["work"][:2]]  # 1 sits, 2 works there
    open_ = unary_union([Point(e, n).buffer(r - .5, quad_segs=6) for e, n, r in m["halls"]])
    roof = walk.difference(open_)
    roof = [[ring(g), *(ring(Polygon(i)) for i in g.interiors)] for g in getattr(roof, "geoms", [roof]) if g.area > 2]
    plan = dict(name=lv["name"] if up else m["name"], kind="mall", **(dict(look=m["look"]) if m.get("look") else {}), x=X, z=Z, h=4.8, folk=crowd, roof=roof, floors_up=m["floors"] - (lv["k"] if up else 0), **(dict(wells=wells, open=open_wells) if up else {}), outline=[v for c in list(shape.exterior.coords)[:-1] for v in p.at(*ew(*c))], floors=p.floors, holes=holes, walls=p.walls, items=p.items, shops=p.shops,
                ways=[[round(w, 1), *(v for c in pts for v in p.at(*ew(*c)))] for pts, w in (lines if up else ways)], halls=[[*p.at(*ew(e, n)), r] for e, n, r in m["halls"]])
    world = dict(name=lv["name"] if up else m["name"], area=m["area"], kind="mall", lifts=lifts, **(dict(base=key, floor=lv["k"]) if up else {}), outline=[round(v, 1) for c in list(house.exterior.coords)[:-1] for v in c], x=round(ex, 2), z=round(ez, 2), face=round(way(out[0] - ex, out[1] - ez), 3), door=[round(v, 2) for v in out], doors=[[round(v, 2) for v in (*ew(*edge), *ew(*o))] for o, edge, _, _ in street],
                 visit=benches + look, work=stands, r=round(max(math.dist(c, (0, 0)) for c in shape.exterior.coords)), links=links, shops=world_shops, seats=[])
    return world, plan


def parking(key, houses, k):
    """The level under a mall: lanes and bays for cars and scooters between pillars, and the moving stairs up to the halls."""
    m = MALLS[key]
    X, Z = m["at"]
    house = m.get("house") or next(b for b in houses if b.contains(Point(X, Z)))
    ew = lambda e, n: (X - n, Z - e)
    back = lambda x, z: (Z - z, X - x)
    shape = Polygon([back(*c) for c in house.exterior.coords]).buffer(-1.2, join_style=2)
    shape = shape if shape.geom_type == "Polygon" else max(shape.geoms, key=lambda g: g.area)
    p = Plan(X, Z)
    at = lambda e, n: p.at(*ew(e, n))
    ground = m["lifts"]  # the feet of the stairs of the ground floor: here they come down at the same points
    cores = [Point(back(q["x"], q["z"])).buffer(7.5) for q in ground]
    lanes, items, spots, ways, bays = [], p.items, [], [], []
    if "house" not in m:  # Phoenix has two grids: one along the main building, one along its narrow wing
        a, b = m["ways"][-1][0][0], m["ways"][-1][0][-1]
        tilt = math.atan2(b[1] - a[1], b[0] - a[0]) + PI
        grids = [((0, 0), 0.0, (-86, 172, -72, 84), (-66, 40, 142)), ((a[0], a[1]), tilt, (-190, -20, -45, 30), (-178, -100, -34))]
    else:  # the others one, along the building
        q = list(shape.minimum_rotated_rectangle.exterior.coords)
        i = math.dist(q[0], q[1]) < math.dist(q[1], q[2])
        o, long, wide = ((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2), math.dist(q[i], q[i + 1]) / 2, math.dist(q[i + 1], q[i + 2]) / 2
        n, rows = max(2, round(long / 34) + 1), max(1, int(wide * 2 / 16.6))
        grids = [(o, math.atan2(q[i + 1][1] - q[i][1], q[i + 1][0] - q[i][0]), (-long, long, -(rows - 1) * 8.3, (rows - 1) * 8.3 + 1), [(j / (n - 1) * 2 - 1) * (long - 5) for j in range(n)] if rows > 1 else [])]
    two = "house" not in m
    for grid, (o, turn, span, over) in enumerate(grids):
        u, v = (math.cos(turn), math.sin(turn)), (-math.sin(turn), math.cos(turn))
        xy = lambda s_, t: (round(o[0] + u[0] * s_ + v[0] * t, 2), round(o[1] + u[1] * s_ + v[1] * t, 2))
        side = lambda c: not two or (c[0] < -84 or c[0] < -40 and c[1] < -30 + (c[0] + 84) * -45 / 44) == (grid == 1)
        s0, s1, t0, t1 = span
        cross = [LineString([xy(q, t0 - 9), xy(q, t1 + 9)]) for q in over]
        i = 0
        while t0 + i * 16.6 < t1:
            t = t0 + i * 16.6
            i += 1
            line = LineString([xy(s0, t), xy(s1, t)]).intersection(shape.buffer(-3.2))
            for g in getattr(line, "geoms", [line]):
                if g.length < 14:
                    continue
                c = list(g.coords)
                lanes.append(g)
                n = int(g.length / 24)
                for q in range(n):
                    e_ = g.interpolate((q + .5) / n * g.length)
                    if side((e_.x, e_.y)) and all(l.distance(e_) > 5 for l in cross):
                        w = way(*(j - h for j, h in zip(ew(*c[-1]), ew(*c[0]))))
                        items.append(["arrow", *at(e_.x, e_.y), round((w + (PI if i % 2 else 0)) % math.tau, 3), .9, 3.2, 0])
            for q in range(int((s1 - s0) / 2.6)):
                s_ = s0 + 1.3 + q * 2.6
                for sg in (-1, 1):
                    mid = Point(xy(s_, t + sg * 5.8))
                    box = Polygon([xy(s_ - 1.25, t + sg * 3.35), xy(s_ + 1.25, t + sg * 3.35), xy(s_ + 1.25, t + sg * 8.2), xy(s_ - 1.25, t + sg * 8.2)])
                    if not side((mid.x, mid.y)) or not shape.contains(box) or any(l.distance(box) < 3.2 for l in cross) or any(k_.intersects(box) for k_ in cores):
                        continue
                    f = way(*(j - h for j, h in zip(ew(*xy(s_, t)), ew(mid.x, mid.y))))
                    bays.append((mid, f, box))
                    if q % 3 == 0 and sg > 0:
                        e_ = Point(xy(s_ - 1.3, t + 8.3))
                        if shape.buffer(-.5).contains(e_):
                            items.append(["pillar", *at(e_.x, e_.y), round(f % math.tau, 3), .7, .7, q // 3 + i])
        lanes += [g for l in cross for g in [l.intersection(shape.buffer(-3.2))] for g in getattr(g, "geoms", [g]) if g.length > 14]
    # No lane leads through the stairs.
    stair = unary_union([LineString([back(q["x"] + math.sin(q["face"]) * r, q["z"] + math.cos(q["face"]) * r) for r in (-12.2, .4)]).buffer(3.6, cap_style=2) for q in ground])
    lanes = [g for l in lanes for g in [l.difference(stair)] for g in getattr(g, "geoms", [g]) if g.length > 5]
    # Bays of the second grid may not lie over those of the first.
    free = []
    for mid, f, box in bays:
        if all(box.intersection(o_).area < .3 for _, _, o_ in free) and all(l.distance(box) > 2.6 for l in lanes):
            free.append((mid, f, box))
    luck = lambda i: (i * .61803 + (i * i % 17) * .13) % 1
    for i, (mid, f, _) in enumerate(free):
        n = i % 9 > 6 and (mid.x > 100 if two else i < len(free) * .3)
        items.append(["bay", *at(mid.x, mid.y), round(f % math.tau, 3), 2.5, 4.9, i])
        if n:  # a corner for two-wheelers
            for q in (-.8, 0, .8):
                if luck(i * 3 + q) < .8:
                    items.append(["scooter", *p.at(ew(mid.x, mid.y)[0] + math.cos(f) * q, ew(mid.x, mid.y)[1] - math.sin(f) * q), round((f + (.12 if q else 0)) % math.tau, 3), 0, 0, i + round(q * 2)])
        elif luck(i) < .72:
            items.append(["car", *at(mid.x, mid.y), round((f + (PI if luck(i + 5) < .3 else 0)) % math.tau, 3), 0, 0, i])
        if i % 41 == 7:
            x, z = ew(mid.x, mid.y)
            q = x + math.sin(f) * 3.0, z + math.cos(f) * 3.0
            spots.append(dict(x=round(q[0], 2), z=round(q[1], 2), face=round((f + 2 * PI) % math.tau - PI, 3), pose="stand"))
    lifts = []
    for q in ground:
        lifts.append(dict(q))
        f = q["face"]
        items.append(["stairs", *p.at(q["x"] - math.sin(f) * 6.3, q["z"] - math.cos(f) * 6.3), round(f % math.tau, 3), 9.6, 1.1, 0])
        items.append(["lobby", *p.at(q["x"] - math.sin(f) * 5.6, q["z"] - math.cos(f) * 5.6), round(f % math.tau, 3), *((5.2, 12.0) if two else (4.2, 11.2)), len(lifts)])
    # Everybody walks along the lanes. Where two of them meet there is a corner, and each stair and spot has its way to the nearest one.
    nodes = [[g, [(g.project(Point(c)), tuple(round(v, 2) for v in c)) for c in g.coords]] for g in lanes]
    for i, (g, pts) in enumerate(nodes):
        for h, pts2 in nodes[:i]:
            c = g.intersection(h)
            if c.geom_type == "Point":
                q = round(c.x, 2), round(c.y, 2)
                pts.append((g.project(c), q))
                pts2.append((h.project(c), q))
    # Lanes that hang together. The stairs may cut one off: nobody has to walk there.
    apart = list(range(len(nodes)))
    root = lambda i: i if apart[i] == i else root(apart[i])
    for i, (_, a_) in enumerate(nodes):
        for j in range(i):
            if {c for _, c in a_} & {c for _, c in nodes[j][1]}:
                apart[root(i)] = root(j)
    size = collections.Counter()
    for i, (g, _) in enumerate(nodes):
        size[root(i)] += g.length
    whole = nodes if two else [q for i, q in enumerate(nodes) if root(i) == size.most_common(1)[0][0]]
    core = [LineString([back(q["x"] + math.sin(q["face"]) * r, q["z"] + math.cos(q["face"]) * r) for r in (-12.2, -.6)]).buffer(1.7, cap_style=2) for q in ground]
    more = []
    for q in lifts + spots:
        o = back(q["x"], q["z"])
        straight = lambda w: LineString([o, w[0].interpolate(w[0].project(Point(o)))])
        g, pts = min(whole, key=lambda w: w[0].distance(Point(o)) + (0 if two or q in spots else 99 * any(c_.intersects(straight(w)) for c_ in core)))
        c = g.interpolate(g.project(Point(o)))
        c = round(c.x, 2), round(c.y, 2)
        pts.append((g.project(Point(c)), c))
        more.append([c, (round(o[0], 2), round(o[1], 2))])
    # Only what hangs together with the first stair is a way.
    near = {}
    for _, pts in nodes:
        r = [c for _, c in sorted(set(pts))]
        for c, d in zip(r, r[1:]):
            near.setdefault(c, set()).add(d)
            near.setdefault(d, set()).add(c)
    for c, d in more:
        near.setdefault(c, set()).add(d)
        near.setdefault(d, set()).add(c)
    seen, todo = set(), [more[0][1]]
    while todo:
        c = todo.pop()
        if c not in seen:
            seen.add(c)
            todo += near[c]
    assert all(q[1] in seen for q in more[:len(lifts)]), "a stair of the parking leads nowhere"
    spots = [q for q in spots if tuple(round(v, 2) for v in back(q["x"], q["z"])) in seen]
    links = [dict(hw=9, p=[tuple(round(v, 2) for v in ew(*c)) for _, c in sorted(set(pts))]) for _, pts in nodes if pts[0][1] in seen] + [dict(hw=9, p=[tuple(round(v, 2) for v in ew(*c)) for c in q]) for q in more if q[1] in seen]
    if not two:  # nothing is parked on the way from the stairs to the lane
        foot = unary_union([LineString(q).buffer(1.0) for q in more[:len(lifts)]])
        items[:] = [q for q in items if q[0] not in ("bay", "car", "scooter", "pillar") or Point(back(q[1] + X, q[2] + Z)).buffer(2.4 if q[0] != "pillar" else .8).disjoint(foot)]
    ring = [v for c in list(shape.exterior.coords)[:-1] for v in at(*c)]
    p.floors.append([6, *ring])
    c = list(shape.exterior.coords)
    p.walls += [[*at(*a_), *at(*b_), 0, 3.6, 9] for a_, b_ in zip(c, c[1:])]
    name, one = f"{m['name']}, parking", len(lifts) > 1
    plan = dict(name=name, kind="mall", park=True, x=X, z=Z, h=3.6, folk=[[*p.at(q["x"], q["z"]), q["face"], 0] for q in spots], roof=[], floors_up=1, outline=ring, floors=p.floors, holes=[], walls=p.walls, items=items, shops=[],
                ways=[[3.4, *(v for _, c in sorted(set(pts)) for v in at(*c))] for _, pts in nodes if pts[0][1] in seen], halls=[])
    world = dict(name=name, area=m["area"], kind="mall", base=key, floor=k, lifts=lifts, outline=[round(v, 1) for c in list(house.exterior.coords)[:-1] for v in c], x=lifts[one]["x"], z=lifts[one]["z"], face=lifts[one]["face"], door=[lifts[one]["x"], lifts[one]["z"]], doors=[],
                 visit=spots, work=spots[:2], r=round(max(math.dist(c, (0, 0)) for c in shape.exterior.coords)), links=links, shops={}, seats=[])
    return world, plan


def slim(w, items, most=10):
    """What the server keeps of a mall made by rule: its corridors, and the ways to a few shops near the main door. The other shops and floors are only for those who look, so they cost the server nothing."""
    near, wide = {}, {}
    for q in w["links"]:
        for a, b in zip(q["p"], q["p"][1:]):
            a, b = tuple(a), tuple(b)
            if a != b:
                near.setdefault(a, set()).add(b)
                near.setdefault(b, set()).add(a)
                wide[a, b] = wide[b, a] = max(q["hw"], wide.get((a, b), 0))
    first = tuple(w["door"])
    far, back, todo = {first: 0.0}, {}, [(0.0, first)]
    while todo:
        d, c = heapq.heappop(todo)
        if d > far[c]:
            continue
        for n in near[c]:
            if d + math.dist(c, n) < far.get(n, 1e9) - 1e-6:
                far[n], back[n] = d + math.dist(c, n), c
                heapq.heappush(todo, (far[n], n))
    at = lambda s: min(far, key=lambda c: math.dist(c, (s["x"], s["z"])))
    pieces = [(a, b, LineString([a, b])) for a, b in wide if a < b]

    @functools.cache
    def beside(x, z):
        a, b, l = min(pieces, key=lambda q: q[2].distance(Point(x, z)))
        c = l.interpolate(l.project(Point(x, z)))
        return a, b, (c.x, c.y)

    def edge(s):
        """The piece of way beside a spot, and the point on it from where one steps over to the spot."""
        return beside(s["x"], s["z"])

    def clean(s):
        """True if the way to a spot leads past the furniture, not over it."""
        a, b, c = edge(s)
        way_, c = [(s["x"], s["z"]), c], a if far[a] < far[b] else b
        while c != first and math.dist(c, (s["x"], s["z"])) < 40:
            way_.append(c)
            c = back[c]
        line = LineString([*way_, c])
        for kind, x, z, turn, a, b in items:
            if kind in ("low", "sacks", "case", "rail", "gondola", "potstand", "appliance", "rolls", "rack", "shelf", "till", "counter", "tankstand", "bookrow", "easels", "buckets", "game", "cycle") and math.dist((x, z), (s["x"], s["z"])) < 25:
                u, v = (math.cos(turn) * a / 2, -math.sin(turn) * a / 2), (math.sin(turn) * b / 2, math.cos(turn) * b / 2)
                if line.intersection(Polygon([(x + p * u[0] + q * v[0], z + p * u[1] + q * v[1]) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))])).length > .3:
                    return False
        return True
    order = sorted(w["shops"].items(), key=lambda q: far[at(q[1]["work"][0])])
    order = [(k, q) for k, q in order if q["sort"] not in ("court", "lobby", "screen", "bowl") and any(clean(v) for v in q["visit"]) and clean(q["work"][0])]
    feeds = [q for q in order if q[1]["sort"] in FEEDS][:3]
    others, sorts = [], set()
    for q in order:
        if q[1]["sort"] not in FEEDS and q[1]["sort"] not in sorts and len(others) < most - len(feeds):
            others.append(q)
            sorts.add(q[1]["sort"])
    shops = {k: dict(q, visit=[s for s in q["visit"] if clean(s)]) for k, q in feeds + others}
    shops = {k: dict(q, visit=(sorted(q["visit"], key=lambda s: s["pose"] != "sit")[:3] + [s for s in q["visit"] if s["pose"] != "sit"][:1]) if q["sort"] in FEEDS else q["visit"][:3], work=q["work"][:1]) for k, q in shops.items()}
    seats, stand = [s for s in w["visit"] if s["pose"] == "sit"][:8], [s for s in w["visit"] if s["pose"] != "sit"][:4]
    used = {}
    keep_ = lambda a, b: (used.setdefault(a, set()).add(b), used.setdefault(b, set()).add(a))
    for (a, b), hw in wide.items():
        if hw >= 12:
            keep_(a, b)
    for s in [*seats, *stand, *w["work"], *(s for q in shops.values() for s in (*q["visit"], *q["work"]))]:
        a, b, _ = edge(s)
        keep_(a, b)
        for c in (a, b):
            while c != first:
                keep_(c, back[c])
                c = back[c]
    for c in list(used):  # a corner where nothing turns is none
        if len(used[c]) == 2 and c not in {tuple(d[2:]) for d in w["doors"]}:
            a, b = used[c]
            if LineString([a, b]).distance(Point(c)) < .03 and wide[a, c] == wide[c, b] and b not in used[a]:
                used[a].remove(c), used[b].remove(c)
                keep_(a, b)
                wide[a, b] = wide[b, a] = wide[a, c]
                del used[c]
    # Pieces of way: from a door, an end or a crossing to the next one.
    links, done = [], set()
    ends = [tuple(d[2:]) for d in w["doors"]]
    for a in [*ends, *(c for c in used if len(used[c]) != 2), *used]:
        for b in sorted(used[a]):
            if (a, b) in done:
                continue
            p = [a, b]
            done |= {(a, b), (b, a)}
            while len(used[p[-1]]) == 2:
                n = next(iter(used[p[-1]] - {p[-2]}), None)
                if n is None or (p[-1], n) in done or wide[p[-1], n] != wide[a, b]:
                    break
                done |= {(p[-1], n), (n, p[-1])}
                p.append(n)
            links.append(dict(hw=wide[a, b], p=p))
    return dict(w, shops=shops, visit=seats + stand, links=links, outline=w["outline"])


def walked(known, plans):
    """Lets the city itself walk to every spot of these malls. A planter or a stand in the way is taken out, and a spot behind anything else is given up."""
    from unscriptia.world import layout  # it reads what was just saved
    for k, w in known.items():
        q, start = plans[k], layout.before(k)
        things = [(i, i[1] + q["x"], i[2] + q["z"], math.cos(i[3]), math.sin(i[3]), i[4], i[5]) for i in q["items"] if i[4] and i[5] and i[0] not in ("stairs", "palm", "gate", "desk2", "bed", "seat", "mat", "matting")]
        gone = []

        def blocks(s):
            way_, out = layout.path_between((start["x"], start["z"]), (s["x"], s["z"]))[0], []
            pts = [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for a, b in zip(way_, way_[1:]) for n in [max(1, int(math.dist(a, b) / .1))] for j in range(n + 1)]
            for i, x, z, c, n, a, b in things:
                if sum(abs((u - x) * c - (v - z) * n) < a / 2 + .1 and abs((u - x) * n + (v - z) * c) < b / 2 + .1 for u, v in pts if abs(u - x) < 6 and abs(v - z) < 6) > 3:
                    out.append(i)
            return out

        def good(s):
            b = blocks(s)
            gone.extend(i for i in b if i[0] in ("planter", "kiosk"))
            return all(i[0] in ("planter", "kiosk") for i in b)
        w["visit"] = [s for s in w["visit"] if good(s)]
        w["work"] = [s for s in w["work"] if good(s)]
        for i, p in list(w["shops"].items()):
            p["visit"], p["work"] = [s for s in p["visit"] if good(s)], [s for s in p["work"] if good(s)]
            if not p["visit"] or not p["work"]:
                del w["shops"][i]
        assert w["visit"] and w["work"] and len(w["shops"]) > 5, k
        q["items"] = [i for i in q["items"] if i not in gone]


_MAKE = None  # what the helpers of main() run


def _made(job):
    return _MAKE(job)


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else next((ROOT / "web" / "public" / "city").iterdir())
    suburbs = json.loads((WORLD / "suburbs.json").read_text(encoding="utf8"))
    homes = [dict(h, area=a["id"]) for a in suburbs["areas"] for h in a["homes"]]
    points = {k: (homes[v[0]]["x"], homes[v[0]]["z"]) for k, v in HOUSES.items()} | {k: m["at"] for k, m in MALLS.items()} | {k: (x, z) for k, _, x, z in malls.CITY}
    with tempfile.TemporaryDirectory() as t:
        for x, z in points.values():
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    f = folder / f"{int(x // keep.TILE) + i}_{int(z // keep.TILE) + j}.bin"
                    if f.exists():
                        shutil.copy(f, t)
        tiles = keep.read(t).values()
    houses, roads = [(Polygon(b[2][0]), b[1]) for tile in tiles for b in tile["b"]], [LineString(q[3]) for tile in tiles for q in tile["r"] if len(q[3]) > 1]
    near = lambda q, far: [b if b.is_valid else b.buffer(0) for b, _ in houses if b.distance(Point(q)) < far]
    # The lanes that the people of the city know, for the malls they can walk to.
    more, lanes = json.loads((WORLD / "extra.json").read_text(encoding="utf8"))["lanes"], []
    for a in suburbs["areas"]:
        for g in (a["graph"], more.get(a["id"])):
            n = list(zip(g["n"][::2], g["n"][1::2])) if g else []
            lanes += [(a["id"], LineString([n[i], n[j]])) for i, j, _ in zip(*[iter(g["e"])] * 3) if min(i, j) >= g.get("road", 0)] if g else []
    find = json.loads(gzip.decompress((folder / "find.json").read_bytes()))
    town = lambda x, z: collections.Counter(find["areas"][q[4]][0] for q in find["items"] if math.dist(q[2:4], (x, z)) < 150 and 0 <= q[4] < len(find["areas"])).most_common(1)
    world, plans, rooms = {}, {}, []
    for k in HOUSES:
        world[k], plans[k] = home(k, near(points[k], 3), homes)
    for k in MALLS:
        world[k], plans[k] = mall(k, near(points[k], 3))
        MALLS[k]["lifts"] = world[k]["lifts"]
        world[f"{k}_p"], plans[f"{k}_p"] = parking(k, near(points[k], 3), -1)
        for lv in LEVELS.get(k, ()):
            world[f"{k}_f{lv['k']}"], plans[f"{k}_f{lv['k']}"] = mall(k, near(points[k], 3), lv)
    pool = [*SHOPS, *FIRST, *SECOND, *THIRD]
    only = sys.argv[2:]  # for a try: the names of a few malls

    def make(job):
        """One mall with all its floors."""
        k, name, x, z = job
        known, mine = None, {}
        house, height = min(((b, h) for b, h in houses if b.distance(Point(x, z)) < 25), key=lambda q: q[0].distance(Point(x, z)))
        house = house if house.is_valid else malls.biggest(house.buffer(0))
        c = house.centroid if house.contains(house.centroid) else house.representative_point()
        about = house.buffer(100)
        others = [b if b.is_valid else b.buffer(0) for b, _ in houses if b.distance(about) == 0 and not b.contains(house.representative_point())]
        close = [(a, l) for a, l in lanes if l.distance(house) < 60]
        m, _ = malls.design(k, name, house, (round(c.x), round(c.y)), height, unary_union([l for _, l in close] or [r.intersection(about) for r in roads if r.intersects(about)]), unary_union(others), pool)
        MALLS[k] = m
        w, mine[k] = mall(k, ())
        m["lifts"] = w["lifts"]
        up = []
        for lv in m["levels"]:
            q, mine[f"{k}_f{lv['k']}"] = mall(k, (), lv)
            assert all(math.dist((a["x"], a["z"]), (b["x"], b["z"])) < .02 for a, b in zip(w["lifts"], q["lifts"])), f"the moving stairs of {k} do not meet"
            up.append(dict(id=f"{k}_f{lv['k']}", floor=lv["k"], name=lv["name"]))
        try:
            q, mine[f"{k}_p"] = parking(k, (), -1)
            up.append(dict(id=f"{k}_p", floor=-1, name=q["name"]))
        except (AssertionError, ValueError, KeyError) as e:  # too small for lanes and stairs
            mine.pop(f"{k}_p", None)
            print(k, "has no parking:", e)
        # Somebody of the city can come here if a lane that they know leads to a door, and nothing stands between.
        free = []
        for d in w["doors"]:
            p = Point(d[2:])
            a, l = min(close, key=lambda q: q[1].distance(p), default=(None, None))
            free.append(a if l and l.distance(p) < 60 and not any(b.intersects(LineString([p, l.interpolate(l.project(p))])) for b in [*others, house.buffer(-.2)]) else None)
        if free[0]:
            w["area"] = free[0]
            known = slim(w, [(q[0], q[1] + w_x, q[2] + w_z, *q[3:6]) for q in mine[k]["items"] for w_x, w_z in [m["at"]]])
            for i, a in enumerate(free):  # a door that no lane leads to is only for the eye
                if a != free[0]:
                    for q in known["links"]:
                        if math.dist(q["p"][0], w["doors"][i][2:]) < .02:
                            q["p"] = q["p"][::-1]
            room = dict(id=k, floors=up)
        else:
            room = dict(id=k, name=name, town=(town(x, z) or [("", 0)])[0][0], x=w["x"], z=w["z"], face=w["face"], r=w["r"], outline=w["outline"], doors=w["doors"], floors=up)
        return k, known, mine, room

    global _MAKE
    _MAKE = make
    with multiprocessing.get_context("fork").Pool(4) as pool_:  # each of them for itself, so the order does not matter
        for k, known, mine, room in pool_.imap(_made, [c for c in malls.CITY if not only or c[0] in only]):
            plans |= mine
            rooms.append(room)
            if known:
                world[k] = known
    save = lambda v: (WORLD / "insides.json").write_text(json.dumps(dict(v=v, places=world), separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    save("")
    walked({k: world[k] for k in world if k in {c[0] for c in malls.CITY}}, plans)
    text = {k: json.dumps(v, separators=(",", ":"), ensure_ascii=False) for k, v in plans.items()} | {"rooms": json.dumps(rooms, separators=(",", ":"), ensure_ascii=False)}
    v = hashlib.sha1("".join(text.values()).encode()).hexdigest()[:10]
    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / v).mkdir(parents=True)
    for k, s in text.items():
        (OUT / v / f"{k}.json").write_bytes(gzip.compress(s.encode(), 9, mtime=0))
    save(v)
    for k, q in plans.items():
        w = world.get(k)
        print(k, w["area"] if w else "only to look at", q["name"], "walls", len(q["walls"]), "things", len(q["items"]), "shops", sum(1 for s in q["shops"] if s[0]), "of", len(q["shops"]), "known", len(w.get("shops", ())) if w else 0, "size", len(text[k]) // 1000, "kB")
    print(v)


if __name__ == "__main__":
    main()
