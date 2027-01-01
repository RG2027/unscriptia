"""What a player can eat, buy and work at, and where: web/src/play/errands.json, made from the places, shops and trades of the city.

The page asks for the file only when somebody plays, so the server has nothing to do with it.
    python tools/city/errands.py          server/tests/test_walk.py says when it has to run again
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
from unscriptia.mind import prompts  # noqa: E402,F401  the world is loaded in this order
from unscriptia.world import layout, life, prices  # noqa: E402

OUT = ROOT / "web/src/play/errands.json"
DOES = {
    "bhel seller": "mixing bhel", "boatman": "mending a boat engine", "bookseller": "selling books", "carpenter": "sawing planks", "chaiwala": "pouring chai", "clerk": "working through the files", "cook": "cooking and serving", "dabbawala": "sorting lunch boxes", "doctor": "seeing patients",
    "film extra": "waiting for the film crew", "fisher": "selling the night's catch", "fruit seller": "calling out the prices", "gardener": "watering the trees", "hotel keeper": "looking after guests", "lawyer": "reading files in the bar room", "nurse": "helping patients", "paper seller": "selling the morning paper",
    "porter": "carrying bags", "programmer": "fixing a program", "projectionist": "setting up the screen", "reporter": "writing a report", "singer": "singing for the people", "street cook": "frying and serving", "street painter": "painting a wall", "student": "helping in the library", "sweeper": "sweeping",
    "tailor": "taking measurements and sewing", "taxi driver": "driving passengers", "teacher": "teaching a class", "traffic police": "directing the traffic", "watchman": "watching the gate", "writer": "writing letters for people",
}
WATER = {"boatman": ("gateway", "dock")}  # nobody looks for a boatman in a street far from the sea
NOT_FOR_ALL = ("actor", "director", "judge", "editor", "student")  # one is asked for these


MENU = {  # what stands on the card of a place that the map knows only by its trade (web/src/scene/units.ts)
    "r": ["thali", "masala dosa", "biryani"], "q": ["vada pav", "pav bhaji", "misal pav"], "c": ["cutting chai", "bun maska", "coffee"], "b": ["sandwich", "fried rice", "seekh kebab"],
    "k": ["samosa", "jalebi", "mawa cake"], "g": ["bread", "fruit"], "z": ["paratha", "buffet dinner"], "home": ["poha"],
}


def made():
    """jobs: trade, the course it needs or is paid better for, whether it is needed, and what one does. goods: what is sold, and how filling it is. places: id, where one stands for it, which of the goods, its price, and the trades that are wanted there. menu: for each trade, which goods at which price."""
    jobs = [j for j in sorted(layout.JOBS) if j not in NOT_FOR_ALL]
    goods, work = sorted(layout.FOOD), {}
    for j in jobs:
        for k in dict.fromkeys([layout.JOBS[j][0], *(p for p, *_ in layout.ALSO.get(j, []))]):
            if j not in WATER or k in WATER[j]:
                work.setdefault(k, []).append(jobs.index(j))
    rows = []
    for k in sorted({*(k for k, x in layout.SHOPS.items() if x[0] in layout.FOOD), *work}):
        item, price, *_ = layout.SHOPS.get(k, ("", 0))
        spot = (layout.VISIT.get(k) or layout.WORK[k])[0]
        rows.append([k, round(spot["x"]), round(spot["z"]), goods.index(item) if item in layout.FOOD else -1, price if item in layout.FOOD else 0, *work.get(k, [])])
    return dict(jobs=[[j, life.FOR_JOB.get(j, ""), int(j in life.NEEDED), DOES[j]] for j in jobs], goods=[[g, layout.FOOD[g]] for g in goods], courses={k: [c[0], c[1], c[2], c[3]] for k, c in life.COURSES.items()},
                wage=[life.WAGE, life.SKILLED, life.RISE], menu={k: [[goods.index(g), prices.REAL[g]] for g in v] for k, v in MENU.items()}, places=rows)


def text():
    return json.dumps(made(), ensure_ascii=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(text(), encoding="utf-8")
    print(len(text()), "bytes")
