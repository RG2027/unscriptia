"""Turns a name and one sentence into a whole person. Pure code: instant and free."""
import hashlib
import random
import re

SKIN = ["#e2b48c", "#d29c70", "#c58a5c", "#b5794c", "#a2683f", "#8d5834", "#784828", "#613920", "#edc4a0", "#ab7046"]
HAIR = ["#1d1716", "#241b19", "#2f211b", "#3d2a20", "#1a1c24", "#4a3024", "#5c3a26"]
GREY = ["#c9c4bb", "#a9a49c", "#e6e1d6"]
CLOTH = ["#c8432f", "#e07b2c", "#e8ae3c", "#5f8f56", "#2f7f94", "#7a4f94", "#d9698a", "#f3e8d2", "#8a5a3c", "#2f8f84",
         "#2f4a74", "#a33a4e", "#d99a86", "#8fa86a", "#d2b48a", "#3f5a4e"]
WALL = ["#ecd9b8", "#e8b07c", "#d9c7a5", "#b9d0b4", "#e79c86", "#a9cbd2", "#efcf7c", "#dcaebc"]
ROOF = ["#a5503a", "#8f4532", "#b0603c", "#7d4a3a"]
HAIR_STYLES = ["short", "bob", "bun", "long", "curly", "short", "bald", "braids", "ponytail", "sidepart", "topknot", "wavy"]
TOPS = ["kurta", "saree", "kurta", "shirt", "saree", "vest", "dress", "overalls", "shirt", "jacket"]
HATS = ["none", "none", "none", "none", "none", "flatcap", "straw", "headscarf", "topi", "bucket"]
EXTRAS = ["none", "satchel", "scarf", "basket", "backpack", "flower", "none", "none"]

# words in the sentence: what they change
CLUES = [
    (r"teach|professor|tutor|headmaster|headmistress", dict(job="teacher", glasses=True, top="kurta", extra="satchel")),
    (r"reporter|journalis|newspaper|news anchor", dict(job="reporter", top="shirt", extra="satchel")), (r"lawyer|advocate|barrister|attorney|\bjudge\b", dict(job="lawyer", top="coat", top_color="#22222a", extra="satchel")),
    (r"doctor|surgeon|dentist|physician|medic", dict(job="doctor", top="coat", top_color="#f3e8d2", extra="satchel")), (r"nurse|midwife", dict(job="nurse", top_color="#f3e8d2")),
    (r"student|college|exam", dict(job="student", young=True, extra="satchel")), (r"program|software|coder|coding|developer|computer|hacker|startup", dict(job="programmer", glasses=True, top="shirt")),
    (r"poet|poem|poetry|write|writing|writes|novel|author", dict(job="writer", extra="satchel")), (r"sing|musician|music\b|guitar|sitar|tabla|flute", dict(job="singer", top="kurta")),
    (r"tailor|sew|seamstress|cloth|fashion", dict(job="tailor", top="vest")), (r"police|constable|traffic", dict(job="traffic police", top="shirt", top_color="#f3e8d2", hat="flatcap")),
    (r"(?:night )?watchman|(?:night )?guard|security", dict(job="watchman", top="shirt", hat="flatcap")),
    (r"dabba|tiffin|lunch|deliver", dict(job="dabbawala", hat="topi", top="kurta")), (r"boatman|ferry|rower|island", dict(job="boatman", hat="straw", top="vest")),
    (r"paint|artist|mural|graffiti|\bdraws?\b", dict(job="street painter", top="overalls", extra="satchel")), (r"actor|actress|bollywood|stunt|\bhero\b|\bextra\b", dict(job="film extra", top="jacket")),
    (r"\birani|\bchai|\btea\b|gossip", dict(job="chaiwala", extra="apron")),
    (r"vada|pav\b|street food|fry", dict(job="street cook", extra="apron")), (r"bhel|snack|beach", dict(job="bhel seller")),
    (r"bak(er|e|ing)|bread|pastr|cook|chef|soup|coffee|barista|restaurant|café|cafe", dict(job="cook", hat="chef", extra="apron")),
    (r"garden|flower|plant|nature|forest|botan|cricket", dict(job="gardener", hat="straw", extra="flower")),
    (r"farm|fruit|grocer|sell|merchant|trade|shop", dict(job="fruit seller", extra="basket")),
    (r"carpent|build|engineer|invent|tinker|mechanic|wood", dict(job="carpenter", top="overalls")),
    (r"hotel|inn\b|host|guest", dict(job="hotel keeper", top="vest")),
    (r"film|movie|cinema|danc|star\b", dict(job="projectionist", top="jacket")),
    (r"taxi|driv|car\b|racing", dict(job="taxi driver", top="shirt", hat="flatcap")),
    (r"train|porter|travel|station|luggage", dict(job="porter", top="shirt", top_color="#c8432f")),
    (r"book|read|librar|scholar|scien|histor", dict(job="bookseller", glasses=True, top="kurta")),
    (r"clerk|law|politic|mayor|report|detective|spy|account|bank", dict(job="clerk", top="shirt", extra="satchel")),
    (r"fish|sail|boat|captain|pirate", dict(job="fisher", hat="topi", top="vest")),
    (r"clean|sweep|quiet|monk", dict(job="sweeper")),
    (r"\bold\b|elder|retired|grand(ma|pa|mother|father)|ancient", dict(grey=True, stride=.8, speed=1.05, lean=.12)),
    (r"cheer|happy|excit|energ|kind|gentle|warm", dict(calm=True, bounce=1.5, speed=1.5)), (r"young|girl|boy|teen", dict(young=True, bounce=1.4, speed=1.5)),
    (r"shy|sad|lonely|grump|tired", dict(bounce=.6, lean=.13, speed=1.1)),
    (r"proud|brave|noble|strong|bold", dict(lean=-.05, build=1.2, stride=1.12)),
    (r"tall|giant", dict(height=1.13)), (r"small|tiny|short\b", dict(height=.86)),
    (r"beard", dict(beard="full")), (r"moustache|mustache", dict(beard="moustache")), (r"glasses", dict(glasses=True)),
    (r"\bbald\b", dict(hair="bald")), (r"red hair|ginger", dict(hair_color="#a8472a")),
]
TINT = {"red": "#c8432f", "orange": "#e07b2c", "yellow": "#e8ae3c", "golden": "#e8ae3c", "gold": "#e8ae3c", "saffron": "#e8932c", "green": "#5f8f56", "blue": "#2f6f9f", "navy": "#2f4a74", "teal": "#2f8f84",
        "purple": "#7a4f94", "violet": "#7a4f94", "pink": "#d9698a", "maroon": "#8a2f3c", "white": "#f3e8d2", "cream": "#ecdfc4", "brown": "#8a5a3c", "black": "#2b2a30", "grey": "#8d8f94", "gray": "#8d8f94", "silver": "#c4c4c4"}
# What the sentence says about clothes and hair: words, what to put on, and the part that takes the colour. The first match for each part wins.
WEAR = [
    (r"straw hat", dict(hat="straw"), ""), (r"bowler(?: hat)?", dict(hat="bowler"), "hatColor"), (r"beret", dict(hat="beret"), "hatColor"), (r"beanie|woolly hat", dict(hat="beanie"), "hatColor"),
    (r"turban|pagri|pheta", dict(hat="turban"), "hatColor"), (r"headscarf", dict(hat="headscarf"), "hatColor"), (r"cap", dict(hat="flatcap"), "hatColor"), (r"hat", dict(hat="bucket"), "hatColor"),
    (r"scarf|muffler", dict(extra="scarf"), "extraColor"), (r"backpack|rucksack", dict(extra="backpack"), "extraColor"), (r"satchel|shoulder bag", dict(extra="satchel"), ""), (r"basket", dict(extra="basket"), ""),
    (r"apron", dict(extra="apron"), ""), (r"bow ?tie", dict(extra="bowtie"), "extraColor"),
    (r"saree|sari", dict(top="saree"), "top_color"), (r"kurta", dict(top="kurta"), "top_color"), (r"dress|gown|frock", dict(top="dress"), "top_color"), (r"sweater|jumper|cardigan", dict(top="sweater"), "top_color"),
    (r"raincoat|overcoat|coat", dict(top="coat"), "top_color"), (r"jacket|blazer", dict(top="jacket"), "top_color"), (r"waistcoat|vest", dict(top="vest"), "accent"), (r"overalls|dungarees", dict(top="overalls"), "bottomColor"),
    (r"poncho|shawl", dict(top="poncho"), "top_color"), (r"t-?shirt|shirt", dict(top="shirt"), "top_color"),
    (r"skirt", dict(bottom="skirt"), "bottomColor"), (r"shorts", dict(bottom="shorts"), "bottomColor"), (r"jeans", dict(bottom="trousers", bottomColor="#3f5f8a"), "bottomColor"), (r"trousers|pants", dict(bottom="trousers"), "bottomColor"),
    (r"shoes|boots|sandals|slippers", {}, "shoes"), (r"hair|beard|moustache|mustache", {}, "hair_color"), (r"eyes", {}, "eyes"),
]
STYLES = r"(curly|wavy|long|short|braided)(?:,? [\w-]+){0,2} hair|\b(bun|ponytail|braids|plaits?)\b"


def wear(sentence):
    """Clothes, hair and colours that the sentence names."""
    text, out = sentence.lower(), {}
    for words, puts, tinted in WEAR:
        m = re.search(rf"\b(?:(no|without)(?: an?| any)? )?(?:({'|'.join(TINT)})(?:,? [\w-]+){{0,2}}? )?(?:{words})\b", text)
        if not m:
            continue
        if m[1]:
            out.update({k: "none" for k in puts if k in ("hat", "extra")} if not set(puts) & set(out) else {})
            continue
        if set(puts) & set(out):
            continue
        out.update(puts)
        if m[2] and tinted:
            out.update({tinted: TINT[m[2]]} if tinted not in out or tinted in puts else {})
    m = re.search(STYLES, text)
    if m:
        out["hair"] = {"braided": "braids", "plait": "braids", "plaits": "braids"}.get(m[1] or m[2], m[1] or m[2])
    return out


RARE = {"judge", "reporter", "editor", "paper seller", "director", "actor"}  # the city asks for these, or one learns them first (layout.ASKED)
DREAMS = {
    "boatman": ["row to the island and back before sunrise", "own a boat with a proper roof"],
    "dabbawala": ["never lose a single lunch box", "taste every lunch in the city once"],
    "street painter": ["paint one wall that nobody ever paints over", "colour the whole of Bandra, door by door"],
    "film extra": ["speak one line in one film", "be asked for a photo, just once"],
    "chaiwala": ["serve one glass of chai to every person in the city", "own a tea shop with real chairs"],
    "cook": ["invent a dish people cross the city for", "seat every neighbour at one long table"],
    "street cook": ["own a restaurant where the first stall stood", "win over the one customer who never smiles"],
    "bhel seller": ["buy a boat and never sell on sand again", "teach the crows some manners"],
    "fruit seller": ["send a child to a good college", "run the fairest stall in Phool Galli"],
    "carpenter": ["build benches all along Marine Drive", "make something that outlasts them"],
    "hotel keeper": ["see every room full on the same night", "know every person in the lane by name"],
    "bookseller": ["write the true history of this lane", "open a small school on the Maidan"],
    "clerk": ["finish one file completely", "find out one secret worth keeping"],
    "gardener": ["turn the Maidan into a garden", "grow a tree taller than the station"],
    "fisher": ["see what is past the horizon", "tell a story people ask to hear twice"],
    "sweeper": ["be noticed for something good", "find a true friend"],
    "porter": ["ride a train to the last stop, for once", "carry a bag for someone famous"],
    "projectionist": ["make a film about the people in this lane", "see their own name on the big screen"],
    "teacher": ["see one pupil become a teacher", "teach under a real roof one day"],
    "lawyer": ["win one case for somebody who cannot pay", "write a law in words that everybody understands"],
    "actor": ["see my face on a poster at Dadar station", "play one role that nobody forgets"],
    "director": ["make one film that ends without a wedding", "film the whole city in a single shot"],
    "reporter": ["write one story that changes a street", "be there before the fire engine, once"],
    "editor": ["print one day without a single mistake", "write a letter instead of a headline"],
    "paper seller": ["sell the last paper before the first train", "read the whole paper once, in peace"],
    "judge": ["never be wrong about a person", "grow roses, and speak to nobody for a day"],
    "doctor": ["open a clinic that never sends a bill", "sleep eight hours, just once"],
    "nurse": ["see an empty waiting room", "dance at the wedding of someone they once nursed"],
    "student": ["pass the big exam on the first try", "be the first in the family with a degree"],
    "programmer": ["make something their mother can use", "work one whole day without an error"],
    "writer": ["finish the book", "see a stranger on a train read their story"],
    "singer": ["sing for a full theatre", "hear a taxi driver hum their song"],
    "tailor": ["sew a coat for a film hero", "own a shop with a big mirror"],
    "traffic police": ["see one hour without a single horn", "cross the city on nothing but green lights"],
    "watchman": ["see the sunrise from the other side of the city", "guard something truly precious"],
    "taxi driver": ["own a whole row of taxis", "drive all the way to the mountains and back"],
}
PASTS = ["came on a night train with one bag and a phone number that did not work", "left a village by a river after a promise was broken",
         "grew up in this lane, in a room with nine people and one fan", "used to be known for something else, and rarely says what",
         "lost a small shop years ago and still keeps the key", "came to visit an uncle for a week and never went back",
         "was raised by an aunt who counted every coin", "once won a contest nobody here has heard of"]
TRAITS = ["curious", "stubborn", "warm", "wary", "witty", "patient", "restless", "honest", "proud", "gentle", "blunt", "dreamy"]

RESIDENTS = [
    ("Rustom Batliwala", "An old Irani café owner with a full beard who hums while pouring chai and never forgets a debt.", 2),
    ("Zoya Merchant", "A sharp young woman with glasses who writes everything down and wants to print the lane's first newspaper.", 5),
    ("Joseph Pereira", "A tall, shy carpenter who says little and builds too much.", 1),
    ("Savita Pawar", "A cheerful flower seller, and she gives marigolds to people having a bad day.", 3),
    ("Dinkar Koli", "A proud fisherman with a moustache and a story for every scar.", 7),
]

# One person in every suburb of the real map, so that nobody arrives in an empty place.
SUBURBANITES = [
    ("andheri", "Farida Qureshi", "A quick-tongued tailor in a red kurta who sews film costumes and knows every actor's true size.", 11),
    ("jogeshwari", "Baban Gaikwad", "A strong porter with a moustache who can carry six bags and one bad mood.", 4),
    ("rammandir", "Lata Shetty", "A calm nurse with a long braid who works nights and feeds the station cats.", 6),
    ("goregaon", "Kabir Anand", "A restless programmer with round glasses who works beside the exhibition halls and dreams of a quiet village.", 9),
    ("malad", "Meher Daruwala", "A witty bookseller in a green saree who lends more books than she sells.", 2),
    ("kandivali", "Suresh Thakkar", "A cheerful chaiwala in a white shirt who remembers what everybody drinks.", 8),
    ("borivali2", "Aarti Joshi", "A strict but kind teacher who takes her class to the forest every monsoon.", 3),
    ("dahisar", "Imtiaz Shaikh", "A talkative rickshaw driver in a khaki shirt with an opinion on every road.", 12),
    ("miraroad", "Nazneen Khan", "A street cook with gold bangles who wants her kebab rolls to be famous in Colaba.", 5),
    ("bhayandar", "Pandurang Bhoir", "An old man in a white dhoti who worked on the salt pans and sells bhel now.", 7),
    ("naigaon", "Agnes D'Mello", "A gardener in a straw hat who grows jasmine on the island and hums hymns.", 1),
    ("vasai", "Xavier Rodrigues", "A proud carpenter with grey hair who repairs the boats of three villages.", 10),
    ("nallasopara", "Rekha Yadav", "A brave young student with a satchel who takes the first train every morning.", 13),
    ("virar", "Ganpat Vartak", "A patient watchman with a whistle who has seen every last train arrive.", 14),
    ("churchgate", "Nariman Sethna", "A dapper clerk with round glasses who has taken the first train out for thirty years.", 3),
    ("marinelines", "Jhanvi Solanki", "A young writer in a blue kurta who sells her poems to people who watch the sea.", 6),
    ("charniroad", "Mohanlal Zaveri", "A careful tailor with a moustache who sews pearls on wedding blouses.", 9),
    ("grantroad", "Shabnam Sayyed", "A singer with a long braid who knows every song of the old cinemas.", 12),
    ("mumbaicentral", "Tukaram Salunkhe", "A porter in a red shirt who can tell where people come from by their bags.", 4),
    ("mahalaxmi", "Kamla Kanojia", "A strong washerwoman in a yellow saree who dreams of a machine that irons by itself.", 7),
    ("lowerparel", "Vishram Kadam", "An old weaver with white hair who watched the mills turn into towers.", 10),
    ("prabhadevi", "Snehal Mhatre", "A calm nurse with glasses who walks to the temple before every shift.", 13),
    ("dadar2", "Bhausaheb Shinde", "A loud flower seller in a white cap who is awake before the city is.", 1),
    ("matungaroad", "Lakshmi Iyer", "A strict music teacher in a green saree who judges people by their coffee.", 5),
    ("mahim", "Anthony Fernandes", "A fisherman with a grey beard who mends nets and arguments.", 8),
    ("bandra2", "Rhea D'Souza", "A street painter with short hair who wants to cover every grey wall in colour.", 11),
    ("khar", "Harish Ahuja", "A proud cook in a checked shirt who guards the recipe of his aunt.", 2),
    ("santacruz", "Ruksana Pathan", "A witty bookseller with a scarf who reads while the planes pass over her roof.", 14),
    ("vileparle", "Vaman Gokhale", "A patient teacher in a white dhoti who still smells biscuits in the air.", 6),
    ("csmt", "Behram Mistry", "A clerk in a grey jacket who writes down what strangers say under the station clock.", 5),
    ("dadarc", "Vandana Kulkarni", "A brisk flower seller in an orange saree who changes trains with two baskets on her head.", 8),
    ("kurla", "Salim Ansari", "A mechanic with a moustache who can mend anything that has a wheel.", 11),
    ("ghatkopar", "Hetal Vora", "A bookseller with glasses who adds up numbers faster than any machine.", 14),
    ("mulund", "Meenakshi Raman", "A student in a yellow dress who reads her lessons aloud on the morning local.", 2),
    ("thane", "Dattatray Patil", "A gardener in a straw hat who knows the name of every lake.", 5),
    ("dombivli", "Sunanda Chitnis", "A nurse in a white saree who has taken the same crowded train for twenty years.", 8),
    ("kalyan", "Raju Jadhav", "A porter in a red shirt who points lost travellers to the right branch.", 11),
    ("asangaon", "Yamuna Vekhande", "A farmer's daughter in a green saree who sells fruit from the hills.", 14),
    ("vadala", "Gurpreet Sandhu", "A cheerful cook in a blue turban who feeds whoever looks hungry.", 3),
    ("chembur", "Ramesh Kapadia", "An old projectionist who still knows every film that was shot in the lane behind the studio.", 6),
    ("vashi", "Anita Thomas", "A young programmer with a backpack who crosses the creek twice a day.", 9),
    ("belapur", "Shrikant Bhagat", "A patient watchman who guards an office tower and grows chillies on its steps.", 12),
    ("panvel", "Rukmini Mokal", "A tailor in a purple saree who sews flags for the fishing boats.", 4),
]

WISH = re.compile(r"\b(?:(?:wants?|hopes?|longs?|plans?|dreams?|wishes|aims?|tries|trying) (?:of |to )(?:one day )?)([^.,;!?]{4,90})", re.I)


def wish(sentence):
    """The dream, if the sentence already says one."""
    m = WISH.search(sentence)
    if not m:
        return None
    text = re.split(r"\b(?:but|because|while|although)\b", m[1])[0].strip()
    of = re.search(r"\bof $", sentence[:m.start(1)])
    return (f"make a dream come true: {text}" if of else text)[:140]


def apart(a, b):
    """How different two colours are: 0 is the same."""
    rgb = lambda x: [int(x[i:i + 2], 16) for i in (1, 3, 5)]
    return sum(abs(p - q) for p, q in zip(rgb(a), rgb(b)))


def trade(sentence):
    """The job that the sentence names first, if it names one."""
    found = [(m.start(), c["job"]) for p, c in CLUES if "job" in c and (m := re.search(rf"\b(?:{p})", sentence.lower()))]
    return min(found)[1] if found else None


def make(name, sentence, salt=0):
    seed = hashlib.sha256(f"{name.strip().lower()}|{sentence.strip().lower()}|{salt}".encode()).digest()
    r = random.Random(seed)
    said = wear(sentence)
    c, found = dict(said), []
    for pattern, change in CLUES:
        # A job word must start a word: "scar" is no car, and a ghost is no hotel host.
        m = re.search(rf"\b(?:{pattern})" if "job" in change else pattern, sentence.lower())
        if m:
            found.append((m.start() if "job" in change else -1, change))
    # The first job in the sentence wins: a taxi driver who sings drives a taxi.
    for _, change in sorted(found, key=lambda f: f[0]):
        for k, v in change.items():
            c.setdefault(k, v)
    job = c.get("job") or r.choice([j for j in DREAMS if j not in RARE])
    main, second, third = r.sample(CLOTH, 3)
    look = dict(
        height=round(c.get("height", r.uniform(.92, 1.08)), 3), build=round(c.get("build", r.uniform(.86, 1.18)), 3),
        skin=r.choice(SKIN), hair=c.get("hair", r.choice(HAIR_STYLES)),
        hairColor=c.get("hair_color") or r.choice(GREY if c.get("grey") else HAIR),
        beard=c.get("beard", r.choice(["none"] * 5 + ["stubble", "full", "moustache"])),
        eyes=c.get("eyes", r.choice(["#3a2a20", "#4b6b4a", "#3f6585", "#6b4a2a", "#4a4a55"])), eyeSize=round(r.uniform(.85, 1.2), 2),
        nose=round(r.uniform(.7, 1.45), 2), face=round(r.uniform(.92, 1.1), 2), brow=round(r.uniform(-.2, .25), 2),
        cheeks=r.random() < .6, freckles=r.random() < .25, glasses=bool(c.get("glasses", r.random() < .18)),
        top=c.get("top", r.choice(TOPS)), topColor=c.get("top_color", main), accent=c.get("accent", second), bottomColor=c.get("bottomColor", third),
        bottom=c.get("bottom", r.choice(["trousers", "trousers", "skirt", "shorts"])), shoes=c.get("shoes", r.choice(["#3c2a20", "#59402f", "#2f3a40", "#7a3b2c"])),
        hat=c.get("hat", r.choice(HATS)), extra=c.get("extra", r.choice(EXTRAS)))
    look.update({k: c[k] for k in ("hatColor", "extraColor") if k in c})  # otherwise the hat takes the accent colour
    if "bottom" in said and "top" not in said and look["top"] in ("saree", "dress", "kurta", "coat"):
        look["top"] = "shirt"  # a long top would hide the skirt that the sentence asks for
    if "top_color" not in c and apart(look["topColor"], look["skin"]) < 110:  # clothes in the colour of the skin look like no clothes
        look["topColor"] = max([second, third], key=lambda x: apart(x, look["skin"]))
    gait = dict(speed=round(c.get("speed", r.uniform(1.15, 1.45)), 2), stride=round(c.get("stride", r.uniform(.9, 1.1)), 2),
                bounce=round(c.get("bounce", r.uniform(.75, 1.25)), 2), sway=round(r.uniform(.6, 1.4), 2),
                arms=round(r.uniform(.7, 1.3), 2), lean=round(c.get("lean", r.uniform(-.02, .06)), 2),
                phase=round(r.random() * 6.28, 2))
    # A beard nobody asked for should at least suit the rest of the person.
    if "beard" not in c and (c.get("young") or look["hair"] not in ("short", "bald", "sidepart", "curly", "afro") or look["bottom"] == "skirt"
                             or look["top"] in ("dress", "saree") or re.search(r"\b(she|her|woman|lady|mother|aunt|queen|girl)\b", sentence.lower())):
        look["beard"] = "none"
    if look["top"] == "saree":
        look.update(bottom="skirt", hair=look["hair"] if look["hair"] not in ("short", "bald", "sidepart") else "bun", hat="none" if "hat" not in c else look["hat"])
    if re.search(r"\b(he|his|him|boy|father|uncle|grandpa|king|\w*man)\b", re.sub(r"\b(woman|human)\b", "", sentence.lower())):
        if look["top"] in ("saree", "dress") and c.get("top") != look["top"]:
            look.update(top="kurta")
        if look["bottom"] == "skirt" and "bottom" not in said:
            look.update(bottom="trousers", hair=c.get("hair", "short"))
    if c.get("calm"):
        look["brow"] = -abs(look["brow"])
    house = dict(wall=r.choice(WALL), roof=r.choice(ROOF), door=r.choice(CLOTH), shape=r.randrange(4),
                 chimney=r.random() < .75, flowers=r.choice(CLOTH[:7]))
    first = name.strip().split()[0]
    # Hours later than most people. Fishermen and a few others live at night, so the city is never empty.
    owl = round(r.uniform(-2.5, 3.5), 1)
    if r.random() < .1 or job == "fisher" or re.search(r"\b(night|midnight|moonlight|insomni\w+|watchman)\b", sentence.lower()):
        owl = 9.0
    return dict(look=look, gait=gait, house=house, job=job, dream=wish(sentence) or r.choice(DREAMS[job]), traits=r.sample(TRAITS, 3),
                backstory=f"{first} {r.choice(PASTS)}.", owl=owl)


def signature(p):
    k = p["look"]
    return "|".join(str(k[f]) for f in ("skin", "hair", "hairColor", "top", "topColor", "hat", "extra", "beard", "bottom"))


def make_unique(name, sentence, salt, taken):
    for extra in range(60):
        p = make(name, sentence, salt + extra * 1000)
        if signature(p) not in taken:
            break
    return p
