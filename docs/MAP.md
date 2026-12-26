# The real map

Mumbai with Thane, Navi Mumbai, Mira-Bhayandar, Vasai-Virar and Kalyan-Dombivli, and the land along the lines to Asangaon and Panvel: 1,818 km2, 1,014,000 buildings, 7,261 tiles, 33 MB. 82 real stations on three lines:

| Line | From, to | Stations | Tracks |
|---|---|---|---|
| W Western | Churchgate to Virar | 29 | 4 |
| C Central | CSMT to Asangaon | 32 | 4 to Kalyan, then 2 |
| H Harbour | CSMT to Panvel by Vadala, Kurla and Vashi | 25, three of them shared with Central | 2 |

All 83 stations are frozen in `kept.json.gz`. Not built: the branch from Kalyan to Karjat and Khopoli, Harbour to Goregaon, Trans-Harbour (Thane to Vashi and Panvel), Uran, the monorail. Their tracks are drawn where the map has them.
 The data is Overture Maps (release 2026-12-16): OpenStreetMap, plus building footprints of Google and Microsoft where nobody has drawn the houses yet, plus shops and offices with their PIN codes. Google Open Buildings (CC BY 4.0) adds the houses that Overture left out, and the measured height of each house in 2023. The page shows "© OpenStreetMap contributors, Overture Maps Foundation".

```
 tools/city/overture.py fetch    ->  ../overture/*.parquet   raw map of the whole final area (Colaba, Virar, Asangaon, Panvel), 215 MB, not in git
 tools/city/openb.py fetch       ->  ../openbuildings/       footprints that Overture lacks and the height picture of 2023, 350 MB, not in git (needs duckdb and rasterio besides)
 tools/city/overture.py convert  ->  .cache/osm/raw/overture the part inside REGIONS, in the words of OpenStreetMap
 tools/city/corridors.py             (part of build.py) follows the rails of Central and Harbour: a centre line and the offset of each track
 tools/city/build.py             ->  web/public/city/<version>/  500 m tiles, loaded by the browser around the viewer, and find.json for the search
                                 ->  server/.../suburbs.json     stations, footpaths, homes, places: what people need to live there
 tools/city/study.py             ->  suburbs.json            adds the college, school and house of worship near every station, from the boards of the tiles; run it after build.py
 tools/city/check.py                                         how true the result is: tiles against the raw source, in degrees, with samples of a fixed seed
 tools/city/keep.py              ->  tools/city/kept.json.gz     what may never move again
```
`tools/city/fetch.py` is the older way through overpass-api.de; build.py reads both.

The server never sends 3D. The browser builds every house from its outline.

## Rules that keep saved worlds alive
- `tools/city/region.json` holds the tiles that are built, in rows. It may only grow.
- The zero point in `tools/city/regions.py` never changes. -x is north, +z is west, in metres.
- New stations go to the END of `STATIONS`. Homes and building plots are numbered in that order.
- `kept.json.gz` holds the stations that stand: their paths, homes, places, tracks and bus lines are taken over exactly as they are. New houses are cut back where people walk, and a home whose house is gone from the map gets the old house back.
- When a new part is accepted and live, run `keep.py` once, so that it stays too. Test on a copy of the world first.

## Add the next part of Mumbai
1. `tools/city/region.json`: add tiles that touch the ones there. New stations go to the end of `MORE` in `tools/city/regions.py`: id, name, a point near the platforms, the corridors that stop there. The raw data must cover them (`BOX` in overture.py).
2. A new line: its way in `THROUGH` of `tools/city/corridors.py` (one point per station, close to the rails), and its trains in `Railway.corridors` of `server/unscriptia/world/railway.py`.
3. `tools/city/people.py`: names for the two food stalls of each new station (`EAT`), and `FAST` for those where fast trains stop.
4. `server/unscriptia/world/characters.py`: a resident, at the end of `SUBURBANITES`. A saved world gets them at the next start. Every new person costs time and traffic, so not every station has one.
5. Build into a folder first, look, then build for real:
```
python -m venv .cache/geo && .cache/geo/bin/pip install numpy shapely pyarrow
.cache/geo/bin/python tools/city/keep.py              only if the last part is live
.cache/geo/bin/python tools/city/overture.py fetch    5 minutes, once
.cache/geo/bin/python tools/city/openb.py fetch       5 minutes, once
.cache/geo/bin/python tools/city/overture.py convert  7 minutes, 8 GB of memory
.cache/geo/bin/python tools/city/build.py --try .cache/try
.cache/geo/bin/python tools/city/build.py             9 minutes
.cache/geo/bin/python tools/city/study.py
.cache/geo/bin/python tools/city/touch.py
node tools/city/outline.mjs && node server/tests/find.mjs
.cache/geo/bin/python tools/city/check.py
python -m pytest server/tests
```
The server needs none of this.

`build.py --stay=<file>` with `{"folder": <the tiles that are live>, "tiles": [[ix, iz], ...]}` keeps the bytes of those tiles, as long as no new line runs through them, so that browsers need not load them again.

**Stations in their own frame.** The Western stations are written in the measures of the world. A station of Central or Harbour has its own: the point (x, z) on the centre line, and `ang`. Local -x leads away from CSMT, +z is to the left of that. World = x + lx cos + lz sin, z - lx sin + lz cos. In lines.json all shapes of such a station are local; what people use (suburbs.json) is always in measures of the world. At CSMT, Masjid and Kurla both lines share one station: its second entry, at the end of the list, has only measures.

**The way by train.** `Railway.catch` gives the next step: a train to get off somewhere, or a walk to the station of another line (Dadar, Prabhadevi and Parel, the two halves of Sandhurst Road). One ticket covers the whole way.

**Which part of the city is this?** Ask `layout.py`: `area_at(x, z)` (the area of the spot there, else of the nearest station whose lanes come close), `covers(area, x, z)`, `between(p, q)` (one area twice when its lanes lead to both points), `meet(a, b)` (the corner between two stations that belong together). Never compare x alone.

**Famous places** (Marine Drive, Gateway, Shivaji Park, Juhu Beach, the National Park gate ...) and the footpaths that lead there: `extra.json`, written by `tools/city/extra.py` in 15 seconds. The older hand-made part is gone; `world/move.py` moves a saved world to the real places once, after a backup.

## The tiles
Little endian, gzip. Written by `Tile.bytes` in build.py, read by `web/src/scene/real/tile.worker.ts` and by `keep.read`. A building: corners, kind and number of courtyards, height (above 100 m in steps of 2 m), colour seed, corners in 5 cm. Kinds: 0 small, 1 flats, 2 tower, 3 office, 4 shed, 5 public, 6 temple, **7 under construction**. Ground: 0 water to 9 homes, **10 building site**.

`find.json` is the index of the address search; its format stands in `tools/city/search.py`. `tools/city/tidy.py` cleans it at the end of every build: doubles, advertising in names, road names, and the area, side and PIN that most people around a point write in their addresses (Overture places). Try the search with `node server/tests/find.mjs`. PIN codes come from the places on the map; an area gets one only when more than 60 % of its places agree.

`tools/city/touch.py` makes small corrections to the built files without a new build (names with advertising, the footpath to the stairs of Sandhurst Road Harbour). Run it after every build.

A road: class, flags, width in 10 cm, points, and with flag 2 the height of every point in 10 cm. Flags: 1 one way, 2 has heights (bridge or ramp), 4 steps, 8 and 16 zebra at the start and the end, 32 and 64 the mouth of an underpass at the start and the end.

## Heights of roads
`tools/city/decks.py`. The map only knows where a bridge begins and ends. A deck passes 7 m over the rails and 5.6 m over another road, and falls from there with 5 to 7.5 %, over the end of the bridge into the roads before it. All roads that meet at a point meet at one height. The ground of the world is flat, so subways and tunnels end in a dark mouth on both sides. People, cars and buses take their height from the deck (`deckAt` and `along` in tiles.ts).

Big roads have the width of their real number of lanes (table `WIDE`; the map has none), as far as the other carriageway and the houses leave room.

## Houses of worship
`tools/city/worship.py`. 4,300 of them. About 600 are outlines of the map. 1,955 are known by a point only and use the house at that point, if its size fits (never a home of somebody). 1,701 have no such house there: a small shrine stands on the nearest free ground, at most 25 m away, never on a road, a track, a platform or a footpath. 44 are inside a big house and have only a board. Which one a temple is, `build.py` counts in its log. A place counts as sure at 77 %; for worship 50 % is enough when its name says what it is.
Names in Devanagari only are written in Latin letters.

## How true is it?
`python tools/city/check.py`, before (tiles c9adbfded4) and after:

| | Before | After |
|---|---|---|
| worship, outline on the map: its name within 25 m (500) | 89.8 % | 99.0 % |
| worship, outline on the map: a house of worship within 25 m (500) | 93.6 % | 98.2 % |
| worship, point, at least 77 % sure: its name within 25 m (1,266) | 67.5 % | 95.7 % |
| worship, point, at least 77 % sure: a house of worship within 25 m (1,266) | 6.0 % | 97.6 % |
| worship, point, 50 to 77 % sure: its name within 25 m (2,495) | 1.1 % | 94.2 % |
| worship, point, 50 to 77 % sure: a house of worship within 25 m (2,495) | 3.7 % | 96.5 % |
| named buildings of the map: the name hangs on that building (14,558) | 96.7 % | 97.0 % |
| hospital, point of a place, 77 % sure: its name within 40 m (1,765) | 74.6 % | 84.4 % |
| school or college, point of a place, 77 % sure: its name within 40 m (1,563) | 76.2 % | 87.7 % |
| mall or cinema, point of a place, 77 % sure: its name within 40 m (424) | 79.5 % | 83.0 % |
| buildings of Overture, sample of the whole city (40,000) | 99.5 % | 99.2 % |
| buildings of Overture, all within 700 m of a station (124,433) | 98.6 % | 98.3 % |
| spots with a building in the picture of 2023, the whole city (10,716) | 80.1 % | 89.5 % |
| spots with a building in the picture of 2023, within 700 m of a station (3,688) | 83.2 % | 90.7 % |
| spots with a building in the picture of 2023, within 700 m of andheri (2,878) | 79.7 % | 85.9 % |
| spots with a building in the picture of 2023, within 700 m of rammandir (3,134) | 84.2 % | 89.5 % |
| spots with a building in the picture of 2023, within 700 m of goregaon (3,113) | 81.9 % | 87.5 % |
| spots with a building in the picture of 2023, within 700 m of dadar2 (3,322) | 84.1 % | 87.8 % |
| spots with a building in the picture of 2023, within 700 m of kurla (3,064) | 76.1 % | 88.1 % |
| spots with a building in the picture of 2023, within 700 m of thane (3,340) | 87.2 % | 91.0 % |
| height within 5 m of the measured one, houses over 120 m2 (23,010) | 33.8 % | 95.8 % |
| towers (measured over 45 m) that stand over 30 m (642) | 36.9 % | 96.0 % |
| road length drawn within 1.5 m of its line (29,512) | 99.7 % | 99.7 % |
| the same, motorway, trunk and primary (18,701) | 99.2 % | 99.5 % |
| joints of big roads that are drawn joined (7,865) | 99.8 % | 99.8 % |
| joints of big roads at one height (7,865) | 99.6 % | 99.8 % |
| ends of bridges and ramps for cars that touch the ground or a road (4,623) | 95.2 % | 99.5 % |
| road bridges over the railway with 6 m for the trains (172) | 50.6 % | 98.3 % |
| places where one road passes over another, 4.5 m apart (1,353) | 85.6 % | 97.8 % |
| bridges and ramps for cars no steeper than 8 % (2,975) | 100.0 % | 97.1 % |
| platforms of the stations that lie on those of the source (235) | 97.0 % | 97.0 % |

The rows of houses and heights are measured against the same satellite pictures that the build now reads, so it shows that nothing got lost on the way, not that the pictures are right. The rows of roads, joints, platforms and names use only the raw map.

What cannot be known: three of four outlines come from satellite pictures, so neighbours in a crowded lane may be one outline, and a small house may be missing or wrong. A temple known by a point only may stand 10 to 20 m off, and its look is ours. Heights are from 2023 and end at 99 m; towers above that have their height only where the map or the table `TALL` gives it. There are no house numbers. Number of lanes: from our table, not from the map.

Open grounds for cricket and festivals (`tools/city/grounds.py`, `grounds.json`): sports fields, maidans and wide gardens of the map with at least 13 m free on every side, checked against the built tiles. 67 of 83 stations have one, 120 grounds in all. The other stations send people to the next one. Clubs, cemeteries, colonies and airfields are left out by name.

## What is real and what is estimated
| | |
|---|---|
| Streets, railway, platforms, footbridges, water, parks, names | from the map |
| Outlines of buildings | from the map; about four in five are footprints that Google and Microsoft took from satellite pictures |
| Heights of houses | from the map where given (5 %), otherwise measured from above in 2023 (Open Buildings 2.5D, middle error 1 to 3 m, up to 99 m), and estimated from size and use where that picture is unsure |
| Heights of bridges and ramps | worked out from what passes below |
| Buildings under construction | the sites are from the map (`landuse=construction`). A footprint on one is drawn as a skeleton. An empty site gets one to five skeletons of a likely size: these are estimates |
| Shop and place names | OpenStreetMap, and places of Overture that are at least 77 % sure. Trades that may be one private person are left out |
| Bus lines of the 15 southern stations | our own numbers on real streets: the data has no routes |
| Colours, windows, shop fronts | our own drawing |
| Ticket windows, police posts, name boards, benches | ours, at every station |
| Timetable | modelled on real running times and stops, not a copy of the official one |

## Look at it
`node server/tests/panels.mjs http://localhost:8000/ <picture folder> [file with the admin key]` walks through the page on a computer and two phones.
