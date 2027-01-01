"""Bollywood: from the audition to the ticket window."""
import re

import pytest
from test_heart import at_hour
from test_shades import ready

from unscriptia.mind import routines
from unscriptia.world import bolly, layout, life, press


def morning(e):
    e.t += 1440 * e.minute
    e.film_day()


def a_film(make):
    """A town with a director who has just had an idea."""
    e, people = ready(make, 10)
    boss = people[0]
    e.change_job(boss, "director")
    e.new_film(boss)
    return e, people, next(iter(e.s["films"].values()))


def test_the_schools_stand_where_the_map_has_them():
    names = {layout.PLACES[k]["name"] for k in layout.ACTING}
    assert len(names) == 9 and "Whistling Woods International" in names and [layout.PLACES[k]["name"] for k in layout.SETS] == ["Dadasaheb Phalke Film City"]
    for k in (*layout.ACTING, *layout.SETS):
        p = layout.PLACES[k]
        assert len(layout.VISIT[k]) >= 5 and all(abs(s["x"] - p["x"]) + abs(s["z"] - p["z"]) < 80 for s in layout.VISIT[k])
    assert life.NEEDED["actor"] == "acting" and all(k in layout.VISIT for k in bolly.OUTSIDE)


def test_words_for_everything():
    assert "film" in press.WEIGHT and len(press.SAID["film"]) == 3 and all(k in routines.TALK for k in ("film",)) and set(bolly.TWO) and all(len(x) == 4 for x in bolly.TWO.values())
    text = open(bolly.__file__, encoding="utf-8").read().lower()
    assert not re.search(r"\b(khan|kapoor|bachchan|kumar|roshan|sholay|dangal|yash raj|dharma)\b", text), "stars and films are made up"


def test_a_lesson_is_at_a_real_school(make):
    e, (a, *_) = ready(make, 10)
    assert e.school_for(a, "acting") in layout.ACTING and e.school_for(a, "law") not in layout.ACTING


def test_the_best_get_the_roles_and_the_others_are_sad(make):
    e, people, f = a_film(make)
    people[1]["certs"] = ["acting"]
    e.movie(f, heard={p["id"]: n for p, n in zip(people[1:6], (50, 90, 40, 30, 20))})
    e.t += bolly.CAST * 1440 * e.minute
    e.film_day()
    f = e.s["films"][f["id"]]
    assert f["stage"] == "shooting" and [c[0] for c in f["cast"][:2]] == [people[1]["id"], people[2]["id"]], "who learnt it plays the lead"
    assert any("I have a role" in m["text"] for m in people[1]["memories"])


def test_a_film_runs_from_the_idea_to_the_last_day(make):
    e, people, f = a_film(make)
    e.movie(f, heard={p["id"]: 80 for p in people[1:6]})
    e.t += 2 * 1440 * e.minute
    e.film_day()
    a = people[1]
    for p in people[:6]:
        e.do_cut(p, dict(film=f["id"]), [])
    f = e.s["films"][f["id"]]
    assert f["days"] == 5 and a["money"] > 6000, "a day on the set is paid"
    e.t += 4 * 1440 * e.minute
    e.film_day()
    assert e.s["films"][f["id"]]["stage"] == "cutting" and sum(a["screen"][k] for k in ("small", "big", "lead")) == 1
    e.t += 2 * 1440 * e.minute
    e.film_day()
    f = e.s["films"][f["id"]]
    assert f["stage"] == "running"
    e.r.random = lambda: .1
    assert e.programme("cinema", [], None) == f["title"]
    e.movie(f, quality=95.0)
    for p in people:
        assert e.saw_new(p, f["title"])[1] == "happy" and f["id"] in e.mem(p["id"])["films"]
    e.movie(e.s["films"][f["id"]], seen=20, liked=18)
    e.t += 8 * 1440 * e.minute
    e.film_day()
    f = e.s["films"][f["id"]]
    assert f["verdict"] == "a hit" and e.s["agents"][f["cast"][0][0]]["screen"]["fame"] > 20
    assert e.saw_new(a, f["title"]) is None


def test_the_way_up(make):
    e, (a, *_) = ready(make, 10)
    a["job"], a["sentence"] = "actor", "A tall woman who acts"
    steps = []
    for more in (dict(), dict(small=1), dict(big=1), dict(lead=1), dict(lead=1, fame=70)):
        e.on_screen(a, **more)
        steps.append(a["title"])
    assert steps == ["newcomer at auditions", "actor in small roles", "actor in big roles", "heroine", "film star"]
    a["sentence"] = "A quiet person who likes trains"
    a["look"]["top"] = "shirt"
    assert bolly.lead_word(a) == "lead actor", "nothing is guessed from a name"


def test_nobody_else_s_agent_is_pushed_into_the_films(make):
    e, people = ready(make, 10)
    for a in e.s["agents"].values():
        a["owner"] = "somebody"
    jobs = [a["job"] for a in e.s["agents"].values()]
    for _ in range(12):
        morning(e)
    assert [a["job"] for a in e.s["agents"].values()] == jobs and not e.s["films"]


@pytest.mark.parametrize("stage", ["casting", "shooting"])
def test_who_has_to_be_there_goes(make, stage):
    e, people, f = a_film(make)
    a = people[1]
    a["job"], a["ill"], a["money"] = "actor", None, 6000
    if stage == "shooting":
        e.movie(f, stage="shooting", cast=[[a["id"], a["name"], "lead", "hero"]])
    at_hour(e, 9.5)
    e.travel_time = lambda *_: 300
    a["needs_t"] = e.t
    assert e.by_film(a)
    way = str((a["act"], a["queue"]))
    assert ("on the way to the audition" if stage == "casting" else "on the way to the shooting") in way and f["title"] in way


def test_the_page_gets_posters_without_secrets(make):
    e, people, f = a_film(make)
    row = e.posters()[0]
    assert row["title"] == f["title"] and row["director"]["name"] == people[0]["name"] and "quality" not in row and "worked" not in row
