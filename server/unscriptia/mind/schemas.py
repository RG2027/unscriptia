"""The exact shape of every answer a model may give."""
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict

from ..api.guards import bad, clean

MOODS = ("content", "happy", "curious", "hopeful", "amused", "proud", "restless", "worried", "sad", "angry", "lonely", "tired", "wary")


def Text(limit):
    def fix(v):
        v = clean("" if v is None else v, limit)
        return "" if bad(v) else v
    return Annotated[str, BeforeValidator(fix)]


def Pick(options, default):
    fix = lambda v: v if (v := str(v).strip().lower()) in options else default
    return Annotated[Literal[tuple(options)], BeforeValidator(fix)]


def Whole(lo, hi):
    def fix(v):
        try:
            return max(lo, min(hi, int(float(v))))
        except (TypeError, ValueError, OverflowError):
            return max(lo, 0)
    return Annotated[int, BeforeValidator(fix)]


class Answer(BaseModel):
    model_config = ConfigDict(extra="ignore")

    @classmethod
    def strict_schema(cls):
        """Plain JSON schema that strict modes accept: every key required, no references."""
        raw = cls.model_json_schema()
        defs = raw.pop("$defs", {})

        def fix(x):
            if isinstance(x, list):
                return [fix(i) for i in x]
            if not isinstance(x, dict):
                return x
            if "$ref" in x:
                return fix(defs[x["$ref"].split("/")[-1]])
            x = {k: (v if k == "properties" else fix(v)) for k, v in x.items() if k not in ("default", "title")}
            if x.get("type") == "object":
                x["properties"] = {k: fix(v) for k, v in x["properties"].items()}
                x.update(required=list(x["properties"]), additionalProperties=False)
            return x
        return dict(fix(raw), title=cls.__name__)


ACTIONS = ("walk", "talk", "eat", "work", "rest", "sleep", "buy", "give", "try", "job", "wait", "study", "home", "land", "expand", "propose", "child", "attend")


class Decision(Answer):
    thought: Text(240) = ""
    mood: Pick(MOODS, "content") = "content"
    goal: Text(140) = ""
    action: Pick(ACTIONS, "wait")
    target: Text(60) = ""
    words: Text(180) = ""
    amount: Whole(0, 200000) = 0
    next: Text(90) = ""
    task: Text(160) = ""
    remember: Text(160) = ""
    reply: Text(260) = ""
    offer_answer: Pick(("none", "yes", "no"), "none") = "none"


class Line(Answer):
    say: Text(200)
    mood: Pick(MOODS, "content") = "content"
    feeling: Whole(-2, 2) = 0
    remember: Text(160) = ""
    goodbye: bool = False
    meet: Text(20) = ""
    meet_hour: Whole(0, 23) = 18


class Night(Answer):
    diary: Text(360) = ""
    plan: Text(200) = ""


OPS = ("create", "move", "change", "own", "pay", "teach", "agree", "schedule")


class Step(Answer):
    op: Pick(OPS + ("none",), "none")
    kind: Text(20) = ""
    name: Text(40) = ""
    person: Text(40) = ""
    target: Text(60) = ""
    text: Text(140) = ""
    item: Text(24) = ""
    amount: Whole(0, 200000) = 0
    color: Text(12) = ""
    minutes: Whole(0, 1440) = 0


class Plan(Answer):
    possible: bool
    reason: Text(160) = ""
    name: Text(48) = ""
    steps: list[Step] = []
