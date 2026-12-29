"""The pages of the morning paper: everything in it is taken from the city, and a reader can find it."""
import json
import os

from test_courts import ready
from test_press import paper as desk
from unscriptia.world import layout, matches, press, state


def test_the_pages_say_what_is_so(make):
    e, people = desk(make, hour=4.2)
    a, o, hidden = people[:3]
    last = e.t - 1440 * e.minute
    e.emit("family", a["id"], dict(family=dict(partner=o["id"], since=round(e.t - 50 * e.minute, 1), kids=[dict(name="Little Tara", born=round(e.t - 20 * e.minute, 1))])))
    e.emit("family", o["id"], dict(family=dict(partner=a["id"], since=round(e.t - 50 * e.minute, 1), kids=[dict(name="Little Tara", born=round(e.t - 20 * e.minute, 1))])))
    mid = e.announce(dict(name="Azad Maidan", area="csmt", x=-7554.0, z=-468.0), "fair", "A small mela", "Rides", e.t + 300 * e.minute, 200, 3)
    e.announce(dict(name="Azad Maidan", area="csmt", x=-7554.0, z=-468.0), "fair", "Next week's mela", "Rides", e.t + 3000 * e.minute, 200)
    e.emit("diary", a["id"], dict(day=e.day() - 1, text="I looked at the sea for a long time."))
    p = e.make_up([], last)
    rows = {c["id"]: [r["text"] for r in c["rows"]] for c in p["columns"]}
    assert sum("got married" in x for x in rows["people"]) == 1 and sum("Little Tara was born" in x for x in rows["people"]) == 1, "each notice once"
    assert any("A small mela" in x and "3 coins" in x for x in rows["today"]) and not any("Next week" in x for x in rows["today"]) and e.s["meetings"][mid]
    assert rows["diary"] == [f"\u201cI looked at the sea for a long time.\u201d {a['name']}, {a['job']}"]
    games = matches.between(e.t, e.t + 1420 * e.minute, e.minute, e.config.start_hour)
    assert all(any(m["home"] + " v " + m["away"] in x for x in rows["games"]) for m in games)
    for m in matches.between(last, e.t - 300 * e.minute, e.minute, e.config.start_hour):
        assert any(matches.story(m, m["until"]) in x for x in rows["results"]), "how it ended"
    assert dict((k, n) for n, k in p["numbers"])["couples"] == 1 and all(len(c["rows"]) <= 9 for c in p["columns"] if c["id"] not in ("games", "results"))


def test_a_diary_that_is_private_stays_private(make):
    e, people = desk(make, hour=4.2)
    for a in people:
        a["owner"], a["diary"] = "somebody", [dict(day=e.day() - 1, text="SECRET")]
    for a in e.s["agents"].values():
        if a not in people:
            a["diary"] = []
    assert "SECRET" not in json.dumps(e.make_up([], e.t - 1440 * e.minute))
    people[0]["owner"], people[0]["hidden"] = None, True
    assert "SECRET" not in json.dumps(e.make_up([], 0)) and people[0]["name"] not in json.dumps(e.make_up([], 0)["columns"])


def test_a_paper_a_day_and_the_ones_before_it_stay(make):
    e, people = desk(make, hour=5)
    for i in range(9):
        x = e.told(e.tip("wedding", f"Wedding number {i}", "dadar2", who=[people[0]["id"]]), stage="out", text="They married.", by=[None, "our own desk"], editor=[None, press.NIGHT_DESK])
        e.t += e.minute
        e.print_paper()
        assert e.s["press"]["edition"]["front"][0]["head"] == x["head"]
        assert state.public_state(e.s, e.t)["paper"] == dict(day=e.day(), head=x["head"])
        e.t += 1440 * e.minute
    now = e.the_paper()
    assert len(now["days"]) == 1 + state.PAPERS and now["days"] == sorted(now["days"], reverse=True) and now["paper"]["day"] == now["days"][0]
    old = e.the_paper(now["days"][3])
    assert old["paper"]["front"][0]["head"] == "Wedding number 5" and e.the_paper(1)["paper"] is None
    e.told(x, stage="gone")
    assert e.the_paper()["paper"]["front"][0]["text"] == "They married.", "the paper keeps what the city forgets"
    assert len(json.dumps(e.s["press"])) < 60_000


def test_the_paper_of_an_older_city_gets_its_pages_once(make):
    e, people = desk(make, hour=9)
    x = e.told(e.tip("feast", "Diwali: the whole city is on its feet", "dadar2"), stage="out", text="…", by=[None, "our own desk"], editor=[None, press.NIGHT_DESK])
    e.s["press"]["edition"] = dict(day=e.day(), t=round(e.t - 300 * e.minute, 1), stories=[x["id"], "gone"], left={"dadar2": 2}, sold=4)
    assert state.public_state(e.s, e.t)["paper"] is None and e.the_paper()["paper"] is None
    for _ in range(2):
        e.press_at = 0
        e.press()
        ed = e.s["press"]["edition"]
        assert ed["sold"] == 4 and ed["left"] == {"dadar2": 2} and [q["head"] for q in ed["front"]] == [x["head"]] and not e.s["press"].get("past")
    shown = [state.public_event(dict(seq=1, t=1.0, type="edition", data=dict(edition=ed, paper=e.cover(ed["day"], [x]))))]
    assert shown[0]["data"] == dict(paper=dict(day=e.day(), head=x["head"])), "the pages themselves are fetched when somebody opens the paper"


def test_some_days_of_papers(make):
    e, people = ready(make, seed=4)
    for _ in range(3 * 14400):
        e.tick(1.0 if e.day() > 99 else 2.0)
    p = e.the_paper()
    assert len(p["days"]) >= 3 and p["paper"]["front"] and {"today", "results"} <= {c["id"] for c in p["paper"]["columns"]}
    text = json.dumps(p, ensure_ascii=False)
    assert "{" not in "".join(r["text"] for c in p["paper"]["columns"] for r in c["rows"]) and "None" not in text and len(text) < 20_000
    for c in p["paper"]["columns"]:
        for r in c["rows"]:
            assert ("x" not in r or -120_000 < r["x"] < 120_000) and all(i in e.s["agents"] or i in e.s["gone"] for i in r.get("who", []))
    if os.environ.get("SHOW"):
        print(json.dumps(p, ensure_ascii=False, indent=1))
