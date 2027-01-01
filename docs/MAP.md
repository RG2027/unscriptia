# The real map

Mumbai with Thane, Navi Mumbai, Mira-Bhayandar, Vasai-Virar, Kalyan-Dombivli, Bhiwandi, Ulhasnagar, Ambernath and Badlapur, the land along the lines to Asangaon and Panvel, and Uran, Nhava Sheva and the villages south of Panvel as far as Khopoli Road and Karjat: 2,981 km2, 1,613,000 buildings, 11,925 tiles, 52 MB. 86 real stations on three lines and a branch:

| Line | From, to | Stations | Tracks |
|---|---|---|---|
| W Western | Churchgate to Virar | 29 | 4 |
| C Central | CSMT to Asangaon | 32 | 4 to Kalyan, then 2 |
| K Badlapur | the branch from Kalyan to Badlapur | 4 and Kalyan | 2 |
| H Harbour | CSMT to Panvel by Vadala, Kurla and Vashi | 25, three of them shared with Central | 2 |
| T, V Trans-Harbour | Thane to Nerul, and from Turbhe over Sanpada to Vashi | 6 new; Thane, Juinagar, Nerul, Sanpada and Vashi are those of the other lines | 2 |
| U Uran | Nerul to Uran by Seawoods and Targhar | 8 new, and Nerul and Seawoods | 2 |

All 101 of them (Kurla, Masjid and the others that two lines share count once) are frozen in `kept.json.gz`. Not built: the branch beyond Badlapur to Karjat and Khopoli, Harbour to Goregaon, the monorail. Their tracks are drawn where the map has them.
 The data is Overture Maps (release 2026-12-16): OpenStreetMap, plus building footprints of Google and Microsoft where nobody has drawn the houses yet, plus shops and offices with their PIN codes. Google Open Buildings (CC BY 4.0) adds the houses that Overture left out, and the measured height of each house in 2023. The page shows "© OpenStreetMap contributors, Overture Maps Foundation".

```
 tools/city/overture.py fetch    ->  ../overture/*.parquet   raw map of the whole final area (Colaba, Virar, Asangaon, Panvel), 215 MB, not in git
 tools/city/bbbike.py fetch      ->  ../overture/bbbike.json.gz   what people drew since that release, floors, and named points; 27 MB, not in git (needs osmium besides)
 tools/city/openb.py fetch       ->  ../openbuildings/       footprints that Overture lacks and the height picture of 2023, 350 MB, not in git (needs duckdb and rasterio besides)
 tools/city/overture.py convert  ->  .cache/osm/raw/overture the part inside REGIONS, in the words of OpenStreetMap
 tools/city/corridors.py             (part of build.py) follows the rails of Central and Harbour: a centre line and the offset of each track
 tools/city/build.py             ->  web/public/city/<version>/  500 m tiles, loaded by the browser around the viewer, and find.json for the search
                                 ->  server/.../suburbs.json     stations, footpaths, homes, places: what people need to live there
 tools/city/study.py             ->  suburbs.json            adds the college, school and house of worship near every station, from the boards of the tiles; run it after build.py
 tools/city/places.py            (part of overture.py convert)  what is a real public place, what the addresses say about names of areas, houses and roads -> .cache/osm/folk.json
 tools/city/harbour.py           water where no tile of the city reaches: the harbour out to Elephanta and the sea beyond the edges; needs water.parquet of Overture, run it after build.py
 tools/city/tickets.py + .mjs     the houses of the stations and the hall in each -> web/src/scene/ticketdata.ts
 tools/city/looks.py             (part of build.py)          how each house looks, and facts about 100 well-known buildings
 tools/city/inside.py            ->  server/unscriptia/world/insides.json, web/public/inside/<version>/   the homes and the malls that one can go into (with malls.py); run it after build.py and extra.py
 tools/city/above.py             ->  web/public/above/<version>/, web/src/scene/real/abovelist.ts   the city from straight above, for those who fly
  tools/city/busy.py              ->  web/src/scene/real/busydata.ts   how full each station and train is, and what each tile is made of
 tools/city/table.py                                         the same questions as check.py, for 129 areas one by one
 tools/city/visits.py            ->  server/tests/visits.json   300 searches of visitors and 50 famous places, drawn from the raw map with a fixed seed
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
2. A new line: its way in `THROUGH` of `tools/city/corridors.py` (one point per station, close to the rails), and its trains in `SERVICE` of `server/unscriptia/world/service.py`.
3. `tools/city/people.py`: names for the two food stalls of each new station (`EAT`), and `FAST` for those where fast trains stop.
4. `server/unscriptia/world/characters.py`: a resident, at the end of `SUBURBANITES`. A saved world gets them at the next start. Every new person costs time and traffic, so not every station has one.
5. Build into a folder first, look, then build for real:
```
python -m venv .cache/geo && .cache/geo/bin/pip install numpy shapely pyarrow
.cache/geo/bin/python tools/city/keep.py              only if the last part is live
.cache/geo/bin/python tools/city/overture.py fetch    5 minutes, once
.cache/geo/bin/python tools/city/bbbike.py fetch      1 minute, once
.cache/geo/bin/python tools/city/openb.py fetch       5 minutes, once
.cache/geo/bin/python tools/city/overture.py convert  7 minutes, 8 GB of memory
.cache/geo/bin/python tools/city/build.py --try .cache/try
.cache/geo/bin/python tools/city/build.py             9 minutes
.cache/geo/bin/python tools/city/study.py --as=<suburbs.json of the live version, from git>
.cache/geo/bin/python tools/city/touch.py
node tools/city/outline.mjs && node server/tests/find.mjs
.cache/geo/bin/python tools/city/check.py
python -m pytest server/tests
```
The server needs none of this.

**More land** goes a shorter way, and leaves every tile that stands as it is, so that browsers need not load them again: `build.py --try .cache/try` with the larger region.json, then
```
.cache/geo/bin/python tools/city/graft.py .cache/try --town=Bhiwandi:Kalher,Mankoli,Bhadvad     the new tiles only; the town of the places there
.cache/geo/bin/python tools/city/graft.py .cache/try --only=<region.json> --line=K     with a line of `corridors.py` that leaves another one (`BRANCH`): its stations, tracks, and the tiles it runs through; then study.py, eating.py and civic.py too
OVERTURE=... .cache/geo/bin/python tools/city/trades.py && .cache/geo/bin/python tools/city/busy.py
node tools/city/outline.mjs
node tools/city/centres.mjs > cand.json && OVERTURE=... .cache/geo/bin/python tools/city/centres.py cand.json
```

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

## What is a real place, and what do people call it?
`tools/city/places.py`. The source has 307,468 places, and its categories are often wrong: many a Mandir is a "religious organization", every second society a "historic site" or "lodging". So the name decides first (`SAYS`: ... Mandir, ... CHS, ... Hospital, ... Maidan), the category only after that.

- **How sure.** Temples from 30 %, other public places from 50 %, shops and restaurants from 68 % (a board on a wall needs 70 %). Below that a place needs a **witness**: the address of another place within 300 m that names it ("opp. Ganesh Temple").
- **Left out:** closed places, private persons (doctors, agents, tutors by their own name), trades without a door, advertising, places of other cities.
- **Houses known only from addresses.** "Dattani Plaza" is no place of its own, but the doors in it name it. Three such doors within 75 m make a house with that name (3,392).
- **Neighbourhoods.** A part of an address (Khetwadi, Chikuwadi, Kemps Corner) that at least 5 doors close together write becomes an area at the middle of these doors, unless the map has it. Spellings that sound alike count together, and stay as other names.
- **Roads.** The doors along Mathuradas Vasanji Road write "Andheri Kurla Road". When at least 6 doors and three in ten of all that write a name stand on one road, it is another name of that road. The other names of OpenStreetMap (alternate, official, old, short) come first: Warden Road, Napean Sea Road, Pedder Road.
- **Names on houses.** A society, hospital, school, mall or estate gives its name to the house in which its point lies (`own_names` in build.py).

`python tools/city/places.py <words>` tells for every place with these words what was decided, and why.

The search (`web/src/find/search.ts`) knows words that mean the same (mandir, temple, devalay), letters that sound the same (Baiganwadi, Bainganwadi), words written together or apart (sakinaka, saki naka), one wrong letter, Hindi and Marathi letters, and a part of the city in the question ("hanuman mandir kurla"). When nothing fits it says so and shows what comes closest. `node server/tests/visits.mjs --list` shows every search that misses.

## Houses that nobody has drawn
Three of four outlines are not drawn by people. In this order they fill the map, each only where the ones before it have nothing:

1. **OpenStreetMap** by way of Overture, and what people have drawn since that release (`tools/city/bbbike.py`, 503 houses).
2. **The footprints of Google and Microsoft in Overture.**
3. **The footprints of Google that Overture left out** (`missing` in `tools/city/openb.py`), down to 9 m2, and the wings of houses of which only a part is drawn.
4. **The height picture of 2023** (`unseen`): spots of at least 6 by 6 m where it is 55 % sure of a building over 2.5 m and no footprint of any source lies. A high patch becomes one house, a low dense one becomes rooms of about 6 by 8 m. Their outline is rough (the picture has spots of 2 m).

**Which footprint is a house?** This was measured where people have drawn nearly every house (880 cells of 200 m, 54,000 footprints): how many footprints lie on a drawn house, by size, by Google's own confidence and by what the height picture says there. A sort is taken when at least 7 in 10 like it are houses. Under 45 m2 the picture must be 30 % sure. From 90 m2 on, a confidence of .8 is enough by itself. So 98,800 free footprints stay out, a quarter of them under 25 m2. Some of them are surely real houses; which ones, no source tells.

**Lanes.** A machine often takes the houses on both sides of a lane for one. `build.py` keeps the whole width of the lane open and keeps each side that is still a house. Before, such a footprint was dropped as a whole. Of the spots along small lanes, 1.8 % have a house inside their width (before: 2.7 %). Two footprints that stand in each other are cut to one.

## How a house looks
`tools/city/looks.py`. The paint reads the look of a house from one number in the tile, so a style is a list of numbers and costs the browser nothing. It is chosen by the kind, size and height of the house, by how many houses stand on a hectare around it, by what the map says (colour and sort of a roof: 17,840 houses) and by the zone: `deco` (Marine Drive, Oval, Shivaji Park, Matunga, Cuffe Parade: pale smooth plaster with bands), `fort` (stone fronts), `bazaar` (Kalbadevi, Girgaon, Dongri, Byculla: old plaster, wood, tiled roofs), `mills` (chawls with galleries). Where more than 62 small houses stand on a hectare, the roofs are tin and blue plastic and the walls brick, blocks, sheets or paint; a long low outline there is drawn as the rooms of that row. Villages have clay tiles. This is what such areas look like; which house has which roof is ours, unless the map says it.
`KNOWN` holds what is known of 101 well-known buildings (sort, stone, glass or colour, year, height). The outline is that of the map. None of them claims to be a copy.

## Houses of worship
`tools/city/worship.py`. 4,300 of them. About 600 are outlines of the map. 1,955 are known by a point only and use the house at that point, if its size fits (never a home of somebody). 1,701 have no such house there: a small shrine stands on the nearest free ground, at most 25 m away, never on a road, a track, a platform or a footpath. 44 are inside a big house and have only a board. Which one a temple is, `build.py` counts in its log. A place counts as sure at 77 %; for worship 50 % is enough when its name says what it is.
Names in Devanagari only are written in Latin letters.

## How true is it?
`python tools/city/check.py`, before (tiles 501c46a468) and after (fe87cbb061):

| | Before | After |
|---|---|---|
| worship, outline on the map: its name within 25 m (506) | 99.0 % | 99.2 % |
| worship, outline on the map: a house of worship within 25 m (506) | 98.2 % | 98.0 % |
| worship, point, at least 77 % sure: its name within 25 m (1,277) | 92.8 % | 92.7 % |
| worship, point, at least 77 % sure: a house of worship within 25 m (1,277) | 94.7 % | 95.0 % |
| worship, point, 50 to 77 % sure: its name within 25 m (2,522) | 94.2 % | 94.1 % |
| worship, point, 50 to 77 % sure: a house of worship within 25 m (2,522) | 95.6 % | 95.7 % |
| named buildings of the map: the name hangs on that building (14,653) | 97.7 % | 97.7 % |
| hospital, point of a place, 77 % sure: its name within 40 m (1,785) | 80.3 % | 80.8 % |
| hospital, the same, or its name on the house at the point (1,785) | 83.5 % | 84.0 % |
| school or college, point of a place, 77 % sure: its name within 40 m (1,578) | 84.5 % | 85.0 % |
| school or college, the same, or its name on the house at the point (1,578) | 88.5 % | 89.0 % |
| mall or cinema, point of a place, 77 % sure: its name within 40 m (424) | 76.4 % | 76.7 % |
| mall or cinema, the same, or its name on the house at the point (424) | 85.6 % | 85.4 % |
| search, temples, mosques, churches: in the index within 100 m (1,500) | 98.0 % | 98.4 % |
| search, hospitals: in the index within 100 m (1,500) | 96.7 % | 97.0 % |
| search, schools and colleges: in the index within 100 m (1,500) | 94.9 % | 94.7 % |
| search, societies and apartments: in the index within 100 m (1,500) | 94.6 % | 93.9 % |
| search, markets and malls: in the index within 100 m (1,457) | 84.7 % | 84.6 % |
| search, parks and grounds: in the index within 100 m (1,500) | 85.9 % | 85.9 % |
| search, police, post, fire: in the index within 100 m (495) | 97.3 % | 97.6 % |
| search, halls: in the index within 100 m (1,118) | 96.9 % | 97.0 % |
| search, shops, food, hotels, at least 77 % sure: in the index within 100 m (1,500) | 95.9 % | 97.3 % |
| buildings of Overture, sample of the whole city (40,000) | 99.2 % | 99.5 % |
| buildings of Overture, all within 700 m of a station (124,433) | 98.3 % | 98.5 % |
| spots with a building in the picture of 2023, the whole city (11,597) | 94.6 % | 96.1 % |
| spots with a building in the picture of 2023, within 700 m of a station (3,688) | 95.3 % | 96.3 % |
| spots with a building in the picture of 2023, within 700 m of andheri (2,878) | 93.8 % | 95.7 % |
| spots with a building in the picture of 2023, within 700 m of rammandir (3,134) | 97.2 % | 98.3 % |
| spots with a building in the picture of 2023, within 700 m of goregaon (3,114) | 95.8 % | 96.7 % |
| spots with a building in the picture of 2023, within 700 m of dadar2 (3,322) | 93.9 % | 95.7 % |
| spots with a building in the picture of 2023, within 700 m of kurla (3,065) | 94.0 % | 95.8 % |
| spots with a building in the picture of 2023, within 700 m of thane (3,340) | 94.5 % | 95.3 % |
| height within 5 m of the measured one, houses over 120 m2 (23,121) | 95.6 % | 95.4 % |
| towers (measured over 45 m) that stand over 30 m (812) | 96.3 % | 96.2 % |
| road length drawn within 1.5 m of its line (29,470) | 99.7 % | 99.6 % |
| the same, motorway, trunk and primary (18,237) | 99.5 % | 99.4 % |
| joints of big roads that are drawn joined (8,326) | 99.8 % | 99.8 % |
| joints of big roads at one height (8,326) | 99.8 % | 99.8 % |
| ends of bridges and ramps for cars that touch the ground or a road (4,686) | 99.5 % | 99.6 % |
| road bridges over the railway with 6 m for the trains (175) | 98.3 % | 98.3 % |
| places where one road passes over another, 4.5 m apart (1,402) | 97.8 % | 97.9 % |
| bridges and ramps for cars no steeper than 8 % (3,154) | 97.1 % | 97.2 % |
| platforms of the stations that lie on those of the source (235) | 97.0 % | 97.0 % |

`python tools/city/table.py` asks the same for 129 areas one by one, and counts the houses, the small ones, the lanes and the names: the middle area went from 94.4 to 95.9 % of the spots on a house. Of all outlines of 9 to 40 m2 that any source has, 83 % stand (before: 76 %). No area lost any, but naigaon one. Lanes: 98.7 % in arnala, 100 % everywhere else. The areas that were the weakest:

| Area | On a house, before | After | Houses, before | After | Small outlines that stand, before | After |
|---|---|---|---|---|---|---|
| gorai | 72.5 % | 82.4 % | 200 | 219 | 88 % | 91 % |
| kalamboli | 77.7 % | 96.1 % | 1,795 | 2,640 | 47 % | 80 % |
| shivajinagar | 87.9 % | 94.3 % | 9,299 | 12,101 | 66 % | 88 % |
| diva | 89.2 % | 95.5 % | 1,610 | 1,874 | 67 % | 71 % |
| titwala | 89.9 % | 92.6 % | 2,025 | 2,194 | 79 % | 83 % |
| charkop | 89.9 % | 94.6 % | 4,809 | 6,216 | 72 % | 81 % |
| borivali2 | 90.5 % | 94.2 % | 2,120 | 2,377 | 79 % | 82 % |
| vasaifort | 90.5 % | 93.4 % | 987 | 1,033 | 88 % | 90 % |
| khandeshwar | 90.8 % | 93.4 % | 378 | 428 | 74 % | 80 % |
| arnala | 90.9 % | 91.9 % | 1,229 | 1,306 | 79 % | 84 % |
| palava | 91.1 % | 92.6 % | 1,779 | 2,010 | 72 % | 77 % |
| uttan | 91.3 % | 92.7 % | 2,581 | 2,823 | 77 % | 82 % |

100 % cannot be reached. The picture has spots of 2 m and blurs: of the spots without a house, 95 in 100 lie within 5 m of one. Kalamboli was cut in half by the edge of what was built; the edge now runs behind it and behind Taloja, and takes in every other place where houses went on right behind it. Bhiwandi, Ambernath and Badlapur are towns of their own and are still not built. In Gorai the last 9 of 51 spots are such edges.

350 searches of visitors (`server/tests/visits.mjs`: names of real places drawn at random, spelled as people do, half with the area, and 50 famous places): the right place comes first in 86 % (before: 57 %), among the first five in 95 % (65 %); the famous ones 86 and 100 % (74 and 86 %). A search takes 5 ms (before: 73 ms), the index is 2.6 MB (before: 1.8 MB).

The rows of houses and heights are measured against the same satellite pictures that the build now reads, so it shows that nothing got lost on the way, not that the pictures are right. The rows of roads, joints, platforms and names use only the raw map.

What cannot be known: three of four outlines come from satellite pictures, so neighbours in a crowded lane may be one outline, and a small house may be missing or wrong. A temple known by a point only may stand 10 to 20 m off, and its look is ours. Heights are from 2023 and end at 99 m; towers above that have their height only where the map or the table `TALL` gives it. There are no house numbers. The real front of a house (colour, balconies, shops in the right order) is in no free source: it is drawn as is usual there. The point of a shop can lie 10 to 50 m off, so its name can hang on the house next door. A place that closed last month may still be there, a new one may be missing. A name that only a few people use may be missing. Number of lanes: from our table, not from the map.

Open grounds for cricket and festivals (`tools/city/grounds.py`, `grounds.json`): sports fields, maidans and wide gardens of the map with at least 13 m free on every side, checked against the built tiles. 78 of 101 stations have one, 143 grounds in all. The other stations send people to the next one. Clubs, cemeteries, colonies and airfields are left out by name.

## What is real and what is estimated
| | |
|---|---|
| Streets, railway, platforms, footbridges, water, parks, names | from the map |
| Outlines of buildings | from the map; about four in five are footprints that Google and Microsoft took from satellite pictures |
| Heights of houses | from the map where given (5 %), otherwise measured from above in 2023 (Open Buildings 2.5D, middle error 1 to 3 m, up to 99 m), and estimated from size and use where that picture is unsure |
| Heights of bridges and ramps | worked out from what passes below |
| Buildings under construction | the sites are from the map (`landuse=construction`). A footprint on one is drawn as a skeleton. An empty site gets one to five skeletons of a likely size: these are estimates |
| Shop and place names | OpenStreetMap, and places of Overture that are at least 77 % sure. Trades that may be one private person are left out |
| Bus routes | real numbers, ends, stops and headways of BEST, TMT, NMMT, KDMT and VVMT; the way between two stops is worked out on our roads. Where the feed knows no route, our older lines drive |
| Colours, windows, shop fronts | our own drawing |
| Ticket windows, police posts, name boards, benches | ours, at every station |
| Timetable | modelled on what Western and Central Railway publish: trains per hour, where they begin and end, stops of slow and fast trains, first and last train. Not a copy: no train numbers, no times of single trains |
| How full streets, stations and trains are | a model from the map and the timetable, not a count |
| Rooms that one can go into | the building, its outline, its place and its number of floors are real; rooms, furniture, shops and their names are our own design |
| Metro | real lines, stations, first and last trains; minutes between trains published for lines 1 and 3, ours for the others |
| Aircraft | real while adsb.lol answers; between two answers their way is an estimate |

## Trains, metro, buses and aircraft
**One rule for the clock.** A town day lasts four of our hours, but trains and buses drive at real speed. So whatever comes every four minutes in Mumbai at nine in the morning comes every four of *our* minutes when it is nine in the town: the town hour has a sixth of the real departures. A platform is as busy as the real one at that hour. A whole trip then takes long on the town's clock (Churchgate to Virar 80 minutes of ours, eight hours of theirs), as it always did.

**Trains.** `world/service.py` holds counts from the published timetables: trains a day at each station, the share of each hour, where they begin and end. `world/railway.py` makes the timetable of a day from them when the server starts, always the same one. Every track has slots at even distances (three to five minutes); a slot carries a train where and while the figures ask for one, and ends at a station where real trains end. The boards say what the real ones say: Borivali Slow, Virar Fast, Kasara Fast, Karjat Fast, Panvel Local. Trains to Badlapur and Ambernath go on from Kalyan on the branch (rows KDF, KDS, KUF, KUS): each is a train that has come in on the main line, stands, and leaves with the same coaches on the same track, and the other way round (`Branch` in `railway.py`, `joined` in the browser). Those to Karjat and Khopoli leave our map at Badlapur, those to Goregaon and Bandra at Vadala Road, those to Kasara at Asangaon. Between about 1:00 and 4:00 no train runs: people go home in time, and who missed the last one waits on the platform. The browser gets each track once and the starts of each line (22 kB, 6 kB packed) and works out every position.
Trans-Harbour: 252 trains a day in all, half of them to Vashi and half to Nerul, where those to Panvel leave our timetable. Uran: 50 a day; the 26 from Belapur begin at Nerul with us, and because a sixth of so few would be hardly a train, four times as many run in our short days (`OFTENER`). Trains to Vashi go on from Turbhe as those to Badlapur do from Kalyan. At Thane, Juinagar, Nerul, Sanpada, Vashi and Seawoods they use the platforms where they really stop.

Not built: 15-car and AC trains, trains of our map that skip single fast stops.
Why no copy: the two railways publish their timetables as documents without an open licence. How many trains run at an hour is a fact; the table itself may be protected.

**Metro.** `scene/metros.ts`: lines 1, 2A, 2B, 7, 9 and Navi Mumbai run on the viaducts of the map, each on its own part, with the published first and last trains. Line 3 runs below the ground: the search leads people through its 27 stations (`metrodata.ts`, made by `tools/city/metro.py`), nothing is drawn. Only viaducts with stations are drawn, to 320 m past the last one: the other tracks of the map lie on the ground in the depots. The corners of the map are made into curves, the line lies straight along its platforms, and the track climbs over the flyovers on its road, 3 in 100 at most (`OVER` and `STAIRS` in `metrodata.ts`: run `tools/city/over.py` after `build.py` and `metro.py`). How high the real track is there is not known to us.

**Houses beside the metro.** The map knows most stations as houses. `scene/real/viaduct.ts` leaves out the 95 that stand in one, and moves 92 houses that touch the line aside by the metres that the map is out, 5 at most; 6 are lowered instead. The tiles therefore wait for the lines of the city, for six seconds at most.

**Buses.** `tools/city/buses.py` reads the feed of the bus companies, finds the way of 1,393 routes over our roads (one-way roads, stops on the left, no turning on the spot) and writes 273 files of 2 km, 0.9 MB in all. A browser loads one to four of them, 22 kB at most. Buses carry their number and goal; 8,200 stops have a board with the name and the numbers. `tools/city/stops.json` lists the stops (name, x, z, numbers) for whoever wants them in the search. Run the tool after `build.py`, because it follows the roads of the tiles.

**How many people are about.** `scene/real/busy.ts` says for a point, an hour and a day of the week how full the street, the platform and the trains are, each from 0 to 1, where 1 is Dadar in the rush hour; `scene/real/moving.ts` draws that share of the most that a quality level allows. Nobody comes or goes in sight, and the server has nothing to do with it.
We found no table of passengers for each station with a licence that lets us pass it on: the railways name single stations in answers to the press, and the open tables stop at whole lines. So **the levels are a model, not a count**. `tools/city/busy.py` makes it from what the map and the timetable know:
1. Homes and jobs: the floor space of all houses by kind, and the named shops, offices and banks. Each belongs to its nearest station, the less the further away.
2. Trips from the homes to the jobs on the quickest way by the trains that really run, with the wait and the walk of every change. That fills Dadar, Kurla and Andheri, and tells which way a train is full: to the city in the morning, back in the evening.
3. That is set against the number of trains that stop there in an hour; both count the same. Metro lines and bus routes at the door add up to 30 %.

How much floor one person needs, how far people walk and what a change costs are ours, at the top of the file. So are the hours in `busy.ts`: when offices, schools, malls, markets, parks and beaches fill, and when each faith comes together (puja and evening aarti, the five prayers and Friday noon, Sunday mass, langar, and so on). The order was held against public statements about the most crowded stations, as a check only: Dadar comes first, then Kurla and Andheri; Borivali, Churchgate, Thane, Ghatkopar, CSMT, Nallasopara, Virar, Kalyan and Dombivli are in the upper third. What the model does not know: long-distance trains, people from Badlapur, Karjat and Kasara who are in the train before our map begins, and the line between Thane and Vashi. So Kalyan, Thane, Dombivli and Vashi are probably too low.

Away from the stations each street is as busy as what stands there: flats, offices, workshops and lanes of small houses in tiles of 500 m (`busydata.ts`, 40 kB, 13 kB packed), and the places on the name boards of the tiles around. The town has no calendar: its days are counted, and every seventh, when the city cup is played, is its Sunday; a festival keeps the hours of a Sunday. Run `busy.py` again after `build.py`, `buses.py` or a change of `service.py`. `node server/tests/busy.mjs --table < layout.json`, with the answer of `/api/layout`, prints all stations at four hours.

**Aircraft.** `server/unscriptia/flights.py` asks adsb.lol for everybody at once, at most every 216 seconds and 400 times a day, only while somebody watches, and waits longer after errors. `scene/real/skyway.ts` flies them on. Who comes in low in line with a runway lands on it. Military aircraft and those whose owners ask for privacy are left out. Without an answer for nine minutes the modelled aircraft are back.

**Houses of worship from inside.** No data: `scene/worship.ts` finds the building that carries the board of a temple, mosque, church or gurudwara among the outlines that a tile brings anyway, and `scene/inside/hall.ts` makes its rooms from outline, height, name and door when somebody looks in. The same building always gets the same rooms. `server/tests/worship.mjs` builds all of them (one tile in ten with every test run).

**Schools and colleges from inside.** Also without data: `scene/worship.ts` finds them by their boards, `scene/inside/school.ts` lays classrooms along a corridor with the tools of `scene/inside/wing.ts`, and `scene/tall.ts` says how many floors there are. The same test builds the ground floor, the first and the top floor of each and walks from the stairs to every seat. `server/tests/attire.mjs` looks after the clothes in houses of worship.

**Every home from inside.** Again without data. The tiles know what kind of house an outline is (0 small, 1 flats, 2 tower). `scene/real/tile.worker.ts` picks the wall and the window column of the front door and writes it into a spare number of that wall (`aC.w`), so that `materials.ts` can paint the door, and into the list of houses, so that `scene/worship.ts` (`homeOf`) lets one in at the same place. `scene/inside/home.ts` lays out the floor: cells for the rooms, gaps for the doors, then walls, furniture and the family. At the end it walks through all rooms and takes away what stands in the way. `scene/doors.ts` finds the house nearest to the viewer. `server/tests/homes.mjs [one tile in how many] [starting where]` checks all of it.

**Shops.** `tools/city/trades.py` reads the category and the name of every board of the map (Overture places and OpenStreetMap) and writes one letter for each into `scene/tradedata.ts`, in the order of the boards of a tile: run it again after every new build of the city, or the letters belong to other boards. `scene/units.ts` puts a room behind each board, `scene/inside/shop.ts` furnishes it, `scene/real/fronts.ts` draws the fronts. The picture of the fronts (`web/public/tex/fronts2.webp`) shows two rooms of each trade, seen from 3 m before the open front at a height of 1.3 m, eight in a row; it is a picture of our own rooms. Where people of the city go in is chosen by `tools/city/eating.py` from the rooms that `tools/city/rooms.mjs` writes down; both run after `trades.py`, and places that exist keep their id and their house.

**Shopping centres, small malls and big stores.** `node tools/city/centres.mjs <file>` lists every board that reads like one (`centreOf` in `scene/venues.ts`) with its house, in three minutes. `OVERTURE=<folder of the raw maps> python tools/city/centres.py <file> r` keeps those that a second source confirms (addresses of shops, landmarks in addresses, OpenStreetMap), adds the shops whose address names the house and writes `scene/centredata.ts`. Run both after every new build of the city. `scene/civics.ts` gives them their room, `scene/inside/centre.ts` furnishes it. `SORT=centre node server/tests/care.mjs 1 civic` looks at all of them.

**Factories and workshops.** `node tools/city/crafts.mjs > cand.json` lists every board that reads like a maker of something (`craft` in `scene/works.ts` gives the letter of the trade), and `OVERTURE=<folder of the raw maps> python tools/city/crafts.py cand.json r` adds the makers that have no board, looks for their house and its wall to the road, keeps those that a second source confirms and writes `scene/craftdata.ts`. Run both after every new build of the city, after the pumps and tanks. `scene/real/tiles.ts` puts up the new boards, `scene/civics.ts` opens the houses, `scene/inside/factory.ts` lays out the hall and `scene/inside/factoryware.ts` draws the machines. `node server/tests/care.mjs works` walks through all of them in a minute.

**Gyms, dojos and studios.** `LIST=clubs node tools/city/crafts.mjs > cand.json`, then `OVERTURE=<folder of the raw maps> python tools/city/clubs.py cand.json report` writes `scene/clubdata.ts`; `scene/clubs.ts` says what a name means, `scene/inside/club.ts` lays out the rooms, `scene/inside/clubware.ts` draws what stands in them. `LEFT=left.json SORT=club node server/tests/care.mjs club` walks through all of them and writes down those whose house has another hall already; run clubs.py once more with that file. After the shopping centres and factories.

**Courts, pools and playgrounds.** `OVERTURE=<folder with Bombay.osm.pbf> python tools/city/courts.py report` reads them from OpenStreetMap, lays as many courts of the right size into an outline as fit, leaves out what stands in a house and writes `scene/real/courtdata.ts`. `scene/real/courts.ts` builds them inside the tile worker, `courtpaint.ts` draws the lines, `players.ts` says who plays. Run it after every new build of the city, then `node server/tests/courts.mjs`, which looks at each of them in its tile.

**Petrol pumps.** `OVERTURE=<folder of the raw maps> python tools/city/pumps.py report` finds them in OpenStreetMap, in the lists of the oil companies (AllThePlaces) and in Overture, lays each under its real roof, in its house or on free ground beside the road, and writes `scene/real/pumpdata.ts`: place, turn, size, office, colours, and the houses that make room. Run it again after every new build of the city. `scene/real/pumps.ts` says where the islands are, `scene/real/pump.ts` builds one, `scene/real/scenes.ts` puts the people there, and `server/tests/works.mjs` looks whether anything stands in the way.

**Power lines, water towers, tanks and chimneys.** `OVERTURE=<folder of the raw maps> python tools/city/power.py` reads them from OpenStreetMap and writes `scene/real/powerdata.ts`, about 60 kB: every line mast by mast, every tank and tower with its width, and the houses of the map that they replace. Run it again after every new build of the city. `scene/real/pylons.ts` says where the wires hang and `scene/real/round.ts` which tanks belong together (both without three.js); `power.ts` and `round3.ts` draw them. `server/tests/works.mjs` checks both.

**Stadiums.** `tools/city/arenas.py` takes the outlines of nine stadiums, their stands and fields from OpenStreetMap and Overture and writes `scene/real/arenalist.ts`: for each stand its front row and its back wall as points, the ring of the field, and the middles of the houses of the map that these stands replace. `real/stands.ts` knows where a row, a step and a seat is (without three.js, so that tests can use it), `real/bowl.ts` builds the stands as a landmark, `real/arena.ts` fills them with people, players and the ball. `scene/match.ts` answers who plays, what the score is and where everybody is at a given second, from nothing but the clock. `scene/stadium.ts` makes a seat a kind of ride, so camera and buttons are those of the train. For the server `tools/city/seats.mjs` and `gates.py` write `world/stadiums.json`: the fixtures, forty seats round the viewer's own, and the gate at the nearest lane, for the stadiums that a lane reaches.

**Riding in an aircraft.** One can get into any that lands or has just taken off, real or ours (`scene/air.ts`, `scene/inside/jet.ts`). Houses are drawn up to 800 m around the viewer; what lies beyond comes from 48 pictures of 4 km by 4 km that `tools/city/above.py` paints from our own tiles, 4 m to a dot, for 13.5 km around the airport. A browser loads the few around the aircraft (about 80 kB each) and only while somebody flies (`scene/real/above.ts`). Run the tool again after the tiles have changed. The last 240 m before the wheels touch are ours: the way down gets flat there.

Tests: `test_city.py` (with `rides.mjs` for the browser's part), `test_busy.py` (with `busy.mjs`) and `test_flights.py`, which never asks the real service.

## Going inside
`tools/city/inside.py` opens a house or a mall. A line in `HOUSES`, or in `CITY` in `tools/city/malls.py`, is all that a new place needs; the rest follows from its outline on the map. Phoenix Marketcity is drawn by hand in `MALLS`. At the end the city itself walks to every spot, and a planter in the way is taken out. The run takes about a minute; with names of malls after the folder it makes only those, for a try.

**What is real.** The outline, the place in the city and the number of floors. **What is ours:** everything behind the walls. Nobody publishes a floor plan of these buildings with a free licence, so none was copied or traced. Phoenix Marketcity has its real outline and, as published, round halls with palms, daylight from above, moving stairs and stone floors; where its corridors and shops lie is our design, and all names of shops are invented.

**Homes.** Six to begin with, each another kind of home of this city, and each one with somebody who has lived there from the first day, so that there is life in it: a fisherman's house, a painter's cottage, a flat with one bedroom, an old family flat, a mechanic's house and a house of one room. The door moves along its wall to where a room fits behind it. Whoever lives there sleeps in the bed, makes tea in the morning and rests on the sofa.

**Hospitals and offices.** A house with the board of a hospital with beds (`beds` in `scene/tall.ts`; doctors with one room, dentists, eye doctors and vets are behind the fronts of the shops) and every office house of the map that is no hotel, mall or hall. `inside/care.ts` and `inside/firm.ts` say which rooms a floor has. An office is called what the board high on its wall says, else "Office building".

**Hotels.** A house of at least 80 m² with a board whose letter is z (`tradedata.ts`), unless the name is that of an eating house, a class, an office or a street (`scene/inns.ts`). In towers with homes, and where many other shops have their boards, a hotel keeps its one room behind the front. `inside/inn.ts` makes the floors: a lodge, a usual or a large hotel, by the name and the size of the house.

**Police, courts, post, fire brigade, ward offices, libraries.** `scene/civics.ts` goes by the name on the board, with a list of names that only sound like it (quarters, colonies, roads, bus stops, flats called "... Court"). A house of more than 21 m with homes keeps them; only its first two floors are used.

**Cinemas, theatres, halls, museums, markets.** `scene/venues.ts` goes by the name on the board in the same way; shops, classes, offices, roads and bus stops with such a word are left out, and so are shops whose name ends in "bazaar" or "super market", which are shops (Level 37). A house needs 70 to 170 m2 for it. In an office building with many tenants the others keep their floors.

The ones that people of the city use are in `server/unscriptia/world/doors.json` with the letters H and O (`tools/city/rooms.mjs`, then `tools/city/eating.py`). After a new build of the city run both, then `node server/tests/care.mjs doors`: it names a hospital that has no bed on its ground floor, and that name goes into `BARE` in `eating.py`.

**The malls.** They are open from eleven to ten: people buy, eat, sit and work there. The ways inside are lanes of the walking graph, so everybody finds the way as in the street; `test_inside.py` walks to every bed, chair and shelf and lets nobody through a wall or a table. The server knows all of Phoenix, and of each other mall that a lane reaches the ground floor with about ten shops (`slim()`). What only viewers see stands in `rooms.json` beside the plans: the upper floors, and the malls that no lane reaches.

**In the browser** nothing of it is loaded until somebody looks in: then the code (20 kB) and the plan (under 1 kB for a home, 10 to 35 kB for the floor of a mall). While a room is open, the city outside is neither drawn nor moved, so a room is lighter than a street. From above the walls are cut like those of a doll's house; standing inside, one looks around by dragging and walks through doors, not walls. The shoppers of the mall are scenery like the crowd in the street, as many as fit the hour (`scene/real/busy.ts`).

## Riding along
Whoever watches can get into a vehicle and ride in it: `scene/aboard.ts` says what every vehicle must tell (where it is at a second of the city's clock, what is in the way inside, where one can sit or stand, what comes next), `scene/RideView.tsx` loads its inside when somebody gets in, and the camera goes with it. So far there are the local train, the city bus, the rickshaw, the taxi and the scooter.

**The local train.** Every train of the timetable can be entered while it stands at a platform, from the list "Places you can step into", or together with an agent who rides in it. There are places at both doors, at a window, in the passage and in first class; one can also walk about.

**What is real.** The tracks, stations and times are those of the map and the timetable, and trains run at real speed. The order of the coaches is that of the Western line (C B A, C B A, C B A, A B C; [irfca.org](https://irfca.org/faq/faq-mu.html)): B carries the motors, half of A is first class, C has the cab. **What is ours:** the look of the inside, after the coaches that run in Mumbai: benches, racks, handles, fans, lamp boards, notices. No photo or drawing was copied, and the shops in the advertisements do not exist. The coach is 3.2 m wide instead of 3.7, so that it fits our platforms: two sit beside each other instead of three. Ladies' compartments, those for the disabled and the luggage section are not marked yet.

**The crowd.** `ride.ts` has about 130 places in a coach, taken in the order in which people take them: windows, benches, doors, straps, wherever there is room. How many are taken follows the line, the way and the hour (`busy.ts`). When the train stops, some walk out to the side of the platform and others come in; most stay. Everybody who looks sees the same people. A weak machine draws fewer.

**The bus.** Every bus that drives near the viewer can be entered: beside one that stands or crawls, or from the list. It is the same bus that everybody sees in the street (`real/moving.ts`), with the number, the way and the stops of the timetable; it brakes for others, waits at red lights and stands at its stops, and on board it moves first in each frame, so that nothing shakes. There are places at the door, at a window, in front beside the driver and at the back. 41 seats, two doors on the left; how full it is follows the hour (`road.ts`, a guess and no count). Two buses of the same number look alike.

**People of the city take the bus** when they count their money: a way of a kilometre or more, with 40 to 2,500 rupees in the pocket, from five in the morning to eleven at night; it costs 10 rupees, the BEST fare up to five kilometres. With more they hire a rickshaw. They walk to the nearest real bus stop with the road on its left (`halts.json`, made by `tools/city/halts.py` from the routes), the bus comes along the road and stops there, and they get off at the stop nearest to where they go. It uses only roads at least 3.7 m wide and prefers those over 5 m (`streets.py`). Where no stop is near, nobody takes a bus. It shows the number of a route that uses that road, if there is one.

**Rickshaw, taxi and scooter.** The list has the nearest of each; beside a rickshaw or taxi that stands there is a button. It is the vehicle that everybody sees in the street, and it goes where it was going anyway: one hires no destination. While somebody rides it is steered like a real one: the front wheels follow a point of the lane a few metres ahead, round the corner too, no tighter than such a vehicle can turn. The meter runs at the Mumbai fares since 1 September 2026: rickshaw ₹27 for the first 1.5 km, then ₹18.22 a kilometre; taxi ₹33, then ₹21.90 ([Business Today](https://www.businesstoday.in)). Nobody pays them: for a visitor the rupees on the meter are only for show. On a scooter one sits behind the rider or in front. **People of the city** ride too: in a rickshaw or taxi when 300 rupees are left after it, on the back seat of a scooter for 15 when they have less than 1,500 and the way is 420 to 1,000 m. Whoever follows one can ride along beside him. The look of the insides is ours.

**Nothing stands in the way.** What stands at the kerb (parked motorbikes, cars and rickshaws, stalls, benches, animals) keeps out of the strips on which buses drive and of the way of everybody who rides (`real/lanes.ts`), off the low end of ramps, off roads that reach in from the next tile of the map, and 8 m from corners. In streets that the map leaves very narrow, trees and lamps move back to the wall.

**In the browser** the inside is 5 or 6 kB, loaded when somebody gets in. The city goes by at 17 m/s and is built as it comes. Nothing of it asks the server.

## Look at it
`node server/tests/panels.mjs http://localhost:8000/ <picture folder> [file with the admin key]` walks through the page on a computer and two phones.
