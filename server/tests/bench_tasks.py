"""How many of the tasks that owners give are finished? python server/tests/bench_tasks.py [tree] [town days] [none|demo]

Every kind of task that an owner may think of, given to new people of all sorts: an honest count, no picked examples.
"""
import asyncio
import collections
import json
import pathlib
import sys
import tempfile

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2])
sys.path[:0] = [str(root / "server"), str(root / "server" / "tests")]
from conftest import Config, Engine, Gateway, Store, add_ai, add_user  # noqa: E402

PEOPLE = ["A stubborn cook who wants her own café.", "A quiet painter.", "A doctor from Pune.", "A restless inventor.", "A singer who sleeps late.", "A tired man without a plan.", "A nurse who likes the sea.", "A clever trader.",
          "A shy student.", "A retired teacher with a loud laugh.", "A taxi driver who knows every lane.", "A tailor who hates needles."]
TASKS = {
    "go": ["Go to Marine Drive.", "Go to Juhu Beach.", "Take the train to Andheri.", "Visit the Gateway of India.", "Walk to the nearest temple.", "Go to Shivaji Park.", "Travel to Thane.", "Go home."],
    "meet": ["Talk to {p}.", "Meet {p} and say hello.", "Find {p}.", "Talk to someone new.", "Meet {p}.", "Ask {p} how the day was."],
    "friend": ["Make a friend.", "Become friends with {p}.", "Make two friends."],
    "earn": ["Earn 30 coins.", "Earn 100 coins.", "Work three shifts.", "Save 80 coins.", "Make some money.", "Pay back your debts."],
    "buy": ["Eat something.", "Buy a book.", "Buy two mangoes.", "Have dinner at the café.", "Buy a film ticket."],
    "give": ["Give {p} 5 coins.", "Send 10 coins to {p}."],
    "learn": ["Learn cooking.", "Do a computer course.", "Go to college and study business.", "Get a driving licence.", "Learn tailoring."],
    "job": ["Become a programmer.", "Work as a chaiwala.", "Get a job as a taxi driver.", "Become a doctor."],
    "build": ["Open a tea stall called Morning Glass.", "Build a bench.", "Plant a tree.", "Open a bakery called Warm Crust.", "Start a newspaper.", "Put up a sign that says Smile."],
    "business": ["Open a shop and make it bigger.", "Start a big business."],
    "own": ["Buy a flat.", "Buy a piece of land.", "Buy a flat in Virar."],
    "family": ["Get married.", "Get married and have a child."],
    "event": ["Go to a party.", "Play cricket.", "Hold a party with entry 3 coins.", "Go to a festival.", "Join a tournament.", "Organise a cricket match."],
    "steps": ["Earn 40 coins, then open a tea stall called Two Steps, then go to Juhu Beach.", "Learn cooking and then become a cook.", "Meet {p} and give {p} 3 coins."],
    "hard": ["Fly to the moon.", "Rob the hotel.", "Marry the sea."],
}

def check(kind, text, ev, end, me, him, layout, things):
    """Did it really happen? Read from the log of the world alone, never from what the agent says about itself."""
    d = [(x["type"], x["agent"], x["data"]) for x in ev]
    mine = [(t, x) for t, who, x in d if who == me]
    paid = lambda why: sum(x["amount"] for t, _, x in d if t == "money" and x["to"] == me and x["why"].startswith(why))
    n = next((int(w) for w in text.replace(".", " ").split() if w.isdigit()), 0)
    t = text.lower()
    at = lambda *names: any(k == "act" and any(m in (layout.PLACES.get(x.get("place"), {}).get("name", "") + "|" + str(x.get("place"))).lower() for m in names) for k, x in mine)
    acts = lambda *kinds: any(k == "act" and x["kind"] in kinds for k, x in mine)
    said = lambda o: any(k == "say" and who == o and x.get("to") == me for k, who, x in d)
    made = lambda kind: any(k == "thing_added" and x["thing"]["kind"] in kind for k, x in mine)
    cert = lambda c: any(k == "cert" and x["id"] == c for k, x in mine)
    friends = {x["with"] for k, x in mine if k == "bond" and x["kind"] in ("friends", "close")}
    gave = lambda n: sum(x["amount"] for k, x in mine if k == "money" and x["to"] == him and x["from"] == me) >= n
    job = lambda j: any(k == "job" and x["job"] == j for k, x in mine) or end.get("job") == j
    ate = any(k == "ate" and x["item"] != "hospital food" for k, x in mine)
    if kind == "go":
        return at("home") or acts("sleep") if "home" in t else at("marine drive") if "marine" in t else at("juhu") if "juhu" in t else at("andheri") if "andheri" in t else at("gateway") if "gateway" in t else at("shivaji park", "park") if "shivaji" in t else at("thane") if "thane" in t else at("temple")
    if kind == "meet":
        return said(him) if "{p}" in text else any(k == "say" and x.get("to") == me for k, _, x in d)
    if kind == "friend":
        return him in friends if "{p}" in text else len(friends) >= (2 if "two" in t else 1)
    if kind == "earn":
        got = paid("wages") + paid("bought") + paid("customers") + paid("prize")
        return got >= (n or 20) if "earn" in t or "make" in t else sum(k == "money" and x["why"] == "wages" and x["to"] == me for k, x in mine) >= 3 if "three" in t else end.get("top", 0) >= n if "save" in t else end.get("debt") == 0
    if kind == "buy":
        return ate if "eat" in t or "dinner" in t else sum(x.get("qty", 1) for k, x in mine if k == "item" and x.get("to") == me and x["item"] in ("mango" if "mango" in t else "film ticket" if "film" in t else "book")) >= (2 if "two" in t else 1)
    if kind == "give":
        return gave(n)
    if kind == "learn":
        return cert(next(c for w, c in (("cooking", "cooking"), ("computer", "computers"), ("business", "business"), ("driving", "driving"), ("tailor", "tailoring")) if w in t))
    if kind == "job":
        return job(next(j for j in ("programmer", "chaiwala", "taxi driver", "doctor") if j in t))
    if kind == "build":
        return made(("stall", "shop") if "tea stall" in t or "bakery" in t else ("bench",) if "bench" in t else ("tree",) if "tree" in t else ("newsstand",) if "newspaper" in t else ("sign",))
    if kind == "business":
        return any(x["owner"] == me and x.get("level", 1) >= (3 if "big business" in t else 2) for x in things)
    if kind == "own":
        return any(k == "flat" and x["flat"] for k, x in mine) if "flat" in t else any(k == "land" for k, x in mine)
    if kind == "family":
        f = end.get("family") or {}
        return bool(f.get("partner")) and ("child" not in t or bool(f.get("kids")))
    if kind == "event":
        return any(k == "meeting" for k, x in mine) if "hold" in t or "organise" in t else any(k == "guest" for k, x in mine)
    if kind == "steps":
        return (made(("stall", "shop")) and at("juhu")) if "two steps" in t else (cert("cooking") and job("cook")) if "cooking" in t else said(him) and gave(3)
    return False


async def main(days, model):
    c = Config(data=pathlib.Path(tempfile.mkdtemp()), world_calls_per_minute=10 ** 9, world_calls_per_day=10 ** 9)  # the pace limit counts real minutes, and here a day passes in one
    store = Store(c.data, "x")
    store.db.execute("PRAGMA synchronous=OFF")
    e = Engine(store, Gateway(store, c), c, 5)

    async def live(seconds):
        for _ in range(seconds):
            e.tick(1.0)
            if e.tasks:
                await e.settle()
    await live(1200)
    uid, given, top = add_user(e), [], {}
    emit = e.emit

    def watch(type_, agent=None, data=None, private=None):  # the most coins that anybody had in the hand
        ev = emit(type_, agent, data, private)
        if type_ == "money" and data["to"] in e.s["agents"]:
            top[data["to"]] = max(top.get(data["to"], 0), e.s["agents"][data["to"]]["money"])
        return ev
    e.emit = watch
    names = [a["name"] for a in e.s["agents"].values()]
    jobs = [(kind, text) for kind, texts in TASKS.items() for text in texts for _ in range(1 if kind == "hard" else 3)]
    for i, (kind, text) in enumerate(jobs):
        person = f"{'Tara Ivo Mina Joss Reva Omi Lalo Nia Pasu Gita'.split()[i % 10]}{i} Rao"
        aid = add_ai(e, uid, person, PEOPLE[i % len(PEOPLE)], model) if model else e.add_agent(person, PEOPLE[i % len(PEOPLE)], i, uid)
        await live(3)
        name = names[i * 7 % len(names)]
        him = next((a["id"] for a in e.s["agents"].values() if a["name"] == name), None)
        e.tell(aid, text.replace("{p}", name))
        given.append((kind, text, aid, him, e.s["seq"]))
        if i % 12 == 11:
            await live(900)
    await live(int(days * 14400))
    from unscriptia.world import layout
    log, out, why = list(store.events()), collections.defaultdict(collections.Counter), []
    for kind, text, aid, him, seq in given:
        a = e.s["agents"].get(aid) or {}
        real = check(kind, text, log[seq:], dict(a, top=top.get(aid, 0)), aid, him, layout, e.s["things"].values())
        k = next((k for k in a.get("tasks") or [] if k["text"]), None)
        says = k["state"] if k else "died" if aid in e.s.get("gone", {}) else "-"
        out[kind]["done" if real else "not done"] += 1
        if not real or k and says != "done":
            why.append((text, "DONE" if real else "NOT", says, k and k["steps"][k["at"]]["kind"], k and k["why"] or e.mem(aid).get("task_why", ""), a.get("money"), a.get("job")))
    for x in why:
        print(*x, sep=" | ")
    total = collections.Counter()
    for kind, n in out.items():
        print(f"{kind:9}", dict(n))
        if kind != "hard":
            total += n
    print("possible tasks:", sum(total.values()), dict(total), f"{100 * total['done'] / sum(total.values()):.0f} % finished")
    print("model calls:", sum(x["type"] == "model_reply" for x in store.events()), "gone:", json.dumps([(g["name"], g["why"]) for g in e.s.get("gone", {}).values()]))

asyncio.run(main(float(sys.argv[2]) if len(sys.argv) > 2 else 6, sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != "none" else None))
