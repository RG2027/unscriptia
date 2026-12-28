"""Going to the cinema: whoever buys a ticket takes a seat, sees the film to its end and has something to say about it. All films are invented."""
from . import layout

FILMS = [("Monsoon on Platform Four", "I cried twice, and it was only half over", "happy"), ("Two Keys, One Kholi", "The whole row laughed", "amused"), ("The Dabba That Came Back", "I want to tell everybody how it ends", "curious"),
         ("Signal at Midnight", "I did not dare to look at the last scene", "wary"), ("Queen of the Fish Dock", "I walked out ten centimetres taller", "proud"), ("Nobody Sleeps in Sewri", "Three hours, and one good song", "tired"),
         ("My Uncle's Taxi", "It was like a Sunday at home", "content"), ("The Kite Over Null Bazaar", "I would see it again tomorrow", "hopeful")]


def showing(day, screen):
    """What runs on a screen. The programme changes every third day."""
    return FILMS[(day // 3 + screen) % len(FILMS)]


def screens(cinema):
    """The halls that belong to a ticket window."""
    p = layout.PLACES[cinema]
    return [k for k, q in layout.PLACES.items() if "inside" in p and q.get("inside") == p["inside"] and " Screen " in q["name"]]


class Films:
    """Mixed into the engine."""

    def film(self, a, cinema):
        """From the ticket window to a seat. An old single hall has no inside on the map: who sits there is not seen from the street."""
        halls = screens(cinema)
        hall = self.r.choice(halls) if halls else cinema
        spot = self.free_spot([s for s in layout.VISIT[hall] if s["pose"] == "sit"], a) if halls else None
        title = self.programme(cinema, halls, hall)
        self.cinema_pays(cinema, title)
        self.emit("item", a["id"], {"from": a["id"], "to": None, "item": "film ticket", "qty": 1})
        step = dict(do="film", title=title, place=hall, spot=spot)
        if spot:
            return self.walk(a, spot["x"], spot["z"], f"going in to see {title}", [step], hall)
        self.do_film(a, step, [])

    def do_film(self, a, q, rest):
        self.act(a, "film", f"watching {q['title']} at {layout.PLACES[q['place']]['name']}", self.r.uniform(105, 160) * self.minute, [dict(do="saw", title=q["title"])], q["spot"], place=q["place"])

    def do_saw(self, a, q, rest):
        said, mood = self.saw_new(a, q["title"]) or next(((x[1], x[2]) for x in FILMS if x[0] == q["title"]), ("It was a film", "content"))
        self.emit("memory", a["id"], dict(text=f"I saw the film {q['title']}. {said}.", weight=4))
        self.mood(a, mood, f"the film {q['title']}", 14)
        self.act(a, "look", f"talking about {q['title']}", 8)
