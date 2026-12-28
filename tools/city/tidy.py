"""Cleans the index of the address search: one entry for each place, names without advertising, the area, side and PIN that people there really write in their addresses.

build.py calls tidy() at its end. To clean the index of the present map again without building it: python tools/city/tidy.py [an uncleaned find.json]
Reads $OVERTURE/place.parquet (default ../overture), see overture.py. Without it only names, roads and doubles are cleaned.

What it adds to the format in search.py: areas get a city and the middle of their East and West: [name, x, z, pin, [pin East, pin West], city, [[x, z] or 0, [x, z] or 0]]; roads, areas and items get their other names at the end, with " / " between them: [name, area, side, points, "SV Road"];
items get a rank from 0 to 9 at the end: how many other places name this one in their address.
"""
import collections
import gzip
import json
import math
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
from regions import at  # noqa: E402
from search import CENTRAL  # noqa: E402
from places import core, road_key  # noqa: E402
from unscriptia.api.guards import bad, clean  # noqa: E402

PLACES = Path(os.environ.get("OVERTURE", ROOT.parent / "overture")) / "place.parquet"
# Areas that have an East and a West in addresses, with the ways people spell them; then those that have not.
SIDED = {"Dadar": "", "Matunga": "", "Mahim": "", "Bandra": "", "Khar": "khar road", "Santacruz": "santa ?cruz", "Vile Parle": "vil+e ?parle|parle", "Andheri": "", "Jogeshwari": "", "Goregaon": "gorega?oa?n", "Malad": "", "Kandivali": "kandiv(a?li|ali)|kandiwali", "Borivali": "boriv(a?li|ali)|boriwali",
         "Dahisar": "", "Mira Road": "mira ?road|mira rd", "Bhayandar": "bh?a?yanda?er|bhayanda?r", "Naigaon": "", "Vasai Road": "vasai( road| rd)?", "Nallasopara": "nall?a ?sopara", "Virar": "", "Grant Road": "grant rd", "Byculla": "", "Sion": "", "Kurla": "", "Vidyavihar": "vidya ?vihar", "Ghatkopar": "ghatkoper",
         "Vikhroli": "vikroli", "Kanjurmarg": "kanjur ?marg", "Bhandup": "", "Mulund": "", "Chembur": "", "Govandi": "", "Thane": "", "Kalwa": "", "Mumbra": "", "Dombivli": "domb?ivi?li", "Kalyan": "", "Ambernath": "ambarnath", "Badlapur": "", "Titwala": "", "Ulhasnagar": ""}
WHOLE = {"Fort": "ballard estate|kala ghoda", "Nariman Point": "", "Colaba": "", "Cuffe Parade": "", "Churchgate": "", "Marine Lines": "", "Kalbadevi": "", "Bhuleshwar": "", "Girgaon": "girgaum", "Charni Road": "", "Tardeo": "", "Mumbai Central": "", "Mazgaon": "", "Dongri": "", "Masjid Bunder": "masjid( band[ae]r)?", "Malabar Hill": "",
         "Walkeshwar": "", "Breach Candy": "", "Cumballa Hill": "", "Agripada": "", "Nagpada": "", "Mahalaxmi": "mahalakshmi", "Worli": "", "Lower Parel": "", "Parel": "", "Lalbaug": "lal ?baug", "Prabhadevi": "", "Sewri": "sewree", "Wadala": "", "Dharavi": "", "Antop Hill": "", "Juhu": "", "Powai": "", "Chandivali": "", "Mankhurd": "",
         "Trombay": "", "Deonar": "", "Gorai": "", "Manori": "", "Uttan": "", "Vashi": "", "Sanpada": "", "Nerul": "", "CBD Belapur": "(cbd )?bela ?pur", "Kharghar": "", "Airoli": "", "Ghansoli": "", "Kopar Khairane": "kop[ae]r ?khairane", "Panvel": "", "Kamothe": "", "Diva": "", "Asangaon": "", "Shahad": "", "Vasind": "", "Bhiwandi": "bh?i[wv]a?ndi( nizampur)?", "Uran": ""}
# Smaller parts that people name before the area.
SMALL = {"Lokhandwala": "lokhandwala( complex)?", "Oshiwara": "", "Versova": "", "Four Bungalows": "(four|4) bungalows?", "Seven Bungalows": "(seven|7) bungalows?", "D N Nagar": "d\\.? ?n\\.? ?nagar", "Marol": "marol naka", "Saki Naka": "saki ?naka", "Chakala": "", "MIDC": "m\\.?i\\.?d\\.?c\\.?", "Bandra Kurla Complex": "bkc|g block bkc",
         "Kalina": "", "Kherwadi": "", "Pali Hill": "", "Khar Danda": "danda", "Orlem": "", "Malwani": "malvani", "Marve": "", "Madh": "madh island", "Mindspace": "", "Evershine Nagar": "", "Bangur Nagar": "", "Dindoshi": "", "Film City": "", "Aarey Milk Colony": "aarey colony|aarey", "Charkop": "", "Mahavir Nagar": "", "Thakur Village": "",
         "Thakur Complex": "", "I C Colony": "i\\.? ?c\\.? ?colony", "Kashimira": "kashi ?mira", "Global City": "", "Hiranandani Gardens": "", "Opera House": "", "Shivaji Park": "", "Hindu Colony": "dadar hindu colony", "Tilak Nagar": "", "Pant Nagar": "", "Kanakia": "", "Shanti Nagar": "", "Evershine City": "", "Bolinj": "bolenj", "Agashi": ""}
CITY = {"mumbai": "Mumbai", "mumbai suburban": "Mumbai", "mira bhayander": "Mira Bhayandar", "mira bhayandar": "Mira Bhayandar", "mira-bhayandar": "Mira Bhayandar", "mira road": "Mira Bhayandar", "vasai": "Vasai Virar", "virar": "Vasai Virar", "nalasopara": "Vasai Virar", "nala sopara": "Vasai Virar", "vasai-virar": "Vasai Virar",
        "vasai virar": "Vasai Virar", "thane": "Thane", "navi mumbai": "Navi Mumbai", "kalyan": "Kalyan Dombivli", "dombivli": "Kalyan Dombivli", "panvel": "Panvel", "ulhasnagar": "Ulhasnagar", "ambernath": "Ambernath", "badlapur": "Badlapur", "bhiwandi": "Bhiwandi", "bhivandi": "Bhiwandi", "bhiwandi nizampur": "Bhiwandi", "uran": "Uran"}
# Long roads that the map cuts into pieces and spells in many ways: how it is known, and its other names.
ROADS = [(r"^(new )?s\.? ?v\.? ?r(oa)?d$|^swami vivekanand", "Swami Vivekanand Road", "SV Road"), (r"^(l\.? ?b\.? ?s\.?|lal bahadur shastri) (marg|r(oa)?d)", "Lal Bahadur Shastri Marg", "LBS Road"), (r"^western express h", "Western Express Highway", "WEH Western Highway"),
         (r"^eastern express h", "Eastern Express Highway", "EEH Eastern Highway"), (r"^jogeshwari.{1,3}vikh?roli|^jvlr", "Jogeshwari-Vikhroli Link Road", "JVLR"), (r"^santa ?cruz.{1,3}chembur|^sclr( flyover)?$", "Santacruz-Chembur Link Road", "SCLR"), (r"^goregaon.{1,3}mulund|^gmlr", "Goregaon-Mulund Link Road", "GMLR"),
         (r"^(new )?link r(oa)?d$|^(goregaon|andheri|malad|kandivali|borivali) link road$", "New Link Road", "Link Road"), (r"^ghatkopar.{1,3}mankhurd", "Ghatkopar-Mankhurd Link Road", "GMLR"), (r"^(j\.? ?p\.?|jai ?prakash|jayaprakash) (narayan )?r(oa)?d$", "Jai Prakash Road", "JP Road"), (r"^(dr\.? )?(b\.? ?a\.?|babasaheb|b\.? r\.?) ambedkar (marg|road)", "Dr Babasaheb Ambedkar Road", "Ambedkar Road"),
         (r"^(netaji subhash|marine drive)", "Netaji Subhash Chandra Bose Road", "Marine Drive"), (r"^(m\.? ?g\.?|mahatma gandhi) r(oa)?d$", "Mahatma Gandhi Road", "MG Road")]
NO_STREET = re.compile(r"\b(fob|foot|skywalk|sky walk|subway|deck|platform|parking|gate|underpass|exit|entry|flyover|ramp|bridge|connector|colony|runway|taxiway)\b|^csmt$", re.I)
AD = re.compile(r"\b(best|top|leading|#? ?1|no\.? ?1|affordable|cheap|lowest|offers?|sale|dealers?|suppliers?|manufacturers?|wom[ae]n.?s|men.?s|kids.?|leggings|wear|specialists?|treatments?|services|near me|buy|online|price|delivery|doctors?|clothing|shopping|store|showroom|jewellery|watches|furniture|repairs?|classes|coaching|admissions?|rent|booking|surgeons?|surgery|dentists?|ivf|laser|official|since|open 24|for all|experts?|company|agency|consultants?)\b", re.I)
PLAIN = {"road", "east", "west", "e", "w", "mumbai", "mum", "bombay", "maharashtra", "india", "the", "of", "and", "at", "in", "near", "branch", "store", "shop", "outlet", "ltd", "pvt", "limited", "private", "dhirubhai", "ambani", "opp"}
SORT = {"mall": {"mall", "shopping", "centre", "center"}, "hospital": {"hospital", "clinic"}, "park": {"park", "garden", "ground", "national"}, "station": set()}
FOOD = re.compile(r"pizza|cafe|café|coffee|burger|restaurant|kitchen|food|bakery|sweets|tea |chai|biryani|bar\b|dhaba|mcdonald|kfc|subway|starbucks|ice cream|domino|social", re.I)
RENAME = {"highstreetphoenixmall": "High Street Phoenix", "highstreetphoenix": "High Street Phoenix"}
TOLD = {"fuel", "atm", "cinema", "police", "chemist", "gym"}
# What a place is, by the first words that fit its category in Overture.
CATEGORY = [(r"^(atm)$", "atm"), (r"gas_station|fueling_station", "fuel"), (r"movie_theater", "cinema"), (r"police_station", "police"), (r"pharmacy", "chemist"), (r"^gym$|fitness", "gym"), (r"^shopping_mall$", "mall"), (r"restaurant|eatery|cafe|coffee|food_service|food_and_drink|juice|^bar$|lounge|beverage_venue|bakery", "food"),
            (r"hospital|outpatient|clinic|emergency|surgery", "hospital"), (r"hotel|lodging|resort|bed_and", "hotel"), (r"bank_or", "bank"), (r"school|college|campus|place_of_learning|library", "school"), (r"worship", "temple"), (r"store|shopping|salon|market|dealer", "shop"), (r"office|b2b|service", "office")]
# Places whose point on the map is not where people go, or whose address is known for sure.
REAL = dict(cinema=re.compile(r"cinema|pvr|inox|cinepolis|movie|theat|miraj|talkies|carnival|plex\b|imax", re.I), police=re.compile(r"police|chow", re.I), fuel=re.compile(r"petrol|fuel|cng|\boil|petroleum|\bhp|bpcl|iocl|shell|jio|nayara|essar|service station|filling|\bgas\b|pump|auto ?(care|service)", re.I), mall=re.compile(r"\bmall\b|phoenix|palladium|\bcity\b", re.I), atm=re.compile(r"atm|bank|cash|finance", re.I))
KNOWN = [(r"^sanjay gandhi national park", (72.8640, 19.2289), "Borivali", 1, "400066")]


def words(s):
    return re.findall(r"[a-z0-9]+", re.sub(r"['’`]", "", s.lower()))


def better_name(n):
    """A name as it stands over the door: no advertising, no city at the end, no half words."""
    n = re.sub(r"\s+", " ", n).strip()
    parts = [p.strip() for p in re.split(r"\s*\|\s*|\s*/\s+|\s+[-–:]+\s+|\s*[-–]\s*$|\s*:\s+", n) if p.strip()] or [n]
    out = [parts[0]] + [p for p in parts[1:] if not AD.search(p) or re.search(r"\bmall\b", p, re.I)]
    out = [re.sub(r"\s+near me$", "", re.sub(r"(?<=[\w)])[\s,(-]+(best|top|leading|affordable|no\.? ?1)\s.*\b(in|near)\b.*$", "", p, flags=re.I), flags=re.I) for p in out]
    out = [re.sub(r"((,\s*(in )?|\s+in )(mumbai|maharashtra|india)\b|\s+mumbai\b)+[\s.]*$", "", p, flags=re.I).strip(" ,.-") for p in out]
    n = " - ".join(p for p in out if p) if "|" not in n else ", ".join(p for p in out if p)
    if n.count("(") > n.count(")"):
        n = n[:n.rindex("(")]
    if len(re.findall(r"\b[A-Z]{4,}\b", n)) > 1 or re.fullmatch(r"[a-z0-9 ,.'&-]+", n):
        n = re.sub(r"[A-Za-z][A-Za-z']{3,}|^[a-z]+", lambda m: m[0][0].upper() + m[0][1:].lower(), n)
    n = re.sub(r"\bRd\b\.?", "Road", re.sub(r"\bStn\b\.?", "Station", n))
    if len(n) > 60:  # whole words, or better whole parts
        cut = max(n.rfind(c, 12, 60) for c in (" - ", ", ", " ("))
        n = n[:cut] if cut > 0 else n[:60].rsplit(" ", 1)[0]
    return re.sub(r"\s+", " ", re.sub(r"(\s+(of|and|the|for|to|a|an|in|&))+$", "", n)).strip(" ,.-&/")


def road_name(n):
    for rx, name, also in ROADS:
        if re.search(rx, n.strip(), re.I):
            return name, also
    n = re.sub(r"\brd\b\.?", "Road", n, flags=re.I)
    if n.count("(") > n.count(")"):
        n = n[:n.rindex("(")]
    n = re.sub(r"\b(?!of\b|and\b|the\b|de\b)[a-z]{2,}", lambda m: m[0].capitalize() if n[m.start() - 1:m.start()] not in ("'", "’") else m[0], n)
    return re.sub(r"\s+", " ", n).strip(" ,.-"), ""


def read_places(box):
    """Everything Overture knows inside the box: x, z, name, address, city, PIN, category, how sure."""
    if not PLACES.exists():
        return []
    import pyarrow.parquet as pq
    t = pq.read_table(PLACES, columns=["names", "addresses", "basic_category", "confidence", "bbox"])
    out = []
    for n, a, k, sure, b in zip(*(t[c].to_pylist() for c in ("names", "addresses", "basic_category", "confidence", "bbox"))):
        x, z = at(b["xmin"], b["ymin"])
        if box[0] <= x <= box[2] and box[1] <= z <= box[3]:
            a = (a or [{}])[0] or {}
            out.append((x, z, (n or {}).get("primary") or "", a.get("freeform") or "", (a.get("locality") or "").strip().lower(), re.sub(r"\D", "", a.get("postcode") or ""), k or "", sure or 0))
    return out


class Votes:
    """What the people around a point write in their addresses. Both sides of the Western line are kept apart, and both sides of the Central line."""
    CELL = 60

    def __init__(self, places, mid, names, central=None):
        self.mid, self.central, self.cells, self.memo, self.here = mid, central, {}, {}, set(names)
        alt = lambda d: "|".join(sorted((f"(?P<{'n' + str(i)}>{re.escape(n.lower())}{'|' + v if v else ''})" for i, (n, v) in enumerate(d)), key=len, reverse=True))
        self.both, self.lone, self.little = list(SIDED.items()), [(n, v) for n, v in WHOLE.items()] + [(n, "") for n in names if n not in WHOLE and n not in SIDED], list(SMALL.items())
        self.rx = [re.compile(rf"\b(?:{alt(self.both)})\W{{0,3}}\b(east|west|e|w)\b", re.I), re.compile(rf"(?:near |opp\.? )?(?:{alt(self.both)})(?: \(?(?:mumbai))?", re.I), re.compile(rf"(?:near )?(?:{alt(self.lone)})(?: \(?(?:east|west|e|w)\)?)?", re.I), re.compile(rf"(?:near )?(?:{alt(self.little)})", re.I)]
        self.western = {"Dadar", "Matunga", "Mahim", "Bandra", "Khar", "Santacruz", "Vile Parle", "Andheri", "Jogeshwari", "Goregaon", "Malad", "Kandivali", "Borivali", "Dahisar", "Mira Road", "Bhayandar", "Naigaon", "Vasai Road", "Nallasopara", "Virar", "Grant Road"}
        seen = collections.Counter()
        self.own, self.total = {}, collections.Counter()
        for i, (x, z, name, text, city, pin, *_) in enumerate(places):
            pin = pin if re.fullmatch(r"4[0-2]\d{4}", pin) and pin != "400001" or pin == "400001" and x > -9000 else ""
            main, small = self.parse(text, x, z) if text else (None, [])
            self.own[i] = (main, small, pin)
            c = self.cells.setdefault(self.key(x, z), [collections.Counter() for _ in range(4)] + [0])
            seen[round(x), round(z), main] += 1
            if seen[round(x), round(z), main] > 3:  # fifty doctors at one door are not fifty witnesses
                continue
            if main:
                self.total[main[0]] += 1
                c[0][main] += 1 if main[1] or main[0] not in SIDED else .4
            for s in small:
                c[1][s] += 1
            if pin:
                c[2][pin] += 1
            if CITY.get(city):
                c[3][CITY[city]] += 1
            c[4] += bool(text)

    def key(self, x, z):
        return math.floor(x / self.CELL), math.floor(z / self.CELL), z > self.mid(x), bool(self.central) and self.central(x, z)

    def side(self, n, x, z):
        """1 East or 2 West, as the railway of this area says, or 0 when only the address can tell."""
        return 2 if n in self.western and z > self.mid(x) else 1 if n in self.western else (2 if self.central(x, z) else 1) if n in CENTRAL and self.central else 0

    def parse(self, text, x, z):
        which = lambda m, d: d[int(next(k for k, v in m.groupdict().items() if v)[1:])][0]
        main = None
        for m in self.rx[0].finditer(text):
            n, s = which(m, self.both), 1 if m[m.lastindex][0].lower() == "e" else 2
            if self.side(n, x, z) in (0, s):
                main = (n, s)
        small, bare = [], None
        for t in re.split(r"[,;/]| - ", text):
            t = t.strip(" .()")
            if m := self.rx[1].fullmatch(t):
                n = which(m, self.both)
                bare = (n, self.side(n, x, z))
            elif m := self.rx[2].fullmatch(t):
                bare = (which(m, self.lone), 0)
            elif m := self.rx[3].fullmatch(t):
                small.append(which(m, self.little))
        main = main or bare
        return main, small

    def around(self, x, z):
        k = self.key(x, z)
        if k in self.memo:
            return self.memo[k]
        out = None
        for R in (6, 11, 22):
            sums = [collections.Counter() for _ in range(4)]
            told = 0
            for i in range(-R, R + 1):
                for j in range(-R, R + 1):
                    c = self.cells.get((k[0] + i, k[1] + j, *k[2:]))
                    if c:
                        w = 1 / (1 + (i * i + j * j) / 9)
                        told += c[4] * w
                        for a, b in zip(sums, c):
                            for q, v in b.items():
                                a[q] += v * w
            out = (*sums, told)
            if sum(sums[0].values()) >= 4 and sum(sums[2].values()) >= 3:
                break
        for n in [n for n in out[0] if self.total[n[0]] < 60 and n[0] not in self.here]:
            del out[0][n]  # a slip in a few addresses is no part of the city
        self.memo[k] = out
        return out


def tidy(d, mid, log=print, central=None):
    old = d["kinds"]
    kinds = [k for k in old if k != "other"] + ["other"]
    K = kinds.index
    items = [dict(n=n, k=old[k], x=x, z=z, a=d["areas"][a][0], s=s, r=r, p=p, h=h, o=o[0] if o else "") for n, k, x, z, a, s, r, p, h, *o in d["items"]]
    xs, zs = [i["x"] for i in items], [i["z"] for i in items]
    places = read_places((min(xs) - 300, min(zs) - 300, max(xs) + 300, max(zs) + 300))
    V = Votes(places, mid, [a[0] for a in d["areas"] if ", " not in a[0]], central) if places else None
    where = collections.defaultdict(list)  # places by cell of 100 m
    for i, p in enumerate(places):
        where[p[0] // 100, p[1] // 100].append(i)
    near = lambda x, z, r=1: (i for a in range(-r, r + 1) for b in range(-r, r + 1) for i in where.get((x // 100 + a, z // 100 + b), ()))
    centre = {a[0]: (a[1], a[2]) for a in d["areas"]}

    # --- names and kinds ---
    out = []
    for i in items:
        raw = i["n"]
        if i["k"] not in ("station", "area"):
            key = words(raw)[:3]
            i["own"] = next((j for j in sorted(near(i["x"], i["z"]), key=lambda j: math.hypot(places[j][0] - i["x"], places[j][1] - i["z"])) if math.hypot(places[j][0] - i["x"], places[j][1] - i["z"]) < 60 and words(places[j][2])[:3] == key), None)
            if len(raw) > 48 and i["own"] is not None and (full := clean(places[i["own"]][2], 160)).startswith(raw[:40]) and not bad(full):
                raw = full  # it was cut in the middle of a word
            i["n"] = RENAME.get(re.sub(r"[^a-z]", "", raw.lower())) or better_name(raw)
            if not i["n"] or not set(words(i["n"])) - PLAIN - {w for n in centre for w in words(n)} and i["k"] not in ("bus", "park", "school", "temple", "mall", "police", "market", "fire", "post", "metro", "sight", "hall", "cinema"):
                continue
            if re.match(r"(best|top)\b.*\b(in|near)\b", raw, re.I) and not raw.startswith("BEST"):
                continue
            cat = places[i["own"]][6] if i["own"] is not None else ""
            told = next((k for rx, k in CATEGORY if re.search(rx, cat)), "")
            if told in REAL and not REAL[told].search(raw):
                told = ""
            if re.search(r"\b(dubai|delhi|pune|bengaluru|bangalore|hyderabad|chennai|kolkata|nashik|goa|surat|ahmedabad)$", raw, re.I) and i["k"] in ("mall", "hospital", "school", "hotel", "office"):
                continue  # somebody put another city's place on this one
            if i["k"] == "mall" and (told and told != "mall" and cat != "shopping" or re.search(r"\S.*(\s[-–|]\s|,\s|\().*\bmall\b|\bnear\b", raw, re.I)):
                i["k"] = told if told not in ("", "mall") else "food" if FOOD.search(raw) else "shop"
            if i["k"] == "mall" and not re.search(r"\bmall\b|plaza|cent(re|er)|galleria|arcade|bazaar|market|palladium|phoenix|atria|inorbit|city|square", raw, re.I):
                i["k"] = "shop"
            if i["k"] == "hospital" and re.fullmatch(r"\w+ \w+( \w+)? - .*\bhospital\b.*", raw, re.I) and not re.match(r".*(clinic|hospital|cent|care|lab|diagnos|dept|department|blood|cafe|pharm|unit)\w* .*- ", raw, re.I):
                continue  # a doctor, not a place
            if i["k"] == "mall" and re.search(r"parking|food court|entrance|\bgate\b", raw, re.I):
                i["k"] = "other"
            elif i["k"] == "park" and re.search(r"\b(it|tech|technology|business|corporate|industrial|office|knowledge|logistics?) park\b", raw, re.I):
                i["k"] = "office"
            elif i["k"] in ("park", "hospital", "bank", "other", "shop", "office", "school") and told in TOLD:
                i["k"] = told
            if i["k"] in ("other", "building", "office") and re.search(r"\bbank\b|^(sbi|hdfc|icici|axis)$", raw, re.I) and not re.search(r"blood|colony|quarters|staff|society|chs|building|tower|bhavan|house", raw, re.I):
                i["k"] = "bank"
            if re.fullmatch(r"high street phoenix|phoenix market ?city( kurla)?|r city( mall)?|palladium mall", raw, re.I):
                i["k"] = "mall"
            if i["k"] in ("other", "shop", "office", "building", "park") and re.search(r"\bpetrol|\bfuel|\bcng\b|(indian ?oil|bharat petroleum|hindustan petroleum|\bhp) (petrol|pump|station)|filling station|^(indian ?oil|bharat petroleum|hindustan petroleum|jio-?bp|nayara energy)\b", raw, re.I):
                i["k"] = "fuel"
            elif i["k"] in ("other", "office", "building", "shop") and re.search(r"\bpolice (station|chow)", raw, re.I):
                i["k"] = "police"
            elif i["k"] in ("other", "building", "shop", "food") and re.search(r"\bcinemas?\b|\bpvr\b|\binox\b|cinepolis|\btalkies\b", raw, re.I) and not re.search(r"near|opp|cafe", raw, re.I):
                i["k"] = "cinema"
            elif i["k"] in ("hospital", "shop") and re.search(r"\b(chemists?|pharmacy|medicals?( stores?)?|medico|apollo pharmacy|wellness forever|medplus)\b", raw, re.I) and not re.search(r"hospital|college|clinic|centre|center", raw, re.I):
                i["k"] = "chemist"
            elif i["k"] in ("bank", "shop", "other") and re.search(r"\batm\b", raw, re.I):
                i["k"] = "atm"
            elif i["k"] in ("park", "shop", "other") and re.search(r"\b(gym|fitness|crossfit)\b", raw, re.I):
                i["k"] = "gym"
        out.append(i)
    items = out

    # --- what people write in their addresses here: area, side, small part, PIN, city ---
    lost, towns = 0, collections.defaultdict(collections.Counter)
    if V:
        out = []
        for i in items:
            main, small, pins, city, told = V.around(i["x"], i["z"])
            own = V.own[i["own"]] if i.get("own") is not None else (None, [], "")
            all_ = sum(main.values())
            got = main.most_common(1)[0][0] if all_ >= 1.2 else None
            if own[0] and own[0] != got and (own[0][0] in centre or V.total[own[0][0]] > 59) and (own[0][1] or own[0][0] not in SIDED):
                if main[own[0]] > .08 * all_:
                    got = own[0]
                elif own[0][0] in centre and got and math.dist(centre[own[0][0]], (i["x"], i["z"])) > 3000:
                    lost += 1  # its own address says another part of the city: the point is wrong
                    continue
            if i["k"] not in ("bus", "station", "area") and got:
                said = [n for n in SIDED if re.search(rf"\b({n.lower()}{'|' + SIDED[n] if SIDED[n] else ''})\b", i["n"], re.I)]
                if i["k"] not in ("mall", "park", "hospital"):
                    said = [n for n in said if re.search(rf"[,(-]\s*({n.lower()}{'|' + SIDED[n] if SIDED[n] else ''})(\W+(east|west|e|w))?\W*$", i["n"], re.I)]
                if said and got[0] not in said and all(n in centre and math.dist(centre[n], (i["x"], i["z"])) > 5000 for n in said):
                    lost += 1
                    continue
            if got:
                part = own[1][-1] if own[1] and small[own[1][-1]] > .1 * told else small.most_common(1)[0][0] if small and small.most_common(1)[0][1] > max(1.5, .3 * told) else ""
                if part in (got[0], *WHOLE):
                    part = ""
                i["a"], i["s"] = (f"{part}, {got[0]}" if part else got[0]), got[1]
            votes = sum(pins.values())
            top = pins.most_common(1)[0] if pins else ("", 0)
            i["p"] = own[2] if own[2] and pins[own[2]] > .15 * votes else top[0] if votes >= 2 and top[1] > .72 * votes else ""
            if city:
                towns[i["a"].split(", ")[-1]][city.most_common(1)[0][0]] += 1
            out.append(i)
        items = out
    for i in items:
        for rx, spot, a, s, pin in KNOWN:
            if re.search(rx, i["n"], re.I) and i["k"] == "park":
                i.update(n="Sanjay Gandhi National Park", x=round(at(*spot)[0]), z=round(at(*spot)[1]), a=a, s=s, p=pin, w=8)

    # --- roads: one entry for a name in each side of an area ---
    group = collections.defaultdict(lambda: [[], set(), ""])
    called = d.get("called") or {}
    for j, (n, a, s, pts, *_) in enumerate(d["roads"]):
        n = re.sub(r"\s*\([^)]{4,40}\)\s*$", "", n)  # Mathuradas Vasanji Road (Andheri Kurla Road): the second name is in `called`
        name, also = road_name(n)
        also = " / ".join(dict.fromkeys(v for v in ([also] if also else []) + [road_name(v)[0] for v in called.get(road_key(n), ())] if v and v.lower() != name.lower()))
        if name == "New Link Road" and (s != 2 or not -42500 < pts[0][0] < -26500) or also.startswith("Marine Drive") and pts[0][0] < -9600:
            name, also = n, ""
        for p in pts:
            main = V.around(*p)[0] if V else None
            got = main.most_common(1)[0][0] if main and sum(main.values()) >= 1.2 else (d["areas"][a][0].split(", ")[-1], s)
            g = group[name, *got]
            g[0].append(p)
            g[1].add(j)
            g[2] = g[2] or also
    roads, turned = [], collections.defaultdict(list)
    for (n, a, s), (pts, js, also) in sorted(group.items()):
        pts = sorted({tuple(p) for p in pts})
        if len(pts) > 1:  # along the longer direction
            wide = max(p[0] for p in pts) - min(p[0] for p in pts) >= max(p[1] for p in pts) - min(p[1] for p in pts)
            pts.sort(key=lambda p: p[0 if wide else 1])
        rest = {len(pts) * k // 7 for k in range(8)} if len(pts) > 8 else None
        for j in js:
            turned[j].append(len(roads))
        roads.append([n, a, s, [list(p) for q, p in enumerate(pts) if rest is None or q in rest or q == len(pts) - 1], *([also] if also else [])])
    by_name = collections.defaultdict(list)
    for j, r in enumerate(roads):
        for v in (r[0], *(r[4].split(" / ") if len(r) > 4 else ())):
            by_name[re.sub(r"[^a-z0-9]", "", v.lower())].append(j)
    away = lambda j, i: min(math.dist(p, (i["x"], i["z"])) for p in roads[j][3])
    for i in items:
        best = None
        text = places[i["own"]][3] if i.get("own") is not None else ""
        for t in re.split(r",|;| - ", text):  # the road that its own address names
            if re.search(r"\b(road|rd|marg|highway|lane|street|path)\b\.?$", t.strip(), re.I) and not re.match(r"\s*(near|opp|off|behind)", t, re.I):
                name = road_name(re.sub(r"^\s*(shop |plot |no\.? )?[\d/&-]+[a-z]?\s+", "", t.strip(), flags=re.I))[0]
                j = min(by_name.get(re.sub(r"[^a-z0-9]", "", name.lower()), ()), key=lambda j: away(j, i), default=None)
                if j is not None and away(j, i) < 700:
                    best = j
                    break
        if best is None and i["r"] >= 0 and not NO_STREET.search(d["roads"][i["r"]][0]):
            best = min(turned[i["r"]], key=lambda j: away(j, i))
        i["r"] = -1 if best is None else best
    cells = collections.defaultdict(list)
    for i in items:
        if i["r"] >= 0:
            cells[i["x"] // 80, i["z"] // 80].append(i)
    for i in items:  # nothing yet: the road of the door next to it
        if i["k"] == "station":
            i["r"], i["s"] = -1, 0  # it has both sides
        elif i["r"] < 0:
            q = min((o for a in (-1, 0, 1) for b in (-1, 0, 1) for o in cells.get((i["x"] // 80 + a, i["z"] // 80 + b), ()) if o["n"] != i["n"]), key=lambda o: math.dist((o["x"], o["z"]), (i["x"], i["z"])), default=None)
            i["r"] = q["r"] if q and math.dist((q["x"], q["z"]), (i["x"], i["z"])) < 60 else -1

    # --- one entry for one place ---
    local = {w for n in [*centre, *SIDED, *WHOLE, *SMALL] for w in words(n)} | PLAIN | {"goregoan", "boriwali", "kandivli", "borivli"}
    reach, seen, kept, twice = dict(mall=700, hospital=350, park=1500, school=250, temple=120, station=300, area=900, cinema=300, police=250, office=350), collections.defaultdict(list), [], 0
    alike = {"mall": "m", "shop": "m", "food": "m", "other": "m", "building": "b", "flats": "b", "office": "b", "bank": "k", "atm": "a", "market": "m", "salon": "m", "garage": "m"}
    texts = collections.defaultdict(list)
    for p in places:
        texts[p[0] // 150, p[1] // 150].append(" ".join(words(p[2] + " " + p[3])))
    texts = {k: " \n ".join(v) for k, v in texts.items()}

    def rank(i):
        """How many places around it name this one."""
        if i["k"] in ("shop", "food", "bank", "atm", "bus", "area", "station", "fuel", "chemist", "gym", "salon", "garage"):
            return 0
        core = words(re.split(r" - |,|\(", i["n"])[0])
        while len(core) > 2 and core[-1] in local:
            core.pop()
        core = " ".join(core)
        if len(core) < 5:
            return 0
        n = sum(texts.get((i["x"] // 150 + a, i["z"] // 150 + b), "").count(core) for a in (-1, 0, 1) for b in (-1, 0, 1))
        return min(9, round(1.45 * math.log2(1 + max(0, n - 1))))
    for i in items:
        i["w"] = i.get("w") or (8 if i["n"] in d.get("marks", ()) and i["k"] in ("sight", "temple") else rank(i))
    order = sorted(range(len(items)), key=lambda j: (items[j]["k"] == "mall" and -items[j]["w"], j))
    for j in order:
        i = items[j]
        core = [w for w in words(i["n"]) if w not in local and w not in SORT.get(i["k"], ())] or words(i["n"])
        if len(core) == 1 and i["k"] != "mall":  # Juhu Beach and Versova Beach are two
            core = [w for w in words(i["n"]) if w not in PLAIN] or core
        g = alike.get(i["k"], i["k"])
        key = (g, "".join(core))
        if i["k"] == "mall":  # Infiniti Mall and Infiniti Mall 2, Growel's 101 Mall and Growels Mall
            key = (g, re.sub(r"\d|s$", "", key[1]) or key[1])
        r = reach.get(i["k"], 130)
        o = next((o for o in seen[key] if math.dist((o["x"], o["z"]), (i["x"], i["z"])) < (2600 if i["k"] == "mall" == o["k"] and o["w"] >= 4 else r)), None)
        if o:
            twice += 1
            o["p"], o["w"], o["o"] = o["p"] or i["p"], max(o["w"], i["w"]), o["o"] or i["o"]
            if o["k"] in ("mall", "hospital", "park", "cinema") and SORT.get(o["k"], set()) & set(words(i["n"])) and (len(i["n"]) < len(o["n"]) or not SORT.get(o["k"], set()) & set(words(o["n"]))) and len(words(i["n"])) >= 2:
                o["n"] = i["n"]
            continue
        seen[key].append(i)
        kept.append((j, i))
    # A name like that of a big mall or hospital somewhere else, without an address and unknown to its neighbours, is a slip of the map.
    big = {k for k, l in seen.items() if any(o["w"] > 5 for o in l)}
    for k in big:
        for o in seen[k]:
            if o["k"] in ("mall", "hospital", "park") and o["w"] < 2 and o.get("own") is not None and not places[o["own"]][3]:
                o["w"], lost = -1, lost + 1
    items = [i for _, i in sorted(kept, key=lambda q: q[0]) if i["w"] >= 0]

    # --- the areas as they are used now ---
    few = collections.Counter(i["a"] for i in items)
    for i in items:
        if few[i["a"]] < 8 and ", " in i["a"]:
            i["a"] = i["a"].split(", ")[-1]
    use = collections.defaultdict(list)
    for i in items:
        use[i["a"]].append(i)
        if ", " in i["a"]:
            use[i["a"].split(", ")[-1]].append(i)
    names = [a[0] for a in d["areas"] if a[0] in use or a[0] in SIDED or a[0] in WHOLE or a[0] in {r[1] for r in roads} or ", " not in a[0] and len(use.get(a[0], ())) == 0 and a[0]]
    names += [n for n in dict.fromkeys([*use, *(r[1] for r in roads)]) if n and n not in names]
    before = {a[0]: a for a in d["areas"]}
    middle = lambda l, least=12: [round(sorted(i["x"] for i in l)[len(l) // 2]), round(sorted(i["z"] for i in l)[len(l) // 2])] if len(l) >= least else 0
    areas, told = [], [(a, v) for a, v in towns.items() if a in centre]
    for a, v in towns.items():
        if a in centre and not (centre[a][1] > -16500 and centre[a][0] > -43500):
            del v["Mumbai"]  # many shops out there write the name of the big city
    for n in names:
        l, o = use.get(n, []), before.get(n)
        side = [[i for i in l if i["s"] == s] for s in (1, 2)]
        pin = lambda q: (c := collections.Counter(i["p"] for i in q if i["p"]).most_common(1)) and len(q) > 11 and c[0][1] > .55 * sum(1 for i in q if i["p"]) and c[0][0] or ""
        both = [pin(q) for q in side]
        m = middle(l) or (o[1:3] if o else middle(l, 1) or [0, 0])
        up = n.split(", ")[-1]
        town = next((v.most_common(1)[0][0] for a, v in sorted((q for q in told if sum(q[1].values()) > 7), key=lambda q: math.dist(centre[q[0]], m) if q[0] != up else -1)), "Mumbai")  # its own addresses, else those of the next area
        one = pin(l) if not all(side) or both[0] == both[1] else ""
        if not o and len(l) < 40:  # only the edge of it is on the map
            one, both = "", ["", ""]
        areas.append([n, *(o[1:3] if o and len(l) < 12 else m), one or (o[3] if o and not l else ""), both, town, [middle(q) if n in SIDED or ", " in n and up in SIDED else 0 for q in side], " / ".join((d.get("alias") or {}).get(n.split(", ")[0], ())[:3])])
    A = {n: j for j, n in enumerate(names)}
    for r in roads:
        r[1] = A[r[1]]
    rows = [[i["n"], K(i["k"]), i["x"], i["z"], A.get(i["a"], 0), i["s"], i["r"], i["p"], i["h"], i["w"], *([i["o"]] if i["o"] else [])] for i in items]
    log("search, cleaned:", len(d["items"]), "->", len(rows), "items,", twice, "doubles,", lost, "in the wrong place;", len(d["roads"]), "->", len(roads), "roads;", len(areas), "areas; with a PIN", sum(bool(r[7]) for r in rows), dict(collections.Counter(kinds[r[1]] for r in rows)))
    return dict(v=3, kinds=kinds, areas=areas, roads=roads, items=rows)


if __name__ == "__main__":
    import numpy as np
    v = json.loads((ROOT / "server" / "unscriptia" / "world" / "suburbs.json").read_text(encoding="utf8"))["city"]["v"]
    here = ROOT / "web" / "public" / "city" / v
    raw = json.loads(gzip.decompress(Path(sys.argv[1] if sys.argv[1:] else here / "find.json").read_bytes()))
    if raw["v"] != 1:
        sys.exit("This index is clean already. Give the uncleaned one, for example from git.")
    lines = json.loads(gzip.decompress((here / "lines.json").read_bytes()))
    t, c = lines["tracks"], np.array(lines["corridors"]["C"]["p"])

    def west_of_central(x, z):
        i = min(max(int(np.argmin(np.hypot(c[:, 0] - x, c[:, 1] - z))), 1), len(c) - 2)
        d = c[i + 1] - c[i - 1]  # leaving CSMT, the west is on the left
        return bool((x - c[i, 0]) * d[1] - (z - c[i, 1]) * d[0] > 0)
    rows = np.array(t["z"]) / 10
    xs = t["x0"] - np.arange(rows.shape[1]) * t["step"]
    middle_line = rows.mean(0)[::-1]
    up = xs[::-1]
    (here / "find.json").write_bytes(gzip.compress(json.dumps(tidy(raw, lambda x: float(np.interp(x, up, middle_line)), central=west_of_central), separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0))
    print((here / "find.json").stat().st_size // 1024, "kB")
