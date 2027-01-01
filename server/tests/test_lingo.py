"""What the people of the city say, in Hindi and in Marathi (web/src/lingo). The server sends English only."""
import asyncio
import json
import random
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from conftest import live

from unscriptia.mind import routines
from unscriptia.world import characters, growth, heart, shades, social, tasks

ROOT = Path(__file__).resolve().parents[2]
ROWS = [q.split(" | ") for q in (ROOT / "web/src/lingo/lines.txt").read_text(encoding="utf-8").splitlines() if q and q[0] != "#"]
KNOWN = {q[0] for q in ROWS}
HOLES = re.compile(r"\{\w+\}")


def told():
    """Every line that somebody without an AI can say."""
    r = routines
    lists = [r.GREET, r.WELCOME, r.ARRIVED, r.GREET_LATE, *r.TALK.values(), r.FRIEND, r.RIVAL, r.COLD, r.COLD_BYE, r.MET, r.INVITE, r.YES, r.ANSWER, r.BYE, *r.ASK.values(), r.EATEN, r.HUNGRY, r.WANT, r.RESTED, r.WEARY,
             r.MADE, r.GOOD, r.ILL_SAID, r.MEH, r.LOST, *tasks.Tasks.HELLO.values(), heart.SAYS, [heart.SWEET], shades.JOKES, shades.ASKS, shades.PRAISE, shades.COMFORT, shades.NEWS, shades.NEW, growth.KIND, growth.CLEAR.values(), growth.DOUBT, growth.JEALOUS]
    return {x for q in lists for x in q} | {"This is for you.", "I thought of you when I saw this.", "I am saving for {name}. {n} to go.", "I have the money for {name}. Now I only need the courage."}


def test_every_line_has_its_translation():
    assert all(len(q) == 3 and all(x.strip() for x in q) for q in ROWS) and len(KNOWN) == len(ROWS)
    assert not told() - KNOWN, "these lines have no Hindi and Marathi yet"
    assert not {f"dream: {d}" for q in characters.DREAMS.values() for d in q} - KNOWN
    assert not {f"why: {x}" for x in (*social.ILL.values(), "and I do not agree")} - KNOWN
    assert not {f"time: {words}" for _, words in social.SLOTS} - KNOWN
    for en, hi, mr in ROWS:
        assert set(HOLES.findall(en)) == set(HOLES.findall(hi)) == set(HOLES.findall(mr)), en
        assert all(re.search("[\u0900-\u097f]", x) or not re.search("[A-Za-z]", HOLES.sub("", x)) for x in (hi, mr)), en


@pytest.mark.skipif(not shutil.which("node") or not (ROOT / "web/node_modules/rolldown").exists(), reason="node or the packages of the page are not installed")
def test_the_page_finds_what_they_really_say(make):
    """Two days of the city: every line that is said comes out in both languages."""
    e = make(11)
    said, emit = [], e.emit
    e.emit = lambda kind, who, data, *q, **w: (said.append(data["text"]) if kind == "say" and not data.get("ai") else None, emit(kind, who, data, *q, **w))[1]
    asyncio.run(live(e, 12000))
    assert len(said) > 60
    r = random.Random(3)
    said += [x.format(other="Zoya", me="Ravi", third="Kabir", thing="The Shade", why=r.choice(list(social.ILL.values())), dream="finish the book", place="Marine Drive, Churchgate", time="at sunset", name="The Good Teak Bench", n="₹1,200") for x in sorted(told())]
    lines = sorted(set(said))
    r = subprocess.run(["node", str(Path(__file__).with_name("lingo.mjs"))], input=json.dumps(lines), capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-800:]
    out = json.loads(r.stdout)
    dreams = {d for q in characters.DREAMS.values() for d in q}
    lost = [a for a, (hi, mr) in zip(lines, out) if a in (hi, mr)]
    assert not [x for x in lost if any(d in x for d in dreams) or not re.search(r"want to|To |One thing", x)], lost  # only a dream in the owner's own words stays English
    assert not [x for q in out for x in q if "{" in x]
    assert "Zoya" in dict(zip(lines, out))["Morning, Zoya."][0]
