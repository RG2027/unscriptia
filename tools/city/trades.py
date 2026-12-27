"""What is sold behind each name board: one letter for every board of the tiles, so that the browser can furnish the shop (scene/units.ts, scene/inside/shop.ts).

  OVERTURE=<folder of overture.py> python tools/city/trades.py      -> web/src/scene/tradedata.ts

The name decides first, then the category that Overture has for the place of this name at this spot. A board that names a house, a park or a school gets a dot: there is no shop behind it.
"""
import collections
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import keep  # noqa: E402
import regions  # noqa: E402

OUT = keep.ROOT / "web" / "src" / "scene" / "tradedata.ts"
# What a name says by itself.
STRONG = [
    ("r", r"restaurant(?!.*(\bbar\b|bak|sweet|juice))"), ("d", r"nursing home|maternity|polyclinic"),  # before all else: "Gold Coins Restaurant" sells no gold
    ("i", r"\batm\b"), ("n", r"\bbank\b|co-?op(erative)? (credit|bank)|patsanstha|patpedhi|\bfinance\b|gold loan|\bfinserv|money (transfer|exchange)|forex"), ("m", r"pharmac|chemists?\b|medicals?\b(?! cent)|medicos?\b|drug ?store|aushadh"),
    ("o", r"\boptic|eye ?wear|spectacle|chashm"), ("d", r"dental|dentist|dento|\bclinic|diagnos|patholog|polyclinic|physio|\bdr\.? |scan cent|sonograph|homoe?opath|ayurved|skin care|eye care|x-?ray"),
    ("s", r"\bsalon|saloon|\bspa\b|beauty|parlou?r|hair|barber|unisex|nail (art|bar|studio)"), ("j", r"jewel|jewl|ornament|\bgold\b|diamond|\bgems?\b|silver"), ("h", r"\bshoes?\b|foot ?wear|\bchappal"),
    ("k", r"sweets?\b|bakery|bakers?\b|\bcakes?\b|mithai|farsan|ice ?cream|dairy|confection|\bjuice|kulfi|chocolate|dessert"), ("c", r"\bcaf[eé]\b|coffee|\bchai\b|\btea\b|coffe"), ("q", r"snack|fast ?food|vada ?pav|pav ?bhaji|\bdosa|\bidli|misal|burger|pizza|sandwich|\bmomos?\b|\bfrankie|shawarma|canteen|tiffin|food cou?rt|chaat"),
    ("b", r"\bbar\b(?! ?ber)|\bpub\b|lounge|\bwines?\b|\bbeer|brew|tap ?room"), ("r", r"restaurant|dhaba|biryani|khana ?khaz|family (rest|gard)|\bgrill|chinese|punjabi|\bthali|khanaval|bhojanalay|lunch home|seafood|sea food|tandoor|kebab|barbe|eatery"),
    ("l", r"laundry|dry ?clean|\bwash(ing)?\b|dhobi"), ("x", r"\bgym\b|fitness|\byoga"), ("v", r"garage|\btyres?\b|car care|auto ?(mobile|parts|spares|works|service|electric)|batter(y|ies)|spare parts|service cent(re|er)|motor (works|garage)|\bpuncture"),
    ("f", r"fashion|garment|textile|\bsar(ee|i)s?\b|cloth|dresses|boutique|tailor|\bwears?\b|menswear|selection|matching cent|lingerie|hosiery|uniform|ethnic|silks?\b|creations?\b|kurti|lehenga"),
    ("e", r"\bmobiles?\b|electronic|computer|telecom|laptop|cell ?(point|phone)|smart ?phone|gadget"), ("w", r"hardware|\bpaints?\b|electricals?|sanitary|plywood|furniture|\btiles\b|interior|furnish|utensil|steel (cent|house)|glass (house|cent)|plastics?\b|curtain|mattress|kitchen (gallery|world|appl)|home decor"),
    ("g", r"reliance (fresh|smart)|nature.?s basket|d-?mart|grocer|kirana|super ?market|super ?shopp|provision|general stores?|\bmart\b|departmental|dry ?fruit|masala|spices|ration|\bgrains?\b|traders\b|egg cent|chicken|mutton|\bfish\b|vegetable|fruits?\b|minimart|convenience"),
    ("t", r"\bplay (cent|zone|area|house)|kids? (zone|play|world)|game ?zone|gaming|fun ?(zone|city)|trampoline|bowling"), ("u", r"\bbooks?\b|station(e|a)r|\bgifts?\b|\btoys?\b|xerox|photo|digital (studio|print)|printers?\b|novelt|music|sports?\b|florist|flower|pet (shop|store|world)|aquarium|\bcycles?\b|watch"),
]
HOUSE = re.compile(r"residenc(e|es)\b|apartment|tower|\bc\.? ?h\.? ?s\b|society|plaza|\bpark\b|building|complex|arcade|chambers?\b|house$|mansion|heights|estate|convention|\bmall\b|\bcity\b|monument|\bfort\b|beach|memorial|statue|garden|ground|stadium|\blake\b|station$|museum|banquet|\bhall\b|cemet|depot|bungalow|villa|nagar$|centre$|center$", re.I)
CATEGORY = [
    ("r", r"^(restaurant|resort_restaurant|food_service|food_and_drink)$|_restaurant$"), ("q", r"casual_eatery|fast_food|food_truck|non_alcoholic|smoothie"), ("c", r"^cafe$|coffee"), ("b", r"^bar$|lounge|dance_club"), ("k", r"bakery|dessert|confection"),
    ("n", r"^bank|financial_service"), ("i", r"^atm$"), ("f", r"fashion|second_hand"), ("j", r"jewel"), ("h", r"shoe"), ("s", r"personal_or_beauty|personal_care|wellness|complementary"), ("d", r"diagnos|dental|health_care|outpatient|medicine|clinic|medical_service|specialized_medical|surgery|reproductive|animal_or_pet_service"), ("m", r"pharmacy"),
    ("o", r"vision"), ("e", r"electronics|telecom"), ("w", r"hardware|building_or_construction|home_service"), ("g", r"food_and_beverage|convenience|warehouse|supermarket|grocery|discount"), ("v", r"automotive_service|vehicle_parts|vehicle_service|technical_service"), ("y", r"auto_dealer|vehicle_dealer"),
    ("z", r"^hotel$|lodging|^resort$|bed_and"), ("x", r"^gym$|fitness"), ("l", r"laundry"), ("u", r"sporting|flowers|books|arts_crafts|specialty_store|pet_store|office_supply|toys|musical|art_gallery|printing|^shopping$|department_store|media_service"),
    ("a", r"corporate|real_estate|event_or_party|professional|b2b|travel|government_office|embassy|shipping|attorney|education|place_of_learning|specialty_school|family_service|social_or|manufacturer|supplier|research"),
    (".", r"shopping_mall|gas_station|fueling|historic|college|university|movie|stadium|monument|museum|preschool|school|library|police|courthouse|park|beach|condominium|music_venue|event_venue|hospital|place_of_worship|religious|fort|train|theatre|community|parking|zoo|aquarium|swimming|land_feature|fire_station|cultural|astrolog|arcade"),
]
WEAK = [("z", r"\blodge|guest ?house|\binn\b|\boyo\b|residency|dormitory"), ("r", r"\bhotel\b|\bfoods?\b|kitchen|\bspice"), ("g", r"\bstores?\b|bazaa?r|trading"), ("w", r"\bsteel\b|\bglass\b|enterprises?\b"), ("v", r"\bautos?\b|motors?\b"), ("f", r"collections?\b|emporium|designer|\bstyle"), ("a", r"consult|\boffice|realt|propert|travels?\b|tours?\b|class(es)?\b|academy|tutorial|associates|\bpvt|\bltd|\bllp|infotech|solutions?\b|courier|agency|agenc|services?\b|institute|legal|advocate")]
STRONG, CATEGORY, WEAK = ([(k, re.compile(rx, re.I)) for k, rx in q] for q in (STRONG, CATEGORY, WEAK))


def trade(name, category):
    """The letter of a place. Empty when nothing is known about it."""
    said = next((k for k, rx in STRONG if rx.search(name)), "")
    if said:
        return said
    known = next((k for k, rx in CATEGORY if category and rx.search(category)), "")
    if HOUSE.search(name) and known in ("", ".", "a", "u", "f"):
        return "."
    return known if known and known != "u" else next((k for k, rx in WEAK if rx.search(name)), "") or known


plain = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())


def places():
    """Every place of Overture: its spot, its name in small letters, its category; by squares of 90 m."""
    import os

    import pyarrow.parquet as pq
    out = collections.defaultdict(list)
    t = pq.read_table(Path(os.environ["OVERTURE"]) / "place.parquet", columns=["names", "basic_category", "bbox"])
    for n, c, b in zip(t["names"].to_pylist(), t["basic_category"].to_pylist(), t["bbox"].to_pylist()):
        name = plain((n or {}).get("primary") or "")
        if name:
            x, z = regions.at(b["xmin"], b["ymin"])
            out[int(x // 90), int(z // 90)].append((x, z, name, c or ""))
    return out


def main():
    near, out, count = places(), {}, collections.Counter()
    for (ix, iz), t in sorted(keep.read(next(p for p in keep.CITY.iterdir() if p.is_dir())).items()):
        row = ""
        for x, _, z, _, _, kind, name in t["s"]:
            if kind != 3:
                row += "."
                continue
            q, best, far = plain(name), "", 1e9
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    for px, pz, n, c in near[int(x // 90) + a, int(z // 90) + b]:
                        d = abs(px - x) + abs(pz - z)
                        if d < far and q and (n.startswith(q[:14]) or q.startswith(n[:14])):
                            best, far = c, d
            k = trade(name, best) or "?"
            count[k] += 1
            row += k
        if row.strip("."):
            out[f"{ix}_{iz}"] = re.sub(r"\.+$", "", row)
    out = {k: re.sub(r"\.{4,}", lambda m: str(len(m[0])) + ",", v) for k, v in out.items()}
    OUT.write_text("// Made by tools/city/trades.py: what is sold behind each name board, a letter for every board of a tile in its order. A number stands for so many boards without a shop. Names and categories: Overture Maps Foundation (CDLA-Permissive-2.0, Apache-2.0) and OpenStreetMap.\nexport const TRADES: Record<string, string> = " + json.dumps(out, separators=(",", ":")) + "\n")
    print(OUT.stat().st_size, sum(count.values()), count.most_common())


if __name__ == "__main__":
    main()
