"""Every model call goes through here: the owner's key, the owner's limits, checked answers.

The only other way to a model is council.py, for the residents of the city: it is off until the host gives it a key and a daily limit. So the host can never pay for one by accident.
"""
import asyncio
import json
import time
from collections import deque
from dataclasses import dataclass, field

from pydantic import ValidationError

from . import fake, llm


def today():
    return time.strftime("%Y-%m-%d", time.gmtime())


@dataclass
class Result:
    data: object = None  # a checked answer, or None: then the caller uses a safe routine
    error: str = ""
    code: str = ""
    calls: list = field(default_factory=list)  # one record per call, saved in the event log


class Gateway:
    def __init__(self, store, config):
        self.store, self.config = store, config
        self.slots = asyncio.Semaphore(12)
        self.local_slot = asyncio.Semaphore(1)  # a home computer answers one question at a time
        self.minute = deque()
        self.resting = {}  # connection id: time it may be used again
        self.spent = {}  # agent id: the day and limits under which its budget ran out

    # --- limits ---
    def limit_reason(self, user, agent=None, calls=1, tokens=0, usd=0.0):
        day, s = today(), self.store
        u = s.one("SELECT * FROM users WHERE id=?", user)
        if not u or u["banned"]:
            return "This account cannot use AI."
        used = s.used(day, "user:" + user)
        if used["calls"] + calls > u["max_calls"]:
            return "You reached your daily limit of AI calls."
        if used["tokens"] + tokens > u["max_tokens"]:
            return "You reached your daily token limit."
        if used["usd"] + usd > u["max_usd"]:
            return "You reached your daily spending limit."
        if agent:
            m, used = s.mind(agent), s.used(day, "agent:" + agent)
            if used["calls"] + calls > m["max_calls"] or used["usd"] + usd > m["max_usd"]:
                return "This agent reached its own daily limit."
        if s.used(day, "world")["calls"] + calls > self.config.world_calls_per_day:
            return "The whole town reached its AI limit for today."
        now = time.monotonic()
        while self.minute and self.minute[0] < now - 60:
            self.minute.popleft()
        if len(self.minute) >= self.config.world_calls_per_minute:
            return "The town is thinking hard. Try again in a minute."
        return ""

    def _budget(self, user, agent):
        u, m = self.store.one("SELECT max_calls,max_tokens,max_usd FROM users WHERE id=?", user), self.store.mind(agent)
        return today(), *(u or {}).values(), m["max_calls"], m["max_usd"], *m["connections"]

    def stopped(self, user, agent):
        """Why this agent has no AI for now, or an empty string."""
        why = self.limit_reason(user, agent)
        if not why and agent in self.spent:
            if self.spent[agent] == self._budget(user, agent):
                return "What is left of today's limit is too small for one more call."
            del self.spent[agent]  # a new day, or the owner raised a limit
        return why

    def can_think(self, agent):
        m = self.store.mind(agent)
        return bool(m and m["user"] and m["ai_on"] and m["connections"]) and not self.stopped(m["user"], agent)

    def kind(self, agent):
        """False, True, or "practice": the practice model is never called an AI."""
        if not self.can_think(agent):
            return False
        c = self.store.connection(self.store.mind(agent)["connections"][0], self.store.mind(agent)["user"])
        return "practice" if c and c["provider"] == "fake" else True

    # --- calls ---
    async def ask(self, agent, size, system, facts, model_class, max_tokens=700):
        """Ask the agent's own models in order until one gives a valid answer."""
        m = self.store.mind(agent)
        res = Result(error="This agent has no AI connected.", code="none")
        if not m or not m["ai_on"]:
            return res
        messages = [dict(role="system", content=system),
                    dict(role="user", content="FACTS\n" + json.dumps(facts, ensure_ascii=False, separators=(",", ":")))]
        for cid in m["connections"]:
            c = self.store.connection(cid, m["user"], with_key=True)
            if not c or self.resting.get(cid, 0) > time.monotonic():
                continue
            model = c["small_model"] if size == "small" and c["small_model"] else c["model"]
            done = await self._try(res, c, model, messages, model_class, max_tokens, m["user"], agent)
            if done:
                return res
        return res

    async def _try(self, res, c, model, messages, model_class, max_tokens, user, agent):
        schema = model_class.strict_schema()
        chat, plain = list(messages), False
        for attempt in (1, 2):  # the second attempt is the single repair
            try:
                text, call = await self.call(c, model, chat, schema, max_tokens, user, agent, plain)
            except llm.ModelError as e:
                res.error, res.code = e.text, e.code
                res.calls.append(dict(model=model, provider=c["provider"], error=e.code, cost=0, tokens_in=0, tokens_out=0))
                if e.code in ("limit", "busy"):
                    if e.code == "limit" and agent:
                        self.spent[agent] = self._budget(user, agent)
                    return True  # another model does not help when the owner's budget is gone
                if e.code == "request" and attempt == 1:
                    plain = True  # some models refuse JSON mode: ask once more in plain text
                    continue
                self.resting[c["id"]] = time.monotonic() + (60 if e.retry else 600)
                return False
            res.calls.append(call)
            try:
                res.data, res.error, res.code = model_class.model_validate(extract_json(text)), "", ""
                return True
            except (ValueError, ValidationError):
                res.error, res.code = "The model's answer was not usable.", "invalid"
                chat = messages + [dict(role="assistant", content=text[:1500] or "(empty)"),
                                   dict(role="user", content="That was not valid. Reply with one JSON object only, with exactly these keys: "
                                        + ", ".join(schema["properties"]) + ".")]
        return False

    async def call(self, c, model, messages, schema, max_tokens, user, agent, plain=False):
        guess_in = sum(len(m["content"]) for m in messages) // 3 + 400
        price = (0.0, 0.0) if c["provider"] == "fake" else llm.price(c, model)
        p_in, p_out = price or (0.0, 0.0)
        guess = guess_in * p_in + max_tokens * p_out
        why = self.limit_reason(user, agent, 1, guess_in + max_tokens, guess)
        if why:
            raise llm.ModelError("busy" if "minute" in why else "limit", why, False)
        # Reserve the worst case first. A crash in the middle can then never hide spending.
        day, scopes = today(), ["user:" + user, "world"] + (["agent:" + agent] if agent else [])
        self.store.add_usage(day, scopes, 1, guess_in + max_tokens, guess)
        self.minute.append(time.monotonic())
        used_in = used_out = 0
        settled = False
        try:
            async with self.slots:
                if c["provider"] == "fake":
                    text, used_in, used_out = await fake.complete(model, messages, schema)
                elif c["provider"] == "ollama":
                    async with self.local_slot:
                        text, used_in, used_out = await llm.complete(c, model, messages, schema, max_tokens, 90, self.config.local, plain)
                else:
                    text, used_in, used_out = await llm.complete(c, model, messages, schema, max_tokens, 45, self.config.local, plain)
            if not used_in:
                used_in, used_out = guess_in, len(text) // 3
            settled = True
        except llm.ModelError as e:
            # A refused call is free. After a timeout nobody knows, so the reserved amount stays.
            settled = e.code not in ("timeout", "connect", "down")
            raise
        finally:
            if settled:
                cost = used_in * p_in + used_out * p_out
                self.store.add_usage(day, scopes, 0, used_in + used_out - guess_in - max_tokens, cost - guess)
        return text, dict(model=model, provider=c["provider"], text=text[:4000], tokens_in=used_in, tokens_out=used_out,
                          cost=round(cost, 8), price_known=price is not None)


def extract_json(text):
    """Find the JSON object in an answer that may have extra words around it."""
    text = text.split("</think>")[-1]
    start = text.find("{")
    if start < 0:
        raise ValueError("no JSON")
    obj, _ = json.JSONDecoder(strict=False).raw_decode(text[start:])
    if not isinstance(obj, dict):
        raise ValueError("not an object")
    return obj
