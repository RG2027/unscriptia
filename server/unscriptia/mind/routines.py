"""Free life, made of code: what to do next and small talk. Used by everyone without an AI."""
import math

from ..world import layout
from ..world.prices import rs

GREET = ["Morning, {other}." , "Good to see you, {other}.", "{other}! You are out early.", "Ah, {other}. Walk slower, will you?", "Hello, {other}. Busy day?"]
WELCOME = ["You are new here, {other}! I am {me}. Welcome to Mumbai.", "So you are {other}. I am {me}, from down the lane. Have you eaten?", "New face! I am {me}. If you need anything, {other}, ask me first.",
           "Welcome, {other}. I am {me}. The city is loud, but it grows on you."]
ARRIVED = ["Thank you, {other}. I only got here today.", "I came with one bag and no plan, {other}.", "Is it always this loud, {other}? I like it.", "You are the first person here who asked my name."]
GREET_LATE = ["Evening, {other}.", "Still up, {other}?", "Quiet tonight, {other}.", "Good evening, {other}."]
TALK = {
    "rain": ["This rain gets into everything.", "My umbrella has given up on me.", "Trains will be late. Trains are always late in this.", "First rain smells better than any perfume."],
    "clear": ["Look at that sea. It costs nothing.", "Come to the sea wall later. The sunset will be good.", "Too hot already, and it is not even noon."],
    "fog": ["I cannot see the end of the street.", "Drive slowly in this fog.", "Even the crows are waiting for the fog to lift."],
    "flood": ["My shoes are in my bag and my bag is on my head.", "The water at the subway is up to the knee again.", "Every year the same water, every year we are surprised."],
    "local": ["I have let one train go, and the next one looks worse.", "Somebody's elbow and I are good friends now.", "They say it is the signal. It is always the signal."],
    "film": ["Have you seen the new film? No? Then I will not tell you the end.", "They shoot near here. I combed my hair, just in case.", "Everybody in this city has a script in the drawer."],
    "road": ["I look twice now. Nobody is waiting for me in heaven.", "They drive as if they had a second life in the boot.", "Two minutes later and alive. That is my new rule."],
    "power": ["No fan, no light, and suddenly everybody is outside and talking.", "I had forgotten how many stars there are.", "The ice cream man says: today everything has to go."],
    "taps": ["One bucket for cooking, one for the rest. That is today.", "The tanker comes at the hour when nobody is at home.", "I know the whole building now, from standing in line."],
    "fire": ["Did you see the smoke at the market? Everybody is out, thank God.", "The fire engine was there before my tea was cold."],
    "cloudy": ["It wants to rain, I can feel it.", "Good weather for chai.", "The sea has gone the colour of steel."],
    "chaiwala": ["Half a glass, full strength. That is cutting chai.", "Ginger first, then sugar, then gossip.", "I know who is in love by who orders two."],
    "cook": ["Bun, butter, chai. The rest is decoration.", "That table has heard forty years of arguments.", "No outside philosophy, please. Order first."],
    "street cook": ["Extra green chutney? You are brave.", "Office crowd eats standing, laughing, late.", "The secret is the garlic. Do not tell anyone."],
    "bhel seller": ["Sweet, spicy or both? Both is the answer.", "Eat it fast, before it goes soft.", "The crows here are better thieves than anyone."],
    "fruit seller": ["Squeeze with your eyes, not your fingers.", "Sixty rupees a mango. It smells like more.", "Marigolds sell out before any festival."],
    "carpenter": ["Teak listens. Plywood argues.", "Measure twice, then once more.", "Wood is getting scarce at the works."],
    "hotel keeper": ["Every guest wants the sea view. I have four.", "The lift is resting today.", "Somebody left one shoe again. Always one."],
    "bookseller": ["Someone put the poems under Cooking again.", "I sold a book and it came back with notes.", "Quiet people read the loudest books."],
    "clerk": ["Your file is moving. Slowly, but moving.", "Everything is in order. Mostly.", "One stamp is missing. One is always missing."],
    "gardener": ["Twelve cricket matches on one ground. My poor grass.", "Water early, talk softly. It works.", "That tree is older than the station."],
    "fisher": ["The sea gave me two slippers today. Both left.", "The big one looked right at me.", "Patience is most of the catch."],
    "sweeper": ["Leaves again. Always leaves.", "You learn a lot from what people drop.", "Clean road, clear head."],
    "porter": ["Three bags, one umbrella, no thank you.", "Platform changed again. Run!", "I can tell a first visit by the eyes."],
    "projectionist": ["Third week, and they still cry at the same scene.", "Best seat is the one behind the light.", "The hero is late today. The reel is stuck."],
    "taxi driver": ["Meter is honest. Traffic is not.", "Left at the signal took me one whole song.", "I have driven past the sea ten thousand times. I still look."],
    "boatman": ["Ten minutes to the island and back. The sea decides.", "Hold the rail, not your phone.", "From the water, the whole city looks calm."],
    "dabbawala": ["Two hundred boxes, not one lost.", "Lunch does not wait, and neither do I.", "I know who is on a diet and who is lying."],
    "street painter": ["The wall was grey. Now it is arguing.", "Rain is my strictest critic.", "I painted a door here once. People knock."],
    "film extra": ["I walked past the hero eleven times today.", "In this one I am third man at the tea stall.", "Keep your face to the light and look busy."],
    "teacher": ["Nobody did the homework. I did not do mine either, once.", "The smallest one asks the hardest questions.", "Under a tree, nobody falls asleep."],
    "lawyer": ["Read what you sign. Then read it once more.", "The file is thicker than the case.", "Another date. It is always another date."],
    "actor": ["I can cry on the left side only. The left is my good side.", "They said they would call. They always say that.", "I say my lines on the train, and everybody gives me room."],
    "director": ["Once more, please, and this time mean it.", "The light was perfect until somebody opened a tiffin.", "A film is ten weeks of waiting and one good minute."],
    "reporter": ["First I look, then I ask, then I write. In that order.", "Everybody saw it, and everybody saw something else.", "The story is short, the way back is long."],
    "editor": ["Who says so? That is my whole job, one question.", "I took out half of it. Now it is good.", "A mistake in print lives longer than I do."],
    "paper seller": ["The first bundle is still warm when it comes.", "People read the headline and pay for the rest.", "By ten the news is old, and so am I."],
    "news": ["Did you see the news yesterday?", "It was in the paper, so now everybody was there.", "I only read the front page. The rest I hear from the neighbours."],
    "news_trouble": ["I saw it on television, so I took another way.", "They showed our street on the news. It looks smaller there."],
    "news_court": ["The paper says how the judge decided. I had thought it would go the other way.", "You read about that case? Patience, that is what it takes."],
    "news_people": ["There was a story about somebody I pass every day. I never knew.", "Good news in the paper, for once."],
    "judge": ["I heard both sides, and then I had tea.", "People come angry and go home tired. That is something.", "The law is simple. Mornings are hard."],
    "doctor": ["Everyone says it is only a cough.", "Walk more, worry less. That will be nothing.", "I prescribe the sea. It works on most things."],
    "nurse": ["They thank the doctor. They remember me.", "Drink some water. Now, please.", "Twelve hours on my feet, and one good joke."],
    "student": ["I have read this page nine times.", "The exam is soon. Do not ask how soon.", "I study best next to snacks."],
    "programmer": ["It works on my machine.", "I fixed one thing. Two others woke up.", "Have you tried turning it off and on?"],
    "writer": ["I wrote one good line today. I may keep it.", "Careful, or I will put you in a story.", "The first page is easy. It is the second one."],
    "singer": ["The sea keeps time better than any drummer.", "Somebody threw a ten rupee note. Somebody else threw a slipper.", "High notes before breakfast are a crime."],
    "tailor": ["Nobody ever has two equal shoulders.", "It will be ready on Thursday. Some Thursday.", "I can tell your mood from your collar."],
    "traffic police": ["A horn is not a brake.", "I waved at forty taxis. One waved back.", "Everyone is late, so nobody is."],
    "watchman": ["Nothing happened today. That means I did it well.", "The cat comes at two. We nod.", "I know every shadow on this road."],
    "tired": ["I could sleep standing in a local train.", "One more hour and then home."], "hungry": ["I have been thinking about vada pav since noon.", "Is the café still open?"],
    "poor": ["Money is thin this week.", "I should take another shift."],
    "thing": ["Have you seen {thing}? It is really there now.", "Somebody built {thing}. I walked past twice to be sure."],
}
FRIEND = ["Good, it is you.", "There you are, {other}. Sit with me a minute.", "{other}! I saved you the good half of the wall.", "I was hoping you would come this way."]
RIVAL = ["Oh. You.", "I was having a good day, {other}.", "Say it quickly, {other}.", "This side of the road was quiet."]
COLD = ["That is what you always say.", "I have nothing to add.", "Ask someone who agrees with you.", "Let us not pretend, {other}."]
COLD_BYE = ["Fine.", "We are done here.", "Mind the kerb.", "I have better places to stand."]
MET = ["You came! I was sure you would, {other}.", "Right on time. {place} suits you.", "So we both remembered. Good.", "I saved you a place, {other}."]
INVITE = ["Meet me at {place} {time}?", "Come to {place} {time}. I will wait.", "{place}, {time}. Bring an appetite."]
YES = ["I will be there.", "It is a promise.", "Done. Do not be late.", "Yes. I would like that."]
ANSWER = ["Is that so?", "I was thinking the same.", "You always say that.", "Well, that explains a lot.", "I will believe it when I see it.", "Ha! Fair enough."]
BYE = ["Well, back to it.", "Take care of yourself.", "See you around, {other}.", "I should get going."]


# Questions people ask, and what the other one says to them. Every answer is true: it is read from the public state of the world.
ASK = {
    "work": ["How is work, {other}?", "Busy day at work, {other}?", "What is new at work?"],
    "food": ["Have you eaten, {other}?", "You look hungry. Did you eat?"],
    "dream": ["What do you really want, {other}?", "If you had all the money in the city, what then?", "Are you happy with just this, {other}?"],
    "rest": ["Did you sleep at all, {other}?", "You look tired. Are you?"],
    "made": ["Is it true that you made {thing}?", "I saw {thing}. Was that you, {other}?"],
    "third": ["What do you think of {third}?", "Have you met {third}, {other}?", "Between us: {third}. Yes or no?"],
    "new": ["How do you like Mumbai so far, {other}?", "Have you got lost yet, {other}?"],
}
EATEN = ["Yes, and too much of it.", "I have, thank you. You?", "Yes. I could not eat another bite."]
HUNGRY = ["Not since this morning.", "No, and now I can think of nothing else.", "Not yet. Do not say food again."]
WANT = ["I want to {dream}. Do not laugh.", "One thing. To {dream}.", "To {dream}. There, I said it aloud.", "You will think it is silly. I want to {dream}."]
RESTED = ["Like a stone. The first train woke me.", "Well enough. The fan did all the talking.", "Yes. I even dreamed about the sea."]
WEARY = ["Hardly. The street had a wedding.", "No. My feet are a day behind me.", "I will sleep when the horns do."]
MADE = ["That was me. Every nail of it.", "Yes. It looks better in the evening.", "It was me. Is it straight? Tell me it is straight."]
GOOD = ["{third}? One of the good ones.", "I would trust {third} with my last umbrella.", "{third} and I get along. It surprises us both."]
ILL_SAID = ["{third}? {third} {why}.", "I will say only this: {third} {why}.", "Let us talk of something nicer than {third}."]
MEH = ["{third}? We say hello. That is all.", "I do not know {third} well enough to complain.", "{third}? Ask me again next week."]
LOST = ["Twice before breakfast. I am proud of it.", "I love it. My ears need a day off.", "I took the train the wrong way and it was still nice."]


def ask(r, s, a, o, new=False):
    """A question that makes sense for this person now: its kind, the words, and whom it is about."""
    kinds = ["work", "work", "food", "dream", "rest"]
    made = [x["name"] for x in s["things"].values() if x["owner"] == o["id"]]
    known = [p for p in a["opinions"] if p != o["id"] and p in s["agents"] and not s["agents"][p].get("hidden")]
    kinds += ["made"] * 2 * bool(made) + ["third"] * 3 * bool(known)
    if new:  # everybody wants to know who the new face is
        kinds = ["new", "new", "dream", "food"]
    kind, third = r.choice(kinds), None
    if kind == "third":
        third = r.choice(known)
    text = r.choice(ASK[kind]).format(other=o["name"].split()[0], thing=r.choice(made) if made else "", third=s["agents"][third]["name"].split()[0] if third else "")
    return kind, text, third


def answer(r, s, a, kind, third, needs, why=""):
    """The true answer of a to that question. Private thoughts and memories are never used here."""
    if kind == "work":
        return r.choice(TALK.get(a["job"], MEH[:0]) or EATEN)
    if kind == "food":
        return r.choice(HUNGRY if needs["food"] < 50 else EATEN)
    if kind == "rest":
        return r.choice(WEARY if needs["rest"] < 45 else RESTED)
    if kind == "dream":
        d = a["dream"].strip().rstrip(".")
        return r.choice(WANT).replace("{dream}", (d[3:] if d.lower().startswith("to ") else d)[:110])
    if kind == "made":
        return r.choice(MADE)
    if kind == "new":
        return r.choice(LOST)
    p = s["agents"].get(third)
    if not p:
        return r.choice(ANSWER)
    score = a["opinions"].get(third, {}).get("score", 0)
    return r.choice(GOOD if score >= 3 else ILL_SAID if score <= -2 else MEH).format(third=p["name"].split()[0], why=why or "and I do not agree")


def line(r, s, a, other, turn, last, hour, needs, bond=""):
    name = other["name"].split()[0]
    if bond == "rivals":
        return r.choice(COLD_BYE if last else RIVAL if turn < 2 else COLD).format(other=name)
    if turn == 0 and bond in ("friends", "close") and r.random() < .7:
        return r.choice(FRIEND).format(other=name)
    if last:
        return r.choice(BYE).format(other=name)
    if turn == 0:
        return r.choice(GREET if 5 <= hour < 17 else GREET_LATE).format(other=name)
    if turn % 3 == 2 and r.random() < .5:
        return r.choice(ANSWER)
    keys = [s["weather"], a["job"], a["job"]]
    keys += [x["kind"] for x in s["troubles"].values() if x["area"] == layout.area_at(*layout.act_at(a["act"]))["id"] or x["kind"] == "local"] * 3
    keys += ["road"] * (a["inner"]["fears"].get("road", 0) >= 25)
    if kind := a["read"]["kind"]:
        keys += ["news", "news_trouble" if kind in ("flood", "fire", "power", "local", "taps", "crash") else "news_court" if kind in ("court", "police", "vote") else "news_people"]
    keys += ["tired"] if needs["rest"] < 35 else []
    keys += ["hungry"] if needs["food"] < 35 else []
    keys += ["poor"] if a["money"] < 150 else []
    made = [x["name"] for x in s["things"].values()]
    keys += ["thing"] * 2 if made else []
    p = a.get("project")
    if p and r.random() < .3:
        left = p["coins"] - a["money"]
        text = f"I am saving for {p['name']}. {rs(left)} to go." if left > 0 else f"I have the money for {p['name']}. Now I only need the courage."
        if text not in {l["text"] for l in a["lines"][-6:]}:
            return text
    said = {l["text"] for l in a["lines"][-12:]}
    options = [x for k in keys for x in TALK.get(k, [])]
    options = [x for x in options if x not in said] or options
    return r.choice(options).format(thing=r.choice(made) if made else "")


def near(r, a, s, options, reach=110):
    """Picks one place or thing. What is close comes to mind first."""
    at = layout.act_at(a["act"])
    where = lambda k: (q["x"], q["z"]) if (q := layout.PLACES.get(k) or s["things"].get(k)) else at
    # The next suburb is a train ride away. That is a decision of its own, not an accident.
    here = layout.area_at(*at)["id"]
    options = [k for k in options if (layout.PLACES.get(k) or s["things"].get(k) or {}).get("area", here) == here] or options
    return r.choices(options, [1 / (1 + (layout.apart(where(k), at) / (reach * 7)) ** 2) for k in options])[0]


def choose(r, s, a, needs, hour, free_people, food_places, new=False, hungry_plate=False, t=None):
    """Pick an everyday action by need, hour and habit."""
    night = (hour - a["owl"]) % 24
    here, home = layout.area_at(*layout.act_at(a["act"])), layout.AREA[layout.HOMES[a["home"]]["area"]]
    # The way home takes time: an hour on foot through a real suburb, two with a train ride. Nobody starts it at midnight.
    night += 2 if here is not home else 1
    late = hour >= 19 or hour < 6  # the shops close soon, or only the tea at the station is left: nobody goes to bed on an empty stomach
    if food_places and a["money"] >= 2 and (needs["food"] < 12 or late and needs["food"] < 45 and needs["rest"] >= 8):
        return dict(action="eat", target=near(r, a, s, food_places, 40))
    if needs["food"] < 15 and not food_places and a["money"] < 6 and hungry_plate:
        return dict(action="eat")  # the community kitchen
    # Trains stop for the night: who is out starts for home while there is still one, with some time to spare.
    last = t is not None and hour >= 14 and here is not home and not a["homeless"] and layout.RAIL.stranded(here["id"], home["id"], t + 1500) and not layout.RAIL.stranded(here["id"], home["id"], t + 200)
    if needs["rest"] < 8 or last and not new or (night >= 22.5 or night < 5) and not new:  # nobody goes to bed on their first evening in Mumbai
        return dict(action="sleep")
    if needs["food"] < 38 and food_places and a["money"] >= 2:
        return dict(action="eat", target=near(r, a, s, food_places, 40))
    if needs["rest"] < 25:
        return dict(action="rest", target=near(r, a, s, layout.REST, 40))
    if needs["food"] < 38 and a["money"] < 6:
        return dict(action="work")
    working = 8 <= (hour - a["owl"] * .4) % 24 < 17
    poor = a["money"] < 14 or a["debt"] > 0  # first the rent and the next meal, then everything else
    if poor and 6 <= hour < 22 and r.random() < .75:
        return dict(action="work")
    # Whoever has come to a mall looks around for a while: a shop or two, something to eat, a seat under the palms.
    mall = layout.inside_of(layout.act_at(a["act"]))
    if mall and not 11 <= hour < 21.5:  # it closes at ten
        return dict(action="walk", target=f"{here['id']}_station")
    if mall and hour < 21 and r.random() < .78:
        shops = layout.shops_in(mall)
        if r.random() < .7:  # mostly on the same floor
            shops = [k for k in shops if layout.PLACES[k]["inside"] == mall] or shops
        goods = [k for k in shops if (x := s["shops"].get(k)) and x["item"] in layout.FUN and x["stock"] > 0 and x["price"] <= a["money"] - 300]
        meals = [k for k in shops if k in food_places]
        seats = [k for k in (mall, *shops) if k in layout.SITS]
        films = [k for k in layout.shops_in(mall) if (x := s["shops"].get(k)) and x["item"] == "film ticket" and x["stock"] > 0 and x["price"] <= a["money"] - 300] if hour < 20.5 and needs["food"] > 45 and needs["rest"] > 40 else []
        pick = r.choices(("look", "buy", "eat", "sit", "film"), (3, 1.6 if goods else 0, 1.6 if meals and needs["food"] < 80 and a["money"] > 300 else 0, 1.2 if seats else 0, .9 if films else 0))[0]
        if pick == "film":
            return dict(action="buy", target=films[0])
        if pick == "buy":
            return dict(action="buy", target=r.choice(goods))
        if pick == "eat":
            return dict(action="eat", target=r.choice(meals))
        if pick == "sit":
            return dict(action="rest", target=r.choice(seats))
        return dict(action="walk", target=r.choice(shops or [layout.building(mall)]))
    # What is in another suburb costs two tickets and half a day. Whoever cannot pay, is hungry or would come back in the night does not think of it.
    away = needs["food"] > 55 and 6 <= hour < 15 and a["money"] > 200
    can = lambda area: away or area == here["id"]
    meetings = [m for m in s["meetings"].values() if m["at"] <= t < m["until"] and not m["price"] and a["id"] not in m["guests"] and can(layout.PLACES[m["place"]]["area"])] if t is not None else []
    tables = [k for k in food_places if k in layout.TABLES]  # lunch or dinner out, before one is really hungry
    odds = [("work", (5 if working else .6) * (1.5 if a.get("project") else 1)), ("walk", 2.4), ("rest", 1.6), ("talk", (1.8 + (100 - needs["company"]) / 16) if free_people else 0),
            ("outing", .5 if away and a["money"] > 400 else 0), ("mall", 1.3 if away and hour >= 9 and a["money"] > 900 else 0), ("visit", 1.5 if s["things"] else 0), ("meeting", 1.2 if meetings else 0), ("buy", min(3, (a["money"] - 800) / 700) if a["money"] > 800 and not a.get("project") else 0),
            ("dine", 1.6 if tables and needs["food"] < 78 and a["money"] > 400 and (12 <= hour < 15 or 19 <= hour < 23) else 0)]
    things = [k for k, x in s["things"].items() if can(x["area"])]
    odds = [o for o in odds if (o[0] != "visit" or things) and (o[0] != "meeting" or meetings)]
    pick = r.choices([o[0] for o in odds], [o[1] for o in odds])[0]
    if pick == "talk":
        at = layout.act_at(a["act"])  # friends first, and those who are near
        liked = [max(1, 6 + a["opinions"].get(p, {}).get("score", 0)) / (1 + (math.dist(layout.act_at(s["agents"][p]["act"]), at) / 400) ** 2) for p in free_people]
        return dict(action="talk", target=r.choices(free_people, liked)[0])
    if pick == "walk":
        return dict(action="walk", target=near(r, a, s, layout.STROLL, 60))
    if pick == "dine":
        friends = [p for p in free_people if a["opinions"].get(p, {}).get("score", 0) > 2 and s["agents"][p]["money"] > 300]
        return dict(action="eat", target=near(r, a, s, tables, 80), **({"mate": r.choice(friends)} if friends else {}))
    if pick == "outing":  # by train to another part of the city, more often to a near one
        far = layout.RAIL.hops(here["id"])
        goal = r.choices([x for x in far if x != here["id"]], [1 / max(1, d) ** 1.5 for x, d in far.items() if x != here["id"]])[0]
        return dict(action="walk", target=r.choice([k for k in layout.STROLL if layout.PLACES[k]["area"] == goal] or [layout.CLINIC[goal]]))
    if pick == "mall":
        at = layout.act_at(a["act"])  # rather a near one, and the big one a little more often
        return dict(action="walk", target=r.choices(layout.MALLS, [(2 if k == "phoenix" else 1) / (1 + (layout.apart((layout.PLACES[k]["x"], layout.PLACES[k]["z"]), at) / 7000) ** 2) for k in layout.MALLS])[0])
    if pick == "visit":
        return dict(action="walk", target=near(r, a, s, things, 60))
    if pick == "meeting":
        return dict(action="attend", target=r.choice(meetings)["id"])
    if pick == "rest":
        return dict(action="rest", target=near(r, a, s, layout.SEATS, 60))
    if pick == "buy":
        shops = [k for k, x in s["things"].items() if k in things and x["item"] and x["stock"] > 0 and x["price"] <= a["money"] and x["owner"] != a["id"]]
        fun = [k for k, x in s["shops"].items() if "floor" not in layout.PLACES[k] and x["item"] in layout.FUN and x["stock"] > 0 and x["price"] <= a["money"] and can(layout.PLACES[k]["area"]) and layout.is_open(k, hour)]
        return dict(action="buy", target=near(r, a, s, shops + fun, 60)) if shops or fun else dict(action="work")
    return dict(action="work")


def obey(command, people):
    """Without an AI, an agent understands only simple orders."""
    c = command.lower()
    for pid, name in people:
        if name.lower().split()[0] in c.split() or name.lower() in c:
            return dict(action="talk", target=pid), f"I will go and find {name.split()[0]}."
    if "friend" in c or "talk" in c:
        return (dict(action="talk", target=people[0][0]), "I will say hello to someone.") if people else (None, "There is nobody about.")
    if any(w in c for w in ("eat", "food", "hungry")):
        return dict(action="eat"), "Good idea. I will find something to eat."
    if any(w in c for w in ("sleep", "home", "bed")):
        return dict(action="sleep"), "Home it is."
    if any(w in c for w in ("work", "earn", "money", "job")):
        return dict(action="work"), "Back to work, then."
    if any(w in c for w in ("rest", "sit", "relax")):
        return dict(action="rest"), "I will sit down for a while."
    for k, p in layout.PLACES.items():
        if k in c or any(w in c for w in p["name"].lower().split() if len(w) > 4):
            return dict(action="walk", target=k), f"I am on my way to {p['name']}."
    return None, "I did not understand that. Until I have an AI, say it plainly: go to a place, meet someone, earn or save money, buy something, learn a trade, open a stall, buy a flat, get married, go to a party."
