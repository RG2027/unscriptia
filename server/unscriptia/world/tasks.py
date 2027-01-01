"""What an owner asks an agent to do. The agent goes after it until it is done, and says so.

The words become a few plain steps, once. From then on code works at them, without any model: go there, earn the money, wait until the shop opens, try again.
Only hunger, sleep and an empty purse come first. When something cannot be done, the owner is told why.
"""
import math
import re

from . import kit, layout, life, prices, referee, social, state
from .prices import rs

DAYS = {"go": 4, "meet": 5, "eat": 2, "sleep": 2, "rest": 2, "attend": 8, "buy": 6, "give": 8, "work": 6, "try": 4, "agree": 4}  # town days until somebody gives up; anything else takes longer
LONG = 40
MOST = 200000  # rupees: more than that is nobody asked to earn or to save
GIVE_UP = 14  # failures without any progress
ASK = re.compile(r"^(?:please|pls|hey|hi|ok|okay|now|so|and|then|also|just|try to|try and|can you|could you|will you|would you|i want you to|you should|you must|you have to|you need to|go and|go ahead and|your task is to|your task:?|task:?|kindly|first|next|finally)\b[\s,:]*", re.I)
STOP = re.compile(r"^(?:stop|cancel|never ?mind|forget (?:it|that|the task|about it)|leave it|drop (?:it|the task)|do whatever you (?:want|like)|be free|ruk ja\w*|rehne do|chhod do)\b", re.I)
QUESTION = re.compile(r"^(?:who|what|where|when|why|how|which|tell me|(?:are|is|do|does|did|have|has|was|were) (?:you|i|we|they|he|she|it|the|your|there|this|that)\b)", re.I)
WORDS_FOR = {"two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "hundred": 100}
ANYONE = r"(?:some ?(?:one|body)|any ?(?:one|body)|an? |the (?:person|one|love|man|woman)|whoever|who|new|your|my|people|with|them|him|her|\w* ?neighbou?r)"
JOB_WORDS = {"programmer": r"programmer|coder|(?:software )?(?:developer|engineer)", "doctor": r"doctor|surgeon", "lawyer": r"lawyer|advocate|barrister", "nurse": r"nurse", "reporter": r"reporter|journalist|news anchor", "editor": r"editor", "paper seller": r"(?:news)?paper (?:seller|vendor)", "teacher": r"teacher|professor", "cook": r"cook|chef", "taxi driver": r"(?:taxi |cab |rickshaw |auto |car )?driver",
             "tailor": r"tailor|fashion designer", "carpenter": r"carpenter", "street painter": r"painter|artist", "singer": r"singer|musician", "writer": r"writer|author|poet", "chaiwala": r"chai ?wala|tea seller", "clerk": r"clerk|accountant|office worker",
             "gardener": r"gardener|farmer", "actor": r"actor|actress|film star|hero(?:ine)?", "director": r"(?:film |movie )director", "film extra": r"film extra", "watchman": r"watchman|security guard|guard", "traffic police": r"traffic police|police ?(?:man|officer)?|cop"}
BUILD_WORDS = [("shop", r"shop|store|bakery|restaurant|caf[eé]|hotel|dukaan|boutique|salon|pharmacy"), ("stall", r"stall|cart|thela|tapri|dhaba|kiosk|food truck"), ("newsstand", r"news ?stand|newspaper"), ("workshop", r"workshop|garage|factory"), ("school", r"school|academy|coaching class"),
               ("gallery", r"gallery"), ("stage", r"stage|theat(?:re|er)"), ("garden", r"garden"), ("pavilion", r"pavilion|shelter|clinic"), ("bench", r"bench"), ("sign", r"\bsign\b|signboard"), ("statue", r"statue|monument"), ("lamp", r"lamp|street ?light"), ("flowers", r"flower"),
               ("tree", r"\btrees?\b"), ("noticeboard", r"notice ?board"), ("table", r"\btable\b"), ("club", r"\bclub\b|\bunion\b")]
ITEM_WORDS = [("chai", r"\btea\b|\bchai\b"), ("coffee", r"coffee|caf[eé]"), ("bread", r"bakery|bread|pav\b"), ("cake", r"cakes?"), ("pie", r"\bpies?\b"), ("soup", r"soup"), ("juice", r"juice"), ("dosa", r"dosa|south indian"), ("idli", r"idli"), ("biryani", r"biryani"), ("samosa", r"samosa|snacks?"),
              ("vada pav", r"vada ?pav"), ("kulfi", r"kulfi|ice ?cream"), ("lassi", r"lassi"), ("fruit", r"fruits?|vegetables?"), ("flowers", r"flowers?"), ("book", r"books?"), ("clothes", r"clothes|clothing|boutique|dress\w*|saree?s?"), ("newspaper", r"newspaper"), ("medicine", r"pharmacy|medicines?"), ("tiffin", r"tiffin|lunch")]
EVENTS = r"laughter club|carrom|chess|party|cricket(?: match)?|tournament|festival|fair|mela|wedding|match|concert|event|celebration|new year|diwali|holi|ganpati|ganeshotsav|eid|christmas|navratri|garba|dahi handi|gudi padwa|sankranti"
EVENT_SAY = {"cricket": "a cricket match", "festival": "the festival"}
HOLD = r"party|cricket match|tournament|concert|gathering|get[- ]together|supper|dinner|picnic|meeting|event|fair|song evening|music evening|story evening|celebration|match"
STEP = dict(op="create", kind="", name="", person="", target="", text="", item="", amount=0, color="", minutes=0)


def q(kind, target="", amount=0, **more):
    return dict(kind=kind, target=target, amount=amount, **more)


def tidy(words):
    w = re.sub(r"\s+", " ", words).strip(" .!,")
    while m := ASK.match(w):
        w = w[m.end():]
        if not w:
            break
    return w


def number(w, default=0):
    """The first number of a wish. 1,500 and ₹1500 are one number, and whoever still speaks of coins means a hundred rupees for each."""
    m = re.search(r"(?<![\d.])(\d{1,3}(?:,\d{2,3})+|\d{1,6})(?!\d)( coins?\b)?", w)
    return min(MOST, int(m[1].replace(",", "")) * (prices.COIN if m[2] else 1)) if m else next((WORDS_FOR[x] for x in re.findall(r"[a-z]+", w) if x in WORDS_FOR), default)


def called(raw):
    """The name that follows "called" or stands in quotes."""
    m = re.search(r"(?:\bcalled|\bnamed|\bwith the name|\bthat says)\s+[\"'“‘]?([^\"'”’.,;]{2,40})", raw, re.I) or re.search(r"[\"“]([^\"”]{2,40})[\"”]", raw)
    return re.split(r"\s+(?:at|in|near|on|for|which|where|that|and)\s", m[1].strip())[0].strip()[:40] if m else ""


def area_in(w):
    """A part of the city that is named in these words, the longest name first."""
    names = sorted(((x["name"].lower(), k) for k, x in layout.AREA.items()), key=lambda n: -len(n[0]))
    return next((k for n, k in names if re.search(rf"\b{re.escape(n)}\b", w)), None)


NAMES_OF = {}
for _k, _p in layout.PLACES.items():
    if "trade" in _p and " " not in _p["name"]:  # "Garden" or "Azad" on a board in a side street is not what these words mean
        continue
    NAMES_OF.setdefault(_p["name"].lower(), []).append(_k)
_LONGEST = sorted(NAMES_OF, key=lambda n: -len(n))
STYLES = {"beach": ["beach", "juhu", "dadar_beach"], "sea": ["promenade", "beach", "juhu"], "marine drive": ["promenade"], "sea wall": ["promenade"], "cinema": ["cinema"], "market": ["market", "bazaar"], "bookshop": ["books"], "gateway": ["gateway"], "film city": ["studio"], "national park": ["forest"],
          "chowpatty": ["beach"], "azad maidan": ["maidan"], "shivaji park": ["park"], "bandstand": ["bandstand"], "phoenix": ["phoenix"], "phoenix mall": ["phoenix"], "market city": ["phoenix"], "marketcity": ["phoenix"], "food court": ["phoenix_f2_1"], "bowling": ["phoenix_f3_8"], "multiplex": ["phoenix_f3_1"]}
KINDS_OF_PLACE = {"park": "_park", "garden": "_park", "temple": "_temple", "mandir": "_temple", "station": "_station", "mall": "_mall", "college": "_college", "school": "_school", "hospital": ("_ward", "_clinic"), "clinic": "_clinic", "police station": "_police", "tea stall": "_chai", "office": ("_desk", "_office")}


def mall_in(w, at, area, by_name=False):
    """The mall that these words mean: by a word of its name, by its part of the city, or the next one if there is one within an hour on foot."""
    has, far = lambda n: re.search(rf"\b{re.escape(n)}\b", w), lambda k: layout.apart((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), at)
    mall = has("mall") or has("malls")
    named = [k for k in layout.MALLS if any(has(t) and (mall and not by_name or not area_in(t)) for t in re.findall(r"[a-z]{4,}", layout.PLACES[k]["name"].lower()) if t not in ("mall", "city", "little", "world", "center"))]
    here = named or [] if by_name else named or [k for k in layout.MALLS if mall and (layout.PLACES[k]["area"] == area if area else far(k) < 4000)]
    both = [k for k in here if area and layout.PLACES[k]["area"] == area]
    return min(both or here, key=far, default=None)


def place_in(w, at):
    """The place that these words name. Of several with one name the closest. A part of the city means its station."""
    near = lambda ks: min(ks, key=lambda k: layout.apart((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), at))
    if w.strip() in layout.PLACES:
        return w.strip()
    has = lambda n: re.search(rf"\b{re.escape(n)}\b", w)
    area = area_in(w)
    if has("mall") and (mall := mall_in(w, at, area, by_name=True)):  # before a stall that has the name of the mall behind it
        return mall
    if n := next((n for n in _LONGEST if len(n) > 3 and has(n)), None):
        return near(NAMES_OF[n])
    if mall := mall_in(w, at, area):
        return mall
    for n, end in sorted(KINDS_OF_PLACE.items(), key=lambda x: -len(x[0])):
        if has(n):
            here = [k for k in layout.PLACES if k.endswith(end) and (not area or layout.PLACES[k]["area"] == area)]
            if here:
                return near(here)
    if n := next((n for n in sorted(STYLES, key=len, reverse=True) if has(n)), None):
        return near([k for k in STYLES[n] if k in layout.PLACES])
    if area:
        return next((k for k in (f"{area}_station", f"{area}_street") if k in layout.PLACES), None)
    words = [x for x in re.findall(r"[a-z]{4,}", w) if x not in ("take", "walk", "train", "with", "from", "that", "place", "there", "home", "visit", "road", "near", "mumbai", "then")]
    found = [k for n, ks in NAMES_OF.items() for k in ks if words and all(x in n for x in words) and layout.PLACES[k].get("inside", k) == k]  # a shop in a mall only by its whole name: there are hundreds
    return near(found) if found else None


def person_in(s, a, w, at):
    """Somebody who is named in these words: the whole name first, then a first name, the nearest first."""
    people = [o for o in s["agents"].values() if o["id"] != a["id"] and not o.get("hidden")]
    far = lambda o: layout.apart(layout.act_at(o["act"]), at)
    has = lambda n: re.search(rf"\b{re.escape(n)}\b", w)
    whole = [o for o in people if has(o["name"].lower())]
    return min(whole or [o for o in people if len(o["name"].split()[0]) > 2 and has(o["name"].lower().split()[0])], key=far, default=None)


def job_in(w):
    return next((j for j in sorted(layout.JOBS, key=len, reverse=True) if re.search(rf"\b{re.escape(j)}\b", w)), None) or next((j for j, p in JOB_WORDS.items() if re.search(rf"\b(?:{p})\b", w)), None)


def one(s, a, raw, at):
    """One plain order as a list of steps, or None if the words are not clear."""
    raw = tidy(raw)
    w = raw.lower()
    if not w or QUESTION.match(w):
        return None
    has = lambda p: re.search(rf"\b(?:{p})\b", w)
    n = number(w)
    who = lambda: person_in(s, a, w, at)
    on = [m for m in s["meetings"].values() if s["t"] < m["until"]]
    plays = lambda kind: dict(play=True) if kind in ("cricket", "tournament", "match") and has(r"play|bat|bowl|enter|compete|take part|participate|khel\w*") and not has(r"watch|see|cheer") else {}
    if m := has(r"go|join|attend|visit|play|watch|see|enjoy|enter|take part|celebrate|head|be at") and next((m for m in on if len(m["name"]) > 5 and m["name"].lower() in w), None):
        return [q("attend", m["id"], name=m["name"], play=bool(plays(m["kind"])))]
    if has(r"pay (?:off |back )?(?:your |all |the |my )*(?:debts?|loans?|dues)|clear (?:your |the )*debts?"):
        return [q("debt")]
    if has(r"marry|get married|wedding with|shaadi|find a (?:wife|husband|partner|spouse)|propose"):
        o = who()
        if not o and (m := re.search(r"\b(?:marry|propose to|married to)\s+(.+)", w)) and not re.match(ANYONE, m[1]):
            return None  # nobody of that name lives here
        return [q("marry", o["id"] if o else "")]
    if has(r"have (?:a |one |some )?(?:child|children|baby|kids?)|start a family|raise a family"):
        return [q("child")] if (a["family"] or {}).get("partner") else [q("marry"), q("child")]
    if m := has(rf"(?:host|hold|organi[sz]e|throw|arrange|plan|put on|give) (?:an? |the |some )?(?:[\w-]+ ){{0,3}}(?:{HOLD})"):
        price = number((re.search(r"(?:entry|ticket|price|fee|for)[^\d]{0,14}\d+(?= ?(?:coins?|rupees?|rs|each|a head|per))|(?:entry|ticket|price|fee)[^\d]{0,14}\d+", w) or [""])[0])
        return [q("host", place_in(re.split(r"\b(?:at|in|on|near)\b", w, maxsplit=1)[-1], at) if re.search(r"\b(?:at|in|on|near)\b", w) else "", min(price, 2000), text=raw[:100], name=called(raw))]
    if has(r"(?:buy|get|own|purchase) (?:yourself |you |me )?(?:an? |the |some |your (?:own )?|my )?(?:\w+ )?(?:flat|house|apartment|home|1 ?bhk|2 ?bhk)"):
        return [q("home", area_in(w) or "")]
    if has(r"(?:buy|get|own|purchase|invest in) (?:an? |the |some )?(?:piece of |plot of )?(?:\w+ )?(?:land|plot|property|zameen)"):
        return [q("land", area_in(w) or "")]
    mine = any(x["owner"] == a["id"] and x["item"] for x in s["things"].values())
    if has(r"(?:expand|grow|enlarge|upgrade|bigger)") and has(r"shop|stall|business|store|caf[eé]|bakery|restaurant"):
        return [q("expand", "", 2)] if mine else [*shop(raw, w, a), q("expand", "", 2)]
    if has(r"open|start|begin|launch|run|set up|build|construct|put up|plant|make|create|own") and has(r"big business|large business|business empire"):
        return ([] if mine else shop(raw, w, a)) + [q("learn", "business"), q("expand", "", 3)]
    if has(r"(?:open|start|launch|set up|run|build|construct|put up|plant|create|make|own)") and (built := building(raw, w)):
        return [built]
    if has(r"(?:open|start|launch|set up|run) (?:an? |your (?:own )?|my |some )?(?:small |own |new )*business"):
        return shop(raw, w, a)
    if m := re.search(r"\b(?:give|pay|send|lend|donate|gift)\b.*", w):
        o = who()
        if o and n:
            return [q("give", o["id"], n)]
    if has(r"(?:earn|make|kama\w*)") and (n or has(r"money|coins|rupees|paise|paisa|rich")) and not has(r"friends?"):
        return [q("earn", "", n or 1500)]
    if has(r"(?:save|collect|gather|have|jama)") and (n or has("save (?:some |up )?(?:money|coins|rupees)")) and (has(r"coins?|money|rupees|savings?") or has("save")):
        return [q("save", "", n or 3000)]
    if has(r"get rich|become rich|be rich|become a millionaire"):
        return [q("save", "", 12000)]
    course = life.course_named(w)
    if has(r"learn|study|enrol\w*|course|degree|diploma|certificate|seekh\w*|padh\w*|train as|go to (?:school|college)|graduate|get educated|attend (?:school|college|classes)") and not has(r"open|start"):
        j = job_in(w)
        c = (life.FOR_JOB.get(j) if j else None) or course or life.FOR_JOB.get(a["job"]) or "computers"
        return [q("learn", c)]
    if has(r"become|be|work as|get (?:a |the )?job (?:as|of)|job as|change (?:your )?(?:job|trade|career)|switch to") and (j := job_in(w)):
        return [q("job", j)]
    if has(r"get driving|driving licen[cs]e"):
        return [q("learn", "driving")]
    o = who()
    if has(r"friends?|befriend|dost\w*"):
        if not o and (m := re.search(r"\b(?:friends? with|befriend)\s+(.+)", w)) and not re.match(ANYONE, m[1]):
            return None
        if o or has(r"friends? with|befriend|be friends|become friends"):
            return [q("friend", o["id"] if o else "")]
        return [q("friend", "", max(1, min(3, n or (2 if has("friends") else 1))))]
    if has(r"watch|see|go to|enjoy|catch") and has(r"films?|movies?|picture show"):
        return [q("buy", "film ticket", 1)]
    if has(r"go to|watch|see|visit|attend|enjoy") and has(r"stadium|wankhede|brabourne|football|hockey") and (m := next((m for m in sorted(on, key=lambda m: m["at"]) if m.get("match") and (not has(r"wankhede|brabourne") or m["where"].lower().split()[0] in w)), None)):
        return [q("attend", m["id"], name=m["name"], play=False)]
    if has(r"join|attend|go to|visit|play|watch|see|enjoy|celebrate|take part in|participate in|dance at|enter|compete in") and (m := has(EVENTS)) and not (has(r"go to|visit|see") and (p := place_in(w, at)) and m[0] in layout.PLACES[p]["name"].lower()):
        kind = next((k for k, p in (("tournament", "tournament"), ("cricket", "cricket"), ("party", "party|concert|new year"), ("wedding", "wedding"), ("fair", "fair|mela"), ("match", "match"), ("exercise", "laughter club"), ("games", "carrom|chess"),
                                    ("festival", "festival|celebration|diwali|holi|ganpati|ganeshotsav|eid|christmas|navratri|garba|dahi handi|gudi padwa|sankranti")) if has(p)), "")
        area = area_in(w)
        if area and (m := next((m for m in on if layout.PLACES[m["place"]]["area"] == area and (not kind or m["kind"] == kind)), None)):
            return [q("attend", m["id"], name=m["name"], play=bool(plays(m["kind"])))]
        return [q("attend", kind, **plays(kind))]
    if o and has(r"talk|meet|find|speak|say|greet|call|visit|tell|ask|chat|see|look for|go to|mil\w*|baat"):
        return [q("meet", o["id"])]
    if has(r"eat|dine|have (?:a |an |your |some )?(?:nice |good |big |cosy |romantic |quiet |late |early )?(?:lunch|dinner|breakfast|food|meal|coffee|snack|chai|tea)|(?:go )?out (?:for|to) (?:a |some )?(?:lunch|dinner|breakfast|coffee|food|meal|eat)|(?:go )?for (?:lunch|dinner|breakfast|a coffee|coffee|a meal)|take .{2,30} (?:out |to )(?:for )?(?:lunch|dinner|coffee|breakfast)|get (?:some )?food|grab (?:a bite|food|lunch|dinner)|khana"):
        inn = has(r"restaurant|dine|eat out|dinner out|lunch out|go out|going out|treat|hotel|caf[eé]|coffee shop")
        where = place_in(w, at) if not inn or area_in(w) or next((n for n in _LONGEST if len(n) > 3 and has(re.escape(n))), None) else None
        return [q("eat", where or ("table" if inn or o else ""), **({"mate": o["id"]} if o else {}))]
    if has(r"(?:go |do (?:some |the )?|went )?(?:window )?shopping|shop (?:for|around)") and not has(r"open|build|run"):
        near = [k for k in layout.AT.get(layout.area_at(*at)["id"], ()) if s["shops"].get(k, {}).get("item") in layout.FUN and "ticket" not in s["shops"][k]["item"] and "ride" not in s["shops"][k]["item"] and s["shops"][k]["stock"] > 0]
        sold = {s["shops"][k]["item"] for k in s["shops"] if s["shops"][k]["item"] in layout.FUN}
        item = next((i for i in sorted(sold, key=len, reverse=True) if re.search(rf"\b{re.escape(i)}(?:e?s)?\b", w)), None) or next((s["shops"][k]["item"] for k in sorted(near, key=lambda k: s["shops"][k]["price"])), None)
        if item:
            return [q("buy", item, 1)]
    if has(r"buy|purchase|get (?:me|yourself|some|an?)|kharid\w*"):
        item = next((i for i in sorted({x["item"] for x in (*s["shops"].values(), *s["things"].values()) if x["item"]}, key=len, reverse=True) if re.search(rf"\b{re.escape(i)}(?:e?s)?\b", w)), None)
        sold = {x["item"] for x in (*s["shops"].values(), *s["things"].values())}
        item = item or next((i for i, p in ITEM_WORDS if i in sold and has(p)), None)
        if item:
            return [q("buy", item, max(1, min(5, n or 1)))]
    if has(r"sleep|go to bed|take a nap|nap"):
        return [q("sleep")]
    if has(r"rest|relax|sit down|take a break|sit (?:at|in|on|by)"):
        return [q("rest", place_in(w, at) or "")]
    if has(r"go home|return home|ghar"):
        return [q("go", "home")]
    if has(r"talk|speak|say hello|say hi|chat|meet (?:someone|somebody|people|new people|a person)|socialise|socialize"):
        return [q("meet")]
    if has(r"go|walk|travel|visit|head|come|run|take (?:a |the )?(?:train|bus|taxi|cab|rickshaw)|reach|see|explore|stand|wait|jao|move|return") and (p := place_in(w, at)):
        return [q("go", p)]
    if has(r"work|do a shift|do your job|kaam"):
        return [q("work", "", max(1, min(10, n if has(r"shifts?|times") else 1)))]
    if has(r"earn|get (?:some )?money"):
        return [q("earn", "", 30)]
    return None


def building(raw, w):
    """Something to build, with its name and what it sells."""
    before = re.split(r"\b(?:called|named|that says)\b", w)[0]
    kind = next((k for k, p in BUILD_WORDS if re.search(rf"\b(?:{p})s?\b", before)), None)
    if not kind:
        return None
    sells = kit.KIT[kind][4]
    item = next((i for i, p in ITEM_WORDS if re.search(rf"\b(?:{p})\b", before)), "") if sells else ""
    if sells and not item and (m := re.search(r"\bsell(?:s|ing)? (?:some |the best |fresh |good )?(\w+)", w)):
        item = m[1]
    says = re.search(r"that says\s+(.{2,60})", raw, re.I)
    return q("build", kind, name=called(raw), item=item or ("samosa" if kind == "stall" else "chai" if kind == "shop" else ""), text=says[1].strip(" \"'.")[:60] if says else "")


def shop(raw, w, a):
    """A first business of one's own: a stall, with what this trade knows best."""
    b = building(raw, w)
    if b and kit.KIT[b["target"]][4]:
        return [b]
    wish = next((x for x in social.WISHES.get(a["job"], []) if x[2]), None)
    return [q("build", "stall", name=called(raw) or (wish[1] if wish else ""), item=wish[2] if wish else "chai", text=wish[3] if wish else "")]


def read(s, a, words, at):
    """The steps of a task, "stop", or None if these words are no clear order."""
    raw = tidy(words)
    if STOP.match(raw):
        return "stop"
    if raw.endswith("?") and not re.match(r"\s*(?:please|can|could|will|would)\b", words, re.I):
        return None
    out = []
    for part in re.split(r"\s*(?:,?\s*(?:and )?(?:after that|afterwards|then|uske baad|phir)\b,?\s*|;\s*|\.\s+)", raw.rstrip("?"), flags=re.I):
        if not part.strip():
            continue
        halves = re.split(r",?\s+and\s+|,\s+", part)
        if len(halves) > 1 and all(one(s, a, h, at) for h in halves):
            for h in halves:
                out += one(s, a, h, at)
        elif steps := one(s, a, part, at):
            out += steps
        elif not out:
            return None
    out = [k for i, k in enumerate(out) if not i or {x: k[x] for x in ('kind', 'target')} != {x: out[i - 1][x] for x in ('kind', 'target')}]  # said twice is meant once
    return out[:6] or None


def say(s, k):
    """A step in plain words, as the agent would tell it."""
    t, n = k["target"], k["amount"]
    name = lambda i: s["agents"].get(i, {}).get("name", "somebody")
    place = lambda p: "home" if p == "home" else s["things"].get(p, {}).get("name") or layout.PLACES.get(p, {}).get("name", "there")
    area = lambda i: f" in {layout.AREA[i]['name']}" if i in layout.AREA else ""
    return {"go": lambda: "go home" if t == "home" else f"go to {place(t)}", "meet": lambda: f"meet {name(t)}" if t else "talk to somebody", "friend": lambda: f"become friends with {name(t)}" if t else f"make {n or 1} friend{'s' if n > 1 else ''}",
            "eat": lambda: (f"eat at {place(t)}" if t and t != "table" else "go out to eat" if t else "eat something") + (f" with {name(k['mate'])}" if k.get("mate") else ""), "sleep": lambda: "sleep", "rest": lambda: f"rest at {place(t)}" if t else "rest", "buy": lambda: "watch a film" if t == "film ticket" else f"buy {f'{n} ' if n > 1 else ''}{t}", "give": lambda: f"give {name(t)} {rs(n)}",
            "earn": lambda: f"earn {rs(n)}", "save": lambda: f"save up {rs(n)}", "work": lambda: f"work {n} shifts" if n > 1 else "work a shift", "debt": lambda: "pay back my debts", "job": lambda: f"work as a {t}",
            "learn": lambda: f"finish the course {life.COURSES[t][0]}", "build": lambda: f"{'open' if k.get('item') else 'build'} {k.get('name') or kit.a(t)}", "home": lambda: f"buy a flat{area(t)}", "land": lambda: f"buy land{area(t)}", "expand": lambda: "make my business bigger",
            "marry": lambda: f"marry {name(t)}" if t else "get married", "child": lambda: "have a child", "host": lambda: f"hold {k.get('name') or 'an event'}", "attend": lambda: (f"go to {k['name'] or 'the event'}" if "name" in k else f"go to {EVENT_SAY.get(t, 'a ' + t)}" if t else "go to an event") + (" and play" if k.get("play") else ""), "try": lambda: (k.get("text") or "try it")[:80]}[k["kind"]]()


class Tasks:
    """Mixed into the engine."""

    # --- a new task ---
    def give_task(self, a, text, steps):
        """From now on this comes before everything else."""
        now = state.step_of(a)[0]
        waiting = [k for k in a["tasks"] if k["state"] == "open"]
        if len(waiting) >= 4:
            self.task_over(a, waiting[0], "dropped", "There was too much else to do.", quiet=True)
        days = sum(DAYS.get(k["kind"], LONG) for k in steps)
        self.emit("task", a["id"], dict(task=dict(id=self.new_id("j"), text=text[:200], steps=steps, at=0, state="open", why="", t=round(self.t, 1), until=round(self.t + days * 1440 * self.minute, 1))))
        self.mem(a["id"]).update(task_fails=0, task_wait=0, task_why="")
        return "first" if now else ""

    def drop_tasks(self, a):
        n = 0
        for k in [k for k in a["tasks"] if k["state"] == "open"]:
            self.task_over(a, k, "dropped", "You told me to stop.", quiet=True)
            n += 1
        return n

    def promise_words(self, steps):
        """The answer of somebody without an AI."""
        words = ", then ".join(say(self.s, k) for k in steps[:4])
        return f"I will {words}. I will tell you when it is done."

    def task_over(self, a, k, how, why="", quiet=False):
        if did := self.mem(a["id"]).pop("did", "") if k["steps"][k["at"]]["kind"] == "attend" else "":
            why = why or did
        self.emit("task", a["id"], dict(task=dict(k, state=how, why=why, over=round(self.t, 1))))
        self.mem(a["id"]).update(task_fails=0, task_wait=0, task_why="")
        what = say(self.s, k["steps"][min(k["at"], len(k["steps"]) - 1)])
        if how == "done":
            self.emit("memory", a["id"], dict(text=f"I did what I was asked: {', then '.join(say(self.s, x) for x in k['steps'][:3])}.", weight=4, guide=True))
            self.mood(a, "proud", "did what they had set out to do", 25)
        elif how == "failed":
            self.emit("memory", a["id"], dict(text=f"I was asked to {what}, but it did not work. {why}", weight=4, guide=True))
        if not quiet:
            self.emit("owner_msg", a["id"], dict(who="agent", ai=False, about="task", text=f"Done: {', then '.join(say(self.s, x) for x in k['steps'][:4])}.{' ' + did if did else ''}" if how == "done" else f"I could not {what}. {why}"))

    # --- is it done? ---
    def step_done(self, a, k, x):
        s, t, n, act = self.s, x["target"], x["amount"], a["act"]
        kind = x["kind"]
        if kind == "go":
            if t == "home":
                return act.get("place") == "home" and act["kind"] != "walk"
            return act["kind"] not in ("walk", "ride") and (act.get("place") == t or act.get("thing") == t or t in layout.PLACES and math.dist(self.pos(a)[:2], (layout.PLACES[t]["x"], layout.PLACES[t]["z"])) < 12)
        if kind == "meet":
            return x.get("met") and (not t or x["met"] == t)
        if kind == "friend":
            mine = [b for b in social.bonds_of(s, a["id"]) if b["kind"] != "rivals"]
            return any(b["id"] == t for b in mine) if t else sum(b["since"] >= k["t"] for b in mine) >= max(1, n)
        if kind in ("eat", "buy", "give", "earn", "work", "attend"):
            return x.get("got", 0) >= max(1, n)
        if kind == "save":
            return a["money"] >= n
        if kind == "sleep":
            return act["kind"] in ("sleep", "rough")
        if kind == "rest":
            return act["kind"] == "sit" and (not t or act.get("place") == t)
        if kind == "debt":
            return a["debt"] == 0
        if kind == "job":
            return a["job"] == t
        if kind == "learn":
            return t in a["certs"]
        if kind in ("build", "host"):
            return bool(x.get("made"))
        if kind == "home":
            return bool(a["flat"]) and (not t or layout.HOMES[a["home"]]["area"] == t)
        if kind == "land":
            return any(p["owner"] == a["id"] and (not t or layout.PLOTS[int(i)]["area"] == t) for i, p in s["land"].items())
        if kind == "expand":
            return any(p["owner"] == a["id"] and p.get("level", 1) >= n for p in s["things"].values())
        if kind == "marry":
            return bool(self.partner(a)) and (not t or a["family"]["partner"] == t)
        if kind == "child":
            return any(c["born"] >= k["t"] for c in (a["family"] or {}).get("kids", []))
        return bool(x.get("made"))

    def price_of(self, a, x):
        """The money that this step needs in the hand."""
        kind, t, n = x["kind"], x["target"], x["amount"]
        area = t if t in layout.AREA else layout.HOMES[a["home"]]["area"]
        if kind == "build":
            return kit.KIT[t][1]
        if kind == "home":
            return life.flat_price(area) - (int(a["flat"]["price"] * life.SELL_BACK) if a["flat"] else 0)
        if kind == "land":
            return life.land_price(area)
        if kind == "expand":
            return life.BIGGER * max((p.get("level", 1) for p in self.s["things"].values() if p["owner"] == a["id"] and p["item"]), default=1)
        if kind == "learn":
            return life.COURSES[t][3]
        if kind == "job" and (c := life.NEEDED.get(t)) and c not in a["certs"]:
            return life.COURSES[c][3]
        if kind == "give":
            return n
        if kind == "save":
            return n
        if kind == "buy":
            return min((p["price"] for p in (*self.s["shops"].values(), *self.s["things"].values()) if p["item"] == t), default=100)
        if kind == "eat":
            return 150
        if kind == "debt":
            return a["debt"] + 100
        if kind == "marry":
            o = self.s["agents"].get(t)
            return max(0, life.WEDDING - (o["money"] if o else 1000))
        if kind == "child":
            o = self.partner(a)
            return max(0, life.HOUSEHOLD + 200 - (o["money"] if o else 0))
        if kind == "attend" and (m := self.s["meetings"].get(t)):
            return 0 if a["id"] in m["guests"] else self.cost_to_go(a, m, x.get("play", False))
        if kind == "host":
            return 0
        return 0

    def saving(self, a):
        """The money that is put aside: for a task, or for a plan of one's own. No tax is due on it."""
        x = state.step_of(a)[1]
        out = self.price_of(a, x) if x else 0
        return max(out, a["project"]["coins"] if a["project"] else 0)

    # --- working at it ---
    def task_step(self, a):
        """Does the next thing for the task. False when something else comes first now, or when there is no task."""
        k, x = state.step_of(a)
        if not k:
            return False
        m = self.mem(a["id"])
        while self.step_done(a, k, x):
            m.update(task_fails=0, task_wait=0, task_why="")
            if k["at"] + 1 >= len(k["steps"]):
                self.task_over(a, k, "done")
                k, x = state.step_of(a)
                if not k:
                    return False
            else:
                self.emit("task", a["id"], dict(task=dict(k, at=k["at"] + 1)))
                k, x = state.step_of(a)
        if self.t > k["until"] or m.get("task_fails", 0) >= (3 if x["kind"] == "try" else GIVE_UP):
            self.task_over(a, k, "failed", m.get("task_why") or "There was no time left.")
            return False
        if hopeless := self.hopeless(a, x):
            self.task_over(a, k, "failed", hopeless)
            return False
        needs, kind = self.needs(a), x["kind"]
        if needs["rest"] < 9 or needs["food"] < 20 and kind != "eat" and (a["money"] >= 30 or self.plate_due(a)):
            return False
        if self.t < m.get("task_wait", 0):
            return False
        lacks = self.price_of(a, x) + max(self.way(a, x), 0 if kind in ("save", "eat", "buy", "give", "debt") or "name" in x and kind == "attend" else 100) - a["money"]
        if kind in ("earn", "work") or lacks > 0:
            return self.earn_for_task(a, needs)
        m["task_try"] = True
        done = getattr(self, "task_" + kind)(a, k, x)
        if done is False:
            m.pop("task_try", None)
            return False
        return True

    def way(self, a, x):
        """What the trip costs: nobody sets out to find that the money for the ticket back is missing."""
        t, here = x["target"], self.area(a)
        if x["kind"] == "go" and t in layout.PLACES:
            there, times = layout.AREA[layout.PLACES[t]["area"]], 1
        elif x["kind"] in ("meet", "give", "friend", "marry") and t in self.s["agents"]:
            there, times = self.area(self.s["agents"][t]), 2
        else:
            return 0
        return 0 if there is here else times * layout.RAIL.fare(here["id"], there["id"]) + 50

    def earn_for_task(self, a, needs):
        """Money first. People work from early to late for something they want, but they do sleep."""
        if not 5 <= self.hour < 23 or needs["rest"] < 14:
            return False
        self.start_work(a, "", {})
        return True

    def keen(self, a, o):
        """After a talk with somebody whose friendship they are after: trying helps, but nobody can be forced to like them."""
        x = state.step_of(a)[1]
        if not x or x["kind"] not in ("friend", "marry") or x["target"] not in ("", o["id"]) or social.bond(self.s, a["id"], o["id"]) == "rivals":
            return
        if social.score(a, o) < social.CLOSE + 1:
            self.feel(a, o, 1, "is somebody I want in my life")
        if self.r.random() < max(.25, .6 + social.suits(o, a) * .1) and social.score(o, a) < social.CLOSE + 1:
            self.feel(o, a, 1, "takes an interest in me")

    def task_failed(self, a, why):
        """One try did not work: remember why, and wait a little longer every time."""
        m = self.mem(a["id"])
        if m.pop("task_try", False):
            n = m["task_fails"] = m.get("task_fails", 0) + 1
            m["task_why"], m["task_wait"] = why, self.t + min(900, 25 * n * n)

    def hopeless(self, a, x):
        """Why this can never work, however long somebody tries."""
        t, kind = x["target"], x["kind"]
        if kind in ("meet", "give", "friend", "marry") and t and t not in self.s["agents"]:
            return "That person is not in the city any more."
        if kind in ("marry", "child") and not life.adult(a):
            return "That is only for grown-ups."
        if kind == "marry" and t and not life.adult(self.s["agents"][t]):
            return "That is only for grown-ups."
        if kind == "marry" and (mate := self.partner(a)):
            return f"I am married to {mate['name']}."
        if kind == "marry" and t and self.partner(self.s["agents"][t]):
            return f"{self.s['agents'][t]['name']} is married."
        if kind == "child" and not self.partner(a):
            return "I am not married."
        if kind == "attend" and "name" in x and not ((m := self.s["meetings"].get(t)) and self.t + self.travel_time(a, m["x"], m["z"]) < m["until"] - 6 * self.minute):
            return "It was over before I could get there."
        if kind == "expand" and not any(p["owner"] == a["id"] and p["item"] for p in self.s["things"].values()):
            return "I have no business to make bigger."
        return ""

    # each of these begins one action, or answers False when it has to wait
    def task_go(self, a, k, x):
        if x["target"] == "home":
            if self.at_home(a, "at home at last", 20):
                return None
            px, pz = layout.HOMES[a["home"]]["door"]
            return self.walk(a, px, pz, "going home", [dict(do="act", kind="look", label="at home at last", seconds=20, place="home")], "home")
        self.start_walk(a, x["target"], {})

    def task_eat(self, a, k, x):
        if not self.food_places(a) and not any(i in layout.FOOD for i in a["items"]) and not x["target"]:
            return False
        target = x["target"]
        if target == "table":  # any house near by where one sits down
            here = [i for i in self.food_places(a) if i in layout.TABLES]
            target = min(here, key=lambda i: layout.apart(self.pos(a)[:2], (layout.PLACES[i]["x"], layout.PLACES[i]["z"])), default="")
        self.start_eat(a, target, dict(mate=x.get("mate")))

    def task_sleep(self, a, k, x):
        self.start_sleep(a, "", {})

    def task_rest(self, a, k, x):
        self.start_rest(a, x["target"], {})

    def task_buy(self, a, k, x):
        here = self.pos(a)[:2]
        t = x["target"]
        sellers = [(layout.apart(here, (layout.PLACES[i]["x"], layout.PLACES[i]["z"])), i) for i, p in self.s["shops"].items() if p["item"] == t and p["stock"] > 0 and p["price"] <= a["money"] and self.open_now(i)]
        sellers += [(math.dist(here, (p["x"], p["z"])), i) for i, p in self.s["things"].items() if p["item"] == t and p["stock"] > 0 and p["price"] <= a["money"] and p["owner"] != a["id"]]
        fare = lambda i: 0 if (area := (layout.PLACES.get(i) or self.s["things"].get(i))["area"]) == self.area(a)["id"] else layout.RAIL.fare(self.area(a)["id"], area)
        can = [(d, i) for d, i in sellers if fare(i) + (self.s["shops"].get(i) or self.s["things"][i])["price"] <= a["money"]]
        if not can:
            if sellers:
                return self.earn_for_task(a, self.needs(a))
            return False if 23 <= self.hour or self.hour < 6 else self.fail(a, f"Nobody sells {t} right now.")
        self.buy_at(a, min(can)[1], False)

    def reach(self, a, o, step):
        """Walk up to somebody, if they can be met now and the train can be paid."""
        here, there = self.area(a), self.area(o)
        if not self.approachable(o) and (here is there or o["act"]["kind"] in ("sleep", "rough", "hospital", "jail")):  # those on a train still have a phone
            return False
        if here is not there and a["money"] < 2 * layout.RAIL.fare(here["id"], there["id"]) and layout.meet(here, there, self.pos(a)[:2], self.pos(o)[:2]) is None:
            return self.earn_for_task(a, self.needs(a))
        d = self.date_of(a["id"])
        if d and o["id"] in (d["a"], d["b"]):  # they have agreed on a time and a place
            return self.act(a, "look", "getting ready to go", 20)
        far = self.travel_time(a, *self.pos(o)[:2])
        if far > 150 and self.call(a, o, far):
            return
        self.approach(a, o, step, 9)

    def call(self, a, o, far):
        """Somebody in another part of the city is called first: they agree on a place near them. An agent with an AI decides about its own time, so nobody plans for it but a friend. True if they agreed."""
        there = (self.hour + far / self.minute / 60) % 24
        if o["ai"] and social.bond(self.s, a["id"], o["id"]) not in ("friends", "close") or not 8 <= self.hour < 20 or not 8.5 <= there < 21 or self.date_of(a["id"]) or self.date_of(o["id"]) or social.bond(self.s, a["id"], o["id"]) == "rivals":
            return False
        area = self.area(o)["id"]
        place = self.nearby(o, [k for k in layout.VISIT if layout.PLACES[k]["area"] == area and not k.endswith(layout.GRAVE) and layout.meeting_place(k)], 500)
        spot = layout.PLACES[place]
        at = self.t + self.travel_time(a, spot["x"], spot["z"]) * 1.5 + 80
        self.promise(a, o, dict(place=place, at=at, words=f"at {self.time_of(at)}", called=True))
        self.act(a, "look", f"calling {social.first(o)}", 8, anim="wave")
        return True

    HELLO = {"meet": ["{other}! I was looking for you.", "There you are, {other}. Do you have a minute?", "Hello, {other}. I hoped I would find you."],
             "friend": ["{other}, I would like to know you better.", "Walk with me a little, {other}?", "I have been thinking about what you said, {other}."]}

    def someone(self, a, good=lambda o: True):
        """The nearest person who has time."""
        free = [o for o in self.s["agents"].values() if o["id"] != a["id"] and self.approachable(o) and good(o)]
        return min(free, key=lambda o: self.travel_time(a, *self.pos(o)[:2]), default=None)

    def chat(self, a, o, how="meet"):
        return self.reach(a, o, dict(do="talk", to=o["id"], words=self.r.choice(self.HELLO[how]).format(other=social.first(o))))

    def task_meet(self, a, k, x):
        o = self.s["agents"][x["target"]] if x["target"] else self.someone(a)
        return self.chat(a, o) if o else False

    def task_friend(self, a, k, x):
        m = self.mem(a["id"])
        if x["target"]:
            o = self.s["agents"][x["target"]]
        else:  # whoever likes them best already
            o = self.someone(a, lambda o: self.kind_to(a, o))
        if not o or self.t < m.get("friend_wait", 0):
            return False
        m["friend_wait"] = self.t + 60
        return self.court(a, o)

    def kind_to(self, a, o):
        """Somebody who is no friend yet and with whom it could work."""
        return social.bond(self.s, a["id"], o["id"]) == "" and social.suits(a, o) > -1 and social.score(o, a) > -2

    def court(self, a, o):
        """Time together makes friends: a talk, and now and then a small present."""
        mine, yours = social.score(a, o), social.score(o, a)
        if yours <= mine and a["money"] >= 1500 and self.r.random() < .35:
            return self.reach(a, o, dict(do="give", to=o["id"], amount=100, words="I thought of you when I saw this."))
        return self.chat(a, o, "friend")

    def task_give(self, a, k, x):
        o = self.s["agents"][x["target"]]
        return self.reach(a, o, dict(do="give", to=o["id"], amount=x["amount"] - x.get("got", 0), words="This is for you."))

    def task_save(self, a, k, x):
        return False

    def task_debt(self, a, k, x):
        self.pay_back(a)
        self.stand(a, 6, "counting the money again")

    def task_job(self, a, k, x):
        t = x["target"]
        if (c := life.NEEDED.get(t)) and c not in a["certs"]:
            return self.lesson(a, c)
        self.change_job(a, t)
        self.start_work(a, "", {})

    def lesson(self, a, course):
        if not 7 <= self.hour < 20.3:
            return False
        place = self.school_for(a, course)
        area = layout.PLACES[place]["area"]
        if area != self.area(a)["id"] and a["money"] < life.COURSES[course][3] + 2 * layout.RAIL.fare(self.area(a)["id"], area):
            return self.earn_for_task(a, self.needs(a))
        self.start_study(a, course)

    def task_learn(self, a, k, x):
        return self.lesson(a, x["target"])

    def task_build(self, a, k, x):
        if not 6.2 <= self.hour < 20.5:
            return False
        kind = x["target"]
        wood = kit.KIT[kind][2]
        if self.s["shops"]["workshop"]["stock"] + a["items"].get("wood", 0) < wood:
            return self.fail(a, "The workshop has no wood left.")
        name = x.get("name") or f"{social.first(a)}'s {x.get('item') or ''} {kit.WORDS.get(kind, kind)}".replace("  ", " ")
        step = dict(STEP, kind=kind, name=name[:40], text=x.get("text", ""), item=x.get("item", ""), amount=3 if x.get("item") else 0)
        self.follow(a, f"build {name}", [step], f"{'open' if step['item'] else 'build'} {kit.a(kind)}", False)

    def task_home(self, a, k, x):
        self.start_home(a, x["target"])

    def task_land(self, a, k, x):
        self.start_land(a, x["target"])

    def task_expand(self, a, k, x):
        level = max(p.get("level", 1) for p in self.s["things"].values() if p["owner"] == a["id"] and p["item"])
        if level >= 2 and "business" not in a["certs"]:
            return self.lesson(a, "business") if a["money"] >= life.COURSES["business"][3] else self.earn_for_task(a, self.needs(a))
        self.start_expand(a, "")

    def task_marry(self, a, k, x):
        """Somebody has to be very close first, and then they still have to say yes."""
        m = self.mem(a["id"])
        if any(a["id"] in (o["from"], o["to"]) and o.get("kind") == "marry" and o["state"] == "open" for o in self.s["offers"].values()):
            return False
        single = lambda o: life.adult(o) and not self.partner(o)
        if x["target"]:
            o = self.s["agents"][x["target"]]
        else:
            near = [b["id"] for b in social.bonds_of(self.s, a["id"]) if b["kind"] != "rivals" and single(self.s["agents"][b["id"]])]
            o = max((self.s["agents"][i] for i in near), key=lambda o: min(social.score(a, o), social.score(o, a)), default=None) or self.someone(a, lambda o: single(o) and social.suits(a, o) > 0 and social.score(o, a) > -2)
        if not o:
            return False
        if not self.may_marry(a, o):
            if self.t < m.get("asked_at", 0) + 720 * self.minute:
                return False
            m["asked_at"] = self.t
            return self.start_propose(a, o["id"])
        if self.t < m.get("friend_wait", 0):
            return False
        m["friend_wait"] = self.t + 60
        return self.court(a, o)

    def task_child(self, a, k, x):
        if self.no_child(a, self.partner(a)):
            return False
        self.start_child(a)

    def task_host(self, a, k, x):
        if sum(bool(self.s["agents"].get(o["by"], {}).get("owner")) for o in self.s["meetings"].values()) >= 8:
            return self.fail(a, "The city already has enough planned.")
        name = x.get("name") or f"{social.first(a)}'s {re.sub(r'^(?:an?|the) ', '', (re.search(rf'(?:{HOLD})', x.get('text', ''), re.I) or ['gathering'])[0].lower())}"
        self.act(a, "think", "planning an event", 14, [dict(do="host", place=x["target"] or "", price=x["amount"], text=x.get("text") or name, name=name)], anim="write")

    def task_attend(self, a, k, x):
        kind = x["target"]
        sent, play = kind in self.s["meetings"], x.get("play")
        on = [m for m in self.s["meetings"].values() if (m["id"] == kind if sent else (not kind or m["kind"] == kind or kind in m["name"].lower()) and m["by"] != a["id"] and a["id"] not in m["guests"]) and self.t + self.travel_time(a, m["x"], m["z"]) < m["until"] - 10 * self.minute]
        now = [m for m in on if m["at"] - self.t - self.trip(a, m) < 55 * self.minute]
        if not now:
            return self.earn_for_task(a, self.needs(a)) if on and all(a["money"] < self.cost_to_go(a, m, play) + (0 if sent else 100) for m in on) else False
        paid = [m for m in now if a["money"] >= self.cost_to_go(a, m, play)]
        if not paid:
            return self.earn_for_task(a, self.needs(a))
        self.join(a, min(paid, key=lambda m: self.travel_time(a, m["x"], m["z"])), play)

    def task_try(self, a, k, x):
        """Something that only the referee can judge. Its answer decides."""
        self.start_try(a, "", dict(words=x["text"]))
