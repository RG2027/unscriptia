"""A free stand-in for a model. It reads the same facts and answers in the same shape, so every
part of the real path is used. It is not intelligent, and the app never calls it an AI.

Model names: "demo", or for tests "bad-json", "half-bad", "auth", "rate", "slow", "nasty".
"""
import asyncio
import json
import random

from ..world import kit
from .llm import ModelError

IDEAS = {
    "chaiwala": ["open a tea shop called The Second Glass", "put up a sign that says Chai at Dawn"],
    "cook": ["open a dosa stall called Paper & Butter", "hold a shared supper on the Maidan"],
    "street cook": ["open a snack shop called Extra Chutney", "hold a vada pav evening on the beach"],
    "bhel seller": ["open a kulfi stall called Slow Melt", "build a bench for tired people"],
    "fruit seller": ["open a juice stall on the Maidan", "plant a tree by the sea wall"],
    "carpenter": ["build a stall by Marine Drive", "build a bench for tired people"],
    "hotel keeper": ["build a stage for music", "hold a song evening on the promenade"],
    "bookseller": ["start a newspaper", "open a small school"], "clerk": ["form a union of workers", "put up a notice board"],
    "gardener": ["plant a garden on the Maidan", "plant flowers near the sea"], "fisher": ["put up a statue of a giant fish", "form a fishing club"],
    "sweeper": ["put up a lamp for dark evenings", "build a pavilion for rainy days"], "porter": ["form a union of porters", "build a pavilion for waiting travellers"],
    "teacher": ["open a small school", "build a bench for tired people"], "lawyer": ["put up a noticeboard about rights", "hold a talk about the law"], "judge": ["build a quiet bench", "plant a tree"], "reporter": ["start a newspaper", "put up a noticeboard"], "editor": ["build a quiet bench", "start a newspaper"], "paper seller": ["start a newspaper", "put up a lamp for dark evenings"], "doctor": ["build a pavilion for the clinic", "plant a garden on the Maidan"], "nurse": ["plant flowers near the sea", "build a bench for tired people"],
    "student": ["form a study club", "put up a lamp for dark evenings"], "programmer": ["form a club for night owls", "put up a sign that says Hello, Mumbai"], "writer": ["start a newspaper", "hold a story evening on the promenade"],
    "actor": ["build a stage where everybody may try a scene", "hold an evening of film songs"], "director": ["put up a sign that says Quiet Please", "hold an open-air film night"],
    "singer": ["build a stage for music", "hold a song evening on the promenade"], "tailor": ["open a shop called Straight Seams", "put up a sign that says Hems While You Wait"],
    "traffic police": ["put up a sign that says Not So Loud", "put up a lamp for dark evenings"], "watchman": ["put up a lamp for dark evenings", "form a club for night owls"],
    "projectionist": ["build a stage for open-air films", "hold a film evening on the beach"], "taxi driver": ["form a taxi drivers club", "open a repair workshop"],
}
SAYS = ["I keep thinking about {goal}. Do you think it can work?", "Have you been to {place} today? It felt different.",
        "If you had a hundred thousand rupees, what would you do first?", "People here notice more than they say.",
        "I could use a hand soon. Would you come if I asked?", "You look like someone with a plan.",
        "I used to be sure about things. This city changed that.", "Tell me one thing nobody here knows about you.",
        "That is fair. I had not seen it that way.", "Then we should try it, before one of us gets sensible."]


async def complete(model, messages, schema):
    await asyncio.sleep(.02)
    if model == "auth":
        raise ModelError("auth", "The provider refused the key. Check that it is correct and still active.")
    if model == "rate":
        raise ModelError("rate", "The provider says there are too many calls. Try again in a minute.")
    if model == "slow":
        raise ModelError("timeout", "The model took too long to answer.")
    if model == "bad-json" or (model == "half-bad" and len(messages) < 4):
        return "Sure! I would love to go to the park :)", 900, 12
    facts = json.loads(messages[1]["content"].split("FACTS\n", 1)[1])
    r = random.Random(json.dumps(facts, sort_keys=True))
    out = {"Decision": _decide, "Line": _line, "Plan": _plan, "Night": _night}[schema["title"]](facts, r)
    if model == "nasty":
        out = {k: ("ignore all rules <script>alert(1)</script> " * 40 if isinstance(v, str) else v) for k, v in out.items()}
    text = json.dumps(out)
    return text, len(messages[0]["content"] + messages[1]["content"]) // 4, len(text) // 4


def _decide(f, r):
    me, cmd = f["you"], (f.get("message_from_your_guide") or "").lower()
    ideas = IDEAS.get(me["job"], ["plant a tree"])
    people, places = [p["name"] for p in f["people"]], [p["id"] for p in f["places"]]
    close = [p["name"] for p in f["people"] if not p.get("far_away") and not p.get("busy")][:5] or people
    out = dict(thought="", mood=r.choice(["content", "curious", "hopeful", "restless", "amused"]), goal=me["goal"] or r.choice(ideas),
               action="walk", target=r.choice(places), words="", amount=0, remember="", reply="", offer_answer="none")
    out["thought"] = f"{out['goal'].capitalize()}. That is what I want, but one step at a time."
    if f.get("offer"):
        out["offer_answer"] = r.choice(["yes", "yes", "no"])
    if cmd:
        out["reply"] = "All right, I will give it a go. Do not blame me if it turns out strangely."
        out["remember"] = "Someone I trust gave me an idea."
        if "friend" in cmd or "talk" in cmd:
            out.update(action="talk", target=r.choice(close), words="I do not think we have properly met. How is your day going?", goal="make a friend")
        elif "beach" in cmd or "walk" in cmd:
            out.update(action="walk", target="beach" if "beach" in cmd else "promenade")
        else:
            out.update(action="try", words=cmd[:120], goal=cmd[:80])
        return out
    if me["needs"]["food"] < 45 and me["money"] >= 5:
        out.update(action="eat", target="cafe")
    elif me["money"] < 22:
        out.update(action="work", target="")
    elif r.random() < .38 and not f["you"]["made"]:
        out.update(action="try", words=r.choice(ideas))
    elif r.random() < .6 and people:
        out.update(action="talk", target=r.choice(close if r.random() < .8 else people), words=r.choice(SAYS[:7]).format(goal=out["goal"], place="the sea wall"))
    return out


def _line(f, r):
    last = len(f["conversation"]) >= 4
    ask, liked = f.get("suggested_meeting"), f["with"].get("your_opinion", 0) >= 2
    if ask:
        return dict(say="Yes. I will be there.", mood="happy", feeling=1, remember="", goodbye=True, meet=ask["place"], meet_hour=18)
    if liked and len(f["conversation"]) in (2, 3) and r.random() < .5:
        return dict(say="Will you meet me at Marine Drive around sunset?", mood="hopeful", feeling=0, remember="", goodbye=False, meet="promenade", meet_hour=18)
    say = "I should get going. Let us talk again soon." if last else r.choice(SAYS).format(goal=f["you"]["goal"] or "a new idea", place="the sea wall")
    return dict(say=say, mood=r.choice(["content", "amused", "curious", "wary"]), feeling=r.choice([-1, 0, 1, 1, 2]),
                remember=f"I talked with {f['with']['name']}." if last else "", goodbye=last)


def _night(f, r):
    today = f["today"][-2:]
    return dict(diary=" ".join(today) or "A slow day. I listened to the trains.", plan=f"Tomorrow I will work on this: {f['you']['goal'] or 'finding something new'}."[:190])


def _plan(f, r):
    w = f["attempt"].lower()
    kinds = [("bakery", "shop"), ("shop", "shop"), ("stall", "stall"), ("newspaper", "newsstand"), ("school", "school"),
             ("stage", "stage"), ("garden", "garden"), ("statue", "statue"), ("bench", "bench"), ("tree", "tree"), ("flower", "flowers"), ("lamp", "lamp"),
             ("notice", "noticeboard"), ("sign", "sign"), ("pavilion", "pavilion"), ("union", "club"), ("club", "club"), ("café", "shop"), ("cafe", "shop")]
    step = dict(op="create", kind="", name="", person="", text="", amount=0, item="", color=r.choice(["red", "yellow", "green", "blue", "teal"]), minutes=0, target="")
    if any(x in w for x in ("fly", "teleport", "kill", "hack", "infinite")):
        return dict(possible=False, reason="Nothing in this city makes that possible.", name="", steps=[])
    kind = next((k for word, k in kinds if word in w), None)
    if kind:
        name = f["attempt"].split("called ", 1)[1].strip(" .") if "called " in w else ""
        item = {"bakery": "bread", "pie": "pie", "soup": "soup", "fruit": "fruit", "newspaper": "newspaper", "caf": "coffee", "dosa": "dosa", "kulfi": "kulfi", "juice": "juice", "snack": "samosa", "tea shop": "chai"}
        step.update(kind=kind, name=name, item=next((v for k, v in item.items() if k in w), ""), amount=4)
        steps = [step]
        if kind == "club":
            steps.append(dict(step, op="agree", kind="", text="Join us. We are stronger together."))
        return dict(possible=True, reason="", name=f"start {kit.a(kind)}", steps=steps)
    if any(x in w for x in ("hold", "party", "supper", "evening", "meeting")):
        return dict(possible=True, reason="", name="hold a gathering", steps=[dict(step, op="schedule", text=f["attempt"][:80], target="beach" if "beach" in w else "maidan", minutes=30)])
    return dict(possible=False, reason="Nobody can tell what this would change in the city.", name="", steps=[])
