# The real map

Andheri to Virar, East and West, 14 stations, from OpenStreetMap and Microsoft's open building footprints. Both are under the ODbL, so the page shows "© OpenStreetMap contributors".

```
 tools/city/fetch.py  ->  .cache/osm/raw/<region>     raw map, not in git
 tools/city/build.py  ->  web/public/city/<version>/  500 m tiles, loaded by the browser around the viewer
                      ->  server/.../suburbs.json     stations, footpaths, homes, places: what people need to live there
```
The server never sends 3D. The browser builds every house from its outline.

## Rules that keep saved worlds alive
- The zero point in `tools/city/regions.py` never changes. -x is north, +z is west, in metres.
- New stations go to the END of `STATIONS`. Homes and building plots are numbered in that order.
- Running `build.py` again on other map data can move places. Test it on a copy of the world first.

## Add the next part of Mumbai
1. `tools/city/regions.py`: add a region that touches the ones there, and its stations at the end of `STATIONS`.
2. `tools/city/people.py`: names for the two food stalls of each new station (`EAT`).
3. `server/unscriptia/world/railway.py`: the running times between the new stations.
4. `server/unscriptia/world/characters.py`: one resident for each new station, at the end of `SUBURBANITES`. A saved world gets them at the next start.
5. Fetch, build, test:
```
python tools/city/fetch.py
python tools/city/build.py
python -m pytest server/tests
```
The two tools need `numpy` and `shapely` in a Python environment of their own (here `.cache/geo`). The server does not need them. A build takes about a minute. Footprints (`.csv.gz` from Microsoft's Global ML Building Footprints) go into `.cache/ms`; without them, places that OpenStreetMap has not drawn stay empty.

**The gap.** The older hand-made part (Colaba to National Park) stands south of the real map, and the land between Bandra and Andheri is not built. A train jumps over that gap (`GAP` in `railway.py`). When the real map reaches further south, move the edge of the gap; when it closes, `SKIP` goes away.

## What is real and what is estimated
| | |
|---|---|
| Streets, railway, platforms, footbridges, water, parks, names | from the map |
| Outlines of buildings | from the map, small ones often from satellite footprints |
| Heights | from the map where given, otherwise estimated from size and use |
| Colours, windows, shop fronts | our own drawing |
| Ticket windows, police posts, name boards, benches | ours, at every station |
| Timetable | modelled on real running times and stops, not a copy of the official one |
| Thin map data | Naigaon and Vasai: fewer houses and crossings than in reality |

## Look at it
`node server/tests/panels.mjs http://localhost:8000/ <picture folder> [file with the admin key]` walks through the page on a computer and two phones.
