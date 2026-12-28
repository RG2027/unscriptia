"""What really happens in Mumbai today happens in the city too: a late local, water in a subway, a power cut, dry taps, a fire.

The GDELT Project lists news from all over the world, free for any use if it is named (docs/ASSETS.md). One request in three hours, for everybody together.
Of a headline only the kind of trouble and the part of the city are kept. Its words, names and pictures never come here, and whatever tells of somebody hurt, of a crime
or of politics is left out: nothing here is said about real people.
"""
import re
import urllib.parse

from . import layout, outside

LIST = "https://api.gdeltproject.org/api/v2/doc/doc?"
ASKED = '(mumbai OR thane OR dadar OR andheri) (train OR trains OR waterlogging OR flooded OR power OR water OR fire) sourcecountry:IN sourcelang:english'
KINDS = (  # what a headline has to say
    ("local", r"\b(?:local trains?|suburban|(?:western|central|harbour) (?:line|railway))\b", r"delay|\bhit\b|disrupt|running late|snag|fail|\bhalt|suspend|cancel|affected|overcrowd|packed"),
    ("flood", r"water.?logg\w*|flooded|inundat\w*|submerged|knee.deep", r""),
    ("power", r"power (?:cut|outage|failure)|blackout|(?:without|no) (?:power|electricity)", r""),
    ("taps", r"water (?:cut|supply|shortage)|no water|pipeline (?:burst|leak)", r"cut|hit|affect|no water|shortage|burst|leak|disrupt|shut"),
    ("fire", r"\b(?:fire|blaze)\b", r"breaks? out|broke out|erupts?|engulf|douse|at |in "))
# Never here: somebody hurt, a crime, politics, and what is old, planned far ahead or a story.
NEVER = re.compile(r"dead|dies|died|death|dying|kill|casualt|toll|injur|hurt|wound|bod(?:y|ies)|burnt|charred|suffocat|trapped|missing|suicid|murder|rape|assault|stab|shoot|shot|gun|cease.?fire|under fire|fires? (?:back|at|on)|"
                   r"arrest|court|polic|accus|jail|bjp|congress|sena|minister|\bcm\b|mla|\bmp\b|election|protest|riot|bomb|terror|attack|anniversary|years? (?:ago|since|after)|history|film|movie|series|explain|opinion|how to|review|share|stock|sale", re.I)
LINES = {"western": "W", "central": "C", "trans-harbour": "T", "harbour": "H", "uran": "U"}  # the longer name first


def _areas():
    """Every way to write a part of the city, the longest first."""
    names = {}
    for a in layout.AREAS:
        for n in {a["name"], re.sub(r" (?:Road|Central|Harbour)$", "", a["name"])}:
            names.setdefault(n.lower(), a["id"])
    names.pop("mumbai", None), names.pop("grant", None), names.pop("diva", None), names.pop("cotton green", None)
    return re.compile(r"\b(" + "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")\b"), names


PARTS, NAMES = _areas()


def happenings(data):
    """Of a list of articles what the city can use: kind, part of the city or line, and the day. Raises an error when the answer is no such list."""
    out = {}
    for x in data.get("articles", []) if isinstance(data, dict) and (data.get("articles") is not None or not data) else data["articles"]:
        title, seen = " ".join(str(x.get("title") or "").lower().split()), str(x.get("seendate") or "")[:8]
        if not 12 < len(title) < 300 or not re.fullmatch(r"\d{8}", seen) or NEVER.search(title):
            continue
        kind = next((k for k, what, how in KINDS if re.search(what, title) and re.search(how, title)), None)
        part = PARTS.search(title)
        line = next((v for k, v in LINES.items() if re.search(rf"\b{k} (?:line|railway)", title)), None) if kind == "local" else None
        if not kind or not (part or line):
            continue
        area = NAMES[part.group(1)] if part else None
        key = f"{kind}:{line or area}:{seen}"
        out[key] = dict(key=key, kind=kind, area=area, line=line or layout.AREA[area]["corr"], n=out.get(key, dict(n=0))["n"] + 1)
    return sorted(out.values(), key=lambda q: (-q["n"], q["key"]))


def source(config, version, clock=outside.time.time):
    """The list as a Source, or None. As with the weather, only a public address asks."""
    if not config.real_news or not config.origin.startswith("https://"):
        return None
    ask = urllib.parse.urlencode(dict(query=ASKED, mode="artlist", format="json", timespan="24h", maxrecords=100, sort="datedesc"))
    return outside.Source("The news list", config.news_url or LIST + ask, happenings, f"Unscriptia/{version[:12]} {config.origin}", every=3 * 3600, timeout=25, clock=clock)


class Wire:
    """Mixed into the engine. `wire`: what the source last gave, or None."""
    wire = None
    wire_why = ""  # why the last question got no answer: a number of the server, or the kind of the error

    def from_outside(self):
        """One thing at a time, while people are awake, and each thing once. True if something began."""
        if not self.wire or not 7 <= self.hour < 21:
            return False
        going, done = {x["kind"] for x in self.s["troubles"].values()}, self.s["press"].get("real", [])
        for q in self.wire:
            if q["key"] in done or q["kind"] in going:
                continue
            area = q["area"] or next((k for k in self.lively() if layout.AREA[k]["corr"] == q["line"]), None)
            if not area:
                continue
            place = self.spot_of(q["kind"], area)
            if place is None:
                continue
            self.goes_wrong(q["kind"], area, place, self.r.uniform(60, 150), key=q["key"])
            return True
        return False
