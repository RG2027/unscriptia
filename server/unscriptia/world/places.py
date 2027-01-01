"""The real houses of the city in everyday life: the market in the morning and a pot on the stove in the evening, dinner at a hotel, a lost umbrella at the police station.

Which houses there are comes from the map (tools/city/civic.py). Cinemas, museums and the work in all of them need no rules of their own: they are shops, places to stroll and work places like the others.
"""
from . import layout, social, state
from .feelings import HOUR

BASKET = ("vegetables", "fresh fish")
DISH = {"vegetables": ["a pot of bhaji", "dal with a lot of vegetables", "pulao from the whole basket"], "fresh fish": ["fish curry", "fried bombil", "fish with rice"]}
LOST = ["an umbrella", "a tiffin box", "a scarf", "a bunch of keys", "a pair of glasses", "a purse with two photos in it"]
RICH = 2500  # with less money nobody sits down to dinner at a hotel


class Places:
    """Mixed into the engine."""

    def venue(self, a, kind):
        """The real cinema, market, police station, museum or hotel in this part of the city, if it is open."""
        k = f"{kind}_{self.area(a)['id']}"
        return k if k in layout.VENUES and self.open_now(k) else None

    def by_place(self, a):
        """True if one of these houses is where they go now."""
        m, day, needs = self.mem(a["id"]), self.day(), state.needs_at(a, self.t)
        basket = next((i for i in a["items"] if i in BASKET), None)
        if basket and 17.5 <= self.hour < 22 and needs["food"] < 78 and not a["homeless"] and layout.HOMES[a["home"]]["area"] == self.area(a)["id"]:
            x, z = layout.HOMES[a["home"]]["door"]
            self.walk(a, x, z, "going home to cook", [dict(do="cook", item=basket)], "home")
            return True
        if not basket and (7 <= self.hour < 11 or 16.5 <= self.hour < 20) and a["money"] >= 500 and m.get("market", -9) + 2 <= day and needs["food"] > 30 and not a["homeless"] and self.r.random() < .1:
            m["market"] = day
            if (k := self.venue(a, "market")) and self.s["shops"][k]["stock"] > 0:
                self.start_buy(a, k, {})
                return True
        mate = self.s["agents"].get((a["family"] or {}).get("partner"))
        if mate and 19 <= self.hour < 22 and min(a["money"], mate["money"]) >= RICH and m.get("dinner", -99) + 6 <= day and needs["food"] < 70 and (k := self.venue(a, "hotel")) and self.comes_along(a, mate, k):
            m["dinner"] = self.mem(mate["id"])["dinner"] = day
            self.start_eat(a, k, dict(mate=mate["id"]))
            self.touch(a, "love", 20, f"dinner out with {social.first(mate)}", mate["id"])
            return True
        return self.lost_something(a)

    def lost_something(self, a):
        """Things stay behind in trains and on benches. One can ask for them at the police station, and sometimes they are there."""
        m = self.mem(a["id"])
        if gone := m.get("lost"):
            if self.t < gone[1] or not 9 <= self.hour < 20 or not (k := self.venue(a, "police")):
                return False
            m.pop("lost")
            found, name = self.r.random() < .5, layout.PLACES[k]["name"]
            self.go(a, k, f"on the way to {name}", lambda spot: [dict(do="act", kind="look", label=f"describing {gone[0]} at {name}", seconds=self.r.uniform(8, 18) * self.minute, spot=spot, place=k), dict(do="asked_police", what=gone[0], found=found, name=name)])
            return True
        if self.t < m.setdefault("lose_at", self.t + self.r.uniform(2, 40) * 24 * HOUR):
            return False
        m["lose_at"] = self.t + self.r.uniform(20, 45) * 24 * HOUR
        m["lost"] = (self.r.choice(LOST), self.t + self.r.uniform(1, 5) * HOUR)
        self.touch(a, "worry", 16, f"left {m['lost'][0]} somewhere")
        self.emit("memory", a["id"], dict(text=f"I have left {m['lost'][0]} somewhere. On the train? On a bench? I will ask the police.", weight=3))
        return False

    def do_asked_police(self, a, q, rest):
        if q["found"]:
            self.shade(a, "relief", 34, f"got {q['what']} back")
            self.emit("memory", a["id"], dict(text=f"Somebody had handed in {q['what']} at {q['name']}! There are honest people in this city.", weight=4))
        else:
            self.touch(a, "sadness", 10, f"{q['what']} is gone")
            self.emit("memory", a["id"], dict(text=f"{q['what'][:1].upper() + q['what'][1:]} was not at {q['name']}. They wrote everything down, very slowly.", weight=3))
        self.decide(a)

    def do_cook(self, a, q, rest):
        if q["item"] not in a["items"]:
            return self.decide(a)
        dish = self.r.choice(DISH[q["item"]])
        self.act(a, "look", f"cooking {dish} at home", self.r.uniform(18, 30) * self.minute, [dict(do="served", item=q["item"], dish=dish)], anim="serve", place="home")

    def do_served(self, a, q, rest):
        """A pot from one's own kitchen fills the stomach, and there is something for whoever lives with them."""
        if q["item"] not in a["items"]:
            return self.decide(a)
        self.emit("item", a["id"], {"from": a["id"], "item": q["item"], "qty": 1})
        self.emit("ate", a["id"], dict(item=q["dish"], value=60))
        mate = self.s["agents"].get((a["family"] or {}).get("partner"))
        if mate and mate["act"].get("place") == "home" and mate["act"]["kind"] != "sleep":
            self.emit("ate", mate["id"], dict(item=q["dish"], value=40))
            self.touch(mate, "love", 16, f"{social.first(a)} cooked for two", a["id"])
        self.shade(a, "satisfaction", 26, f"cooked {q['dish']}", odds=.4)
        self.act(a, "sit" if a["act"].get("pose") == "sit" else "look", f"eating {q['dish']} at home", self.r.uniform(8, 14) * self.minute, anim="eat", place="home")
