"""Something happens, a reporter goes there, an editor checks it, and it reaches people as a paper and on television."""
import pytest

from test_courts import ready as courts_ready
from unscriptia.world import layout, press, state


def paper(make, seed=5, hour=11):
    e, people = courts_ready(make, seed=seed)
    e.t += ((hour - e.hour) % 24) * 600
    e.press_at = e.trouble_at = 1e9
    return e, people


def hired(e, a, job):
    if a["job"] != job:
        e.change_job(a, job)
    a["money"] = max(a["money"], 4000)
    return a


def test_the_city_asks_for_two_reporters_an_editor_and_a_seller(make):
    e, people = paper(make)
    e.t += 6 * 14400
    e.hire()
    assert {a["job"] for a in e.s["agents"].values()} >= {"reporter", "editor", "paper seller"}, "nothing stays without anybody on the first morning"
    for _ in range(6):
        e.hire()
    jobs = [a["job"] for a in e.s["agents"].values()]
    assert [jobs.count(j) for j in ("reporter", "editor", "paper seller")] == [2, 1, 1]
    assert all(layout.workplaces(j, (0, 0)) for j in ("reporter", "editor", "paper seller"))


def test_a_reporter_goes_there_asks_and_the_editor_lets_it_out(make):
    e, people = paper(make)
    a, o, ed = people[:3]
    hired(e, a, "reporter"), hired(e, ed, "editor")
    here = e.area(a)["id"]
    x = e.goes_wrong("taps", here, layout.AREA[here]["name"], 300)
    lead, = e.stories("lead")
    assert lead["ref"] == x["id"] and lead["area"] == here
    assert not e.by_press(o) and e.by_press(a) and e.stories("going")[0]["by"] == [a["id"], a["name"]]
    e.r.random = lambda: .99
    seen = []
    for _ in range(9000):
        e.t += 1
        if e.t >= a["act"]["until"]:
            e.advance(a)
            seen.append(a["act"]["label"])
        if e.stories("desk"):
            break
    assert any("taking pictures" in s for s in seen) and any("asking people" in s for s in seen) and any("typing the story" in s for s in seen)
    story, had = e.stories("desk")[0], a["money"]
    e.t, e.press_at = e.t + 13 * e.minute, 0
    e.act(ed, "look", "at the desk", 100)
    e.press()
    out, = e.stories("out")
    assert out["id"] == story["id"] and out["editor"][0] == ed["id"] and "says" in out["text"] and a["money"] == had + press.FEE
    assert any(n["text"].startswith(press.TV) for n in e.s["news"])


def test_the_editor_sends_a_story_back_once(make):
    e, people = paper(make)
    a, ed = hired(e, people[0], "reporter"), hired(e, people[1], "editor")
    x = e.tip("opening", "New in Dadar: a tea shop", e.area(a)["id"])
    e.told(x, stage="desk", by=[a["id"], a["name"]], said=[["Ravi", "We needed that here."]])
    e.r.random = lambda: 0.0
    e.check(e.stories("desk")[0])
    back = e.stories("desk")[0]
    assert back["back"] and len(back["said"]) == 2
    e.check(back)
    assert e.stories("out") and not e.stories("desk")


def test_the_paper_is_printed_once_sold_and_gone(make):
    e, people = paper(make, hour=3)
    a = people[0]
    a["money"] = 5000
    x = e.tip("wedding", "Two people are getting married", e.area(a)["id"], fact="Two people are getting married.")
    e.told(x, stage="out", text="…", by=[None, "our own desk"], editor=[None, press.NIGHT_DESK])
    e.t += 1.5 * 600
    e.press_at = 0
    e.press()
    ed = e.s["press"]["edition"]
    assert ed["stories"] == [x["id"]] and sum(ed["left"].values()) >= len(e.s["agents"]) / 2
    e.press_at = 0
    e.press()
    assert e.s["press"]["edition"] is ed, "one paper a day"
    e.t += 3 * 600
    area = e.area(a)["id"]
    ed["left"][area] = 1
    assert e.buy_paper(a) and a["money"] == 5000 - press.PRICE and ed["left"][area] == 0 and ed["sold"] == 1 and x["id"] in a["read"]["seen"]
    assert any("getting married" in m["text"] for m in a["memories"]) and not e.buy_paper(a), "nobody buys it twice"
    o = next(o for o in people[1:] if o["id"] != a["id"])
    o["money"] = 5000
    ed["left"][e.area(o)["id"]] = 0
    assert e.buy_paper(o) and o["money"] == 5000 and ed["sold"] == 1, "a neighbour shares it"


def test_whoever_knows_from_the_news_is_not_surprised(make):
    e, people = paper(make)
    a = people[0]
    t = e.goes_wrong("local", e.area(a)["id"], "Western line", 200)
    x = e.told(e.stories("lead")[0], stage="out", by=[None, "our own desk"], text="…")
    e.reads(a, [x], "tv")
    e.r.random = lambda: .1
    assert a["read"]["kind"] == "local" and e.mem(a["id"])["knows"] == t["id"] and not e.packed(a, dict(do="board", to="dadar2", track=1, spot=None, then={}))


def test_a_name_in_the_news_and_the_page(make):
    e, people = paper(make)
    a, o = people[:2]
    x = e.told(e.tip("vote", "A new councillor", e.area(a)["id"], who=[a["id"]]), stage="out", by=[None, "our own desk"], editor=[None, press.NIGHT_DESK], text="…")
    e.reads(a, [x], "paper")
    assert any("My name is in the news" in m["text"] for m in a["memories"])
    assert not e.tip("vote", "A new councillor", e.area(a)["id"]), "told twice counts once"
    e.print_paper()
    page = e.newsroom()
    assert page["out"][0]["head"] == "A new councillor" and page["edition"]["stands"] and page["paper"] == press.PAPER


def test_nobody_reads_what_an_old_city_does_not_have():
    s = state.empty() if hasattr(state, "empty") else None
    if s:
        assert s["press"] == dict(stories={}, edition=None)
    assert set(press.SAID) == set(press.WEIGHT) and all(len(v) == 3 for v in press.SAID.values())


@pytest.mark.parametrize("seed", [4])
def test_some_days_of_news(make, seed):
    e, people = courts_ready(make, seed=seed)
    for _ in range(2 * 14400):
        e.tick(2.0)
    assert e.stories("out") and e.s["press"]["edition"] and len(e.s["press"]["stories"]) < 60
    assert sum(bool(a["read"]["seen"]) for a in e.s["agents"].values()) > 5
    assert not any("{" in x["text"] + x["head"] for x in e.s["press"]["stories"].values())
