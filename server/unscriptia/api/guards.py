"""Content filter and rate limits."""
import re
import time
import unicodedata
from collections import defaultdict, deque

# Word stems, kept short on purpose. This is a first net, not a full moderation system.
_BLOCK = [r"n[i1]gg(er|a|uh)", r"f[a4]gg?[o0]t", r"\bk[i1]ke", r"\bsp[i1]c[ks]?\b", r"\bch[i1]nks?\b", r"tr[a4]nn(y|ie)", r"\bcoons?\b", r"\bpak[i1]s?\b",
          r"\bret[a4]rd", r"\bcunt", r"\bwh[o0]re", r"\bslut", r"\brap(e|es|ed|ist|ing)\b", r"\bp[o0]rn", r"\bhentai", r"\bblow ?job", r"\bhand ?job",
          r"\bdildo", r"\bpenis", r"\bvagina", r"\bmasturbat", r"\borgasm", r"\berotic", r"\bnudes?\b", r"\bnaked", r"\bincest", r"\bp[e3]d[o0]", r"\bfuck",
          r"\bmotherf", r"\bcocks?\b", r"\btits\b", r"\bbdsm", r"\bsexy?\b", r"\bsexual", r"heil hitler", r"\bnazi", r"\bhitler", r"\bkkk\b", r"white power",
          r"gas the", r"\blynch", r"\bgenocide", r"kill (your|my|him|her|them)sel(f|ves)", r"\bkys\b", r"\bsuicid", r"self.?harm", r"\bbehead",
          r"\b(kill|murder|exterminate) (all|every) ", r"\bbomb making", r"make a bomb", r"\bmeth\b", r"\bheroin", r"\bcocaine", r"child abuse"]
_BAD = re.compile("|".join(_BLOCK), re.I)
_PII = re.compile(r"[\w.+-]+@[\w-]+\.\w+|https?://|www\.|\b(?:\+?\d[\s().-]?){9,}\d\b|\b(sk|gsk|key)-[A-Za-z0-9_-]{12,}|\bAIza[\w-]{20,}", re.I)
_LEET = str.maketrans("013457@$!", "oieastasi")


def clean(text, limit):
    """Normal characters, no control codes, one line, limited length."""
    text = unicodedata.normalize("NFKC", str(text))
    text = "".join(ch for ch in text if (ch.isprintable() or ch == " ") and ch not in "<>")
    return re.sub(r"\s+", " ", text).strip()[:limit]


def bad(text):
    """Why this text is not allowed, or an empty string."""
    if _PII.search(text):
        return "Leave out links, email addresses, phone numbers and keys."
    plain = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)).lower()
    joined = re.sub(r"\b(\w)[\s.*_-]+(?=\w\b)", r"\1", plain)  # f u c k
    for v in (plain, plain.translate(_LEET), joined, re.sub(r"(.)\1{2,}", r"\1", plain)):
        if _BAD.search(v):
            return "That text is not allowed here."
    return ""


class RateLimit:
    def __init__(self):
        self.hits = defaultdict(deque)

    def allow(self, key, count, seconds):
        now, q = time.monotonic(), self.hits[key]
        while q and q[0] < now - seconds:
            q.popleft()
        if len(q) >= count:
            return False
        q.append(now)
        if len(self.hits) > 20000:
            for k in [k for k, v in self.hits.items() if not v or v[-1] < now - 86400][:10000]:
                del self.hits[k]
        return True
