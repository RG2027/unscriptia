"""How feelings fade: the numbers behind heart.py."""

HOUR = 600.0  # seconds in one hour of the town
FADES = dict(joy=8, pride=14, love=36, hope=20, sadness=16, loneliness=10, anger=6, fear=8, shame=12, worry=10,
             admiration=14, amusement=5, awe=8, awkwardness=6, boredom=5, calm=9, confusion=5, craving=4, curiosity=8, disgust=48, empathy=12, envy=18, excitement=8, nostalgia=9, relief=8, satisfaction=8, surprise=4)  # hours until a feeling is half as strong
KEEPS = 6  # hurts and debts of the heart that somebody carries
DAYS = dict(hurt=6, regret=5)  # after so many days they are forgotten


def level(h, feeling, t):
    v = h["v"].get(feeling)
    return v[0] * .5 ** (max(0.0, t - v[1]) / HOUR / FADES[feeling]) if v else 0.0


def levels(a, t):
    """What somebody feels now, the strongest first: feeling, strength from 0 to 100, reason."""
    h = a["heart"]
    return sorted(((f, x, h["v"][f][2]) for f in h["v"] if (x := level(h, f, t)) >= 6), key=lambda q: -q[1])


def words(a, t):
    """For a model: at most two feelings and one thing that is carried along."""
    out = [f"{f}{' (strong)' if x > 55 else ''}{f', {why}' if why else ''}" for f, x, why in levels(a, t)[:2] if x >= 20]
    return out + [k["text"] for k in a["heart"]["keep"][-1:]]


def inner():
    """What somebody has made of their days so far (growth.py): the last evening they looked back, the plan for tomorrow, what they learnt, and whom they trust less."""
    return dict(day=None, aim=None, learnt=[], lean={}, changed=None, was=None, fears={}, trust={}, wish=None, mix=None)
