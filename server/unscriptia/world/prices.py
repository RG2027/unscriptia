"""What things cost in Mumbai, in rupees, and how the coins of the first years became rupees.

The prices are those of ordinary shops, stalls and markets of the city in 2026. A shop in the map says how dear it is beside others that sell the same (p, from 1 to 20), and that moves its price a little.
Fares and fines follow the real ones: the tickets of the suburban railway, BEST and metro line 1, the meter of a rickshaw (hire.py), 500 rupees for riding without a ticket, 200 for litter.
No model is ever asked here.
"""
import re

COIN = 100  # so many rupees a coin became, when the city went over to rupees
SMALL, ENTRY = 10, 60  # and so many where a price was only ever small change: what somebody's own stall sells; and for the entry of an event

REAL = {
    # --- to eat and to drink ---
    "chai": 12, "cutting chai": 12, "platform tea": 10, "ginger chai": 15, "masala chai": 20, "irani chai": 25, "herbal tea": 60, "coffee": 60, "cold coffee": 120, "cappuccino": 180, "iced latte": 220, "mocha": 220, "espresso": 130,
    "vada pav": 20, "samosa": 20, "khari": 30, "nankhatai": 40, "fresh pav": 24, "brun maska": 50, "bun maska": 50, "farsan": 50, "papad": 30, "bhel": 50, "sev puri": 60, "grilled corn": 40, "popcorn masala": 50, "sweet supari": 10,
    "poha": 35, "idli": 50, "dosa": 90, "masala dosa": 110, "appam": 120, "misal": 90, "misal pav": 100, "pav bhaji": 160, "paratha": 120, "sandwich": 80, "frankie": 90, "kathi roll": 130, "momos": 90, "noodles": 170, "fried rice": 190,
    "schezwan rice": 180, "tawa pulao": 160, "chole kulche": 130, "dal pakwan": 100, "litti chokha": 100, "puran poli": 50, "undhiyu": 150, "thukpa": 200, "naan": 60, "thali": 150, "fish": 180, "fish thali": 300, "fish curry": 320, "prawn curry": 420,
    "karimeen": 450, "vindaloo": 350, "biryani": 250, "dum biryani": 300, "berry pulao": 480, "haleem": 260, "seekh kebab": 240, "galouti kebab": 380, "pepper chicken": 340, "rogan josh": 420, "smoked pork": 400, "sizzler": 480, "pizza": 300,
    "paneer pizza": 350, "sarson ka saag": 240, "dal baati": 250, "mirchi ka salan": 220, "buffet dinner": 900, "hotel dinner": 700, "tiffin": 90, "soup": 100, "bread": 40, "raita": 60,
    "fruit": 50, "mango": 60, "coconut water": 60, "juice": 70, "nimbu paani": 25, "sugarcane juice": 25, "kokum sherbet": 35, "lassi": 60, "falooda": 120, "kulfi": 50, "barf gola": 40, "ice cream": 80, "sitaphal ice cream": 110,
    "cake": 120, "mawa cake": 50, "jalebi": 50, "mithai": 150, "laddoo": 30, "gulab jamun": 40, "shrikhand": 90, "vegetables": 80, "fresh fish": 250, "pickle": 90, "spices": 80, "chilli powder": 60, "tea leaves": 140, "almonds": 280, "saffron": 350,
    # --- to wear ---
    "saree": 1500, "silk saree": 6500, "paithani saree": 12000, "patola saree": 9000, "temple border saree": 5500, "lehenga": 4500, "sherwani": 6000, "achkan": 4500, "jodhpuri suit": 7000, "wedding turban": 1200, "evening gown": 3500, "black dress": 1800,
    "kurta": 700, "chikan kurta": 1100, "indigo kurta": 950, "khadi shirt": 900, "mulmul kurti": 600, "salwar suit": 1100, "shirt": 650, "white shirt": 750, "cotton shirt": 600, "formal shirt": 900, "T-shirt": 350, "star T-shirt": 450, "tie-dye top": 400,
    "jeans": 1100, "linen trousers": 1200, "joggers": 700, "shorts": 350, "printed skirt": 650, "jacket": 1600, "waistcoat": 1400, "sweater": 900, "raincoat": 700, "pyjamas": 450, "nightdress": 400, "lungi": 250, "dhoti": 400, "gamcha": 120,
    "children's clothes": 500, "baby clothes": 350, "school uniform": 800, "shawl": 900, "phulkari shawl": 1300, "tussar stole": 1100, "dupatta": 350, "bandhani dupatta": 550, "muffler": 250, "belt": 400, "chappals": 350, "sandals": 600, "slippers": 200,
    "gumboots": 500, "boots": 2200, "leather shoes": 2000, "running shoes": 2500, "football boots": 1800, "school shoes": 700, "baby shoes": 300, "dancing shoes": 900, "heels": 1300, "mojaris": 700, "embroidered juttis": 650, "sunglasses": 450,
    "reading glasses": 500, "sun hat": 300, "bag": 700, "purse": 500, "potli": 250, "backpack": 1200, "travel bag": 1800, "suitcase": 3200, "lunch bag": 300, "watch": 1500,
    "bangles": 120, "bindis": 30, "gajra": 30, "earrings": 900, "nose ring": 450, "silver ring": 900, "anklet": 800, "pearl string": 2200, "kundan necklace": 3500, "gold chain": 60000,
    # --- for body and face ---
    "haircut": 150, "shave": 60, "beard trim": 80, "hair wash": 200, "head massage": 150, "foot massage": 400, "steam bath": 500, "mehndi": 200, "stage make-up": 600, "face pack": 120, "kajal": 90, "nail paint": 100, "rose water": 60,
    "sandalwood paste": 120, "perfume": 600, "night perfume": 900, "deodorant": 220, "soap": 45, "toothbrush": 30, "medicine": 120, "vitamins": 300,
    # --- for the house ---
    "cushion": 300, "swing cushion": 450, "pillow": 350, "bolster": 400, "quilt": 1200, "bedsheet": 700, "curtain": 600, "rug": 1800, "dhurrie": 1100, "table lamp": 800, "desk lamp": 700, "wall clock": 450, "alarm clock": 300, "photo frame": 250,
    "wooden stool": 900, "woven stool": 800, "table fan": 1400, "ceiling fan": 1900, "air cooler": 6500, "radio": 1200, "remote control": 200, "steel tiffin": 400, "lunch box": 300, "pressure cooker": 1600, "mixer jar": 600, "copper jug": 900,
    "clay pot": 250, "clay cups": 120, "clay lamp": 40, "cloth by the metre": 180, "sewing thread": 20, "wood": 200,
    # --- to play, to read, to make ---
    "book": 350, "novel": 300, "comic": 90, "magazine": 80, "poetry book": 250, "guide book": 300, "train guide": 40, "bus ticket guide": 30, "notebook": 50, "fountain pen": 250, "paint box": 300, "birthday card": 60, "stamps": 20, "origami paper": 80,
    "print": 400, "film poster": 250, "warli painting": 1200, "portrait": 500, "couple portrait": 700, "signed photo": 200, "costume photo": 300, "passport photo": 60, "camera film": 700, "tripod": 900, "trophy": 500, "gift box": 250, "balloon": 20,
    "cricket bat": 1500, "bicycle bell": 100, "bicycle lamp": 250, "shuttlecocks": 180, "skipping rope": 120, "yoga mat": 600, "chess set": 400, "board game": 600, "puzzle cube": 200, "lagori set": 200, "kite": 30, "rag doll": 300, "string puppet": 250,
    "toy": 300, "toy train": 800, "film toy": 400, "video game": 1500, "game controller": 1400, "keyboard": 900, "headphones": 1200, "speaker": 1800, "charger": 350, "phone charger": 350, "phone cover": 200, "recharge card": 199, "SIM card": 100,
    "drum": 2500, "tabla": 4500, "flute": 500, "sitar strings": 300, "snooker cue": 1500, "globe": 600, "coin box": 100, "rangoli colours": 50, "marigolds": 40, "lotus": 20, "tulsi plant": 60, "bonsai": 900, "goldfish": 60, "dog biscuits": 120,
    # --- an hour of pleasure ---
    "film ticket": 220, "play ticket": 400, "open mic ticket": 250, "boat ride": 260, "toy train ride": 40, "play zone ticket": 300, "soft play ticket": 400, "ball pit ticket": 250, "maze ticket": 200, "trampoline ticket": 500, "arcade game": 100,
    "arcade coins": 100, "game tokens": 200, "pinball game": 80, "driving game": 150, "racing game": 150, "laser game": 350, "air hockey game": 150, "bowling game": 350, "karaoke hour": 400, "table tennis hour": 200, "dance class": 400, "gym pass": 300,
}
TRAIN = ((10, 5), (35, 10), (65, 15), (90, 20), (115, 25), (1e9, 30))  # second class: up to so many kilometres, rupees
METRO = 30  # line 1, Andheri to Ghatkopar
BUS = 10  # BEST, up to five kilometres
PILLION = (15, 10.27)  # the back seat of a scooter: the first kilometre and a half, and each further one


def pillion(metres):
    """What the back seat of a scooter costs."""
    return round(PILLION[0] + max(0, metres / 1000 - 1.5) * PILLION[1])


def even(n):
    """A price as it stands on a board: no odd rupees."""
    step = 1 if n < 30 else 5 if n < 100 else 10 if n < 500 else 50 if n < 3000 else 100
    return max(1, round(n / step) * step)


def of(item, p=None, usual=None):
    """Rupees for a thing. p: how dear the shop is, by the scale of the map. usual: what the same costs elsewhere on that scale."""
    base = REAL.get(item)
    if base is None:
        return even(max(1, p or 3) * SMALL)
    return even(base * max(.7, min(1.4, 1 + .12 * (p - usual)))) if p and usual else base


def rs(n):
    """Rupees as people in India write them: 1,20,000."""
    n = round(n)
    head, tail = divmod(abs(n), 1000)
    if not head:
        return f"{'-' * (n < 0)}₹{tail}"
    out = f"{tail:03d}"
    while head > 99:
        head, two = divmod(head, 100)
        out = f"{two:02d},{out}"
    return f"{'-' * (n < 0)}₹{head},{out}"


_COINS = re.compile(r"\b(\d{1,6}) (more )?coins?\b")


def told(text):
    """What was said or written in coins, in the money of today."""
    if "coin" not in text:
        return text
    return re.sub(r"(?<!arcade )\bcoins\b", "rupees", _COINS.sub(lambda m: rs(int(m[1]) * COIN) + (" more" if m[2] else ""), text))


def retold(x):
    """All the words in a piece of the world."""
    return told(x) if isinstance(x, str) else [retold(v) for v in x] if isinstance(x, list) else {k: retold(v) for k, v in x.items()} if isinstance(x, dict) else x


def worth(x):
    """What somebody is just about to pay: the amounts in the steps that wait."""
    if isinstance(x, list):
        return [worth(v) for v in x]
    return {k: v * COIN if k in ("amount", "price", "cost", "full", "claim") and isinstance(v, int) else worth(v) for k, v in x.items()} if isinstance(x, dict) else x


def event(type_, d):
    """An event from the time of the coins, as the log shows it today."""
    if type_ in ("model_reply", "mind", "agent_added"):
        return d
    d = retold(worth(d))
    if type_ == "offence" and "fine" in d:
        d["fine"] *= COIN
    if type_ == "project" and d.get("project"):
        d["project"]["coins"] *= COIN
    return d
