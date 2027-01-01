"""Work goes up: who comes in time and does it well for long enough is asked to lead the others, and earns 50 or 100 rupees more a shift.

Once a week the bosses look at their people. Whoever has a trade of their own has no boss and nobody above: they grow by their shop instead (bank.py).
"""
from . import layout, social

RANKS = {  # what comes after the plain name of a trade
    "cook": ("first cook", "head cook"), "hotel keeper": ("shift manager", "manager of the hotel"), "clerk": ("senior clerk", "head clerk"), "gardener": ("senior gardener", "head gardener"),
    "sweeper": ("team leader of the sweepers", "supervisor of the ward"), "porter": ("senior porter", "head porter"), "projectionist": ("first projectionist", "manager of the cinema"),
    "dabbawala": ("leader of a group of dabbawalas", "head of the line"), "teacher": ("senior teacher", "head teacher"), "doctor": ("senior doctor", "head of the clinic"), "nurse": ("senior nurse", "head nurse"),
    "programmer": ("senior programmer", "head of the team"), "traffic police": ("head constable", "traffic inspector"), "watchman": ("head watchman", "chief of the watchmen"),
    "reporter": ("senior reporter", "chief reporter"), "editor": ("senior editor", "editor-in-chief"), "paper seller": ("keeper of the stand", "keeper of all the stands")}
GOOD, BAD = 78, 32  # the patience of a boss that makes somebody rise, and the one that takes it back
LEAST = (10, 24)  # days in the trade before the first and the second step
MOST = 3  # in one week, in the whole city


def title(a):
    """What stands on the door: nothing for a plain worker."""
    return RANKS[a["job"]][a["rank"] - 1] if a["rank"] and a["job"] in RANKS else ""


class Career:
    """Mixed into the engine."""

    def review(self):
        """Every seventh morning."""
        if self.day() % 7 != 1:
            return
        days = lambda a, since: (self.t - since) / (1440 * self.minute)
        folk = [a for a in self.s["agents"].values() if a["job"] in RANKS and not a.get("hidden") and not a["stopped"]]
        for a in [a for a in folk if a["rank"] and a["boss"] <= BAD]:
            was = title(a)
            self.emit("rank", a["id"], dict(rank=a["rank"] - 1, was=was, title=RANKS[a["job"]][0] if a["rank"] == 2 else ""))
            self.touch(a, "shame", 34, f"is no longer {was}")
            self.emit("memory", a["id"], dict(text=f"I came late too often. I am no longer {was}.", weight=8))
        able = [a for a in folk if a["rank"] < 2 and a["boss"] >= GOOD and not a["homeless"] and days(a, a["job_t"]) >= LEAST[a["rank"]] and days(a, a["rank_t"]) >= LEAST[0] and a["unpaid"] < 2]
        able.sort(key=lambda a: (-a["boss"] + self.r.random() * 14, a["id"]))
        done = {}
        for a in able:
            if len(done) >= MOST or a["job"] in done:
                continue
            done[a["job"]] = a
            self.rise(a)
            for o in able:  # who was as good and was not asked
                if o is not a and o["job"] == a["job"]:
                    self.shade(o, "envy", 26, f"{social.first(a)} is {title(a)} now, and I am not", a["id"])
                    self.emit("memory", o["id"], dict(text=f"They made {a['name']} {title(a)}. I had hoped it would be me.", weight=5))

    def rise(self, a):
        self.emit("rank", a["id"], dict(rank=a["rank"] + 1, was=title(a) or a["job"], title=RANKS[a["job"]][a["rank"]]))
        name, now, area = a["name"], title(a), layout.HOMES[a["home"]]["area"]
        self.emit("news", a["id"], dict(text=f"{name} is {now} from today."))
        self.emit("memory", a["id"], dict(text=f"They made me {now}. All those early mornings were worth it.", weight=8))
        self.touch(a, "pride", 44, f"is {now} now")
        self.shared(a, True, f"is {now} now")
        self.tip("promotion", f"{name} is {now}", area, who=[a["id"]], fact=f"{name} has worked as a {a['job']} for {round((self.t - a['job_t']) / 1440 / self.minute)} days, came in time and stayed when it got late. From today {social.first(a)} is {now}.")
