# The real map

Mumbai with Thane, Navi Mumbai, Mira-Bhayandar, Vasai-Virar and Kalyan-Dombivli, and the land along the lines to Asangaon and Panvel: 1,818 km2, 893,000 buildings, 7,261 tiles, 30 MB. 82 real stations on three lines:

| Line | From, to | Stations | Tracks |
|---|---|---|---|
| W Western | Churchgate to Virar | 29 | 4 |
| C Central | CSMT to Asangaon | 32 | 4 to Kalyan, then 2 |
| H Harbour | CSMT to Panvel by Vadala, Kurla and Vashi | 25, three of them shared with Central | 2 |

Not built: the branch from Kalyan to Karjat and Khopoli, Harbour to Goregaon, Trans-Harbour (Thane to Vashi and Panvel), Uran, the monorail. Their tracks are drawn where the map has them.
 The data is Overture Maps (release 2026-12-16): OpenStreetMap, plus building footprints of Google and Microsoft where nobody has drawn the houses yet, plus shops and offices with their PIN codes. The page shows "© OpenStreetMap contributors, Overture Maps Foundation".

```
 tools/city/overture.py fetch    ->  ../overture/*.parquet   raw map of the whole final area (Colaba, Virar, Asangaon, Panvel), 215 MB, not in git
 tools/city/overture.py convert  ->  .cache/osm/raw/overture the part inside REGIONS, in the words of OpenStreetMap
 tools/city/corridors.py             (part of build.py) follows the rails of Central and Harbour: a centre line and the offset of each track
 tools/city/build.py             ->  web/public/city/<version>/  500 m tiles, loaded by the browser around the viewer, and find.json for the search
                                 ->  server/.../suburbs.json     stations, footpaths, homes, places: what people need to live there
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
.cache/geo/bin/python tools/city/overture.py convert
.cache/geo/bin/python tools/city/build.py --try .cache/try
.cache/geo/bin/python tools/city/build.py             4 minutes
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

## What is real and what is estimated
| | |
|---|---|
| Streets, railway, platforms, footbridges, water, parks, names | from the map |
| Outlines of buildings | from the map; about three in four are footprints that Google and Microsoft took from satellite pictures |
| Heights | from the map where given (5 % of the houses, most known towers), otherwise estimated from size and use |
| Buildings under construction | the sites are from the map (`landuse=construction`). A footprint on one is drawn as a skeleton. An empty site gets one to five skeletons of a likely size: these are estimates |
| Shop and place names | OpenStreetMap, and places of Overture that are at least 77 % sure. Trades that may be one private person are left out |
| Bus lines of the 15 southern stations | our own numbers on real streets: the data has no routes |
| Colours, windows, shop fronts | our own drawing |
| Ticket windows, police posts, name boards, benches | ours, at every station |
| Timetable | modelled on real running times and stops, not a copy of the official one |

## Look at it
`node server/tests/panels.mjs http://localhost:8000/ <picture folder> [file with the admin key]` walks through the page on a computer and two phones.
