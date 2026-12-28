"""The parts of the real city that are built. Later parts are added here, next to these; nothing that stands ever moves.

The zero point is fixed for good: a saved world keeps the places of its people. -x is north, +z is west, in metres.
"""
import json
import math
from pathlib import Path

LAT0, LON0 = 18.88, 72.85  # just south of Colaba, so that all of Mumbai fits north of it
MY, MX = 110690.0, 111320 * math.cos(math.radians(19.28))
X0, Z0 = -1000.0, -2494.4  # where the zero point stands in the world, behind the older hand-made part of the city

# What is built: rows of 500 m tiles, {ix: [[first iz, last iz], ...]}. It is Mumbai with Thane, Navi Mumbai, Mira-Bhayandar, Vasai-Virar and Kalyan-Dombivli, and all houses
# within 2 to 3 km of the lines to Asangaon and Panvel. A part may only grow. Stations are only ever added at the END of a list: homes are numbered in this order.
TILE = 500
ROWS = {int(k): v for k, v in json.loads(Path(__file__).with_name("region.json").read_text()).items()}
STATIONS = [("andheri", "Andheri", 19.1197), ("jogeshwari", "Jogeshwari", 19.1361), ("rammandir", "Ram Mandir", 19.1510), ("goregaon", "Goregaon", 19.1649), ("malad", "Malad", 19.1867),
            ("kandivali", "Kandivali", 19.2041), ("borivali2", "Borivali", 19.2291), ("dahisar", "Dahisar", 19.2494), ("miraroad", "Mira Road", 19.2817), ("bhayandar", "Bhayandar", 19.3102),
            ("naigaon", "Naigaon", 19.3511), ("vasai", "Vasai Road", 19.3827), ("nallasopara", "Nallasopara", 19.4179), ("virar", "Virar", 19.4553),
            ("churchgate", "Churchgate", 18.9355), ("marinelines", "Marine Lines", 18.9458), ("charniroad", "Charni Road", 18.9518), ("grantroad", "Grant Road", 18.9634), ("mumbaicentral", "Mumbai Central", 18.9696),
            ("mahalaxmi", "Mahalaxmi", 18.9825), ("lowerparel", "Lower Parel", 18.9957), ("prabhadevi", "Prabhadevi", 19.0075), ("dadar2", "Dadar", 19.0192), ("matungaroad", "Matunga Road", 19.0278),
            ("mahim", "Mahim", 19.0407), ("bandra2", "Bandra", 19.0550), ("khar", "Khar Road", 19.0682), ("santacruz", "Santacruz", 19.0815), ("vileparle", "Vile Parle", 19.0999)]
# The other lines: id, name, a point near its platforms (metres of the world), and the corridors that stop there (C Central, H Harbour, K the branch of Central from Kalyan, T Trans-Harbour, U Uran). See corridors.py.
MORE = [("csmt", "CSMT", (-7840, -950), "CH"), ("masjid", "Masjid", (-8951, -1255), "CH"), ("sandhurst", "Sandhurst Road", (-10059, -1380), "C"), ("sandhursth", "Sandhurst Road Harbour", (-9950, -1398), "H"), ("byculla", "Byculla", (-11687, -686), "C"), ("chinchpokli", "Chinchpokli", (-12880, -686), "C"),
        ("curreyroad", "Currey Road", (-13578, -693), "C"), ("parel", "Parel", (-15330, -1200), "C"), ("dadarc", "Dadar Central", (-16200, -1757), "C"), ("matunga", "Matunga", (-17321, -2511), "C"), ("sion", "Sion", (-19541, -3950), "C"), ("kurla", "Kurla", (-21485, -5551), "CH"),
        ("vidyavihar", "Vidyavihar", (-23080, -7461), "C"), ("ghatkopar", "Ghatkopar", (-23756, -8595), "C"), ("vikhroli", "Vikhroli", (-26655, -10715), "C"), ("kanjurmarg", "Kanjurmarg", (-28520, -10707), "C"), ("bhandup", "Bhandup", (-30102, -11738), "C"),
        ("nahur", "Nahur", (-31402, -12651), "C"), ("mulund", "Mulund", (-33370, -13738), "C"), ("thane", "Thane", (-34880, -15733), "C"), ("kalwa", "Kalwa", (-35907, -17918), "C"), ("mumbra", "Mumbra", (-35320, -20705), "C"), ("diva", "Diva", (-35185, -22715), "C"),
        ("kopar", "Kopar", (-37629, -26363), "C"), ("dombivli", "Dombivli", (-38395, -27350), "C"), ("thakurli", "Thakurli", (-39325, -28573), "C"), ("kalyan", "Kalyan", (-40340, -31995), "C"), ("shahad", "Shahad", (-41298, -34879), "C"), ("ambivli", "Ambivli", (-43978, -36341), "C"),
        ("titwala", "Titwala", (-47089, -39598), "C"), ("khadavli", "Khadavli", (-53789, -41306), "C"), ("vasind", "Vasind", (-59317, -46375), "C"), ("asangaon", "Asangaon", (-62974, -50625), "C"),
        ("dockyard", "Dockyard Road", (-10568, -1892), "H"), ("reayroad", "Reay Road", (-11785, -1890), "H"), ("cottongreen", "Cotton Green", (-12789, -1784), "H"), ("sewri", "Sewri", (-14143, -2972), "H"), ("vadala", "Vadala Road", (-16065, -3430), "H"),
        ("gtbnagar", "GTB Nagar", (-18490, -4002), "H"), ("chunabhatti", "Chunabhatti", (-20020, -4492), "H"), ("tilaknagar", "Tilak Nagar", (-21559, -6730), "H"), ("chembur", "Chembur", (-21205, -7889), "H"), ("govandi", "Govandi", (-20361, -9406), "H"),
        ("mankhurd", "Mankhurd", (-19611, -11101), "H"), ("vashi", "Vashi", (-21285, -18144), "H"), ("sanpada", "Sanpada", (-21585, -19260), "H"), ("juinagar", "Juinagar", (-20470, -20187), "H"), ("nerul", "Nerul", (-17996, -20163), "H"),
        ("seawoods", "Seawoods-Darave", (-16698, -20268), "H"), ("belapur", "CBD Belapur", (-16390, -22363), "H"), ("kharghar", "Kharghar", (-17153, -24481), "H"), ("mansarovar", "Mansarovar", (-16105, -26726), "H"), ("khandeshwar", "Khandeshwar", (-15097, -28263), "H"),
        ("panvel", "Panvel", (-13230, -30970), "H"),
        ("vithalwadi", "Vithalwadi", (-39611, -33870), "K"), ("ulhasnagar", "Ulhasnagar", (-38406, -35424), "K"), ("ambernath", "Ambernath", (-37540, -37646), "K"), ("badlapur", "Badlapur", (-32750, -43368), "K"),
        # Trans-Harbour and the line to Uran. Where they meet the others (Thane, Nerul, Vashi ...) they stop at stations that stand already: HUBS in corridors.py. Gavan, opened in December 2025, is not on the map yet: its point is that of Wikipedia, where the tracks of the map part for a platform.
        ("digha", "Digha Gaon", (-34287, -17668), "T"), ("airoli", "Airoli", (-31835, -18193), "T"), ("rabale", "Rabale", (-29436, -18541), "T"), ("ghansoli", "Ghansoli", (-27166, -18990), "T"), ("koparkhairane", "Koparkhairane", (-25715, -19443), "T"), ("turbhe", "Turbhe", (-22711, -20136), "T"),
        ("targhar", "Targhar", (-13170, -21862), "U"), ("bamandongri", "Bamandongri", (-11535, -20821), "U"), ("kharkopar", "Kharkopar", (-9849, -19745), "U"), ("gavan", "Gavan", (-7116, -20591), "U"), ("shematikhar", "Shematikhar", (-4240, -19923), "U"), ("nhavasheva", "Nhava Sheva", (-3017, -17013), "U"),
        ("dronagiri", "Dronagiri", (-1146, -14540), "U"), ("uran", "Uran", (-820, -13266), "U")]


def at(lon, lat):
    return X0 - (lat - LAT0) * MY, Z0 - (lon - LON0) * MX


def back(x, z):
    """Longitude and latitude of a point of the world."""
    return LON0 + (Z0 - z) / MX, LAT0 + (X0 - x) / MY


def region():
    """All tiles as one polygon, in metres of the world."""
    import shapely
    return shapely.union_all([shapely.box(ix * TILE, a * TILE, ix * TILE + TILE, b * TILE + TILE) for ix, runs in ROWS.items() for a, b in runs])
