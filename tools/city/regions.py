"""The parts of the real city that are built. Later parts are added here, next to these; nothing that stands ever moves.

The zero point is fixed for good: a saved world keeps the places of its people. -x is north, +z is west, in metres.
"""
import math

LAT0, LON0 = 18.88, 72.85  # just south of Colaba, so that all of Mumbai fits north of it
MY, MX = 110690.0, 111320 * math.cos(math.radians(19.28))
X0, Z0 = -1000.0, -2494.4  # where the zero point stands in the world, behind the older hand-made part of the city

# Neighbouring regions must touch, from south to north. Stations are only ever added at the END of the last list: homes are numbered in this order.
REGIONS = [
    dict(id="north", south=19.105, north=19.475, west=72.785, east=72.900),
]
STATIONS = [("andheri", "Andheri", 19.1197), ("jogeshwari", "Jogeshwari", 19.1361), ("rammandir", "Ram Mandir", 19.1510), ("goregaon", "Goregaon", 19.1649), ("malad", "Malad", 19.1867),
            ("kandivali", "Kandivali", 19.2041), ("borivali2", "Borivali", 19.2291), ("dahisar", "Dahisar", 19.2494), ("miraroad", "Mira Road", 19.2817), ("bhayandar", "Bhayandar", 19.3102),
            ("naigaon", "Naigaon", 19.3511), ("vasai", "Vasai Road", 19.3827), ("nallasopara", "Nallasopara", 19.4179), ("virar", "Virar", 19.4553)]
SOUTH, NORTH = min(r["south"] for r in REGIONS), max(r["north"] for r in REGIONS)
WEST, EAST = min(r["west"] for r in REGIONS), max(r["east"] for r in REGIONS)


def at(lon, lat):
    return X0 - (lat - LAT0) * MY, Z0 - (lon - LON0) * MX
