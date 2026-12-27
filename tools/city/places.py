"""What is a real, public, named place, and what do people call it? Works on the raw places of Overture (../overture/place.parquet) and is used by overture.py convert.

sort()    what a place is. Its name decides first ("... Mandir", "... CHS", "... Hospital"), its category only after that: the categories of the source are often wrong.
          How sure the source is counts, and so do witnesses: when the address of another place close by names it ("opp. Ganesh Temple"), it stands there.
said()    houses that many addresses name ("Dattani Plaza") and that are no place of their own in the source.
areas()   the names of neighbourhoods in the addresses: "Khetwadi", "Chikuwadi". Written in at least five doors close together, else it is left out.
roads()   what people call a road: hundreds of doors on Mathuradas Vasanji Road write "Andheri Kurla Road".

  python tools/city/places.py [words]    what is taken and what is dropped, by category; with words: the places with these words, and why
"""
import collections
import json
import math
import os
import re
import sys
from pathlib import Path

import numpy as np

from regions import at, back
import worship

ROOT = Path(__file__).resolve().parents[2]
SAVE = Path(os.environ.get("OVERTURE", ROOT.parent / "overture"))
WORSHIP = {"hindu_place_of_worship", "christian_place_of_worship", "muslim_place_of_worship", "buddhist_place_of_worship", "place_of_worship", "religious_organization"}
TRADE = {"restaurant", "casual_eatery", "fast_food_restaurant", "food_service", "food_and_drink", "cafe", "coffee_shop", "bar", "lounge", "fashion_and_apparel_store", "food_and_beverage_store", "electronics_store", "hardware_home_and_garden_store", "travel_service", "personal_or_beauty_service",
         "automotive_service", "auto_dealer", "vehicle_dealer", "home_service", "technical_service", "design_service", "manufacturer", "supplier_or_distributor", "wholesaler", "tutoring_service", "professional_service", "printing_service", "convenience_store", "rental_service"}
# What the first part of a name says: (tag, how sure the source must be, with and without a witness, the word, words that make it something else). The first line that fits wins.
NOT = r"\b(near|opp(osite)?|behind|next to|agents?|consult\w*|suppliers?|dealers?|uniforms?|catering|caterers|decorat\w+|tours?|travels?|classes|coaching|tuitions?|tutor\w*|packers|movers|repair\w*|jobs?|rentals?|group of|photograph\w*|events?|enterprises?|traders?|trading|services?|solutions?|properties|property|realt\w+|builders?|developers?|constructions?|interiors?|infra\w*|for sale|on rent|pvt|private limited|llp|dhol|pathak)\b"
HOUSE = r"\b(hotel|restaurant|cafe|bar|clinic|dental|medical|diagnostic|service|training|learning|call|data|eye|skin|hair|fitness|computer|education|beauty|wellness|copy|xerox|health|care|testing|yoga|dance|physio\w*|gift|sale|mobile|cyber|internet|shoe|book|pharma\w*|paint|tyre|car|auto|photo|cake|ice cream|pizza|burger|tea|juice|coffee|biryani|sweets?|fashion|saree|matching|tailoring|sewing|design|music|art|full|farm|guest|home|publishing|publication|production|auction|clearing|media|bungalow|petrol|laser|cosmetic|surgery|dialysis|cancer|heart|spine|fertility|ivf|acupressure|massage|spa|tattoo|nail|makeup|counsel\w*|therapy|rehab\w*|recovery|support|contact|distribution|fulfil\w*|wash)\b"  # what only sounds like the name of a house
SAYS = [(tag, a, b, re.compile(yes, re.I), re.compile(NOT + ("|" + no if no else ""), re.I)) for tag, a, b, yes, no in (
    ("festival", .5, .3, r"(cha|chi|che) (shree |shri |sri )?(maha ?)?(raja|rajaa|ganraj|samrat|ganpati|chintamani|vighnaharta|maharaja|lambodar|morya|vighnahar|ladka|icch?apurt[iy])\b", r""),
    ("amenity=place_of_worship", .3, .1, r"\b(mandir|mandhir|temple|devalay\w*|masjid|mosque|musjid|dargah|church|chapel|cathedral|basilica|gurud?wara|derasar|jinalay|agiary|synagogue|buddha vihar|imam ?bada|imambara|jamat ?khana|devasthan)\b", r"\b(mandal|foundation|astrolog\w*|jyotish|hall|shop|stores?|sweets|festival|pandal|bhandar|school|college|street|gate|road|flowers?)\b"),
    ("railway=halt", .5, .3, r"\b(metro|monorail) station\b", r"\b(gate|parking|exit|entrance|store|shop|atm)\b"),
    ("amenity=police", .5, .3, r"\bpolice (station|chow(ki|key|kie)|beat|head ?quarters?)|commissioner of police", r""),
    ("amenity=fire_station", .5, .3, r"\bfire (brigade|station)\b", r"\b(equipment|safety|extinguish\w*)\b"),
    ("amenity=post_office", .5, .3, r"\bpost office\b|\bsub post\b|\bG\.?P\.?O\b", r""),
    ("amenity=bus_station", .5, .3, r"\b(bus (depot|station|terminus|stand)|best depot|s\.?t\.? (depot|stand))\b", r"\b(shop|stores?)\b"),
    ("amenity=hospital", .5, .25, r"\b(hospitals?|maternity home|nursing home|polyclinic|health (post|cent(re|er))|dispensary)\b", r"\b(school|college|equipments?|furniture|supplies|pet|catering|department)\b"),
    ("amenity=college", .5, .25, r"\b(college|university|polytechnic|mahavidyalaya\w*)\b", r"\b(road|hostel|canteen|stationery|admissions?)\b"),
    ("amenity=school", .5, .25, r"\b(school|vidyalaya\w*|vidya ?(mandir|niketan|bhavan|vihar)|vidhyalaya?|shala|convent|balwadi|anganwadi|madrasa|darul uloom|kindergarten|pre-?school|play ?school|play ?group|nursery)\b", r"\b(driving|motor|bus|books?|bags?|plants?|garden|stationery|shoes|uniforms?|school road)\b"),
    ("shop=mall", .5, .3, r"\b(mall|galleria)\b$|^(phoenix|inorbit|infiniti|viviana|korum|r city|raghuleela|growel)", r"\bmall road\b"),
    ("amenity=marketplace", .5, .3, r"\b(market|mandai|bazaa?r|mandi)\b", r"\b(super|hyper|research|road|bhog|street|stock|share|digital|online|big|smart|mini|marketing|general|medical|fashion|bags?)\b"),
    ("amenity=cinema", .5, .3, r"\b(cinemas?|talkies|multiplex|cineplex|cinepolis|pvr|inox)\b", r"\b(studio|production|cafe|films|school)\b"),
    ("amenity=theatre", .5, .3, r"\b(auditorium|natya ?\w*gruha?\w*|rangayatan|theatre|kala ?mandir|rangmandir)\b", r"\b(home|company|operation|group|academy)\b"),
    ("amenity=hall", .5, .3, r"\b((banquets?|community|marriage|wedding|party|town|samaj|jain|municipal|mahajan) ?(hall)?|hall|sabh?a ?gruha?|sabhagriha|banquets?|mangal karyalay\w*|wadi hall|bhavan hall|lawns)\b(?=\W*$|\W+(bandra|andheri|thane|vashi|dadar|mulund|kurla))", r"\b(samaj$|party$|community$|town$|jain$|municipal$|mahajan$|residence|decor\w*)"),
    ("tourism=attraction", .5, .25, r"\b(fort|killa|caves?|leni|statue|putala|smarak|memorial|samadhi|light ?house|museum|sangrahalaya|zoo|planetarium|aquarium|chowpatty|view ?point|sun ?set point|smriti ?sthal|clock tower|monument)\b$|^(statue|gateway|fort|museum) of\b|^\w+ (fort|caves)\b$", r"\b(hotel|hospital|school)\b"),
    ("natural=beach", .5, .3, r"\bbeach\b$", r"\b(hotel|resort|cafe|on the|house)\b"),
    ("natural=lake", .5, .3, r"\b(lake|talao|talav|talab|dam|waterfalls?|creek)\b$", r"\b(hotel|resort|cafe)\b"),
    ("leisure=park", .5, .25, r"\b(garden|gardens|udyan|udhyan|bagh?icha|children'?s park|joggers'? park|play ?ground|maidan|kridangan|cricket ground|football ground|ground|turf|nature park|national park|biodiversity park|municipal park)\b$", r"\b(beer|cafe|restaurant|bar|tea|hotel|chs|tower|family|city|under|parking|kinder)\b"),
    ("leisure=sports_centre", .5, .3, r"\b(stadium|sports (complex|club|cent(re|er)|academy|arena)|gymkhana|swimming pool|krida ?sankul|club ?house|arena)\b", r"\b(shop|wear|goods|stores?|bar|night)\b"),
    ("office=government", .5, .25, r"\b(ward office|court|municipal corporation|mahanagar ?palika|nagar ?palika|nagar ?parishad|gram ?panchayat\w*|tahsildar|collector'? ?s? office|rto|passport (office|seva)|zilla parishad|panchayat samiti|income tax|customs? house|municipal office|bmc|electricity|mseb|msedcl|water supply|registrar|talathi|telephone exchange)\b", r"\b(advocate|school|hospital|food|tennis|colony|canteen|squash|quarters|chs|book)\b"),
    ("landuse=cemetery", .4, .2, r"\b(kabr?ast?han|kabrastan|qabr?ast?ha?n|smashan ?\w*|smashanbhumi|cemet[ea]ry|crematorium|cremation\w*|graveyard|burial ground|mukti ?dham|vaikunth ?dham)\b", r""),
    ("office=industrial", .5, .3, r"\b(ind(ustrial|l)?\.? (estate|est|park|area|premises|complex|cent(re|er))|udyog ?(nagar|bhavan|bhawan|mandir|kendra)|gala(s)? (complex|estate)|logistics? park|warehous\w+ (complex|park)|tech(nology|no)? (park|plaza|hub)|it park|infotech park|business (park|cent(re|er)|bay|hub|plaza|square|point|arcade)|corporate (park|cent(re|er)|avenue|house|tower)|commercial (complex|cent(re|er)|premises|plaza))\b", r"\b(canteen|cafe|bank|atm)\b"),
    ("building=retail", .5, .25, r"\b(shopping (cent(re|er)|complex|arcade|plaza)|shoping cent(re|er)|plaza|arcade)\b", r"\b(hotel|restaurant|cafe|bar|bank|atm|store|salon|lodge)\b"),
    ("building=apartments", .5, .2, r"\b(c\.? ?h\.? ?s\.?( ?l(td|imited)?)?|co-? ?op(erative)?\.? ?(hsg|housing)?\.? ?(soc\w*)?|(hsg|housing) (soc\w*|complex|colony)|apart?ments?|appartments?|apts?|residency|residences?|residenc[iy]a|heights?|towers?|enclave|society|chawl|mansions?|manzil|sankul|greens|township|parivar|co-?op)\b", r"\b(hotel|lodg\w*|guest|pg|paying|hostel|oyo|fab ?hotel|rooms?|service(d)? apartments?|studio|suites?|credit|bank|consumers?|restaurant|clinic|boutique|dental|school|power|clock|cooling|water|medical|welfare|cultural|education\w*|social|homestay|stay)\b"),
    ("building=yes", .6, .25, r"\b(buildings?|bldg|bhavan|bhawan|bhuvan|chambers?|complex|court|palace|mahal|cent(re|er)|point|square|avenue|park|nagar|darshan|dham)\b$", HOUSE),
    ("building=house", .77, .25, r"\b(house|villa|niwas|nivas|sadan|kunj|krupa|ashish|deep|jyot)\b$", HOUSE))]
# The categories that say enough by themselves, in the words of OpenStreetMap, when the source is at least SURE. Everything else (agents, tutors, lawyers, sellers without a shop) may be one private person and stays out.
SURE, SHOP = .77, .68
MORE = {"shop=beauty": "personal_or_beauty_service barber_shop hair_salon spa", "shop=car_repair": "automotive_service vehicle_service", "shop=laundry": "laundry_service", "shop=optician": "vision_or_eye_care_clinic", "leisure=fitness_centre": "gym fitness_studio", "amenity=clinic": "dental_clinic pediatric_clinic medical_service physical_medicine_and_rehabilitation health_care specialized_health_care",
        "amenity=hall": "event_venue", "shop=motorcycle": "vehicle_dealer", "amenity=atm": "atm", "amenity=social_centre": "senior_living_facility social_or_community_service", "amenity=fast_food": "food_truck_stand"}
MORE = {c: k for k, v in MORE.items() for c in v.split()}
BRANDED = {"financial_service", "real_estate_service", "travel_service", "home_service", "shipping_or_delivery_service", "professional_service", "technical_service", None}  # only the shops of a known brand
GOD = re.compile(r"mandir|mandhir|temple|church|masjid|mosque|derasar|dargah|chapel|shrine|devi\b|mata\b|ganesh|ganpati|vinayak|hanuman|maruti|shiv|vihar|jinalay|jamat ?khana|agiary|math\b|sai baba|sthan|devasthan|basilica|bethel|deul|deula|swami|maharaj|mahadev|vitthal|lady|saint|\bst\b|mutt|haveli|sthanak|ministr|madrasa", re.I)
NOT_GOD = re.compile(r"mandal\b|foundation|\btrust$|catering|decorat|flower|astrolog|jyotish|\bhall\b|travels|\bshop\b|store|sweets|festival|utsav mandal|utsavalaya|pandal", re.I)  # clubs, festivals and shops around it
PERSON = re.compile(r"\b(dr|adv|advocate|ca|astrologer|tutor|agent|consultant|mr|mrs|miss|smt|prof|professor|doctor|makeup artist|photographer|trainer|architect)\b\.?|\b(home|house|residence|bungalow) of\b|\d{5}|'s (home|house|residence|bungalow)\b|\bmy (home|house)\b", re.I)
AWAY = re.compile(r"\b(dubai|sharjah|delhi|noida|gurgaon|pune|bengaluru|bangalore|hyderabad|chennai|kolkata|nashik|nasik|goa|surat|ahmedabad|vadodara|jaipur|lucknow|indore|nagpur|kolhapur|satara|sangli|ratnagiri|sindhudurg|alibaug|lonavala|khandala|matheran|karjat|mahabaleshwar|mahabalipuram|sonepat|bhopal|patna|kanpur|agra|varanasi|mysore|kochi|kerala|gujarat|rajasthan|punjab$|haryana|usa|uk|london|singapore)$", re.I)  # somebody put a place of another city here
JUNK = re.compile(r"[@#%_<>{}=+^~]|\bwww\b|\.com\b|\.in\b|https?|\b(best|top|cheap|call|near me|sale|offer|test|closed|shifted|demo|admin|directory|mumbai to|to mumbai|online)\b", re.I)
LOUD = re.compile(r"\b(best|top|leading|near me|no\.? ?1|affordable|cheap|online|call|specialist|treatment|offers?|price)\b", re.I)
GONE = "permanently_closed"
COMMON = set("shree shri sri the new old mumbai navi east west road marg nagar near opp and of in at no a b c d e f chs ltd society apartment apartments building house tower towers hall school temple mandir masjid church hospital hotel park garden market shop office centre center complex plaza arcade floor wing sector plot phase room co op housing cooperative residency heights high english college ground colony station municipal general".split())


def plain(s):
    return re.sub(r"[^a-z0-9]+", " ", re.sub(r"['’`.]", "", s.lower())).strip()


def fold(s):
    """Spellings that sound alike get the same letters. The same rule as in web/src/find/search.ts."""
    s = plain(s).replace(" ", "")
    for a, b in (("w", "v"), ("ph", "f"), ("ee", "i"), ("oo", "u"), ("ck", "k"), ("z", "j"), ("aa", "a")):
        s = s.replace(a, b)
    s = re.sub(r"([stdbkgcj])h", r"\1", s)
    return re.sub(r"(.)\1+", r"\1", re.sub(r"y$", "i", s))


def slip(a, b):
    """True when one letter at most is wrong, missing or too many."""
    if abs(len(a) - len(b)) > 1:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    return a[i + 1:] == b[i + 1:] or a[i:] == b[i + 1:] or a[i + 1:] == b[i:]


def english(r):
    n = r.get("names") or {}
    name = dict(n.get("common") or ()).get("en") or n.get("primary") or ""
    if re.search(r"[A-Za-z]{3}", name):
        name = re.sub(r"\s+", " ", re.sub(r"[^\x20-\x7e\u00c0-\u024f’–]+", " ", name)).strip(" -–|,.")  # the same name once more in another script
    name = re.sub(r"^((super |collection |flagship |capital |townhouse )*(oyo|o|spot on|fabexpress|oyo rooms|oyo townhouse|super townhouse)\s+)+(\d{2,6}\s+)(?=[A-Za-z]{3})", "", name, flags=re.I)  # the number that a chain gives a hotel stands on no board
    return name if re.search(r"[A-Za-z]{2}", name) else worship.latin(name)


def core(name):
    return re.split(r"\s*[|(,/:]\s*|\s+[-–]+\s+", name)[0].strip()


class Places:
    """All places of the source inside the region, with what their addresses say about each other."""

    def __init__(self, rows, xy):
        self.rows, self.xy = rows, np.asarray(xy, float)
        self.names = [english(r) for r in rows]
        self.text = [((r.get("addresses") or [{}])[0] or {}).get("freeform") or "" for r in rows]
        self.cells = collections.defaultdict(list)
        for i, (x, z) in enumerate(self.xy):
            self.cells[int(x // 200), int(z // 200)].append((i, " " + fold(self.text[i])))

    def witness(self, i, name):
        """Does the address of another place within about 300 m name this one?"""
        w = [t for t in plain(core(name)).split() if t not in COMMON]
        key = fold(core(name))
        if not w or len(key) < 7 or max(map(len, w)) < 4:
            return 0
        a, b = int(self.xy[i][0] // 200), int(self.xy[i][1] // 200)
        n = 0
        for p in (-1, 0, 1):
            for q in (-1, 0, 1):
                for j, t in self.cells.get((a + p, b + q), ()):
                    if key in t and j != i and fold(self.names[j]) != fold(name) and max(abs(self.xy[j] - self.xy[i])) < 300:
                        n += 1
        return n

    def sort(self, i, known):
        """(tags of OpenStreetMap, sure) of place i, or a word that says why it is left out."""
        r, name, cat, sure = self.rows[i], self.names[i], self.rows[i].get("basic_category"), self.rows[i].get("confidence") or 0
        if r.get("operating_status") == GONE:
            return "closed"
        if len(name) < 3 or not re.search(r"[A-Za-z]{2}", name):
            return "no name"
        if JUNK.search(core(name)) or len(re.findall(r"[a-z]{2,}", name.lower())) == 0:
            return "advertising"
        c = core(name)
        if AWAY.search(name) or AWAY.search(c):
            return "another city"
        for tag, alone, backed, yes, no in SAYS:
            if not yes.search(c) or no.search(c):
                continue
            if cat in TRADE and tag not in ("amenity=place_of_worship",) and (sure >= SHOP or tag in ("building=house", "building=yes", "building=retail", "tourism=attraction", "leisure=park", "natural=lake", "natural=beach")):
                break  # "Lake View" with a kitchen is a restaurant
            if cat in ("park", "playground") and re.search(r"\b(park|garden|grounds?)$", c, re.I):
                tag = "leisure=park"
            if tag in ("building=house", "building=yes") and cat not in (None, "historic_site", "lodging", "real_estate_service", "event_or_party_service", "condominium", "apartment", "building_or_construction_service", "corporate_or_business_office", "professional_service", "shopping", "office", "b2b_service"):
                break
            if PERSON.search(c) and not re.search(r"ambedkar|memorial|marg", c, re.I) and tag not in ("amenity=place_of_worship", "festival", "tourism=attraction", "leisure=park", "amenity=school", "amenity=college", "amenity=hospital"):
                return "a person"
            if tag in ("amenity=place_of_worship",) and cat not in WORSHIP and sure < .5:
                backed = .3
            if sure >= alone:
                return tag, sure
            if sure >= backed and self.witness(i, name):
                return tag, max(sure, .5)
            return "not sure"
        if PERSON.search(name):
            return "a person"
        k = known.get(cat) or MORE.get(cat)
        if "place_of_worship" in (k or ""):
            return (k, sure) if sure >= SURE or sure >= .5 and GOD.search(name) and not NOT_GOD.search(name) else "not sure"
        if k == "shop=mall":
            k = "shop"  # a shop in a mall: the malls themselves have been told by their name
        if k and k.split("=")[0] == "tourism" and cat == "historic_site":
            k = "building=yes"  # most of these are houses
        if k:
            if sure >= SURE:
                return k, sure
            if sure >= SHOP and (k.startswith("shop") or k in ("amenity=restaurant", "amenity=cafe", "amenity=pharmacy", "amenity=clinic", "amenity=bar", "tourism=hotel")):
                return k, sure
            if sure >= .3 and self.witness(i, name) >= 2:  # others give their way by it
                return k, max(sure, .5)
            return "not sure"
        if cat in BRANDED and r.get("brand") and sure >= .85:
            return "office=company", sure
        return "a trade without a door" if cat else "no category"

    # --- what addresses say ---
    def parts(self, i):
        for t in re.split(r"[,;|/\n•]|\s[-–]\s|(?<=[a-z])\.\s", self.text[i]):
            t = re.sub(r"\b(mumbai|bombay|maharashtra|india|navi mumbai|thane|mah|mh)\b|\b4\d{5}\b|\(\s*\)", " ", t, flags=re.I)
            t = re.sub(r"\s+", " ", t).strip(" .-–()&#'\"")
            if t:
                yield t

    def groups(self, take):
        """{sound of a name: [[spelling, place], ...]} for every part of an address that `take` lets through."""
        out = collections.defaultdict(list)
        for i in range(len(self.rows)):
            for t in dict.fromkeys(self.parts(i)):
                n = take(t)
                if n:
                    out[fold(n)].append((n, i))
        for k in sorted(out, key=lambda k: len(out[k])):  # a rare spelling joins the common one that differs by one letter
            if len(k) > 6 and len(out[k]) < 40 and not re.search(r"\d", k):
                for j in {k[:p] + k[p + 1:] for p in range(1, len(k))} | {k[:p] + c + k[p:] for p in range(1, len(k) + 1) for c in "aeiou"} | {k[:p] + c + k[p + 1:] for p in range(1, len(k)) for c in "aeiou" if k[p] in "aeiou"}:
                    if j != k and len(out.get(j, ())) > 2 * len(out[k]):
                        out[j] += out.pop(k)
                        break
        return out

    def clusters(self, l, reach, least):
        """Where the doors with one name stand together: (middle, doors) for each heap."""
        xy = self.xy[[i for _, i in l]]
        left = np.ones(len(l), bool)
        while left.sum() >= least:
            q = np.where(left)[0]
            d = np.hypot(*(xy[q][:, None] - xy[q][None]).transpose(2, 0, 1)) if len(q) < 2500 else None
            if d is None:
                q = q[:: len(q) // 2000 + 1]
                d = np.hypot(*(xy[q][:, None] - xy[q][None]).transpose(2, 0, 1))
            best = q[int(np.argmax((d < reach).sum(1)))]
            near = left & (np.hypot(*(xy - xy[best]).T) < reach)
            doors = {(round(x / 4), round(z / 4)) for x, z in xy[near]}
            if len(doors) >= least:
                m = np.median(xy[near], 0)
                yield m, [l[j] for j in np.where(near)[0]], len(doors), int((np.hypot(*(xy - m).T) < reach * 4).sum())
            left &= np.hypot(*(xy - xy[best]).T) >= reach * 1.6

    def areas(self, known):
        """[name, x, z, doors, [other spellings]]: neighbourhoods that the addresses agree on. known: [(name, x, z, how big)] from the map: these only get their other spellings."""
        kt = collections.defaultdict(list)
        for n, x, z in known:
            kt[fold(re.sub(r"\s+(east|west|village|gaon)$", "", n, flags=re.I))].append((n, x, z))
        end = re.compile(r"\b(nagar|colony|wadi|baug|bagh|pada|gaon|goan|village|gaothan|koliwada|chawl|compound|camp|naka|chowk|circle|phata|junction|sector \d+[a-z]?|corner|pool|pul|talao|bunder|bunder|quarters|galli|gali|tekdi|dongri|vihar|puri|pura|khadi|bazar|bazaar|mohalla|zopadpatti|bandar|sahar|cross|extension|hill|reclamation)$", re.I)
        homes = re.compile(r"\b(estate|layout|park|garden|gardens|complex|city|township|enclave|greens|paradise|meadows|market|vatika|valley|residences)$", re.I)
        no = re.compile(r"\b(ln|hwy|food court|phoenix|pheonix|jio world|jvlr|sclr|lbs|weh|eeh|big bazaa?r|star bazaa?r|d-?mart|reliance|croma|toyota|showroom|chambers|mansion|square|marriott|resort|inn|galaxy|rasta|raasta|shop|floor|flat|room|office|plot|gala|wing|unit|no|nos|opp|opposite|near|behind|next|beside|above|below|gate|road|rd|marg|lane|street|st|path|highway|station|stn|ltd|pvt|limited|bldg|building|chs|society|soc|apartments?|tower|towers|heights|house|bhavan|plaza|arcade|mall|hotel|hospital|school|college|bank|temple|mandir|masjid|church|industrial|ind|estate no|survey|cts|off|the|and|with|taluka|district|dist|post|city centre|suburban|metro|link|airport|international|basement|lower ground|1st|2nd|3rd|ground|level|block|line|petrol|pump|theatre|cinema|store|stores|medical|restaurant|cafe|phase|row|business|corporate|tech|centre|center|dept|only|all|area|west|east|north|south|service|services|enterprises|bridge|flyover|signal|stop|depot|police|side|corporation|municipal)\b|^(estate|junction|compound|complex|market|colony|nagar|village|chowk|circle|naka|corner|garden|park|city|camp|baug|wadi|sahar)$", re.I)
        named = {fold(core(n)) for n in self.names}

        def take(t):
            t = re.sub(r"\s*\(?\b(east|west|e|w)\b\)?\s*$", "", re.sub(r"\s*\(.*?\)\s*", " ", t), flags=re.I).strip(" .-")
            t = re.sub(r"^(near|opp\.?|at|in|off)\s+", "", t, flags=re.I)
            if not 4 <= len(t) <= 26 or not re.fullmatch(r"[A-Za-z][A-Za-z .'-]+( \d+[A-Za-z]?)?", t) or no.search(t) or re.search(r"\d", t) and not re.match(r"sector", t, re.I) or len(t.split()) > 4:
                return ""
            return t
        out, also = [], collections.defaultdict(collections.Counter)
        for key, l in self.groups(take).items():
            if len(l) < 5 or len(key) < 4:
                continue
            here = kt.get(key) or next((v for k, v in kt.items() if len(key) > 6 and slip(key, k)), [])
            for m, mine, doors, wide in self.clusters(l, 480, 5):
                spell = collections.Counter(re.sub(r"\s+", " ", re.sub(r"\.", "", n)).strip().title() for n, _ in mine)
                old = min(here, key=lambda q: math.hypot(q[1] - m[0], q[2] - m[1]), default=None)
                if old and math.hypot(old[1] - m[0], old[2] - m[1]) < 1700:
                    bare = plain(re.sub(r"\s+(east|west|village|gaon)$", "", old[0], flags=re.I))
                    for n, c in spell.items():
                        if c > 2 and c > .03 * len(mine) and plain(n) not in (plain(old[0]), bare) and not re.search(r"\d", n):
                            also[old][n] += c
                    continue
                name = spell.most_common(1)[0][0]
                sure = end.search(name)
                group = homes.search(name)
                if doors < (5 if sure or group else 9) or not sure and len(name.split()) > 3 or wide > 2.6 * len(mine) and not sure:
                    continue
                if not sure and not group and key in named and doors < 25:
                    continue  # a house or a firm
                other = {fold(self.names[i]) for _, i in mine}
                if any(key in o for o in other) and not sure and sum(key in fold(self.names[i]) for _, i in mine) > .3 * len(mine):
                    continue  # the name of a firm, not of a place
                out.append([name, float(m[0]), float(m[1]), doors, [n for n, c in spell.most_common(4)[1:] if c > 1 and plain(n) != plain(name)], bool(group)])
        out.sort(key=lambda a: -a[3])
        kept = []
        for a in out:  # Baiganwadi and Bainganwadi are one
            k = fold(a[0])
            b = next((b for b in kept if math.hypot(a[1] - b[1], a[2] - b[2]) < 650 and not re.search(r"\d", k) and (slip(k, fold(b[0])) and len(k) > 5 or any(slip(k, fold(n)) for n in b[4] if len(k) > 5))), None)
            if b:
                b[4] = [*b[4], a[0]][:4] if a[0] not in b[4] else b[4]
            else:
                kept.append(a)
        out = kept
        return out, {k: [n for n, _ in v.most_common(3)] for k, v in also.items()}

    def said(self, taken):
        """[name, tag, x, z, doors]: houses in the addresses of at least three doors within 70 m that are no place of their own. taken: {sound of a name: [(x, z)]}."""
        yes = [(tag, yes, no) for tag, _, _, yes, no in SAYS if tag in ("building=apartments", "building=retail", "office=industrial", "shop=mall", "amenity=hospital", "amenity=place_of_worship", "building=house", "building=yes")]
        weak = re.compile(r"^(shop|floor|flat|room|office|plot|gala|unit|wing|nos?|near|opp\w*|behind|next|beside|above|below|inside|off|ground|lower|upper|first|second|third|\d|adj\w*|in front|front|same|old|new) ?|\b(wing|floor|gala|shop no|unit no|office no|flat|room|road|rd|marg|lane|street|sector|plot|nagar|bus)\b", re.I)

        def take(t):
            t = re.sub(r"^(([a-g]|\d+)[- ]?)?wing\s*,?\s*", "", t.strip(), flags=re.I)
            if not 8 <= len(t) <= 40 or weak.search(t) or PERSON.search(t) or not re.fullmatch(r"[A-Za-z][A-Za-z0-9 .'&-]+", t) or len(t.split()) < 2:
                return ""
            return t if any(y.search(t) and not n.search(t) for _, y, n in yes) and [w for w in plain(t).split() if w not in COMMON and len(w) > 2] else ""
        out = []
        for key, l in self.groups(take).items():
            if len(l) < 3 or len(key) < 8:
                continue
            for m, mine, doors, wide in self.clusters(l, 75, 1):
                if len(mine) < 3 or wide > 2.2 * len(mine) + 1 or any(math.hypot(m[0] - a, m[1] - b) < 200 for a, b in taken.get(key, ())):
                    continue
                name = collections.Counter(re.sub(r"\s+", " ", n).strip(" .") for n, _ in mine).most_common(1)[0][0]
                name = re.sub(r"\b([a-z])", lambda q: q[1].upper(), name) if name.islower() or name.isupper() and len(name.split()) > 1 and max(map(len, name.split())) > 4 else name
                if name.isupper():
                    name = name.title()
                out.append([name, next(t for t, y, n in yes if y.search(name) and not n.search(name)) if any(y.search(name) and not n.search(name) for _, y, n in yes) else "building=house", float(m[0]), float(m[1]), len(mine)])
        return out

    def roads(self, lines, names):
        """{name of a road on the map: [what the doors along it call it, most common first]}. lines, names: the named pieces of roads, in metres of the world."""
        import shapely
        from shapely.strtree import STRtree
        tree = STRtree(lines)
        noun = re.compile(r"\b(road|rd|marg|street|highway|path|lane)\b\.?$", re.I)
        own = collections.defaultdict(set)
        for k, n in enumerate(names):
            own[road_key(n)].add(k)
        votes, all_ = collections.defaultdict(collections.Counter), collections.Counter()
        spell = collections.defaultdict(collections.Counter)
        doors = collections.Counter()
        for i in range(len(self.rows)):
            p = shapely.Point(self.xy[i])
            for t in dict.fromkeys(self.parts(i)):
                t = re.sub(r"^\W*((shop|plot|no|nos|gala|unit|office|flat)\b\W*)*[\d/&,-]*[a-z]?\s+(?=\w{3})", "", t, flags=re.I)
                t = re.sub(r"^(near|opp\.?|opposite|off\.?|behind|on|at|main|along)\s+", "", t, flags=re.I)
                if not noun.search(t) or not 6 < len(t) < 34 or len(t.split()) < 2 or re.search(r"\b(off|near|opp|behind|cross|service|main|station|link|internal|dp|1st|2nd|3rd|\d+(st|nd|rd|th))\b", t, re.I) and not re.search(r"\w{4,}.* link", t, re.I):
                    continue
                k = road_key(t)
                if len(k) < 5:
                    continue
                j = tree.query_nearest(p, max_distance=70, all_matches=False)
                door = (k, round(self.xy[i][0] / 5), round(self.xy[i][1] / 5))
                if not len(j) or doors[door]:
                    continue
                doors[door] += 1
                all_[k] += 1
                spell[k][nice(t)] += 1
                r = road_key(names[int(j[0])])
                votes[r][k] += 1
        out = {}
        for r, v in votes.items():
            l = [(n, k) for k, n in v.most_common(8) if k != r and n >= 6 and n >= .3 * all_[k] and k not in own]
            l = [spell[k].most_common(1)[0][0] for n, k in l]
            if l:
                out[r] = l[:4]
        return out


def road_key(n):
    """Andheri - Kurla Rd and Kurla Andheri Road are one: the sounds of its words, sorted."""
    n = re.sub(r"\(.*?\)", " ", n)
    n = re.sub(r"\b([A-Za-z])\.? ?(?=[A-Za-z]\b)", r"\1", re.sub(r"\.", " ", n)) if len(n) < 14 else n
    return " ".join(sorted(fold(w) for w in plain(n).split() if w not in ("road", "rd", "marg", "street", "the", "path", "dr", "shri", "shree")))


def nice(t):
    t = re.sub(r"\s+", " ", re.sub(r"\s*[-–]\s*", " ", re.sub(r"\brd\b\.?", "Road", t.strip(" ."), flags=re.I)))
    return " ".join(w if re.fullmatch(r"[A-Z.]{1,4}", w) else w[:1].upper() + w[1:].lower() for w in t.split())


def load(box=None):
    import pyarrow.parquet as pq
    from regions import region
    import shapely
    rows = pq.read_table(SAVE / "place.parquet", columns=["id", "names", "addresses", "basic_category", "confidence", "operating_status", "brand", "bbox"]).to_pylist()
    xy = np.array([at(r["bbox"]["xmin"], r["bbox"]["ymin"]) for r in rows])
    g = region().buffer(400)
    shapely.prepare(g)
    ok = shapely.contains_xy(g, xy[:, 0], xy[:, 1])
    return Places([r for r, k in zip(rows, ok) if k], xy[ok])


def roads_of_the_map():
    """The pieces of roads with a name, in metres of the world, and their names."""
    import pyarrow.parquet as pq
    import shapely
    t = pq.read_table(SAVE / "segment.parquet", columns=["names", "class", "subtype", "geometry"]).to_pylist()
    t = [r for r in t if r["subtype"] == "road" and (r["names"] or {}).get("primary") and r["class"] not in ("footway", "steps", "path")]
    g = shapely.transform(shapely.from_wkb(np.array([r["geometry"] for r in t], dtype=object)), lambda q: np.stack(at(q[:, 0], q[:, 1]), 1))
    return g, [r["names"] for r in t]


def other_names(n):
    """The other names that the map itself gives: alternate, official, old and short ones, in Latin letters."""
    out = []
    for r in (n or {}).get("rules") or ():
        if r["variant"] in ("alternate", "official", "short") and r["value"] and re.search(r"[A-Za-z]{2}", r["value"]):
            out += [v.strip() for v in r["value"].split(";")]
    en = dict((n or {}).get("common") or ()).get("en")
    return [v for v in dict.fromkeys([*([en] if en else []), *out]) if v and plain(v) != plain(n.get("primary") or "")][:4]


def folk(P, divisions, known):
    """Everything that goes into .cache/osm/folk.json, and the points that join the map: ({...}, [(tags, x, z)])."""
    points, why, taken = [], collections.Counter(), collections.defaultdict(list)
    for i in range(len(P.rows)):
        got = P.sort(i, known)
        if isinstance(got, str):
            why[got] += 1
            continue
        tag, sure = got
        why["taken"] += 1
        k, v = (tag.split("=") + ["yes"])[:2]
        r = P.rows[i]
        name = P.names[i]
        if LOUD.search(name[len(core(name)):]):
            name = core(name)  # "SmileScape / best dentist in Vashi"
        t = {k: v, "name": name, "what": r["basic_category"] or "", "sure": round(sure, 2)}
        if other := [n for n in other_names(r["names"])]:
            t["also"] = other
        if tag == "festival":
            t = dict(t, amenity="festival")
        pin = re.sub(r"\s", "", ((r["addresses"] or [{}])[0] or {}).get("postcode") or "")
        if re.fullmatch(r"4\d{5}", pin):
            t["addr:postcode"] = pin
        points.append((r["id"], t, *P.xy[i]))
        taken[fold(core(P.names[i]))].append(tuple(P.xy[i]))
        taken[fold(P.names[i])].append(tuple(P.xy[i]))
    new = P.said(taken)
    for name, tag, x, z, n in new:
        k, v = tag.split("=")
        points.append((f"said {name} {x:.0f} {z:.0f}", {k: v, "name": name, "what": "said", "sure": min(.76, .5 + n * .03)}, x, z))
    areas, also = P.areas(divisions)
    for n, x, z, d, o, g in areas:
        if g and not any(math.hypot(x - a, z - b) < 260 for a, b in taken.get(fold(n), ())):  # a group of houses: Dosti Estate, Evershine City
            points.append((f"group {n} {x:.0f} {z:.0f}", {"landuse": "residential", "name": n, "what": "group", "sure": min(.8, .5 + d * .02), **({"also": o} if o else {})}, x, z))
    lines, names = roads_of_the_map()
    called = P.roads(lines, [n["primary"] for n in names])
    own, first = collections.defaultdict(set), {road_key(n["primary"]) for n in names}
    for n in names:
        b = re.search(r"\((.{4,40})\)", n["primary"])
        own[road_key(n["primary"])] |= set(other_names(n)) | ({b[1]} if b and re.search(r"road|rd|marg|street|highway|path", b[1], re.I) else set())
    vague = re.compile(r"^(link|station|staion|dp|ak|corporation|main|service|college|\d*|nev|old|nev link|flyover|bypas|temple|mandir|market)$")
    fine = lambda k, v: road_key(v) != k and road_key(v) not in first and re.search(r"[A-Za-z]{3}|^[A-Z]{2,4} ", v) and not re.search(r"wall street|raw path", v, re.I)
    roads = {k: [v for v in dict.fromkeys([*sorted(own.get(k, ())), *called.get(k, ())]) if fine(k, v)][:4] for k in {*own, *called} if k and not vague.search(k)}
    return dict(areas=[[n, *back(x, z), d, o] for n, x, z, d, o, g in areas if not g], also=[[k[0], *back(k[1], k[2]), v] for k, v in also.items()], roads={k: v for k, v in roads.items() if v}), points, why, len(new)


if __name__ == "__main__":
    import overture
    P = load()
    if sys.argv[1:]:
        rx = re.compile(" ".join(sys.argv[1:]), re.I)
        for i, n in enumerate(P.names):
            if rx.search(n):
                print(n, "|", P.rows[i]["basic_category"], round(P.rows[i]["confidence"], 2), "witnesses", P.witness(i, n), "->", P.sort(i, overture.PLACE))
        sys.exit()
    import pyarrow.parquet as pq
    div = pq.read_table(SAVE / "division.parquet", columns=["subtype", "names", "bbox"]).to_pylist()
    f, points, why, n = folk(P, [(d["names"]["primary"], *at(d["bbox"]["xmin"], d["bbox"]["ymin"])) for d in div if d["subtype"] != "county"], overture.PLACE)
    (Path("/tmp/folk.json") if "--tmp" in sys.argv else ROOT / ".cache/osm/folk.json").parent.mkdir(parents=True, exist_ok=True)
    (ROOT / ".cache/osm/folk.json").write_text(json.dumps(f, ensure_ascii=False), encoding="utf8")
    (ROOT / ".cache/osm/folk-points.json").write_text(json.dumps([[t, x, z] for _, t, x, z in points], ensure_ascii=False), encoding="utf8")
    print(why, "houses only in addresses", n, "| areas", len(f["areas"]), "known areas with other spellings", len(f["also"]), "roads with other names", len(f["roads"]))
    print(collections.Counter(next(k + "=" + str(v) for k, v in t.items()) for _, t, _, _ in points).most_common(70))
