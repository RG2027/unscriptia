"""A loan from the bank, paying it back, losing the thing, and the car that drives guests in the evening."""
from test_heart import at_hour, town

from unscriptia.world import bank, hire, layout


def wealth(e):
    return sum(a["money"] for a in e.s["agents"].values()) + sum(x["till"] for x in e.s["shops"].values())


def ready(e, a, kind="shop", name="Lamp Corner", cost=4500):
    a.update(boss=60, debt=0, record=[], born=e.t - 9 * 14400, traits=["proud", "restless", "dreamy", "stubborn"], money=2000, loan=None, ill=None, homeless=False)
    e.emit("project", a["id"], dict(project=dict(kind=kind, name=name, item="lamps" if kind == "shop" else "", text="", coins=cost, target="car", since=e.t)))
    e.s["shops"]["hall"]["till"] = 40000


def lend(e, a, amount=3500):
    place = e.bank_of(a)
    e.do_loan(a, dict(amount=amount, spot=layout.VISIT[place][0], place=place), [])


def test_every_part_of_the_city_has_a_loan_desk(make):
    e, (a, *_) = town(make)
    missing = [k for k in layout.AREA if not next((q for q in (f"{k}_office", "hall") if q in layout.VISIT and layout.PLACES[q]["area"] == k), None)]
    assert len(missing) < len(layout.AREA) * .2, missing


def test_a_loan_is_paid_back_with_a_little_more_and_no_money_is_made(make):
    e, (a, *_) = town(make)
    ready(e, a)
    all_ = wealth(e)
    lend(e, a)
    assert a["money"] == 5500 and a["loan"]["left"] == 3920 and a["loan"]["what"] == "Lamp Corner" and wealth(e) == all_
    nights = 0
    while a["loan"] and nights < 40:
        a["money"] += 500
        all_ += 500
        e.instalment(a)
        nights += 1
    assert a["loan"] is None and nights <= bank.NIGHTS and wealth(e) == all_
    assert any("last instalment" in m["text"] for m in a["memories"])


def test_the_bank_says_no_with_a_reason(make):
    e, (a, *_) = town(make)
    ready(e, a)
    assert e.refuses(a, 3000) == ""
    for change, word in ((dict(debt=500), "debts"), (dict(boss=20), "work"), (dict(born=e.t), "new")):
        old = {k: a[k] for k in change}
        a.update(change)
        assert word in e.refuses(a, 3000)
        a.update(old)
    e.s["shops"]["hall"]["till"] = 6000
    lend(e, a, 3000)
    assert a["loan"] is None and any("said no" in m["text"] for m in a["memories"])


def test_whoever_does_not_pay_loses_the_thing(make):
    e, (a, *_) = town(make)
    ready(e, a, "car", "a car of my own", 9000)
    lend(e, a, 7000)
    a["money"] = 9500
    e.do_keys(a, {}, [])
    assert a["car"] and a["money"] == 500
    a["money"] = 0
    for _ in range(bank.PATIENCE):
        assert a["loan"]
        e.instalment(a)
    assert a["loan"] is None and a["car"] is None and any("took back" in n["text"] for n in e.s["news"])


def test_a_car_drives_guests_in_the_evening(make):
    e, (a, *_) = town(make)
    ready(e, a)
    a["car"], a["habits"] = dict(t=e.t, fares=0), []
    at_hour(e, 19.5)
    a["needs_t"] = e.t
    assert e.fare(a) and a["act"]["by"] == "car" and "driving a guest" in a["act"]["label"]
    had, e.t = a["money"], a["act"]["until"]
    last = next(q for q in a["queue"] if q["do"] == "paid")
    assert last["fare"] == hire.rupees("taxi", layout.length(a["act"]["path"]), e.hour) >= 33
    e.do_paid(a, last, [])
    assert a["car"]["fares"] == 1 and a["money"] == had + round(last["fare"] * .8), "the meter, less the fuel"


def test_people_go_to_the_bank_by_themselves(make):
    e, (a, *_) = town(make)
    ready(e, a, cost=4500)
    went = False
    for _ in range(12):
        at_hour(e, 11)
        a["needs"], a["needs_t"] = dict(food=80.0, rest=80.0, company=60.0, purpose=60.0), e.t
        e.mem(a["id"]).pop("bank_day", None)
        if went := e.wants_loan(a):
            break
        e.t += 14400
    assert went and "bank" in a["act"]["label"]
    b = list(e.s["agents"].values())[1]
    ready(e, b)
    b["project"] = None
    assert not e.wants_loan(b), "nobody borrows for nothing"


def test_words_for_a_loan():
    for w in ("ask the bank for a loan of 3000 rupees", "borrow 2000 from the bank", "take a loan"):
        assert bank.ASK.search(w), w
    for w in ("paint a mural on the bank", "borrow a book from Arvind", "sit on the bank of the river"):
        assert not bank.ASK.search(w), w
