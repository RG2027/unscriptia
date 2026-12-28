"""Illnesses and habits: the tables behind body.py."""
import hashlib
import re

# what it is called, days it lasts, how fast one still walks, how easily it passes on in a talk, what one is seen doing, how a day in bed is called
ILLS = {
    "cold": ("a cold", 2.0, .9, .22, "sneezing", "resting with a cold"),
    "fever": ("a fever", 2.5, .7, .1, "shivering a little", "in bed with a fever"),
    "stomach": ("an upset stomach", 1.0, .8, 0, "holding the stomach", "in bed with an upset stomach"),
    "back": ("a bad back", 3.0, .75, 0, "stretching a sore back", "lying down with a bad back"),
    "arm": ("an arm in plaster", 4.0, .92, 0, "holding the plastered arm", "resting with an arm in plaster"),  # only from an accident (danger.py)
    "headache": ("a headache", .5, .95, 0, "rubbing the forehead", "lying in the dark with a headache"),
}
HEAVY = {"porter", "carpenter", "dabbawala", "gardener", "sweeper", "fisher"}  # trades that go into the back
# from which hour to which, how long in minutes, how it changes: fitness, rest, food; which feeling it eases; what one is seen doing; how the habit is called
HABITS = {
    "walk": (5.5, 9, 45, 3, 0, -3, "worry", "on the morning walk", "a walk in the morning"),
    "run": (5.5, 9, 40, 7, -6, -6, "anger", "running rounds", "a run in the morning"),
    "yoga": (5.5, 9.5, 45, 4, 4, -2, "worry", "doing yoga", "yoga in the morning"),
    "gym": (17, 21, 55, 8, -6, -7, "anger", "lifting weights at the open-air gym", "the open-air gym in the evening"),
    "cricket": (16, 18.8, 60, 6, -6, -6, "sadness", "bowling a few overs", "cricket after work"),
    "paper": (6.5, 10, 25, 0, 2, 0, "", "reading the newspaper", "the newspaper in the morning"),
    "sea": (17, 19.5, 40, 0, 4, 0, "sadness", "looking at the evening sky", "watching the evening sky"),
    "home": (19, 22, 20, 0, 0, 0, "loneliness", "on the phone with the family back home", "a call to the family in the evening"),
    "phone": (22, 24, 110, -2, -8, 0, "", "scrolling on the phone, late into the night", "the phone late at night"),
    "tea": (15.5, 18, 20, 0, 5, 0, "", "having a third cup of tea", "too much tea in the afternoon"),
}
SPORT, BAD = ("walk", "run", "yoga", "gym", "cricket"), ("phone", "tea")
SAYS = {"run": r"\b(?:runner|runs|running|jog\w*|marathon)\b", "yoga": r"\byoga|meditat", "gym": r"\bgym|bodybuild|muscle|wrestl", "cricket": r"\bcricket", "walk": r"\b(?:morning )?walks\b", "paper": r"\bnewspaper", "sea": r"\bsunset", "home": r"\b(?:village|homesick|misses (?:her|his|their) (?:family|mother))\b"}


def born_with(a):
    """The habits somebody comes with: what their own sentence says, and two or three more that stay the same for the same person."""
    n = int(hashlib.sha256(a.get("id", "").encode()).hexdigest(), 16)
    said = [h for h, p in SAYS.items() if re.search(p, a.get("sentence", ""), re.I)]
    pool = [h for h in HABITS if h not in said]
    more = []
    for _ in range(2 + n % 2 - min(2, len(said))):
        n, k = divmod(n, len(pool))
        h = pool.pop(k)
        if not (h in SPORT and any(x in SPORT for x in said + more)):  # one sport is enough
            more.append(h)
    return (said + more)[:4]
