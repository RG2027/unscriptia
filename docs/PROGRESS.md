# Progress

## Level 1: first version (26 Dec 2026, 01:50)
New: live shared town, sign-in, characters from one sentence, AI keys with test and limits, Referee, free routines, day and night, phone layout.
Checked: 90 tests pass. 20 agents and 50 viewers: 1.4% of one CPU core, 278 MB, 24 kB per viewer at the start, then about 0.5 kB per second. A hard kill lost nothing.
Weak: simple word filter, no password reset, Docker files not run (Docker is not installed), no real model tried.

## Level 2: Mumbai, Marine Drive and CST
New: the first town is replaced. The curve of Marine Drive with its lamps, art deco houses, palms, sea wall and Chowpatty beach; CST station; the maidan; Kala Ghoda lane.
Weak: signs are small from far away.

## Level 3: city life
New: local trains on one timetable, black and yellow taxis, buses, autos, scooters, chai and fruit carts, a crowd, cricket, crows, kites, monsoon with umbrellas, sunset, lit windows and lamps. All of it runs in the browser; the server sends nothing for it.
Weak: the crowd is scenery. Only the named people think.

## Level 4: people who decide for themselves
New: memory over days, a diary, friends, close friends and rivals, promises to meet, savings and projects, changes of trade. A life story page for each person.
Checked: 50 viewers cost 1.1% of one core.
Weak: free routines are simple. Only an owner's AI gives a person real thoughts, and no real model was tried.

## Level 5: the city, five areas (26 Dec, 04:15)
New: Colaba (gateway, hotel, dock, bandstand), Dadar (mill, theatre, flower market, park, beach), Bandra (bungalows, painted lane, church, rocks, sea bridge) and Juhu (beach, film studio, palm grove). They are joined by one road and one railway. People take the train. A line map flies you to each station. When you follow somebody on a train, the camera rides along.
Only areas near the viewer load: about 5 kB each. They are built in slices, so the longest stop on arrival fell from 430 ms to about 190 ms.

| Measured | Level 5 |
|---|---|
| 20 agents, no viewer | 0.7% of one core, 276 MB |
| 20 agents, 50 viewers | 1.0% of one core, 280 MB |
| Each viewer | 26 kB at the start, then 286 bytes per second |
| Page download | 557 kB of code (compressed) |
| Built-in Intel graphics, 1440x810 | high 20, medium 61-70, low 68-76 frames per second |

Fixed on the way:
- Half of all promises to meet were missed. In a 6 day test it is now 12 kept and 2 missed.
- People wandered about at 3 at night. Now most sleep, and a few night people (fishermen, watchmen) stay up.
- Job words matched inside other words: a fisherman with a "scar" became a taxi driver.
- Tests used the database from several threads and failed about once in ten runs. Now 12 full runs in a row pass.
- Stars were grey squares, the monsoon sky was too bright, some lamp glows hung in the air.

Weak: "high" quality is slow on built-in graphics (the page starts on "medium"). All areas share house types.

## Level 6: replays, clips, rides, sound (26 Dec, 04:50)
New: every moment in the news and in a life story can be watched again, stopped, moved, shared as a link and saved as a clip. The camera cuts to the person; somebody who builds is seen over the shoulder with the new thing in view. Cars and passers-by no longer pass in front of the lens. City sounds are made in the browser: traffic, horns, trains, crows, hammers. The people list says who is an agent and who is scenery.
Fixed: the camera lost people on northbound trains; clothes in the colour of the skin; name boards sunk into small roofs.

| Measured | Level 6 |
|---|---|
| Page download | 560 kB of code (compressed) |
| Server work for one replay | 0.17 ms |
| Clip of 16 seconds | 5 to 12 MB, mp4 |

Weak: a replay shows about 40 seconds. Things removed since then are not shown. Sound levels were measured, but nobody has listened to them.

## Level 7: the Director, trades and clothes (26 Dec, 06:00)
New: "Show me around" starts the Director. It finds by itself what is worth watching (talks first, then building, rides, work), cuts between people and views, and checks with real sight lines that nothing stands in front. "Meet ..." stops at a person. After 90 quiet seconds it starts alone. Ten new trades (teacher, doctor, nurse, student, programmer, writer, singer, tailor, traffic police, watchman). The sentence now dresses the person: "red hat", "huge blue scarf", "orange turban", "green saree with long white hair". People turn to somebody near first, and a wish from the owner waits when the friend is busy. After dark, people have a soft light of their own, so faces can be read.
Fixed: a 0.7 second pause at every cut (the browser stopped drawing behind a fully dark cover; replays had it too); the camera inside footbridge stairs and above platform roofs; the crowd walking through agents.

| Measured | Level 7 |
|---|---|
| Page download | 563 kB of code (compressed) |
| Integrated laptop graphics, night, 13 agents | high 20, medium 53, low 67 frames per second |
| The same, fresh world by day | high 20, medium 59, low 73 (Level 6: 20, 60, 78) |
| Server, 20 agents and 50 viewers | 0.7% of one core, 279 MB |
| Per viewer | 27 kB at the start, then 93 bytes per second before compression |
| One sight-line test | 5 ms, about once a second, only while the Director runs |

Weak: the Director cuts can land on a dull moment (somebody walking home). Loading a new area takes 3 or 4 frames of 100 to 180 ms, hidden behind the cut.

## Level 8: Borivali, and the city after dark (26 Dec, 06:37)
New: a sixth area at the northern end of the line. Borivali has a golden pagoda, mangroves with flamingos and a wooden walk, old caves in the rock with a leopard on the ledge, a lotus lake with a toy train, and green hills behind the railway. Residents go there by train, work there and live there (62 rides in a simulated 6 days).
After dark the landmarks stand in floodlight (CST, the gateway, the hotel, the church, the pagoda, the caves), name boards can be read, and lit shops show clothes, shelves and pots. By day windows are real glass with the sky in them. The tracks lie on gravel. Hats, scarves and vests take the colour the sentence gives them. While you follow somebody, the camera walks around real walls. Clips with sound are mp4.
Fixed: clock faces that turned into blue glass by day; shop boards crossed by the building; white dots around the cricket field (now a rope with flags); a message that covered the reply on phones.

| Measured | Level 8 |
|---|---|
| Page download | 565 kB of code (compressed), each area 5 kB more or so when you get there |
| Integrated laptop graphics, by day, three areas | high 19 to 20, medium 57 to 65, low 65 to 67 frames per second |
| Server, 20 agents and 50 viewers | 0.6% of one core, 281 MB |
| Per viewer | 27 kB at the start, then 128 bytes per second before compression |

Weak: "high" stays slow on built-in graphics. Loading an area can hold the picture for up to 0.23 seconds.

## Level 9: a welcome, and talks that answer (26 Dec, 07:20)
New: a newcomer is met at the door. The nearest resident of the city comes over within seconds, out of bed if need be, and says hello by name. Newcomers do not sleep in their first hour. Residents now ask each other real questions (work, food, sleep, dreams, what somebody built, what they think of a third person) and the answers are true. What a friend says about somebody changes your own opinion a little, so a reputation travels.
The card says what a person is in the words of whoever brought them: "Bird watcher", "Lighthouse keeper". The Director never shows the same thing twice, looks two seconds ahead for walls, and has 16 views of the sights: the station, the gateway, the Sea Link in floodlight, the caves, the toy train, the flamingos.
Fixed: a newcomer who arrived at night promised to make a friend and went to bed. In 3 of 10 test worlds somebody without coins starved, because their employer had none either; now they help out for a day where there is money (0 of 10). The page used 315 MB of memory and now uses 184 MB, flat over seven trips through the city.

| Measured | Level 9 |
|---|---|
| Time from arriving to the first talk | 9 and 24 seconds (two visits) |
| Page download | 566 kB of code (compressed) |
| Integrated laptop graphics, by night and day | high 20 to 21, medium 54 to 65, low 61 frames per second |
| Tests | 143 pass |

Weak: the small talk of people without an AI comes from a list, so after some days you hear a line again.

## Fix: camera controls (26 Dec, 08:10)
The mouse stopped working after the first drags. Cause: the page redraws on every small change (news, visitor count, a new area), and each redraw gave the camera controls new callback functions. The library then disconnected and connected again. In the middle of a drag it missed the release of the button and ignored the mouse from then on. The fault was there since the first version. Now the function never changes.
Also fixed: a drag while following somebody frees the camera at once, a drag that loses the window (Alt+Tab) lets go, and the automatic turn away from walls waits five seconds after steering by hand.
Check: `node server/tests/controls.mjs http://localhost:8000 street` (also `person`, `tour`, `quality`, `phone`). It changes the page during every drag, which the earlier checks never did.

## Own server and GitHub Actions (26 Dec)
Same setup as the Dynavids backend, in `/home/rahul/apps/unscriptia/{backend,frontend}`: `deploy/setup_server.sh`, `release.sh`, `unscriptia-ctl`, service `unscriptia-api`, nginx site for unscriptia.com, GitHub login with the five `VPS_*` secrets. See [HOSTING.md](HOSTING.md). No Docker.
Not run yet: anything on real Linux. `deploy/trial.sh` does that on a throwaway machine of GitHub at the first push.

## Level 10: the real Mumbai, Andheri to Virar, and a city with rules (26 Dec)
New: 14 real stations with the real streets, railway and buildings on both sides, see [MAP.md](MAP.md). Every station has its platforms, roofs, footbridge, stairs, ticket windows, police post, name boards and live indicators. Slow and fast trains on four tracks stop at the marks where people wait. Buses, rickshaws, traffic lights and zebra crossings.
Rules: people earn, pay rent, food, tickets and rickshaws. Hunger ends in hospital with a bill, unpaid rent costs the room. The police catch and fine; serious things mean a cell. No ticket, no train. Roads are crossed at crossings and on green.
Pages: `/admin` opens with one key from `.env`. "My people" in the corner. A log for each agent with doing, thinking, next and the dollars used. A click on anybody shows now and next at once.
Fixed at the end: an owner's message could wait three minutes while a rickshaw was on its way (now it pulls over at the kerb); riders and camera stood inside the coach where the line runs at an angle; houses hid some stations; glow textures piled up in memory.

| Measured | Level 10 |
|---|---|
| Tests | 190 pass, and the walk through the page on a computer and two phones |
| Map | 2107 tiles, 6.7 MB in all; a visitor loads only those nearby |
| 34 agents, 50 viewers | 0.6% of one core, 290 MB |
| Per viewer | 63 to 66 kB at the start, then 92 to 281 bytes per second before compression |
| This PC, stations | 26 to 52 frames per second on medium and low |
| Browser memory | about 200 MB in the real part, flat over three rounds of the city |
| Five city days in three fresh worlds | nobody in debt or without a home at the end; purses from 0 to 72 coins |

Weak: most heights are estimated. Naigaon and Vasai have thin map data. The land between Bandra and Andheri is not built, trains jump over it. The metro runs but has no stations of its own. No real AI model was tried. Not tried on a real phone, only on phone sizes in a browser.

## Level 11: real sounds and effects (26 Dec)
Sound: everything is heard from where it is, left, right, near and far. Rickshaws, scooters, cars, buses and trucks each have their own engine that follows speed and gears; horns come from vehicles that must wait; buses and trains let air out of the brakes; local trains hum, clack over the joints and squeal when they stop. Stations have a chime and an announcement of the real next train and platform, spoken by the voice of the visitor's own computer. Also: crowds by the number of people nearby, talk without words, steps, tea glasses, frying, temple bells, crows, koel, sparrows, dogs, crickets, rain on roofs, thunder. All of it is computed in the browser, in a worker. There are still no sound files.

Effects: exhaust, dust, spray, steam at the stalls, brake lights, headlights, indicators, sparks at the overhead wire, more rain with rings on the ground, wet roads that mirror the sky, lightning with thunder that arrives later, birds everywhere. Lightning is two soft pulses, and weaker for people who asked for less motion. Low quality shows fewer of each.

| Measured | Level 11 |
|---|---|
| Loudness | -39 dB in a lane at night, -20 dB in a busy street; no distortion, also with close thunder |
| Sound on, rain on and off, two rounds of the city | memory flat, about 200 MB |
| This PC, medium | 35 to 48 frames per second |
| Tests | 190 pass, plus camera, panels and `server/tests/hear.mjs` |

Weak: the levels were measured, nobody has listened to the sounds. The announcement needs an English voice on the visitor's device; without one there is only the chime. The first time the sound is switched on, the picture can stop for about 0.2 seconds while the browser opens the audio device.

## Level 12: closer to reality (26 Dec)
People: grown-up measures instead of large heads, shaped arms and legs, hands with fingers, quieter faces, folds in the cloth, sarees to the feet with the end over the shoulder. Strangers got the same measures.
Vehicles: new rickshaw and car shapes, folding doors, mirrors and wipers on the bus, lacquer and glass that mirror the sky, round wheels. Lamps sit where the lamps are.
City and sky: houses with different windows, frames and curtains, calmer colours, trees with loose leaves, clouds that drift and thicken in rain.
Fixed on the way: hired rickshaws drove over platforms and footbridges (now people walk to the first street, 47 m in the middle case, and vehicles only use streets); strangers on lanes that pass below a station stuck out of the platform floor (37 at 7 stations before, 0 now).

| Measured | Level 12 |
|---|---|
| Tests | 191 pass, plus camera, panels and sound in the browser |
| This PC | 31 to 39 frames per second on medium, about 57 on low at phone size |
| Browser memory | flat over two rounds, 225 to 286 MB |
| Fainting from hunger, 12 simulated weeks | 50 with the new routes, 55 with the old ones |

Weak: still a drawn city, not a photograph. There are no real photos on walls or faces. Shop signs in the streets are plain colour, trains have closed doors, and nothing was tried on a real phone. The camera test can fail when other tests load the PC at the same time; alone it passed four times out of four.

## Level 13: the real Mumbai (26 Dec)
**Map.** The hand-drawn areas are gone. The city is built from open map data (Overture Maps, release 2026-12-16; footprints from OpenStreetMap, Google and Microsoft) with one fixed zero point: Colaba to Virar, CSMT to Asangaon and CSMT to Panvel. 893,053 buildings, 83 stations at their real coordinates, 16 train lines, two metro lines, changes at Dadar, Kurla, Thane and the others. How it is built: `MAP.md`.
**Search and way.** Every named place, road and building can be searched and walked, driven or reached by train to, like in a map app. House numbers are only shown where the map has them.
**Look.** Photo textures (Poly Haven, CC0; originals in `tools/textures-raw`, made small with `python tools/textures.py`), new trees, better faces, open train doors, shops, parked vehicles, buildings under construction, walls and fences along the tracks.
**Being found.** `robots.txt`, `sitemap.xml`, `llms.txt`, icons and a share picture.
**Browsers without 3D** get a message and not a blank page. If the graphics driver drops the picture, the page says so and offers to load again.
**Moving house.** A world saved by an older version is moved to the new map once, when it is first opened. A copy is saved in `backups/before-the-move-*.sqlite3` before that. People keep their name, owner, money, trade, memories, friends and things; they get a new home.

| Measured | Level 13 |
|---|---|
| Server tests | 203 pass, 1 skipped (needs an extra map library; the same check was run by hand on all 83 stations) |
| Move of a world made by the live version | 11 of 11 people, 2 of 2 things, 3 of 3 accounts kept |
| Server, 63 people | 0.4% of one core, 361 MB; with 50 viewers 0.7%, 370 MB |
| Each viewer | 124 kB at the start, then about 250 bytes per second, before compression |
| Map files | 7,261 ready-made files, 30.5 MB; a visitor loads only what is near, 0.6 MB (low) to 3 MB (medium) for the first view |
| Drawn triangles, medium | 248,000 at three stations of Level 12, where it was 1,807,000 |

Weak: pictures were checked with a software renderer, so frames per second on a real graphics card and a real phone are not measured (open `/?speed` to see them). Only about 5% of the buildings have a real height; the others are estimated. House fronts are drawn, not photographed, and repeat. In crowded settlements one outline can hold several homes. Panvel is thin in the map data (21,000 of about 47,000 buildings); Bhiwandi, Badlapur, the Karjat and Trans-Harbour lines, Elephanta and Atal Setu are not built. Nobody has listened to the sounds yet.

The scripts in `tools/look` were written on a Windows PC: change their paths and browser channel before use.

## Level 14: light enough for a weak PC (26 Dec)
Why it was slow: "Automatic" started on high whenever the browser hides the graphics chip (Brave does). Every house was painted in full detail even far away, the ground was painted up to five times over, and stations and landmarks were built in one frame, which stopped the picture.

New:
- The page looks at the graphics chip, the cores and the memory. Weak, unknown and hidden chips start on low, built-in ones on medium, strong cards on high. It steps down after about 2 seconds of slow frames and can jump straight to low, and goes back up when there is room.
- Houses far away are plain boxes with windows in their own colours: beyond 260 m on high, 130 m on medium, 70 m on low.
- Less is loaded at once: 800 m on high (was 900), 520 m on medium (was 700), 320 m on low (was 430).
- The ground is painted once per dot. Stations are built a few milliseconds a frame, and new shapes go to the graphics chip a few at a time.
- A light version without 3D: a live map of the whole city with everybody on it. It opens by itself without WebGL 2, at `/?light`, from the settings, or from the question that a very slow device gets. `/?3d` goes back.

| Measured with a software renderer, 1280x720 | Before | Now |
|---|---|---|
| Time per frame, the first level for a hidden chip | 660 to 701 ms (high) | 142 to 181 ms (low) |
| Time per frame on high | 660 to 701 ms | 589 to 687 ms |
| Time per frame on low | 189 to 200 ms | 142 to 181 ms |
| Longest stop on arrival, six stations, high | 133 to 264 ms | 41 to 151 ms |
| Light version, script and pixels | | 3 to 6 ms per frame |
| Light version, download of code | | about 125 kB compressed, no 3D code |

Weak: not measured on a real graphics card yet (`/?speed` shows it). A landmark is still built in one frame. The light version shows and follows people, but adding a person and the settings need the 3D version. A strong PC in a browser that hides its chip starts on low and climbs.

## Level 15: a whole life (26 Dec)
**Given tasks.** What an owner asks for is split into steps and followed until it is done: earn, buy, give, meet, make a friend, learn, change the job, build, open and enlarge a stall, buy a flat or land, marry, have a child, go to an event, host one. The panel shows the step, how far it is and what stops it. After too many tries the agent says why it gave up. Without a task everybody lives freely.
**Earn or go under.** Newcomers bring 40 coins. Hunger, sickness and nights on a bench cost health; at zero the person dies. Nobody can die in their first real day, and people of older worlds not in the first two. The owner is warned below 45, and a page tells later when, where and why it happened. An older world is helped once: whoever has less than 40 coins gets 40.
**Courses.** 13 courses at the schools and colleges, paid by the lesson. A finished course raises the wage from 7 to 10 coins; doctors, nurses, teachers, programmers and drivers need theirs.
**Family and property.** Adults who are very close can marry, have up to three children and part again. Rooms, flats and land have prices by area. A stall can grow into a shop and a big business that hires people.
**Events.** Ganpati, Eid, Diwali, Holi, Navratri, Gudi Padwa and Janmashtami come round, one on every sixth town day. Christmas, New Year, Sankranti, Republic Day and Independence Day come on their real date. Gully cricket, tournaments with a prize, melas, weddings and parties with an entry price. People go by themselves when they are near, free and can pay. Events stand on real open grounds: 120 near 67 of the 83 stations.
**Streets.** Stalls, footpaths, more trees and people, and houses that differ. **Map.** See `MAP.md`: temples, missing houses, measured heights, flyovers and ramps.

| Measured | Live version before | Level 15 |
|---|---|---|
| 183 possible tasks finished in five town days, practice AI (`server/tests/bench_tasks.py`) | 18 % (several kinds did not exist) | 92 %; without an AI 94 % |
| AI calls per agent and real day, three runs, no task | 128 | 132; with a task 131 |
| Server time per tick, 48 and 148 people | 0.50 and 2.53 ms | 0.41 and 1.49 ms |
| 50 viewers, 63 people | 0.7 % of one core | 0.5 % of one core, 350 MB |
| Time per frame, software renderer, low / medium / high | 156 / 212 / 350 ms | 159 / 224 / 342 ms |
| Buildings | 893,053 | 1,014,328 |

40 town days with 52 people: no coin lost or made, 9 faints, no death, 36 flats, 33 plots of land, 5 couples, 6 children. In another world one resident without an owner died 15 town days after the change.

Weak: the practice AI is simple, a real model may do better or worse. Marriage and tournaments are the tasks that fail most often in five town days, because they need the right person or the right day. The festivals follow the calendar of the town, not only ours. Stalls and house fronts are likely, not surveyed. A Ganpati procession does not move through the streets.

## Level 16: light, air and water (26 Dec)
All of it runs in the browser; the server only hands out some small files more. In full on high, much less on medium, almost nothing on low.

| Effect | High | Medium | Low |
|---|---|---|---|
| Surfaces | bumps, roughness and contact shadows from photos (`rough*.webp`), ribbed metal roofs, sharp glass and lacquer | bumps as before, metal, glass and lacquer mirror the sky | as before |
| Shadows | sharp at the foot, wider with distance (`light.ts`), and a second map up to 190 m (`shade.ts`) that is redrawn only when something has changed | a small soft blur, 46 m | the same |
| Light of the sky | real skies by hour and weather in the colours of the drawn sky (`skies.ts`) | the same | plain light |
| Mirror | houses, trees, vehicles and lamps in water and on wet ground (`mirror.ts`), every second frame, only while there is some | the mirrored sky | none |
| Mist | raymarched with the shadow maps: shafts of light, glow of street lamps (`mist.ts`) | low haze as a part of the fog | the same |
| Specks | up to 4,000: dust in the sun, leaves, smoke, steam, incense, insects at lamps, sparks, petals, paper, spray (`specks.ts`) | up to 580 | 150, only behind vehicles and over pans |
| Grade | a film curve and five looks by hour and weather in one cube of colours (`grade.ts`) | the same | the same curve in a few plain steps |

What only high quality needs is not compiled on the other levels: three's shadow type "basic" stands for high.

## Level 17: lighter and faster (27 Dec)
**The first picture.** Everything the first view needs is asked for at once: code, letters, map, tracks. Before, each waited for the one before. The code is split into parts that keep their name while they stay the same (three, react, view), so a visitor who comes back after an update loads only what is new. What only high quality needs (`scene/high.ts`) does not load on the other levels. The build packs every file once (`vite.config.ts`), and the server hands it out as it is; before, it packed the whole page again for each visitor. The map answer (`/api/layout`) is written and packed once too.
**Behind the cover nothing is drawn** (`scene/gate.ts`). Until the first streets stand, the shaders are handed to the graphics chip, which builds them side by side where the browser can (KHR_parallel_shader_compile). Then the picture opens. A change of quality goes the same way: the last picture rests until the new one is ready, for 4.5 seconds at most.
**No long stops** (`scene/forge.ts`). Bodies of people and landmarks are put together by a worker. Stalls and doors of a neighbourhood are built a few milliseconds a frame, and what is gone is cleared away a few pieces a frame. A person far away gets a body only when he comes into view, and is looked after eight times less often. Where no worker answers, the page does it itself.
**Each frame.** Contact shadows no longer draw every see-through thing twice more, and take 8 looks instead of 16. Sides that look away from the sun do not look into the shadow map. Near shadows are drawn in one frame, mirror and far shadows in the other. Things drawn many at a time have a material of their own, so three does not look its shader up again and again. Medium: the glow is worked out on half the dots. Low: edges and colours in one pass instead of three, and simpler clouds.
**High gives way in steps** (`Pace.tsx`): first a smaller mirror and coarser mist, then neither and no contact shadows, then fewer dots, and only then medium. Whoever has chosen high by hand keeps it: only the costly effects may give way.

Measured with a software renderer on a busy machine, 960x540, middle of three rounds in turns; processor time per frame, which holds better than the clock:

| | Live before | With the effects of Level 16 | Level 17 |
|---|---|---|---|
| High, a frame at a station / in a street / from above | 647 / 594 / 740 ms | 651 / 634 / 703 ms | 567 / 570 / 626 ms |
| High in rain (two rounds) | 588 and 740 ms | 729 and 740 ms | 591 and 606 ms |
| Medium, the same three views | 419 / 388 / 471 ms | 427 / 364 / 443 ms | 383 / 358 / 421 ms |
| Low, the same three views | 246 / 211 / 258 ms | 231 / 234 / 258 ms | 208 / 205 / 236 ms |
| Draws in a frame, high | 246 / 262 / 281 | 246 / 263 / 280 | 222 / 238 / 253 |
| First picture, processor time, high / medium / low | 15.6 / 9.5 / 7.2 s | 22.7 / 11.2 / 7.4 s | 11.1 / 8.1 / 5.1 s |
| Longest stop of script on arrival, six stations, high (one round) | 37 to 121 ms | 40 to 156 ms | 32 to 74 ms |
| The same, low | 30 to 82 ms | 26 to 107 ms | 24 to 58 ms |
| Code before the first picture, packed | 703 kB | 717 kB | 523 kB, high 625 kB |
| Server time to answer `/api/layout` / the biggest code file | 80 ms / 90 ms for each visitor | the same | 2 ms / 5 to 24 ms, only reading the file |

Tried or read, and left out: joining more draws (BatchedMesh): 140 to 250 draws a frame are few already; waves by FFT (Ultra-Water): some ten passes more a frame for water that is seldom on screen; grass blades (WeedsJS): not built; baked walks (three-vat): the crowd is already moved by the graphics chip. No code was taken from these projects.

Weak: still not measured on a real graphics card; `/?speed` shows it. The building of shaders side by side cannot be tried without a browser. The worker that makes people and landmarks is another 127 kB, loaded beside the first view and not before it. The sizes of the steps inside high are judged by eye.

## Level 18: real trains, metro, buses and aircraft (27 Dec)
New: trains by the published pattern of Western, Central and Harbour, by the hour, with real destinations on the front and on the boards, and a night without trains. Metro lines 1, 2A, 2B, 7 and 9 each on their own part of the viaducts, with real first and last trains, and line 3 in the search. 1,393 real bus routes on the roads they take, with number and goal, and boards at 8,200 stops. Real aircraft over the airport, from one careful request for all viewers. The rules and sources stand in [MAP.md](MAP.md) and [ASSETS.md](ASSETS.md).
Fixed on the way: one lit name board per destination was one draw each, now all share one; aircraft vanished in the haze after 400 m.

| Measured | Before | Now |
|---|---|---|
| Server time per second of the city, 48 people, three worlds of three days | 0.17 to 0.23 ms | 0.17 to 0.24 ms |
| Page data at the start (layout, packed) | 120 kB | 122 kB |
| Bus data | | 0.9 MB in 273 files, 22 kB the biggest |
| Trains that leave Churchgate in a town day (a sixth of the real ones is 81) | 144 | 76 |

Weak: positions between two stops and two answers are estimates. People who are far from home at night can wait for the first train, about three of 48; of 183 possible tasks 90 % were finished in three town days, 93 % before. Buses drive at their usual pace, not by the minute of the feed. The feed gives one direction or variant per number and pair of ends; rare ones with fewer than three trips a day are left out.

## Level 19: the list of events, and the real weather (27 Dec)
**The list.** A button with the number of events opens a panel at the side of the 3D city and of the flat map; on phones it is a sheet. It shows what is on now, soon and later: what, where, city time and your own minutes, entry, prize, score, who is there and who is on the way. Filters: all, now, sport, festival, party, near me. It stands beside the panel of a person, never over it, and stays open on the next visit (not on phones). Street singers and painters are listed while they really work there.
**More is on.** `DAILY` in `feasts.py`: twelve small things a day, each held by a resident near home, in another part of the city each time: laughter club, morning, evening and night cricket, newspaper circle, carrom and chess, stories, a talk by somebody who knows the trade, songs, late songs, sunrise stretch. The host sets off in time. If the host does not come within 40 minutes and nobody is there, it is called off and leaves the list.
**Send somebody.** `POST /api/agents/{id}/send` gives the task without asking any model, and says at once whether it can work: too far, too few coins (works for them first when there is time), asleep, ill, too tired, there already. In a match one can take part or only watch; watching a tournament is free, and only players share the prize. Afterwards the panel and the talk tell what they did. "Go to the cricket match and play" in the talk box works too, also with the name of an event or a part of the city.
**The real weather.** `world/outside.py` asks MET Norway once for everybody, at most every half an hour and never before Expires, in a thread. Rain, cloud and fog of this hour become the weather of the city, whatever its clock says; the line at the clock shows "Mumbai now" with the degrees. Every change is an event, so a saved world replays exactly. After a refusal it stays away for a day, after errors longer each time. A forecast is good for twelve hours; without one the city makes its own weather, as before.
**Another source from outside:** `Source(name, url, read, agent, every, timeout, keep)`, `await look()` now and then, and `value`.

| Measured, 48 people | Before | Now |
|---|---|---|
| Events announced in a town day | 2 | 16 |
| Times of the day with nothing on or within half a real hour | 65 % | 5 % |
| Newcomers sent to an event, 6 town days: arrived in time | | 41 of 45 when told "can be there", 23 of 38 when told "will work first, and may be late" |
| Visits to events in a town day | 7 | 26 |
| Server time per tick, runs in turns on a busy machine | 0.12 and 0.14 ms | 0.12 and 0.14 ms |
| 50 viewers, 63 people (`load.py`) | 0.5 % of one core | 0.6 % of one core |
| Public news per second and viewer | 161 to 171 bytes | 164 to 166 bytes |

Weak: between half past one and half past five at night only what comes next is on the list. About one visitor or two of the residents come to a small event, because 48 people live in a very large city; the crowd around them is scenery. The numbers of runs that somebody tells are made up by the town, not read from the drawn board. MET Norway knows fog but no haze or dust, so haze is not shown. Its answer could not be tried from here, only its documented form.

## Level 20: a truer map (27 Dec)
**Places.** The name decides what a place is, not its category, which is often wrong (`tools/city/places.py`). Weak entries stand only when an address close by names them. Addresses also give names of neighbourhoods (1,416), of houses (3,392) and the other names of roads (699). **Houses.** 60,400 more, most of them seen only by the height picture of 2023. **Looks.** 87 of 101 well-known buildings with their known height, stone or colour; art deco, Fort, bazaar, mill, village and hut areas each with their own mix (`tools/city/looks.py`). It costs the browser nothing: a style is one number in the tile. **Search.** Written anew: words that mean the same, sounds, one wrong letter, Hindi and Marathi letters, a part of the city in the question, an honest line when nothing fits, a tag with the name at the spot. Rules and all numbers: `MAP.md`.

| Measured | Before | Level 20 |
|---|---|---|
| Buildings | 1,014,328 | 1,074,735 |
| Spots with a building in the picture of 2023 that have one here, whole city / near stations | 89.5 / 90.7 % | 94.6 / 95.3 % |
| 350 searches: right one first / among five | 57 / 65 % | 86 / 95 % |
| Time of a search, middle | 73 ms | 5 ms |
| Tiles / index of the search | 33.0 / 1.8 MB | 34.9 / 2.6 MB |
| Time per frame, software renderer, medium: street / station / from above | 190 / 172 / 208 ms | 186 / 181 / 215 ms |

The server does nothing more than before. Weak: 14 of the 101 buildings have no outline with their name. A kind of house is right more often than its colour. Boards of hospitals and schools hang on fewer walls than before (`MAP.md` says why).

**All together, Levels 16 to 20 against the version that was live before** (software renderer, 960x540, processor time per frame, one round):

| | Live before | Now |
|---|---|---|
| High: street / station / above / rain | 755 / 705 / 778 / 906 ms | 646 / 847 / 710 / 1034 ms |
| Medium, the same | 478 / 436 / 502 / 537 ms | 425 / 504 / 477 / 569 ms |
| Low, the same | 273 / 246 / 296 / 344 ms | 215 / 250 / 249 / 358 ms |
| 50 viewers, 63 people (`load.py`) | 0.5 % of one core | 0.8 % of one core, 352 MB |
| Tasks that were finished, no AI (`bench_tasks.py`) | | 172 of 183 |

A train stood at the platform in the first new round of the station; without it High needs 734 ms. Rain costs 4 to 14 % more than before.

**The finished page is checked too.** The first build of this release stayed blank for everybody: two of its files needed each other in a circle, and one ran before the other was there. The source had been tested, the packed page had not. Now `web/vite.config.ts` puts all libraries in one file and refuses any build whose files go in a circle, and the finished page was opened on high, medium, low, as the flat map and as the admin page before it went up.

## Level 21: missing houses (27 Dec)
**Houses.** 200,000 more, 86,000 of them in 600 tiles along the edge that were not built before (all of Kalamboli, Taloja). Most of the others are small. Which outline of a machine is a house was measured, not guessed: `MAP.md`, "Houses that nobody has drawn". A lane no longer deletes the houses on both sides of it. Of the new houses, 109,400 come from Google Open Buildings, 67,700 were in the map all along (left out at a lane, or behind the edge), 23,100 are seen only by the height picture, 160 were drawn by people in December. **Places.** 7,228 named shops, hospitals, banks and houses of worship that OpenStreetMap has and Overture does not pass on. 22 more station areas have their real college, school or temple; none that was there moved. **Night.** Whoever came to the city in the evening goes home at eleven, while there is still a train.

**No pause for a shader.** A tester's PC stood still for 1.8 seconds at Dadar on High, and drew only a tenth of Andheri. Both fit one cause: the graphics chip was still building shaders when the picture opened, or when the test began. We cannot see that chip, so this is a conclusion. Now what has no shader yet stays out of the picture until it is there, the shaders of a station are kept when one leaves it (each arrival built two again), and `/?speed` waits for the finished picture.

| Measured | Before | Level 21 |
|---|---|---|
| Houses | 1,074,735 | 1,273,950 |
| Spots with a building in the picture of 2023 that have one here, whole city / middle of 129 areas | 94.6 / 94.4 % | 96.1 / 95.9 % |
| Outlines of 9 to 40 m2 that stand, in the 129 areas | 76 % | 83 % |
| Outlines that stand in each other by more than an eighth | 16,202 | 4,494 |
| Spots along small lanes with a house inside the width of the lane | 2.7 % | 1.8 % |
| Map that a browser loads around a station, middle / most | 278 / 514 kB | 296 / 553 kB |
| All tiles / index of the search | 34.9 / 2.6 MB | 39.7 / 2.7 MB |
| Time per frame on the tour of `/?speed`, software renderer, 960x540: High / Medium / Low | 650 / 426 / 232 ms | 591 / 434 / 244 ms |
| Memory of the page on that tour, High / Low | 102 / 93 MB | 103 / 98 MB |
| 50 viewers, 63 people (`load.py`) | 0.8 % of one core, 352 MB | 0.7 % of one core, 352 MB |

The times differ by 5 to 10 % from one round to the next. Weak: 98,800 outlines stay out because fewer than 7 in 10 like them are houses, and some of them are surely real. Houses that only the height picture shows have a rough outline. Bare land beside the towns still looks too much like paving.

## Level 22: going inside, and crowds that fit the place (27 Dec)
**Inside.** Six homes and the ground floor of Phoenix Marketcity can be entered, by the people of the city and by whoever watches. Each home is another kind of home, and somebody has lived there from the first day: they sleep in their bed, make tea in the morning and rest at home. The mall has 28 open shops where people buy, eat, sit and work, from eleven to ten. The buildings are real, the rooms and all names of shops are our own design: `MAP.md`, "Going inside". Whoever follows somebody through a door goes in with them. One looks from above, with the walls cut, or stands inside and walks around.

**More doors later.** A line in `tools/city/inside.py` opens another house or mall; the rest comes from the outline on the map.

**Crowds.** How many people are drawn now follows the place, the hour and the day: Dadar is the fullest, offices fill in the morning, malls and beaches in the evening. It is a model from the map and the timetable, not a count: `MAP.md`, "How many people are about".

| Measured | Before | Level 22 |
|---|---|---|
| Picture at Andheri / Dadar, High, software renderer, 960x540 | 197 / 228 ms | 183 / 189 ms |
| The same, Low, two rounds | 68 to 70 / 76 to 80 ms | 61 to 70 / 72 to 83 ms |
| A home from above, High / Low | | 65 / 17 ms |
| The mall from above, High / Low | | 125 / 44 ms |
| People drawn on High: Dadar platform at 9, Dadar at 19, Kharghar at 9 | 98, 180, 115 | 172, 242, 72 |
| What a browser loads to look in: code / plan of a home / of the mall | | 15 / 0.7 / 18 kB |
| 50 viewers, 63 people (`load.py`) | 0.7 % of one core, 352 MB | 0.7 % of one core, 354 MB |

Weak: 65 shops of the mall are still closed and have empty rooms; only its ground floor can be entered. Kalyan, Thane, Dombivli and Vashi are probably fuller than the model says. Nobody walks on the footbridges yet. The flat map does not show rooms. The new buttons were tried in a page without a real browser window.

## Level 23: riding in a local train (27 Dec)
**Get in.** Every train of the timetable can be entered: with the button beside a train that stands at a platform, from "Places you can step into", or together with one of our people who rides in it. One stands at the open door, at the other door or in the passage, sits by a window or in first class, looks around by dragging, walks about, and gets off when one likes. The city goes by at real speed and the next station is shown and called.

**The coach.** Benches, racks with bags, handles that swing, fans, lamps, notices, the line with its stations over the doors. People fill it as the line, the way and the hour say; at a station some walk out and others come in, on the side of the platform.

**For every vehicle.** `scene/aboard.ts` and `RideView.tsx` know nothing of trains. A bus, a rickshaw or a plane needs its own inside and its own seats, and gets the rest.

| Measured (software renderer, 960x540, Andheri at 9 o'clock) | Before | Level 23 |
|---|---|---|
| Beside a train at the station, High / Low | 239 / 76 ms | 228 to 249 / 75 to 77 ms |
| At the door of a full train, High / Low | | 173 / 55 ms |
| In the passage of a full train, High / Low | | 170 / 47 ms |
| People drawn in the coach, High / Medium / Low, at most | | 130 / 84 / 42 |
| What a browser loads to get in | | 6 kB |
| Work of the server | | unchanged, no file of it changed |

Weak: the inside is our own design after the coaches of Mumbai, not a copy of one; the coach is half a metre narrower than a real one. Ladies' coaches, those for the disabled and for luggage are not marked. All lines have the same inside. Nobody sits on the roof, on purpose; that people hang out of the doors came with level 96. The platform side is known at 76 of the 78 stops that were tried; at the two others the crowd uses the left door. It was tried in a page without a real browser window and not on a real phone.

## Level 24: riding in a city bus (27 Dec)
**Get in.** Beside a bus that stands or crawls there is a button, and the list "Places you can step into" has the buses near you. It is the same bus that drives in the street, with its real number, way and stops. One stands at the door or at the back, sits at a window or looks out in front beside the driver, walks about, and gets off anywhere. The next stop is on the lamp board and is called out.

**People of the city take it too**, when they count their coins: they wait at the road, the bus comes, they get in and sit at a window. Whoever follows one of them can ride along.

**On the way** a bus now looks along the line between its axles, slows down before a corner, clears a crossing once its nose is over the line, and has its doors on the left, where the footpath is.

| Measured (software renderer, 960x540, Andheri at 9 o'clock) | High | Low |
|---|---|---|
| Beside the station | 162 ms | 81 ms |
| At the back of the bus | 180 ms | 83 ms |
| At a window of the bus | 147 ms | 80 ms |

What a browser loads to get in: 5 kB. On the server only the choice between walking, the bus and a rickshaw is new.

Weak: the inside is our own design. How full a bus is follows the hour only, not the line. The bus of somebody of the city stops where he stands at the road, not at the next stop, and may drive through a parked car at the kerb. Cars and buses do not brake for the strangers in the street, who keep to the footpath and the zebra. It was tried in a page without a real browser window and not on a real phone.

## Level 25: rickshaw, taxi and scooter, and real bus stops (27 Dec)
**Get in.** The list "Places you can step into" has the nearest rickshaw, taxi and scooter; beside a rickshaw or taxi that stands there is a button. It is a vehicle of the street, and it goes where it was going. The rickshaw has its open left side, bars on the right, a hood on ribs and a garland; the old black and yellow taxi has a painted ceiling and a wheel that turns; on the scooter one sits behind the rider or in front. The meter runs at the fares of Mumbai since 1 September 2026.

**People of the city** ride too: in a rickshaw or taxi as before, and with few coins on the back seat of a scooter, for ways of 420 to 1,000 m. Whoever follows one can ride along.

**Steered, not shifted.** What is ridden follows its lane like a real vehicle, with front wheels that cannot turn on the spot. No jump was seen in 25 seconds in each of them.

**The bus of somebody of the city** now stops at a real stop: they walk there, it comes along the road, and it drives on after they have got off.

**Nothing stands in the way.** On 169 km of ways that people of the city could ride, a bus used to touch 591 vehicles parked at the kerb and a rickshaw 86. Now it is none, on 152 km of ways by rickshaw or taxi and 18 km by bus from stop to stop. On a sample of 503 km of the real bus routes it was 136 even after the first repairs, and is none now; the 118 trees and lamps left on them, in streets that the map makes very narrow, are not drawn. People on the road step aside for the vehicle that the viewer rides in.

| Measured (software renderer, 960x540, Andheri at 9 o'clock) | High | Low |
|---|---|---|
| Beside the station, before this level (four runs) | 203 to 242 ms | |
| Beside the station, now (four runs) | 221 to 263 ms | 81 ms |
| In a rickshaw | 187 ms | 69 ms |
| On a scooter | 164 ms | 68 ms |

What a browser loads to get in: 4 kB. The server chooses a stop in about 1 ms, only when somebody sets off for a long way.

Weak: one cannot say where to go. The insides are our own design. Where no real stop is near a home, nobody there takes a bus: 16 of 119 long ways that were tried go by bus. In a few streets that the map leaves very narrow a bus still comes close to the houses. The steering of traffic that nobody rides in is as before. It was tried in a page without a real browser window and not on a real phone.

## Level 26: a flight over Mumbai (27 Dec)
New: one can get into any plane that lands in Mumbai or has just taken off, real or ours: a window seat on either side, one behind the wing, the aisle, or the cockpit with working instruments. 24 rows with passengers, row numbers, screens that tell height, speed and the time to the landing. From the window one sees the real city: houses in full near by, and beyond them pictures from above of 13.5 km around the airport, painted from our own map, with lights after dark.
Fixed on the way: a landing aircraft came down onto the runway in a straight line, now it flattens out and lifts its nose; and one that turned off the runway jumped by 20 m.
Not yet: nobody of the city flies, their lives are in Mumbai; the cabin is one kind of jet for every aircraft; above 800 m the ride ends.

| Typical time for one picture, in software on a test computer | High | Low |
|---|---|---|
| Beside the station | 268 ms | 89 ms |
| In the cockpit | 131 ms | 39 ms |
| At the window | 143 ms | 40 ms |

What a browser loads to get in: 7 kB, then about 80 kB for each 4 km of the way. The server does nothing for it but hand out these files.

## Level 27: the metro from inside (27 Dec)
New: one can ride every metro line that runs above the ground: 1, 2A, 7, 9, 2B and the one of Navi Mumbai. At the door, in the middle, on a bench, on the other side, or in front beside the cab. Doors slide open on the side of the platform, the map over each door lights up the stations, the board says the next one, people hold the straps, get in and out, and wait on the platforms until their train comes. The cars are as full as the line and the hour ask for.

Outside: 95 houses no longer stand in the stations of the metro (most were the station itself, which the map draws as a house), houses that touched the line stand beside it, and the tangle of viaducts over the depots is gone. The track is smooth, lies along its platforms (0.2 m at most, before up to 3 m), and climbs over the flyovers of the highway; six stations stand above a flyover, with footbridges to stairs beside it. At one place a road ran through the train.

| Typical time for one picture, in software on a test computer | High | Low |
|---|---|---|
| Beside the station | 244 ms | 99 ms |
| In the metro at nine, 84 and 42 people in view | 264 ms | 103 ms |

The server does nothing for it.

Weak: nobody of the city takes the metro yet, they go by local train. Line 3 below the ground cannot be ridden. The cars, the posters and the platforms are our own design, the same for every line, without the glass doors that real platforms have. The heights over the flyovers are worked out, not measured. Not tried on a real phone.

## Level 28: the ferries and Elephanta island (27 Dec)
New: four ferries sail where they really sail: Gateway of India to Elephanta, Versova to Madh, Marve to Manori, and Borivali to Gorai. One can board each of them: the two-decked boat to Elephanta has benches on both decks, a place beside the captain, the bow and the stern; the small launches take a scooter along. The boats lie at a landing stage, sail along the route of the map, turn, and leave foam behind them. Passengers get in and out at both ends and are visible from outside too. No boats go to Elephanta on Mondays, when the island is closed, and none at night.

The harbour is water now, all the way to the island: before, the map ended there in a meadow (762 tiles of water, 36 kB). Elephanta stands with its two hills, forest, the long pier with the little train, the steps under blue sheets between the stalls, the fronts of two caves, three villages, and visitors by day. It shows through the haze from three kilometres. The search finds it. The old sea battery off the Gateway is a walled island and no longer a block of flats. On hills the camera follows the ground.

| Typical time for one picture, in software on a test computer, two at a time | High | Low |
|---|---|---|
| At a station, before and now | 400 and 443 ms | 130 and 130 ms |
| At the Gateway, before and now | 298 and 322 ms | 68 and 80 ms |
| On the ferry, 68 and 43 people in view | 111 ms | 27 ms |
| On the steps of the island | 92 ms | 21 ms |

The server does nothing for it.

Weak: nobody of the city takes the ferry yet. The boats, stages, houses, stalls and cave fronts are our own design. Of the island the coast, the pier, the steps, the villages, the caves and the height of the bigger hill are from the map; the shape of the hills and the height of the smaller one are our estimate. One cannot go into the caves. The boats to Mandwa, Rewas and Uran are missing, because their other end lies outside the map. The timetable is modelled, not the real one. Not tried on a real phone.

## Level 93: the fish comes ashore at dawn (29 Dec)
Sassoon Dock had stalls and people who stood there, and trawlers that never moved.

- **Sassoon Dock, from half past three in the morning:** six trawlers come in from the sea in two waves and lie down at the quay. As it really happens there, [the men on deck throw the baskets to those on the quay](https://questionofcities.org/walk-through-mumbais-oldest-dock-meet-its-fishing-community/), who catch them. The fish is laid out, a man calls the price and the buyers lift a hand, for about an hour before each boat. Then handcarts and people with a basket on the head bring it to the lorries.
- **The women** [sit in rows and sort, clean and peel](https://www.indiawaterportal.org/people-and-culture/culture/from-dock-to-market-a-day-in-the-life-of-mumbais-koli-women) until late in the morning. Ice is crushed, and by day nets are mended.
- **Versova and Worli Koliwada:** small boats come in at first light, one after another, and lie on the sand by day. Women sell beside them, and behind them bombil dries on racks of bamboo.
- **By the real calendar:** in June and July no boat goes out, because of the ban of the monsoon, and fish dries only from October to May.

Checked: `server/tests/test_catch.py` and `catch.mjs`: no boat jumps, runs onto the quay or lies in another, baskets fly one after another, the auction is over in about an hour, nobody works there in the evening. Looked at in pictures by night, at dawn and by day.

Weak: the number of boats is far smaller than the hundreds of the real dock, and the basin inside the dock is not on the map. Which stretch of sand the villages use is our guess.

## Level 92: cricket in the lanes and on the maidans (29 Dec)
There was one small match each at Azad Maidan and in Shivaji Park, and people who stood still on the other pitches. Now they play.

- **At up to 111 cricket pitches,** wherever a field fits between houses and roads, 91 of them where the map has them: seven on Shivaji Park, eight on the Oval, Cross Maidan, the gymkhanas along Marine Drive, and many more up to Panvel and Virar. [Azad Maidan has 22](https://medium.com/@saritray/1-ground-21-pitches-playing-dodge-ball-at-azad-maidan-the-nursery-of-mumbai-cricket-71b52645bae5), which the map does not draw; twenty fit side by side.
- **Real matches:** two sides, overs, wickets, two umpires, the rest of the batting side in the grass with their bags. Clubs play in whites with pads, the others in coloured shirts with a taped tennis ball. As in real life the fields overlap.
- **Children in the lanes:** seven of them, a tennis ball, bricks or a crate for the stumps. [The rules of the lane](https://blog.playo.co/street-cricket-way-of-life-in-mumbai/): caught with one hand after one bounce is out, and then the next one bats. When a car comes, all step to the wall and the ball waits.
- **When:** after school until dark, on Sundays from the morning on. Later the older ones play under the street lamps. On the maidans something is on every day, on Sundays on every pitch. Not in the rain, and on the maidans not in the dark.

It is all worked out in the browser from the clock. The server does nothing for it.

Checked: `server/tests/test_gully.py` and `gully.mjs`: nobody jumps, runs faster than a child can or leaves the lane, the ball never jumps, everybody gets the bat, no child plays during school or at night, every match ends before the next one.

Weak: which lanes they play in, how many matches there are and where the pitches of Azad Maidan lie is our guess. The players are not from the 49 who live here.

## Level 91: late trains in the rain (29 Dec)
Water in the subways, packed trains and soaked streets were there. But the trains ran to the second in any weather, which no train in Mumbai does in July.

- **When it rains hard for long,** half an hour of the heaviest rain or an hour of heavy rain, the trains get later and later, line by line, and stay so while it pours.
- **As late as in real life:** 10 to 15 minutes on all lines, as [on 2 July 2026](https://www.freepressjournal.in/mumbai/mumbai-rains-heavy-showers-lash-city-local-train-services-delayed-by-10-15-minutes-imd-issues-red-alert); in the heaviest rain 25 to 30 on the Western and Central lines and about 15 on the Harbour line, as [two days later](https://www.freepressjournal.in/mumbai/mumbai-monsoon-fury-heavy-rains-disrupt-local-train-services-central-western-harbour-lines-running-late).
- **Everybody sees it:** the trains really come later, the boards on the platforms count to the new time, the news says so, and a line over it tells the minutes of every line. The people of the city wait longer, know why, and say so when they come late to work.
- **Afterwards** the trains are on time again one after another. None overtakes the one before it, and a train that goes on to Badlapur stays one train.

It follows the real weather of Mumbai, like the floods. So in the dry months nothing of it is to be seen.

Checked: `server/tests/test_late.py` and `late.mjs`: server and page agree about every train to a tenth of a second, no train jumps or overtakes, people still arrive, light rain changes nothing.

Weak: a train is late by the same minutes at all of its stops, it does not crawl. None is cancelled. The minutes of the Trans-Harbour and Uran lines are our guess.

## Level 90: an evening at the beach, and vada pav (29 Dec)
The beaches had the same sixty people at every hour, and vada pav was sold at any corner. Both now follow the real city.

- **Chowpatty in the evening:** at Juhu, Girgaon, Aksa and Versova hardly anybody is there at noon. From four in the afternoon families, friends and couples come between the stalls and sit down on mats, at half past six it is full, and by eleven most have gone home. Sundays are the fullest. In the rain nearly everybody stays away.
- **What goes on there:** people walk along the water, eat standing at the stalls, children run about, somebody sells balloons, and kites are up until it gets dark.
- **77 stalls for vada pav at their real places:** Ashok near Kirti College, Aram opposite CSMT, the one at the Central Telegraph Office, Graduate in Byculla, Manchekar in Worli, Gajanan in Thane and many more, under their own names. The cook fries, a helper fills the pav, and the line is longest when people come from work. Shut stalls lie under a tarpaulin.
- **Real hours** for the well-known ones, as [Time Out Mumbai](https://www.timeout.com/mumbai/restaurants/best-vada-pav) and [Exploring Mumbai](https://exploringmumbai.com/blog/best-vada-pav-in-mumbai) wrote them down this month. Aram is shut on Sundays.

Places and names are from Overture Maps; chains are left out. The server does nothing for any of it. On Low the beaches have less than half as many people.

Checked: `server/tests/evening.mjs` looks at how the beaches fill up, that nobody sits in the water, jumps or appears in the middle, and at names and hours of the stalls.

Weak: each stall stands on the free pavement nearest to its place on the map, so it can be some metres off. How the stalls look, how many people come, and the hours of the lesser known ones are our own.

## Level 89: before the city wakes up (29 Dec)
Between four and eight the streets were nearly empty. Now one sees who works at that hour.

- **Papers:** from a quarter past four they are sorted on the ground beside CSMT, which [a guide to the city at dawn](https://themumbaiguide.com/the-mumbai-by-dawn-tour/) calls the largest place for it, and beside six other big stations. People sit at piles in several languages, bundles come on the head, and from a quarter past five bicycles ride off with them.
- **Milk:** small tempos put down crates of sealed pouches at the kerb, and men carry them to the shops. Others ride from door to door with them.
- **Bread:** men with a wide basket of fresh pav on the carrier, [as at every dawn](https://mumbaicitytoursandtravel.com/2025/07/31/mumbai-by-dawn-tour-witness-the-city-wake-up/).
- **Their load gets less:** who has served most of his doors rides on with a nearly empty carrier, and by a quarter past eight all of them are gone.

No milkman pours from a can: since July 2026 [no loose milk may be sold in Maharashtra](https://www.freepressjournal.in/amp/mumbai/maharashtra-fda-bans-loose-milk-sales-only-sealed-labelled-milk-can-be-sold-across-state), so ours carry packed milk only.

Bicycle, streets and free ground are shared with the dabbawalas (`rounds.ts`), and the search for ground now keeps off sidings and platforms. All of it follows from the clock, in the browser: the server does nothing for it.

Checked: `server/tests/dawn.mjs` looks at the places, the hours, the load and the way of the crates.

Weak: apart from CSMT the stations are our guess, and so are the streets, the minutes and the exact ground. The men are only seen: they are no agents. The papers and pouches carry no real names.

## Level 88: the dabbawalas and one day of a lunch box (29 Dec)
There was one bicycle with a tray at Churchgate. Now the whole day of the boxes is there to see, Monday to Saturday, by the hours that [Atlas Obscura wrote down on a day with them](https://atlasobscura.com/articles/how-mumbais-dabbawalas-deliver-200000-meals).

- **From half past eight** they ride through the streets around Borivali, Andheri and Ghatkopar, about thirty boxes on a bicycle. They stop at a door, walk up, and come back with the next box.
- **Before the train** they sit and stand outside the station and sort the boxes into long wooden crates, forty to a crate, by where they go.
- **Into the coach with room for luggage:** crates come down the stairs on their heads, wait at the edge, and are in before the train leaves. At Andheri they are taken out, sorted once more, and put into another train.
- **Around noon** the crates come off at Churchgate and Dadar, are sorted on the ground, and go out by bicycle and handcart until one.
- **The empty boxes** take the same way back: sorted at Churchgate after two, at the houses again by six.
- **White from head to foot:** kurta, pyjama and the white cap that everybody of them wears.

Stalls of the street leave their ground free while they sort. All of it follows from the clock and the timetable, in the browser: the server does nothing for it. On Low half as many men are drawn.

Checked: `server/tests/dabba.mjs` looks at twelve hours of loading and unloading at the five stations, at jumps, floors and empty nights, and at the ride from door to door.

Sources: besides that article the [members' magazine of RICS](https://ww3.rics.org/uk/en/modus/business-and-skills/better-business/mumbai-dabbawalas-logistics.html) and [Wikipedia](https://en.wikipedia.org/wiki/Dabbawala) for the crates, the caps and the groups at Ghatkopar and Dadar.

Weak: the sources name the stations, not the spot. The boxes are sorted on the nearest free ground beside the stairs. Which streets they take, the fourth coach, and the hours at Ghatkopar and Dadar are our guess. The marks on the lids are colours only, no copy of the real code, and the men are only seen: they are no agents.

## Level 87: people really take the train (29 Dec)
What worked already: every train of the timetable can be ridden, the people of the city buy a ticket and go by train, and coaches are as full as the hour says. What was missing: seen from the platform nobody got in or out. Whoever waited was simply gone when the train had left.

- **Out:** at each door people step out one after another, as many as the train was full and the station is busy. They go along the platform, up the stairs, over the bridge and down to the street.
- **In:** who waits lets the first ones out, walks to the nearest door and gets in; who is late runs. Afterwards the next ones come down the stairs and take their places. A few stay for another train, and nobody gets into one that ends there.
- **On your own feet:** whoever walks along a platform can now step through the open door of a train, ride, and get off on foot at another station.
- **Coaches for some only:** counted from Churchgate, coach 10 is for women and coach 11 has a part for them, as [Western Railway arranged it in 2022](https://www.india.com/news/india/mumbai-local-trains-latest-news-today-13-october-2022-western-railway-increases-seating-capacity-for-women-passengers-total-seating-capacity-rises-to-298-5683140/). Coach 7 has the rooms of the [elderly](https://www.mumbaimetrotimes.com/mumbai-local-senior-citizen-coach-147-trains/) and of people with a disability. Signs hang over the windows and inside, and only women get into the first two.
- **Light:** all of it follows from the timetable, in the browser. The server does nothing for it. On High at most 90 more people are drawn, on Low 24, and on Ultra Low none get out.

Fixed on the way: the red boards at the bus stops, with the name and the numbers of the buses, had been invisible since the light was made new. They are back.

Checked: `server/tests/platform.mjs` looks at every stop of six long lines: a floor under everybody's feet, no jumps, everybody in before the train goes.

Weak: the lines of Central Railway have the same coaches for women, because no list of theirs was found. In which half of coach 11 the part for women is, is our guess, and so are the colours of the signs. People of the city themselves still take the door nearest to them.

## Level 86: Ganpati goes home, and the lamps of Diwali (29 Dec)
There were festivals: a pandal on three grounds, strings of lamps, rockets. What makes the two great ones was missing: the farewell and the doorsteps.

- **Pandals in the lanes.** On Ganeshotsav most of the open grounds that the map knows have one, with an aarti in the morning and the evening. Which ground has one is our guess, because no free list exists.
- **The farewell.** From three in the afternoon a mandal walks through a lane near the viewer: dancers in red powder, three rows of dhol and tasha that can be heard, the idol high on its float, and those who walk behind. Nothing drives in that lane meanwhile. At Girgaon Chowpatty and Juhu Beach families and mandals come over the sand all day until midnight: small idols in two hands, larger ones on four shoulders, great ones on a trolley. A last aarti at the edge, chest-deep into the water, three dips, and he is gone. There are lamps on the sand, green pots for the flowers and a pond for those who do not want the sea, as the city puts them up.
- **Diwali.** Clay lamps in a row before most doors, rangoli before some, rangoli and lamps on the grounds, crackers near and far, and on the night of Lakshmi Pujan twice as many rockets.
- **The dates.** The real ones: Ganesh Chaturthi on 4 September 2027 and Diwali on 29 October 2027 as in the [public holidays of Maharashtra](https://www.officeholidays.com/countries/india/maharashtra/2027), Bhaubeej on 31 October as in the [notification of the state](https://teamleaseregtech.com/updates/article/62428/govt-of-maharashtra-issued-the-list-of-public-holidays-for-calendar-ye/), Anant Chaturdashi on 14 September and Dhanteras on 27 October as in a [Hindu calendar for 2027](https://www.hindu-blog.com/2026/10/hindu-festivals-2027-calendar-important.html). The farewells are after one and a half, five, seven and eleven days. On those dates every day of the city is a festival. As six days of the city pass in a real one, it also keeps its round of all festivals, one every sixth day; the two great ones now last two days there.
- **Light.** All of it is worked out in the browser from the clock, so everybody sees the same and the server sends one word more. Less of it on the lower qualities.

Checked: `server/tests/rites.mjs` and `server/tests/test_rites.py`. The paper of the day got shorter where it repeated itself.

Weak: the mandal starts again at the beginning of its lane instead of walking all the way to the sea. Later years need a line in `feasts.py` when the state has published its list.

## Level 85: a paper worth reading (29 Dec)
The Lamplight existed: reporters, an editor, a seller, sold copies. A visitor only saw its headlines. Now it is a paper that one can read, like the ones on a breakfast table.

- **What is in it:** the front page with the stories of the last day, who wrote them and where it was; what is on today, with time, place and entry; yesterday's results and today's matches; weddings, births, deaths and newcomers; who stands before which court today; the wards and their elections; the stories that go on; small advertisements of the shops that people here have built; one page from a diary that is open to everybody; and the city in five numbers.
- **Nothing is made up for it.** Every line comes from the state of the city when it is printed (`world/paper.py`). A quiet day has a thin paper. The diaries of people who belong to somebody never appear.
- **Easy to find:** a line with the largest headline in the news of the page, a button in the bar at the top, in the settings and in the news window. Names lead to people, pins to places. The six papers before today's can be opened as well. It is on the flat map too.
- **Light:** it is put together once a day of the city, that is once in four hours, and fetched when somebody opens it: some 10 kB. A city that was saved before gets its pages for the paper of the day.

Checked: `server/tests/test_paper.py`.

## Level 84: the name of the day (29 Dec)
The page showed "Day 34, 14:05". Nobody could tell why the shops were shut or the courts empty. Now it says "Sunday, 14:05 · Day 34", in the 3D city, on the flat map, in the log and in every life story. On a phone the number of the day gives way to its name.

It is the day of the city, not the one on your wall: a day here lasts four real hours. The name comes from the same count by which shops, offices, courts and elections have gone all along, so a Sunday on the page is a Sunday in the streets. The one difference: the name changes at midnight, while for shops and people a night belongs to the day before until four in the morning. `server/tests/test_clock.py` compares page, streets and server over sixteen days.

## Level 83: no floor like the other (29 Dec)
Seen from above, a floor of a hospital was one and the same ward eighteen times. All rooms along a corridor had one length, and nearly all of them one name. The cause was one and the same for hospitals, offices, hotels and schools, and so is the cure: a floor now says which rooms it wants and how long each of them is (`web/src/scene/inside/program.ts`).

- **Hospitals:** below, emergency, pharmacy, billing, X-ray, CT scan, laboratory, blood tests, a canteen, and doctors for the heart, the eyes, the skin and more. Above, floors for operations and intensive care, for mothers and the newborn, wards for men and for women with physiotherapy, dialysis and rooms for two, private rooms with a bath, and at the top the offices, the records and a conference room.
- **Offices:** halls of desks, floors of many small firms, floors for training, and at the top directors and a board room. Old offices have sections, records and a canteen.
- **Hotels:** rooms of several lengths, suites, a lounge, and a floor for meetings, sport and weddings in large houses.
- **Schools and colleges:** classes go up with the floors, with laboratories, a library, music and art on different ones. A school for the little ones has playrooms.
- **Flats** beside each other have different sizes.
- **New rooms:** a waiting room with a screen, blood tests, dialysis, rooms for two, private rooms with a bath, a playroom, a doctors' room, a canteen, stores, small firms, lounges. A wide ward has a wall in the middle, with beds on both sides of it.

It is made in the browser when a door opens, as before: a floor takes 15 ms in the middle and 113 ms at most on the test computer. The server does nothing for it. Checked: `node server/tests/program.mjs`, and `node server/tests/care.mjs`, which walks through hundreds of real houses from the door to every seat.

Weak: the inside is our own design, made to be like such a place. No free plan of the real floors exists. Of a very long house one wing of 70 m has rooms.

## Level 82: five qualities, and room for the rest of the computer (29 Dec)
On Low a whole PC became stuck, not only the page. What was found: a screen with 120 or 144 pictures a second made the graphics chip draw that many, without a pause, and everything else on the computer had to wait for it. Low, chosen by hand, also never eased off when the chip could not follow. The memory of the page is not the cause: four rounds through seven stations and sixteen rooms each ended at 124 to 131 MB.

- **Five levels:** Ultra Low, Low, Medium, High and Max High. Whatever somebody has chosen before stays chosen. Automatic goes up and down between Ultra Low and High; Max High is only for whoever asks for it.
- **Ultra Low:** about half the dots, no shadows, fewer people, cars and trees, and the city up to 210 m around the viewer, 30 pictures a second.
- **Max High:** more dots, finer shadows, more people and things at the kerb, and the city up to 1,050 m, as fast as the screen goes.
- **A limit:** Low, Medium and High stop at about 60 pictures a second. While another window is in front, they draw 20 to 30, Ultra Low 15.
- **Low and Ultra Low keep up with their limit:** if the chip is late they give up some dots, by hand too.
- **The speed check** (`/?speed`) also says how long the graphics chip works on a picture and how busy it is, where the browser tells it.

| In software on a test computer, one picture | Ultra Low | Low |
|---|---|---|
| Above a station | 458 ms | 952 ms |
| In the street at Churchgate | 428 ms | 1199 ms |
| Four places together | 1550 ms | 3472 ms |

The server does nothing for it. Checked: `node server/tests/beat.mjs` plays screens of 60 to 240 pictures a second and chips from strong to hopeless.

Weak: the stuck PC itself could not be seen here, there is no graphics chip on the test computer. So the cause is what the code shows, not a measurement on that PC.

## Level 81: a house from above stays in its street (29 Dec)
Whoever looked into a place from above saw its rooms on a bare slab in an empty sky: the city was switched off as soon as a door opened, the floor of the whole house was drawn even where it has no rooms, and a piece of ground around it as well.

- **In its real place:** a home, a hospital, a hotel, a mall or an office is now cut open where it stands, with its own walls below, and the street, the neighbours, the trees and the traffic around it. An upper floor lies as high over the street as it does in the house.
- **No slab:** the part of a house whose rooms are not shown keeps its roof at the height of the cut. Nothing is drawn beside the house but the city.
- **Neighbours that would stand in the way** are drawn lower as long as the house is open, the closer the lower. Trees over the rooms are left out.
- **All of it in one picture:** the first look shows all rooms of a floor, with the long side across a wide screen and along a phone.
- **The hour of the day** is that of the city. At night the rooms are lit and the windows around too.
- **Standing inside** is as before.

The houses are changed once, when the door opens, and put back when the viewer leaves. The server does nothing for it.

| Low, a floor of 22 rooms, in software on a test computer | The street before the door | From above, before | From above, now |
|---|---|---|---|
| Time for one picture | 865 to 902 ms | 254 ms (nothing around it) | 600 ms |
| Work of the page without drawing | 7 to 8 ms | 2 ms | 4 ms |

Checked: `node server/tests/opened.mjs`, and by eye a hospital on four floors, flats, a hotel, malls with their parking, a shopping centre and a restaurant, by day and at night, on Low, Medium and High.

Weak: on Low nobody walks or drives around an open house. A parking level is shown at the height of the street, not below it. Which rooms a house has is our own design, as before.

## Level 80: every screen, from a small phone to a wide monitor (28 Dec)
On a phone the panel of an agent hid most of the city, its own heading left only a thin strip for the chat and the log, and it could not be moved.

- **Panels that a finger moves:** on a phone they come up from below and stand at three heights: a strip with the name, half the screen, or nearly all of it. One pulls them by the name or the handle, or by their content when that is at its top; from the strip one more pull puts them away. Dialogs go away with a pull as well.
- **All of it scrolls:** what somebody does now, the tabs and the chat, the log or the life story are one piece. The tabs stay in sight, the line to write in stays at the foot, and a chat opens at its newest message. Whoever reads further up is not pulled down by a new one.
- **The keyboard of a phone** no longer covers the field or the chat: the panel takes the room above it.
- **Four layouts:** a phone held upright from 320 points on, a phone on its side, tablets, and windows of a computer from low to wide. The clock and the buttons, the station and "My people", the news and the buttons below, the events and the search no longer lie on each other.
- **The camera** looks past the panel wherever a finger has left it, stays well below the roof of a station, and does not stop with its nose at one. When the view was moved away from somebody, one press follows them again.
- **A sharper picture on phones:** half as many dots again in each direction, as far as the phone keeps up. A whole picture still has fewer than on a computer. Computers draw as many as before.
- **Corrected on the way:** the bar of the way through the city had its speed button in the wrong place, the map of the lines was wider than a phone, two notices at once lay on each other, and a dialog no longer opens the keyboard of a phone by itself.

The server does nothing for it. Checked: `node server/tests/slide.mjs` pulls the sheets, and the panels were drawn at 320, 360 and 395 points, on three phones lying on their side, two tablets and four windows.

Weak: drawn and pulled in a program that stands for a phone, not on a real one of every make. The inside of rooms and vehicles uses the same bars as before.

## Level 79: trouble one can see (28 Dec)
Water, fire and packed trains were in the news of the city and in the moods of its people, but hardly in the streets.

- **Water in the streets:** at the 11 places where it really stands, brown water comes up over the road after an hour of rain and goes down again. Rickshaws and cars take another way, and steps splash.
- **A fire at a market** sends up black smoke that is seen from far away, and a fire engine stands at the nearest wide road with its lamps turning.
- **Packed trains and fuller platforms** on the line whose signal has failed.
- **Corrected on the way:** the shadow of a sari, a dupatta or a loose shirt moves with the cloth, and people of the crowd no longer walk on the rails of a station.

All of it is drawn in the browser of the visitor; the server only sends the trouble itself, as before.

Weak: a platform fills up only as far as a normal PC can draw it. The edge of the water is a round one, not the real line of a flood. The fire engine is our own drawing, and no real fire station is behind it.

## Level 78: trains from Thane to Vashi and Nerul, and to Uran (28 Dec)
Fourteen more stations have their trains: Digha Gaon, Airoli, Rabale, Ghansoli, Koparkhairane and Turbhe on the way from Thane, and Targhar, Bamandongri, Kharkopar, Gavan, Shematikhar, Nhava Sheva, Dronagiri and Uran beyond Nerul.

- **Real tracks and platforms:** the lines lie within 8 cm of the rails of the map in the middle, and within 60 cm nearly everywhere. At Thane, Juinagar, Nerul, Sanpada, Vashi and Seawoods the new trains stop where they really do, and one changes there without leaving the station.
- **Real numbers:** 252 trains a day between Thane and Navi Mumbai, by turns to Vashi and to Nerul, and 50 to and from Uran. A town day has a sixth of them, and four times as many on the Uran line, which would be empty otherwise. Thane to Vashi takes 26 minutes, Nerul to Uran 31.
- **Life around them:** 32 places to eat, shop and work, 16 real markets, hotels, police stations and a cinema, homes, and sports grounds near the new stations. The map of the lines shows them, and the search finds the way with every change.

Weak: half to Vashi and half to Nerul is our guess. Trains to Panvel end at Nerul, those from Belapur to Uran begin there. The roofs and stalls of the stations are our own drawing.

## Level 77: the heavy files can come from R2 (28 Dec)
Ready and switched off until the five settings of a bucket are in `.env` ([HOSTING.md](HOSTING.md), "The heavy files in R2").

- **It does the rest itself.** At its start the server looks into the bucket and uploads what is missing: map, textures, pictures from above, plans, bus routes. What is there stays as it is, and nothing is sent twice. A new map goes up after its release in the same way.
- **Nobody notices when something is wrong.** The page gets the address of the bucket only after the server has fetched a file of each kind there as a visitor's browser would. A browser that gets no answer from the bucket takes the file from this server. The admin page says in plain words what is missing.
- **Checked** against a small copy of the R2 interface: all 12,521 files (67 MB) went up in 15 seconds, the second start sent none, and the city looked the same from the bucket, and with the bucket gone.

The first real bucket was filled the same evening: the whole city went up in about 13 minutes, and visitors have got it from there since.

Weak: a new map goes up as a whole, also the parts that did not change. An `r2.dev` address is slowed down by Cloudflare when many people come; a domain of one's own is not.

## Level 76: 547 gyms, dojos and studios one can walk into (28 Dec)
Mumbai trains, and now one can see it: 350 gyms, 94 dance studios, 57 sports halls, 21 yoga studios, 20 dojos and boxing clubs and 5 billiard halls are open.

- **Inside:** a desk by the door, cups in a cabinet, changing rooms for women and men with lockers, a long mirror, and the floor on which one trains. A gym has treadmills in front, then cable towers, benches, bicycles, racks with barbells and shelves of weights. A dojo has its red and blue mats and everybody in white, and where one boxes a ring and heavy bags. A sports hall that is large and high enough has whole badminton courts, the others tables for table tennis.
- **The people** wear sports clothes and use the machines: they run, ride, lie under the bar, stretch and dance. On the mats nobody wears shoes. It is full early in the morning and after work, and open from half past five to half past ten.
- **How true:** name, kind and place come from Overture Maps. A place needs a second proof: OpenStreetMap, a second source, or an entry that the map itself holds for sure and that has an address and a telephone or a page. 756 names without it stay out, and so do personal trainers and shops for sports goods.
- **Checked:** in all 547 one comes from the door to nearly everybody, and nobody stands in a machine. The middle one has 6,900 triangles and is ready in 25 ms, all of it on the own computer.

Weak: only 43 of them are in OpenStreetMap as well. What stands inside is our own design, and all are on the ground floor, where the map does not say the floor. People on the treadmill stand.

## Level 75: 639 courts and pitches, 382 swimming pools, 375 playgrounds (28 Dec)
The playing fields of the city were brown or green patches. Now they are what they are in reality.

- **Courts and pitches:** 190 for tennis, 129 for badminton, 129 for basketball, 55 for football, 100 cricket strips, and volleyball, padel, pickleball, hockey and a skate park. Each has the lines of its rules, nets, posts, hoops, goals, fences and lamps. The strip has stumps and creases, and on a large ground a rope runs round it. A few lie on the roof of a low house, because they do so on the map.
- **Pools:** the real outline, tiles with moving light, a paved edge, ladders; long ones have lanes and starting blocks, others long chairs and umbrellas where there is ground for them.
- **Playgrounds:** slides, swings, seesaws, merry-go-rounds, climbing frames, spring horses and benches, as many as have room. 33 open-air gyms have their blue and yellow machines.
- **People:** in the morning and from four until the lamps go out they play in sports clothes, football in two teams. Children climb on the playgrounds, and swimmers stand up to the chest in water.
- **How true:** place, size, direction and kind of sport come from OpenStreetMap. What is too small for its sport, stands under a house of our map or is only a point stays out.
- **Checked in every tile:** no house and no tree stands on a court, nothing of ours was there before, no shape is broken, and a tile with its courts is ready in 43 ms.

The lines are worked out in the paint, so a court is one rectangle and costs no draw call. The server has nothing to do.

Weak: colours, nets and what stands on a playground are our own design; the map does not say. The players walk about, but there is no ball and no racket yet. How many play is a guess.

## Level 74: 467 factories one can walk into (28 Dec)
The large sheds of Rabale, Taloja, Andheri, Ambernath and Bhiwandi were shut. Now 467 factories and workshops with a name are open: weaving mills, dyeing houses, machine shops, steel workshops, foundries, plastics, printing presses, packaging, chemistry, medicine, food, electrical things and wood.

- **Inside:** a gate with goods and a forklift, the office behind its own wall, a way with yellow lines, and on both sides the machines in the order in which the goods pass them, up to the high rack at the back. 45 kinds of machines and things are new: looms, lathes, presses, furnaces, welding bays, moulding machines, printing towers, mixing vessels, ovens, packing belts. Heavy ones have a crane under the roof. Time clock, switches, fire buckets, fans and lamps are where one expects them.
- **The people** stand and sit at their machines in work clothes, with a cap where medicine or food is made. They work from 8 to 8, half of them eat at half past one, and on Sunday the gate is shut.
- **How true:** the name and the place of a factory come from Overture Maps, and OpenStreetMap has to agree: it shows an industrial building or industrial ground there, or the same name. 1,182 names without such a second proof stay out, and so do names on homes, hospitals and offices.
- Those without a name board on our map got one, on the wall that looks to the road.
- **Checked:** in every one of them one comes from the gate to nearly everybody, nobody stands in a machine, and nothing reaches through a wall. The middle hall has 19,000 triangles and is ready in 50 ms.

Everything is made on the own computer from the outline of the house. The server has nothing more to do.

Weak: what stands inside is our own design and follows from the name; no real hall was measured. Four of ten are machine shops, because so many names say "engineering". The machines do not move yet, and nobody of the city has work there.

## Level 73: power lines, water towers, tanks and chimneys (28 Dec)
Where the high voltage lines of the city run there was only sky. Now 4,466 masts carry 31,287 wires over 1,199 km, from the power stations at Trombay and Uran to Vasai, Bhiwandi and Badlapur. Beside them stand 185 water towers, 791 tanks, 41 chimneys, 33 lattice masts for radio and television and 3 silos.

- **How true:** each has its real place from OpenStreetMap, and so have the course of a line, its voltage and the number of its wires where the map gives them. Of 1,053 towers, tanks and chimneys 9 have a real height there; the television tower at Worli is 300 m high, the tallest chimney at Trombay 274 m.
- **The wires** hang through as they do, hold clear of the ground, and end at the arms of their mast. The arms stand across the line.
- 217 houses of the map that were really such a tank or tower made room. None of them belonged to somebody of the city.

Masts and wires come after the houses, in a file of their own, and only near the viewer; far ones are thin lines. Tanks stand together in groups that are put up like landmarks. The server has nothing more to do.

Weak: the shapes are our own design, and most heights follow from the kind, the width or the voltage. Which of the four chimneys at Trombay is the tallest, and how high the others are, is our guess. The low lines along the lanes are not drawn.

## Level 72: 252 petrol pumps (28 Dec)
The map had names of petrol pumps, but under them stood ordinary houses or nothing. Now 252 pumps stand at their real place, from Colaba to Bhiwandi, Badlapur and Uran.

- **What is there:** the roof on its columns, islands with dispensers and hoses, buckets with sand and extinguishers, air for the tyres, the board at the road, and an office with a counter, shelves and a lamp that one can look into. Somebody in uniform stands at every island, day and night; scooters, cars and rickshaws come to fill up, and their drivers wait beside them.
- **How true:** a pump stands only where OpenStreetMap has it, where the list of the oil company itself has it, or where two sources that do not copy each other agree. 63 have the real outline of their roof and 84 that of the house drawn there; the plot of 11 is known. For 94 we lay a roof of common size beside the road on free ground.
- **Left out:** 74 for which the map shows no free ground, 18 that lie inside a large house, and 10 outside our map.
- No house in which somebody of the city lives or works had to go, no house stands under a roof, and no parked car or tree stands in a pump.

It is drawn like the landmarks: only near the viewer, made on the own computer, the middle one with 13,000 triangles. The server has nothing more to do.

Weak: the colours follow the company, but the signs are plain ones of our own without any logo. The number of islands follows from the size of the roof. One cannot fill up yet.

## Level 71: Uran and the south of Panvel (28 Dec)
South of Ulwe and Panvel the map ended in the open. Now Uran, Dronagiri, Nhava Sheva with its port, Jasai, and the towns and villages along the roads to Goa, Pune and Karjat stand there: 131,445 houses on 323 km2, with 1,966 km of roads. 1,481,000 houses became 1,613,000.

- **From where:** Overture Maps (OpenStreetMap, Microsoft, Google), Google Open Buildings, and the heights that were measured from above in 2023.
- **How true:** of 5,622 houses of Overture Maps, drawn by lot, 99.6 in 100 stand on our map, half of them within 1 cm. Of 4,000 of our houses none stands on a road.
- **Inside:** homes, shops, houses of worship, schools, hospitals and hotels are furnished by the same rules as in the rest of the city, and real ones have their names: Uran Police Station, Dake Hospital, KDS College.
- **Addresses:** a place there says Uran, Panvel or Raigad, where many had written Navi Mumbai, Mumbai or Ulhasnagar.
- **A link to a place** works as far south as the map goes; before, it ended at Colaba.

The tiles that stood keep their bytes, but for 20 of the sea that have land now. The server has nothing more to do.

Weak: only 1,215 places there have a name on the free maps; the other name boards, all fronts and what is inside are our own design. The ships and cranes of the port are missing, and so is the train to Uran, which is a part of its own. Nobody of the city lives there yet.

## Level 70: Ambernath and Badlapur, with trains (28 Dec)
The Central line ended at Kalyan for everybody who lives further south. Now the trains go on to Vithalwadi, Ulhasnagar, Ambernath and Badlapur, and 76,167 houses stand there that were meadows before, on 381 km2 with 1,188 km of roads. 1,405,000 houses became 1,481,000, and 82 stations became 86.

- **The track** follows the real rails: half of it lies within 27 cm of them, 95 in 100 parts within a metre. It leaves Kalyan on the rails of the main line, as the real one does.
- **The trains** are the ones that used to end at Kalyan with Badlapur, Ambernath, Karjat or Khopoli on their front. They stand there for a minute or three and go on with the same people in the same coach; nobody changes. CSMT to Badlapur takes 86 minutes. The boards, the travel time of the people of the city, their way to work, the map of the lines and the ride inside a coach know the branch.
- **The stations** have their real place, platforms and footbridges from the map, and the bus stops, ticket windows, lanes and homes that every station of the city has. The people find real places there: Vaishali Talkies, Indra Gandhi Vegetable Market, the police stations, hospitals, restaurants and hotels.
- **How true:** of 3,729 houses of Overture Maps, drawn by lot, 99.7 in 100 stand on our map, half of them within 1 cm and nine in ten within 10 cm. Of 4,000 of our houses one stands on a road.
- 10 more shopping centres are open: 557 in all.

The tiles away from the new line keep their bytes. The server has 36 more trains a day in its timetable, worked out once at the start.

Weak: how often a train goes to Badlapur is modelled on the published numbers, at a sixth of the real day like everywhere in the city; how full it is comes from our model. Few places there have a name on the free maps; the other name boards, all fronts and what is inside are our own design. Beyond Badlapur (Karjat, Khopoli) there is no map yet.

## Level 69: Bhiwandi (28 Dec)
The city of the power looms, Kalher and its warehouses, and the villages as far as Kalyan, Thane and Padagha were meadows. 131,293 houses stand there now, on 312 km2, with 2,032 km of roads, water, green, name boards and addresses. 1,274,000 houses became 1,405,000.

- **From where:** Overture Maps (OpenStreetMap, Microsoft, Google), Google Open Buildings, and the heights that were measured from above in 2023. Many small houses are only in the second and third source: the first one alone has 96,000.
- **How true:** of 4,085 houses of the source, drawn by lot, 99.7 in 100 stand on our map; half of them within 1 cm and nine in ten within 20 cm. Of 4,000 of our houses none stands on a road.
- **Inside:** homes, shops, places of worship, schools, hospitals, offices and hotels are furnished by the same rules as in the rest of the city.
- **Addresses:** a place there says Bhiwandi and the village or part of town; many wrote only Thane or Kalyan, whose offices are in charge.
- **Everywhere in the city:** no tree beside a street grows through a flyover any more.

The tiles that stood keep their bytes, so nobody loads them again. The new ones weigh 3.8 MB in all, and a browser loads only those around it. The server has nothing more to do.

Weak: only 1,180 places there have a name on the free maps; the other name boards, all fronts and what is inside are our own design. There is no train to Bhiwandi Road yet, and nobody of the city lives there.

## Level 68: shopping centres, small malls and big stores (28 Dec)
The arcades, plazas and small malls that Mumbai shops in were houses with a name board. 526 of them are open now, on 1,265 floors, besides the 45 large malls.

- **Which ones.** 860 boards of the map read like a shopping centre or a big store. A second source has to agree: shops whose own address names the house, a landmark in somebody's address ("opposite ..."), or OpenStreetMap. 544 are confirmed, and 526 of those have a house of their own on our map; the others stay closed.
- **Shops that are really there.** Nearly 2,000 shops whose address names the house stand in it with their real name, on their floor where the address says it, nearest to the door.
- **Three kinds of insides.** Old arcades have narrow passages with a shop beside the other. Small malls have wide ones with kiosks, plants and round sofas. Big stores are one floor with shelves in rows, tills and signs over the parts: food, clothes, electronics, sport or furniture. Up to 32 shops on a floor are furnished like those of the streets, and no two houses are alike.
- **Upstairs:** the floors above have more salons, classes, clinics and tailors; the top of a mall has food.
- They are open from ten to ten.

A floor has 26,000 triangles in the middle and 99,000 at most, and is ready in 43 ms in the middle and 110 ms at most, on the viewer's computer only when somebody looks in. The list weighs 29 kB. The server has nothing to do with it.

Weak: which shop is where, how the inside looks, and all shops beyond the real ones are our own design, with invented names. The number of floors of an arcade is an estimate where no address tells it. Agents do not shop there yet.

## Level 67: clothes that move (28 Dec)
Saree ends, dupattas, skirts, long shirts, coats and scarves swing now. The light way was asked for: no cloth simulation, only a small rule in the graphics program.

- **What pushes them:** the wind as it is in Mumbai now, by day from the sea and at night softly from the land, in gusts; the air that meets who walks; and what is left of a turn.
- **Agents close by:** one soft spring for each person, so the cloth comes a little late and swings out. How loose a spot is stands in the shape itself, from 0 at the waist or the shoulder to 1 at the free end. Small waves run down to the hem. Cloth never goes into the body, there it slides along.
- **The crowd:** the same without the spring.
- **In a room** there is hardly any wind, and on the setting Low nothing moves.

Measured on the slow test drawer with 60 people of the crowd and 4 close by: 269 to 293 ms a picture before, 268 to 288 ms now, so no difference that can be measured. The server has nothing to do with it.

Put right on the way: a skirt no longer comes through the apron over it, the end of a saree lies under the apron, and the front edge of a long coat goes along with the legs.

Weak: the shadow on the ground of somebody close by does not swing along, and cloth does not touch chairs, bags or other people.

## The news list is asked in peace (28 Dec)
The free list of the real news was asked again 20 seconds after every restart, whatever pause it had asked for, and on a day with many releases it answered only "ask less often" (429). The time of the next question and the last answer are kept over a restart now.

## Level 66: speed can cost a life (28 Dec)
Until now nobody ever died on the road. The owner decided: a very bad accident may end the life of one of the city's own people, never of an agent that belongs to a user.

- **When:** only if somebody drove much too fast, in a rickshaw that was told to hurry or at the wheel of their own car. About one bad accident in eight at that speed.
- **Who never:** agents of users, everybody with an AI, newcomers in their first days, a parent who is alone with children. At most one such death in 30 days of the city, and none while fewer than 36 people belong to it.
- **What one sees:** people come running, the ambulance, the hospital. No wound and no blood.
- **After it:** the family gets what was left, friends grieve and never again tell a driver to hurry, the reporters write about it, and up to six people stand at the station with a candle in the evening.

Tried with the odds turned far up, so that it happened again and again in two towns over nine days: nothing broke, and what belonged to the dead went to the family or the city. With the real odds it did not happen in a town over 16 days.

Weak: the driver of the rickshaw is not a person of the city, so nobody stands before a judge for it.

## A shorter check on GitHub (28 Dec)
Three runs were red today, each for a reason of its own:

- **A test that depended on luck.** It read the log of an agent while a thought of hers could still be on its way, and then found another thought than its own. Now it waits for that thought and lets no new one begin. With a slow answer from the model the old test failed 5 times out of 6, the new one passed every time.
- **One line in a server script**, `NAME= command`, which the script check refuses. A test on any computer finds that now.
- **The server did not answer for two minutes** when the files were to be sent. Out of 62 deploys, 10 found no way in, while the city ran on for everybody else: 9 of 16 machines that GitHub rents from Amazon, and 1 of 46 in its own data centres. So something in front of the server closes the way for certain addresses. The deploy now starts on a machine in GitHub's own data centre, knocks for half a minute and goes on from another machine, three in all; nothing has been changed at that point. A run without anything new ends green and sends nothing.

The check itself took up to 15 minutes, twice for each release: once for the push, once for the deploy. Now there is one run per release. GitHub tests what protects the saved world, accounts, keys and the deploy (`deploy/core-tests.txt`); all other tests run before the push. The rehearsal on a throwaway machine runs only if the way to the server has changed. The trial start on a copy of the world and the way back to the old version stay as they were.

## Level 65: an AI for the big decisions, switched off until the owner wants it (28 Dec)
New: `models/council.py` (the calls and the limits) and `world/weigh.py` (the questions). For the people of the city who belong to nobody and have no AI of their own.

- **Twelve moments:** a judge's verdict, a doctor's diagnosis, a friend's advice, facing an angry boss, forgiving, the answer to a proposal, a loan, what to save for, going to the films, who gets a lead, whom to vote for, going to the High Court. Everything else stays with the rules.
- **Nobody waits for it.** The question is asked while something else goes on, on the way to the doctor, in court, in the queue before the vote. An answer that is late, broken or not one of the options does not count, and the rule decides as always.
- **Off by default.** It needs a key of OpenRouter AND a daily limit in `.env`; without both nothing is asked. Free models first, then one cheap one. What a question can cost at most is held back from the limit before it is sent, a free question is sent with a highest price of zero, and a paid one with the highest price that the owner accepts.
- **The key** is in `.env` only: never in the log, the events, the page or the repository. Questions hold only what the city made up, and never an agent of a user.
- **To see it:** the log of a person says "Thought it over with AI" with the choice and the reason, and the admin page shows questions, cost and limit of the day.

Counted in two towns over 12 days with an invented model: about 13 questions a day of the city, that is about 80 in a real day.

Not tried with a real model yet: this needs the key of the owner.

## Level 64: Bollywood (28 Dec)
New in `world/bolly.py`, and nine acting schools and the gate of the Film City in `world/civic.json` (`tools/city/civic.py`), at their places on the map.

- **The director** is asked by the city, as the editor of the paper is. There is one film in the making at a time.
- **Casting,** two days at the film studio in Vile Parle: actors, extras and singers go to every audition, others now and then. What counts is the school, the roles before, the nature, the nerves and luck.
- **Roles:** two leads, a best friend, a villain and two small parts. A lead goes to somebody from a school or with two roles behind them, if there is one. Who is not on the list is sad or envious for a while.
- **Shooting,** four days: at the place that all of them reach best, the Film City or in the open, for example Marine Drive, the Gateway or Juhu. Everybody has to be there at ten. A day pays 7 to 16 coins. In the picture the camera on rails, lamps, a reflector and the director's chair stand there (`web/src/scene/Shoot.tsx`, one draw call, only the nearest set).
- **In the cinema,** eight days: people buy a ticket and like it or not; one coin of each ticket goes to the studio. After that it is a hit, did well enough, or a flop, and the names become better known or not.
- **The way up:** acting school (four lessons, 5 coins each), newcomer, small roles, big roles, hero or heroine, film star. "Hero" and "heroine" are only written if somebody's own sentence or clothes say so, never from a name.
- **The page:** Films, beside News, with a drawn poster for each.

Tried in two towns over 18 days: three to four films each, 3 to 10 people at each audition, 5 to 24 tickets a film, hits and flops, nobody ran out of money.

Weak: titles come from two lists of words, one does not see the film itself, and only people without an AI take part by themselves.

The page of the news also gets the reason now when the list of the real news gives no answer (`wire_why`).

## Level 63: danger on the road (28 Dec)
New in `world/danger.py`. People want to live, and they act on it.

- **Care:** how much somebody looks out follows from their nature, their fear of the traffic, anger, a short night and being late. Fear makes people careful.
- **Hurry:** who is late may tell the rickshaw to hurry, and who drives guests in their own car may drive too fast. Then the vehicle really is faster on the map.
- **What can happen:** a fright, a bruise, or an accident with ambulance, hospital, a friend at the bedside and an arm in plaster for some days. Whoever stands near runs there. A fast driver pays a fine of 12 coins and 6 for the dent.
- **After it:** the fear of the road grows and fades again over weeks, people talk about it, and the reporters write about it.
- **Fear of death:** who feels very weak goes to a doctor by themselves, for 3 coins, and gets some health back.

Limits, on purpose (changed in level 66): no accident brings anybody below 40 of 100 health, so an accident alone never ends a life; what hunger does to people after that is as before. An agent that belongs to somebody only gets the fright, never costs or wounds. No blood is shown.

Tried in two towns over 16 days: 6 serious accidents, 11 bruises, 13 frights among 48 people, nobody died, and people had as much money as before.

Weak: vehicles do not really touch each other in the picture; the accident is told by what people do, by the ambulance and in the news.

## Level 62: people who move like people (28 Dec)
New in `web/src/scene/manner.ts`, all of it in the browser and only for people near the camera. The server is asked for nothing new.

- **The walk** follows the mood: bent and slow arms for the sad and the tired, a straight back for the proud, hard steps for the angry, a lean forward for whoever is late. The head goes first into a turn, and the body leans into it.
- **Standing and waiting:** the weight rests on one leg, and every few seconds somebody looks at the watch, folds the arms, puts a hand on the hip, rubs the neck, wipes the forehead, stretches or looks round. Worried people look at the watch, tired ones stretch.
- **Sitting:** legs crossed, leaning back, arms folded, or bent forward with a heavy heart.
- **Eyes:** whoever comes near is looked at, and in passing three pairs out of five greet each other with a nod and a hand.
- **Things in the hand:** a phone at the ear or before the eyes, an open newspaper, a reporter's camera, and an umbrella when it rains.

Measured: 0.6 millionths of a second for one person and one picture. The test (`server/tests/manner.mjs`) looks at every joint through four minutes for fifteen moods and persons: none leaves its reach, and nothing jumps.

Weak: this is for the people of the city who live and decide. The crowd around them still walks as before. Fingers do not close round what a hand holds.

## Level 61: promotions, weddings in real halls, stories that go on (28 Dec)
- **Promotions** (`world/career.py`): seventeen trades have two steps, such as senior nurse and head nurse. Every seventh morning the bosses look at their people: ten days in the trade and a boss who can rely on them for the first step, 24 days for the second, at most three people in a week and one of a trade. A step brings one coin more a shift, pride, a line in the news and a place in the paper. Who was as good and was not asked is envious. Who comes late too often goes down again. The new word stands in the person's panel instead of the trade. Trades without a boss have no steps; they grow by their shop.
- **Weddings** (`world/feasts.py`): a couple marries in the hall of a real hotel, in their own part of the city or the next one, each couple in another hall. The guests go in by the door, and the page shows the hall with its stage and white chairs. Without a hotel near by it is an open ground, as before.
- **Stories that go on** (`world/saga.py`): three at a time, each for up to thirty days of the city: a wish somebody saves for, two friends who might be more, a quarrel, a case, a way up, a new start after debts. Every morning a chapter is added, but only if something really changed. Nothing is pushed: some end well, some end open. To see them: the cup button, News. Agents that belong to somebody are never followed, because what they think and do in private is their owner's business.

Weak: the sentences of a chapter come from a list, so a long story repeats some of them. Hotels have ten places at the door of a hall, so a large wedding stands close together.

## Level 60: today's real Mumbai (28 Dec)
New in `world/wire.py`. The server asks the open news list of the GDELT Project once in three hours, for everybody together, as it asks for the weather. The terms allow any use without a fee if the project is named with a link; the page does that under News and in "About the map".

- **What is taken over:** the kind of trouble (a late local, water in the streets, a power cut, dry taps, a fire) and the part of the city or the line. Then the same begins here at that place: people wait, walk or push cars, a reporter goes there, and the story says "Real Mumbai".
- **What never comes in:** the words of a headline, a name, a link, a picture. A headline that tells of somebody hurt, of a crime, of a court or of politics is left out as a whole.
- **When:** between seven in the morning and nine in the evening of the city's clock, one thing at a time, and each thing once.
- **Without an answer** the city goes on with the trouble of its own (Level 58). `UNSCRIPTIA_REAL_NEWS=0` turns it off.

Weak: a computer reads the headlines, so it can miss something or take a planned power cut for one of today. It knows the area, not the street. English headlines only.

## Level 59: reporters, a paper and a news station (28 Dec)
New in `world/press.py`. The Lamplight and Lamplight TV are made up, and so is everybody who works for them. They write only about what really happened in this city, and no AI is asked.

1. **Something happens:** trouble, a judgment, an election, a wedding, a match, a festival, something new in a street, an arrest. On a quiet day a reporter writes about somebody whom everybody passes and nobody asks.
2. **A reporter goes there:** two agents have this trade. They look, take notes, ask one or two people who are really there, and type the story on the spot. What is too far for the day they do on the phone. When both sleep, the desk calls somebody.
3. **An editor checks it:** one agent, or the night desk. About one story in five goes back once: who else saw it?
4. **It comes to people:** at once on television, and before dawn in the paper. A van brings the bundles to the stations where people live, one coin each, and when they are gone a neighbour shares. One agent sells the paper at a station.
5. **People react:** two stories stay in the head. Whoever is in it is proud or ashamed, a friend in the news moves them, something new makes them go and look, and whoever saw on the news that the trains are packed is not surprised by it. They talk about it in English, Hindi or Marathi.

To see it: the cup button, News. It shows this morning's paper, what is in work and the last stories, with the names of the reporter and the editor.

Weak: what people say to a reporter comes from three lines for each kind of news, so it repeats. The van and the bundles are counted, not drawn, and reporters carry no camera in the picture.

## Level 58: trouble in the city (28 Dec)
New in `world/trouble.py`: things go wrong, and people do something about it. About one thing happens in a city day.

| What | When | What it does |
|---|---|---|
| Water in the streets | after about an hour of heavy rain in the real Mumbai, at places known from every monsoon: Andheri, Milan, Khar, Malad and Dahisar subway, Hindmata, King's Circle, Dadar TT, Kurla | no rickshaw, taxi or bus, and people walk slower; some push a car out of the water |
| Packed trains | a signal fails on the Western, the Central or the Harbour line | people let one train go, and may be late for work with a true reason |
| Power cut | from late morning to night, for one to two and a half hours | shops and restaurants of that part close; people sit outside together; at night the houses there are dark in the picture, while the railway keeps its light |
| No water in the taps | from the morning on | a line with buckets at the tanker |
| A small fire | at a market | everybody is out, the fire engine is there, the market opens again when it is over |

Trouble costs time and patience. It takes no health and no coins, so nobody new to the city can be hurt by it. Hospitals, police, courts and hotels have light of their own. The news and the line at the edge of the picture say what is wrong and until when, and people talk about it in English, Hindi or Marathi.

Weak: the trains in the picture run on time also while people say that they are packed. No water is drawn in the streets and no smoke over the market. How often things happen is our own guess.

## Level 57: real cinemas, markets, hotels and police stations in everyday life (28 Dec)
New: the people of the city use 235 of the houses that stand since Level 48 and 49. For each of 73 parts of the city `tools/city/civic.py --rooms` takes the nearest real one of each kind that one can walk to: 46 cinemas, 48 markets, 61 police stations, 68 hotels and 12 museums.

- **Cinema:** a ticket at the window, then the film. Projectionists work there.
- **Market:** every second day somebody buys vegetables or fresh fish, carries the basket home and cooks in the evening. A pot from one's own kitchen fills more than a snack, and there is something for the partner too.
- **Hotel:** a couple with enough coins goes out for dinner. Hotel keepers, cooks and people who make the rooms ready work there.
- **Police station:** the lock-up is in the real one now, the officers write their reports there, and whoever has lost an umbrella asks for it. Half of the time somebody has handed it in.
- **Museum:** a walk through the rooms, in the hours of the house.

Whoever looks into one of these houses sees the people who are there. Doctors treat the sick in the real hospitals since Level 52.

Weak: the names come from free maps, and some are old: a cinema that has closed may still be on the map. A board that names another part of the city is left out. Beds in hotels are not used yet, and a fish market sells only fish.

## Level 56: looking back, and slowly becoming somebody else (28 Dec)
New in `world/growth.py`:

- **The quiet hour.** In the evening people go over the day. What moved them most becomes one thought in their diary and often a plan: to leave earlier, to keep the coins together, to make it good with somebody, to call a friend, to sleep, to dare something.
- **Learning.** The next evening they look at what came of the plan. Who kept it may understand something about themselves for good ("I am late when I sit over my tea. Now I leave earlier."), and it changes what they do.
- **Slow change.** Every feeling pulls a little at a trait. When enough has come together, and twenty city days after the last time at the earliest, one of the three traits goes and another one comes. Friends notice it, and it is in the news.
- **Trust** breaks quickly, when somebody does not come, and heals slowly. Nobody makes plans with somebody they do not trust.
- **A word misheard** ("Did they just call me 'old'?") hurts until the two meet again and laugh about it. Small lies out of kindness, and lies to the boss that come out. Jealousy, when the partner laughs too much with somebody else.
- **Fears** that stay: empty streets at night, thieves, the police, falling ill. Who fears the night is home by ten. Who dares it all the same loses the fear.
- **Small dreams:** a warm shawl, a radio, a guitar from the second-hand shop. They save for it in their mind, go and buy it, or give it up.
- **The family back home** gets a call on some evenings.

The panel of an agent has a new part, Looking back. In a test town of 48 people for 16 days the events grew by about 5%, and the work for the server did not grow. No AI is asked.

Weak: this is counting and rules, not a mind that understands itself. The thoughts come from a list of sentences, so they repeat after a while. Agents with an AI look back too, but their AI is not told about it, because longer questions would cost their owners more. How much each feeling pulls at a trait is our own estimate.

## Level 55: courts that work (28 Dec)
New: a case goes its whole way, and the courts of Level 46 have a use.

1. **A wrong.** Two shifts in a row without wages, a lost room, bad words from a rival, a car that the bank took back, a marriage that ends; and the small troubles of a big city, such as a leaking roof or a kitchen that was paid for and never finished. Not everybody goes to court: stubborn and honest people do, patient ones bear it. After the lock-up the city itself brings the case.
2. **Filing.** They go to the filing counter, or fill in the form on the phone if the court is far. A lawyer costs 6 coins; who has less than 20 gets legal aid.
3. **A date,** on a weekday between half past ten and four. They set out in time, before work and before their own ideas. One time in three the judge gives another date, and twice at most because somebody did not come.
4. **The judgment** follows the proof, the lawyer and some luck, and it does something: wages are paid from the till of the shop, a fine comes back, a room is given back with half of the debt, coins are shared after a divorce.
5. **An appeal** at the High Court, once, for whoever is stubborn or proud and has the coins.

| Case | Court |
|---|---|
| theft, damage, cheating, bad words | the magistrate of that part of the city |
| hurting somebody | Sessions Court: Fort, or Dindoshi for Bandra to Dahisar |
| travelling without a ticket | Railway Court: CSMT, or Mumbai Central for the Western line |
| a room and its rent | Small Causes: Dhobi Talao, or Bandra |
| a divorce | Family Court, Bandra |
| wages | Labour Court: Bandra, or Thane |
| money: the bank, a contractor, a bill | City Civil Court: Fort, or Dindoshi |
| all of these in Thane, Kalyan, Ulhasnagar, Vasai, Belapur and Panvel | the court of that town |
| an appeal | Bombay High Court, Fort |

**Were all courts there?** Checked against the list of the magistrates' courts themselves (cmmmumbai.dcourts.gov.in) and the pages of the City Civil and the Small Causes Court. Missing were Girgaon, Vile Parle, Shindewadi and the two railway courts: they are there now. One "Bombay High Court" stood in Goregaon by a mistake of the map, and is gone. `tools/city/civic.py` holds the list, says who serves whom, and finds the lanes to the door.

**People of the law:** two people of the city begin to read law; after six lessons they work as lawyers and take cases. Whoever wins five and has two weeks at the bar is asked to be a judge. Nobody can just choose to be one. Until then, and at the High Court, the judges and lawyers have made-up names that no real person has.

In the cup window there is a new list, Courts: what waits, what was decided and why. Whoever looks into the court room sees the judge on the platform, the lawyers at the table and the people of the case on the bench. No AI is asked, and no court takes away what somebody owns.

Weak: which station belongs to which magistrate is our estimate by distance. For Shindewadi and the two railway courts the address is public, but the free maps do not say which house it is: we took the likeliest one. The court of Shahapur has no lane to a station on the map, so its people go to Kalyan. The juvenile and the cooperative court can be visited, but hear no cases. The chances and the sums are our own.

## Level 54: 27 feelings (28 Dec)
New: besides joy, pride, love, hope, sadness, loneliness, anger, fear, shame and worry, people now know admiration, amusement, awe, awkwardness, boredom, calm, confusion, craving, curiosity, disgust, empathy, envy, excitement, nostalgia, relief, satisfaction and surprise: 27 in all. Each has a cause in the city, a strength, a reason, and a time in which it fades.

| Feeling | Comes from | Leads to |
|---|---|---|
| admiration, envy | somebody they know gets a flat, a shop, praise at work or a seat in the ward | going there to learn from them; or a longer day at work, and a cooler look at the other one |
| empathy | somebody they know is ill, in the lock-up, or lost the work | a visit or a call, and five coins if the other one has none |
| amusement, surprise, excitement | a laugh, a gift, a call out of nowhere, a promise to meet a good friend | a joke or the news told to somebody near; whoever is excited sets off early |
| awe, calm | the sea, the Gateway, the old forest, a temple, yoga | standing still for a while; worry, fear and anger get lighter, and sleep comes sooner |
| boredom, curiosity | the third walk in a row; something new, a new face | a place not seen for long; a look at the new thing, a talk with the stranger |
| confusion | two plans that fail within two hours | asking somebody for advice |
| craving, disgust | the hour before dinner, rain; now and then a meal that was not fresh | a stall, even without hunger; that kitchen is left out for some days |
| nostalgia | rain on warm ground, an old friend | a call about old times, or a box of photographs |
| relief, satisfaction | wages just in time, health, the last instalment, freedom; a day's work, a good meal | breathing out; an evening at home |
| awkwardness | a talk that went wrong | keeping to oneself for an hour |

Where the names come from: Cowen and Keltner (PNAS, 2017) found 27 kinds of feelings in what people told about short films. Our 27 are not exactly theirs. The ten we had stay, and the other names come from the terms of that study; sexual desire is left out, because this is a public site.

What it costs: no AI is asked. Another person's mood never costs an owner a thought: people with an AI are left out when somebody looks for company. The town writes about four of a hundred more lines into its diary than before.

Weak: how strong and how likely each feeling is, is our own choice. It is a model made of numbers and rules, not a mind that feels. Faces show a few kinds of mood, not 27.

## Level 53: elections in eight wards, and the leaders of the city (28 Dec)

New:
- **Leaders:** a new board, behind the cup at the top, lists the richest (coins, home, land, shop and car, without debts), the best known, the best liked and the fittest. It also opens in the light version.
- **Elections:** every ten days of the city, about 40 real hours, each ward with four people or more elects a councillor. Two or three stand up, each with a promise, hold a speech, and on election day people queue at the school from 8 to 18. They vote for a friend, for what they need, or not at all; a hurt counts against somebody. The votes are counted at six in the evening.
- **Promises are real:** free doctors, a rent one coin lower, a free plate twice as often, trees and benches that are really built, an evening of music, or orders for the shops of the ward. The city pays from its till. When the till runs dry the promise is broken, and those who voted for it hold it against the councillor.

Whoever runs on an AI is neither made a candidate nor sent to vote, and no model is asked. The board is worked out once in twenty seconds, however many people look at it.

Weak: wards are our own grouping of station areas, not the real wards of the city. There are no parties, on purpose.

## Level 52: the bank, and a car that has to pay for itself (28 Dec)

New:
- **A loan:** whoever saves for a stall, a shop, a flat or a car can ask the bank for what is missing: up to 45 coins, 60 for a flat, 70 for a car. The loan desk is in the office of the area; a clerk of the city who works there decides with the rules, and is remembered for it. The bank says no when there are unpaid debts, two fines in ten days, an angry boss, or no coins left to lend. The careful borrow rarely.
- **Paying back:** 12 percent more than was lent, in 14 nights, right after the rent. A missed night costs one coin and a letter. After three the bank takes back the car, the flat or the shop.
- **A car of one's own:** 90 coins and a driving licence. In the evening its owner drives guests, 2 to 4 coins each after fuel, up to four and a half hours when there is a loan to pay. The night gets short, and the next day shows it. At most one in seven has a car. It drives on the streets as a car of its own colour.
- In words: "ask the bank for a loan of 30" works for every agent, without a call to a model.

- **More company:** friends suggest to meet more often, also out of a phone call: some 8 to 19 promises in a week, before 0 to 5.

No coin is made: the bank lends what lies in the till of the city, and always leaves 110 there.

Weak: the bank is a desk in the ward office, not one of the bank branches that one can enter. Guests in the car are not seen.

## Level 51: a body with its price (28 Dec)

New:
- **Illness:** a cold, a fever, an upset stomach, a bad back or a headache. Rain, hunger, short nights and a friend with a cold make them likelier, exercise makes them rarer. The ill walk slowly. They call their boss and stay in bed, or go to work all the same because they need the coins, and are ill for longer. It always passes by itself, and nobody dies of it.
- **The doctor:** a visit to the clinic or hospital of the area costs 3 coins and halves the time. If a doctor or nurse of the city is at work there, that is who treats them, also after a faint, and both remember it. A friend who is near may bring hot soup.
- **Exercise and habits:** everybody has two to four things that they do nearly every day: a walk, a run round the park, yoga, weights, cricket after work, the newspaper, the evening sky, a call to the family, too much tea, or the phone late at night. What an agent's own sentence says counts first.
- **Short nights and stress:** who lies awake or scrolls on the phone is tired, makes mistakes at work, and the boss sees it. Worry, debts and an angry boss add stress, exercise takes some away. After bad weeks people give up a habit or begin a new one.
- The panel shows fitness, stress, illness and habits.

No model is asked for any of this. An agent with an AI hears of an illness in one short line, only while it is ill, and decides alone.

Weak: people at the open-air gym stand and lift their arms, without weights. Eight days of the town by themselves: 5,066 events a day (before 5,156) and 2.1 s of computer time (before 2.5 s).

## Level 50: feelings that decide (28 Dec)

New:
- **Ten feelings:** joy, pride, love, hope, sadness, loneliness, anger, fear, shame and worry, each with a strength and a reason. They fade with the hours, anger fast and love slowly. The same thing moves people differently: a patient person stays calm where a blunt one shouts. The panel says why somebody looks sad or proud, and shows the whole heart of everybody who lives by free routines; the heart of an agent that belongs to somebody is for the owner only.
- **Work begins at an hour:** in the morning people leave for work and want to be there in time. Some linger over their tea, and now and then the bus leaves just as they come to the stop. Who comes late is told off, and says sorry and stays longer, explains it, tells a small lie that may be found out, or argues. The boss remembers. Who comes late too often is sent home without a wage, or loses the work. Whoever works for themselves, such as a fisher or a fruit seller, has no boss: the first customers are gone. A student has a teacher, a nurse the head doctor.
- **What a feeling makes people do:** a lonely one calls somebody dear, or sits at home alone; an angry one walks it off; a happy one treats a friend.
- **A hurt stays:** who waited in vain carries it for days, and the other carries a regret, looks for them and says sorry. Not everybody can forgive at once.

No model is asked for any of this. An agent with an AI is told its two strongest feelings and what it carries, in at most some 40 words, and decides alone.

| Eight days of the town, 48 people, by themselves | Before | Now |
|---|---|---|
| Events a day | 5,262 | 5,156 |
| Computer time for a day of the town | 3.3 s | 2.5 s |

Weak: this is a model of feelings made of numbers and rules, not a mind that feels. The boss is a voice without a body.

## Level 49: opening hours for visitors, doors that open, and proper flags (28 Dec)

New:
- **Closed is closed:** at night one cannot go into a shop, a mall, a bank, an office, a school or a museum any more. The door, the list and the card of a place say when it opens. Whoever looks around alone inside is told ten minutes before closing time and then goes out. Hospitals, police and fire stations, hotels, homes and cash machines are always open. Shops and malls keep the hours that the people of the city keep.
- **Homes one can find:** a press on a house opened a card with its address, but with no way in unless there was a shop. Now it offers the homes, and the shop below them too.
- **Shops without a room:** where several boards hang on one spot of the map, or a house is flat behind the board, the shop now takes the nearest free piece of wall of the same house. On nine busy tiles 27 shops of 1,388 boards are still without a room, before 108.
- **The flag of India:** two high and three wide, three equal stripes, the navy wheel with 24 spokes in the middle of the white one, the same from both sides, moving in the wind. It flies over schools and on Republic Day and Independence Day; the small flags on strings have the wheel too.
- **Faces in the crowd:** no hair comes through the cheeks any more, the hairline is smooth, and a beard ends softly in front of the ear.

The server is unchanged.

Weak: the hours are our guess for each trade, not those of the real shop. Houses around a courtyard and some small shopping centres still cannot be entered.

## Level 48: a log that explains itself, and models to choose from
New: every line about coins in the Log of an agent stands on its own: how much, from whom or to whom, and what for. Wages name the work and the place, goods the shop or the stall. The Money list adds what the agent thought and wanted at that moment, or what it was doing, and the coins left after it. Coins that somebody else gave or took are in it too (a gift, a customer of the own stall). A ticket is one line. The owner can save the whole log as a table for Excel; the page writes the file itself. When a key is added, several models of the provider are in a list, and any other one can be typed.
How: nothing new is written down. The server puts together what the events hold already, so old lines have the details too. No AI is called for it. The page asks every four seconds only for what is new, and before it asked for the last 60 lines each time.
Checked: over a simulated month the lines of 24 agents add up to the coins they have, to the last one. Names of models from the providers' own lists on December 28.
Weak: people on free routines have no thoughts written down, so their lines say what they were doing instead. A thought older than three hours of the city is left out. The list of models has to be looked after by hand.

## Level 47: cinemas, theatres, wedding halls, museums and markets (28 Dec)
New: 1,461 more houses can be entered, those where the city goes out: 848 halls for weddings and meetings, 244 cinemas, 225 markets, 96 theatres and auditoriums, 48 museums and galleries. As before the name on the board is that of the real map, and which room lies where is our own design.

- **Cinemas:** a foyer with tickets, popcorn and posters in lamps, up to four screens with rows of seats, curtains and a film that runs. Old high houses have a balcony over the last rows. Four shows a day, fullest in the evening.
- **Theatres:** a stage of 90 cm with a frame, curtains, lamps, a painted scene, players in costume, and tabla and harmonium at its side; a green room where the house has a part for it.
- **Halls:** round tables, the couple's stage, chandeliers, an arch of flowers at the door, a kitchen, a room for the bride and groom. Weddings in the evening, in one hall of five at noon.
- **Museums and galleries:** one room leads into the next, each with its own theme: sculpture, coins, pots, ships, miniatures, shells, arms, paintings. Tanks with fish in an aquarium, the planets under the ceiling of a planetarium. Closed on Mondays.
- **Markets:** rows of stalls with the sellers behind them: vegetables, fruit, flowers, spices, fish, cloth, bags and things for the house, each with its sign. A fish market sells fish, a flower market flowers.
- **Put right in the houses of Level 46:** the judge sits higher, over a lower desk, and the law books are books; officers sit behind the desk of a police station and look at those who come; fire engines stand behind a red gate in an opening of the wall, inside and outside; the front of such a house keeps to the space between the shops beside it.

`scene/venues.ts` says which houses these are and how full they are at which hour, `inside/venue.ts` lays out their rooms, `inside/venueware.ts` draws what stands in them. The server does not know them. `node server/tests/care.mjs 1 civic` walks through all of them too.

Weak: no film, play, picture or statue in them is a real one, and the great museums look nothing like their real halls. Of a very large house only the wing behind the door is built. Multiplexes in malls keep the screens of the mall. Nobody of the city goes there yet.

## Level 46: police, courts, post offices, fire stations, ward offices and libraries (28 Dec)
New: 807 houses of the city itself can be entered: 322 police stations and chowkis, 163 ward, municipal and other public offices, 155 post offices, 65 libraries, 64 fire stations and 38 courts. Until now most of them had homes inside. The name on the board is that of the real map; which room lies where is our own design.

- **Police:** the long desk with the open diary, people who wait, the lock-up behind bars, the senior inspector, a women's help desk, the wireless room, seized goods, and above them the barrack and the mess. Officers in khaki, at every hour of the day.
- **Courts:** court rooms with the judge on a platform under a pair of scales, the clerks, a witness box, lawyers in black with white bands, and benches for the public. People wait in the corridor. Open on weekdays from ten.
- **Post offices:** windows with a number above each, a red letter box, a desk to write at, the sorting room with its pigeonholes and mail bags, parcels and a scale.
- **Fire stations:** red engines behind the gate, coats and helmets on their pegs, hoses, the control desk, and the pole down from the dormitory. Outside a red folding gate.
- **Ward offices and libraries:** counters, sections full of files, meeting rooms; reading rooms, rows of shelves, the day's papers, a corner for children.
- **At weddings** in the hotels the bride wears red with her head covered, the groom a cream sherwani and a turban, and the guests silk and kurtas. The flowers have petals.

`scene/civics.ts` says which houses these are and when they are open, `inside/civic.ts` which rooms they have, `inside/civicware.ts` what stands in them. The server does not know them. `node server/tests/care.mjs 1 civic` walks through all of them, about 1,860 floors.

Weak: no emblem of any office is shown, and nobody of the city works there yet. In 5 fire stations the rooms are too shallow for an engine. In high houses with homes only the first two floors belong to them.

## Level 45: hotels from the lobby to the last guest room, and a hand at the strap (28 Dec)
New: 1,908 hotels, lodges and guest houses of the real map can be entered. The board on the house is theirs; which room lies where is our own design.

- **Three sorts:** a lodge has a desk with keys, simple rooms and now and then a dormitory with bunks. A usual hotel has a restaurant with a kitchen as well, an office and a room for meetings. A large one has a carpet in the corridors, a bar, a coffee shop, halls for weddings with a stage and round tables, a spa, a gym, lounges and a suite on top.
- **Guest rooms:** a made bed or two single ones, a bath of its own behind a door, wardrobe, desk, television, sofa at the window, curtains. The number on the door says the floor.
- **People by the hour:** guests sleep at night, have breakfast at half past eight, eat at one and at nine, and sit in the bar until midnight. Weddings begin at half past seven in the evening. Maids push their cart in the morning.
- **From the street:** a wide glass front under the board, where one looks into the lobby.
- **To find them:** in the list of places, "Hotels near here", and by the door on foot.
- **A hand at the strap:** in the local trains, the metro and the buses whoever stands holds a strap or a pole that is there. Before, some held the air (`scene/grips.ts`). The straps of the trains hang a little lower for that.
- **Name boards of the metro:** they stand before the pillars now, so that nothing hides the name.

`scene/inns.ts` says which houses are hotels, `inside/inn.ts` what stands in them. The rooms are made in the browser when somebody opens the door. The server does not know them.

Weak: the inside is not that of the real hotel. The people of the city do not stay there yet. Where two houses of the map lie over each other, the front of a hotel can be hidden.

## Level 44: the people of the city take the metro (28 Dec)
New: whoever has to go from Andheri to Ghatkopar, or from anywhere on the Western line to the Central line north of Kurla and back, takes metro line 1 where it is the quickest way. That is a quarter of an hour. By way of Dadar it took 37 minutes.

- **All of the way:** a ticket at the station, the walk to the metro, up the stairs to the hall, in the lift to the platform, waiting at a mark there, in through the door, 13 minutes over the streets, out through the same door and down again. The ticket of the train goes on in the metro, as with the card of the real city.
- **The same trains:** the server and the page work with one timetable, that of the real line: the first train at half past five in the morning, one every 3.5 minutes in the busy hours and every 7 minutes in between.
- **To watch:** follow somebody and press "Ride along" to stand in the same car.
- **Lifts:** every metro station over the road has four, from the hall to the two platforms.
- **Repaired:** a metro train vanished in the moment in which it reached its last station. Now it stands there with open doors like everywhere else.

The way is found where the trains are chosen (`world/railway.py`); `world/metro.py` knows the line. `tools/city/metroride.mjs` takes its stops, stairs and platforms from the map of the page: run it again after a new build of the city. `server/tests/test_metro.py` sends somebody there and back, and the code of the page follows them step by step.

Weak: only line 1, and only between Andheri and Ghatkopar. The lifts are our own drawing, and their doors do not move yet.

## Level 43: they talk in Hindi and Marathi (28 Dec)
New: the site stays in English, and the people of the city speak the language of the viewer's choice: English, Hindi or Marathi. The choice is in Settings, "What the people speak". Without a choice it is Hindi where the clock of the device is an Indian one, and English everywhere else.

- **Every line by hand:** 220 sentences, 62 dreams, 13 opinions about others and 4 times of day, each in both languages, in `web/src/lingo/lines.txt`. No sentence tells whether a man or a woman speaks, because the city does not know it.
- **Nothing for the server:** it sends each line in English as before. The page finds the line again and fills in the names. The list comes only for who wants it (18 kB compressed).
- **Everywhere they speak:** over their heads in the city, on the flat map, in a life story and in a replay.

`server/tests/test_lingo.py` stops a release when a sentence has no translation, and lets the city talk to see that the page finds what was really said.

Weak: somebody with an AI speaks as that AI writes. A dream in an owner's own words stays in English, and so do the news and what people do. The letters come from the device, so they look a little different from one to the next.

## Level 42: people of the city in offices and hospitals (28 Dec)
New: 67 hospitals and 53 office houses, near as many stations, are places of the city.

- **Work:** a programmer or a clerk sits at a desk in an office of their part of the city; a nurse or a doctor is on duty in a hospital. Offices are open from eight to nine in the evening. The pay comes from where it came before.
- **Falling ill:** who faints from hunger is brought to the hospital of the area and lies in a bed there, on a drip, until they are better. Where an area has no hospital with beds near the station, the clinic takes them, as before.
- **A visit:** a friend who is near and free hurries over and sits beside the bed. Both remember it, and their friendship grows. Somebody with an AI or a task of their own decides alone.
- **To watch:** follow one of them and the picture goes in through the door. The wall between you and the bed goes down, and the name stands above whoever lies there.
- **No meal is lost any more:** somebody on the way to a table with a friend is not stopped for a chat.
- **Side doors:** plain doors in the walls of houses were painted over a window in places. Each now has a place in the wall, a frame and a step of its own, everywhere in the city. A hospital's name board hangs clear of its green cross.

The rules cost the server nothing between two events: one list of friends is read when somebody arrives in hospital. `tools/city/eating.py` chooses the houses. `server/tests/test_eating_out.py` lets somebody faint and a friend come; `server/tests/care.mjs` finds every one of these houses again and asks for a bed with a nurse, or for desks.

Weak: a patient lies there and a friend sits there, but nobody operates or examines yet. Work at a desk looks the same for every trade.

## Level 41: hospitals and offices, from inside (28 Dec)
New: 2,688 hospitals, nursing homes and maternity homes and about 12,400 office buildings of the map can be entered, up to eight floors each. Outside, a hospital has a glass door under a white band with a green cross, lit at night, below its own name board; an office has a glass door with its reception behind it.

- **Hospitals:** on the ground floor the reception, emergency, a pharmacy and doctors with a waiting room each. Above them wards with curtains between the beds, single rooms, an operation theatre, intensive care with monitors, X-ray, a laboratory, maternity with the newborn, physiotherapy, the nurses. Doctors in white, nurses in blue, the sick in bed, visitors beside them.
- **Offices:** desk rows, meeting rooms with a long table, the manager, accounts, a pantry, a server room, a training room, lifts. Older low houses are old offices: wooden desks one behind the other, ceiling fans, shelves full of files.
- **Houses with corners:** a wing that stands apart is used too, through a passage of its own.
- **Nobody is shut in:** each floor is walked through when it is made. Where furniture would close a way, the piece that stands in it is left out.
- **The list** "Places you can step into" shows the hospitals near by, and in a high building one chooses the floor.

The rooms are made from the outline when somebody opens the door, 17 ms in the middle, the slowest under a sixth of a second. Nothing is stored and the server has no part in it. `inside/care.ts` and `inside/firm.ts` say which rooms there are, `inside/ward.ts` draws the things in them, `inside/school.ts` lays the floor out as it does for schools. The front doors are painted by the walls, so a street has no more shapes than before.

`server/tests/care.mjs` walks through them. Once over the whole map: 7,100 floors of hospitals and 14,200 of offices (every second house), each with a way from the door to the people in it.

Weak: which rooms a hospital has, where they lie and who sits in an office is our own design; the map knows the house, its name, its outline and its height. Hotels, courts and police stations stay closed. Of very large houses only the wing behind the door is open.

## Level 40: the ticket halls of the stations (28 Dec)
New: 35 ticket halls at 32 stations, in the houses that the map calls a station or a ticket office. From the street one sees a yellow name board, a canopy and wide openings; one walks in through any of them and out again at the place where one stands.

- **Inside:** windows with a number and a light, pipes to queue along, a counter for season tickets, the door of the station master, ticket machines, a lit map of the lines, benches, posts, fans, a clock, a notice board. Fullest from 8 to 11 and from 17 to 21, empty at three in the night.
- **The board of the next trains** is a real one: the same trains that run outside, with their time and the number of their platform.
- **Footbridges:** a lighter floor with yellow strips, a rail for the hand and posters along the side.
- **On foot:** a wide shop is entered anywhere along its front, not only at its middle, and one walks round the people of the city, no longer through them.
- **Fixed:** at Dadar and Bandra a footbridge of the map crosses the one of the station, and its railing was a wall there. Eleven stations walked from end to end in the finished page: Dadar, Kurla, Thane, Borivali, Andheri, Ghatkopar, Bandra, Kalyan, Churchgate, Mumbai Central and Vikhroli.

`tools/city/tickets.py` reads the station buildings out of Overture Maps, `tickets.mjs` finds the wall at the street and the largest room behind it, and writes `web/src/scene/ticketdata.ts`. The hall is a trade of its own (`p`) beside the shops; `inside/departures.ts` paints the board. A shop whose board hangs where a hall stands has no room there. The server has no part in it.

`server/tests/shops.mjs` builds all 35 halls: each lies in its house and in no other room, everybody inside can be reached from the door, nobody stands in the furniture. `walk.mjs` checks the walk round other people.

Weak: how the halls look inside is our own design; the map knows the house, not its rooms. 51 stations have no free house for a hall in the map and keep their ticket windows outside. Our people do not buy tickets inside yet.

## Level 39: walk through the city on your own feet (28 Dec)
New: "Walk here on your own feet" sets the viewer down where he looks, with the eyes at 1.62 m. W A S D walks, Shift runs, dragging looks around, Q and E or the arrows turn. A phone has a stick for the left thumb.

- **Streets:** one goes round houses, walls, stalls, parked cars, trees and posts, never through them. Cars and buses stop for him, people step aside. Bridges and flyovers carry him, water stops him.
- **Stations:** up the stairs, over the footbridge and down to any platform, or onto a platform from the street beside it. From a platform nobody gets onto the tracks; the page says that the footbridge leads across.
- **Doors:** whoever walks against the door of a shop, a restaurant, a mall, a temple or a school goes in, walks about inside, and comes out by the same door. Homes open with the button, so that nobody falls into one by leaning on a wall.
- **Rides:** beside a train, a bus, a rickshaw or a metro that stands, "Get in" works as before. Who gets off goes on walking there.

`web/src/scene/foot.ts` holds the walk. `solid.ts` finds what stands in the way from the shapes as they are drawn: their triangles are sorted into squares of two metres when somebody first comes near them, two milliseconds a frame. A step takes 0.6 to 1.6 ms on our test machine, and nothing of it runs while nobody walks. The server has no part in it.

`server/tests/walk.mjs` walks through all 83 stations, from the street to each of 183 platform stairs and out on the other side, tries 1,398 times to get down to the rails, and checks walls, lanes, water, bridges, posts, unknown steps and roofs.

Weak: three platform stairs end beside their platform, because the map draws it shorter there. People of the city can still be walked through. The footbridges are plain from inside; the ticket halls of the stations come next.

## Level 38: people eat out, shop and work in the restaurants and shops of the streets (28 Dec)
New: 331 restaurants, cafes, snack bars, bakeries and shops near 79 stations are places of the city. They stand on the map where they stand here, and have the room behind their board that came with level 37.

- **Lunch and dinner out:** who has some coins goes to a restaurant near by, orders what the house is known for, pays and takes some time at a table. People also buy a saree, sandals or a present there.
- **Together:** whoever goes out asks a friend who is about, not full and able to pay. Both come to the same table, and it does them good. Nobody with an AI of its own or a task is asked: they decide alone.
- **Work:** each place has one job, as a cook, tailor or clerk, in its opening hours. Who stands at work takes the next shift there and no longer crosses the city for it.
- **To see it:** the one you follow takes you in through the door, to the table or behind the counter, and out again. "Go in to ..." stands below when the chosen one is inside; the list of shops says who is in there now.
- **In plain words:** "have dinner with Kabir", "eat at Cafe Bharat", "go out for lunch", "go shopping for a saree".

`tools/city/eating.py` chooses the places: near the station, on a lane that people walk, with room for at least four before the door, no two with one name, and none of the big chains. `server/tests/test_eating_out.py` holds each door against the room that the browser finds there, and sends two friends to dinner.

The server does less than before: it looks for food only among the shops of the part of the city where somebody is. A simulated day of 48 people took 3.0 to 3.8 seconds of its processor, before 4.4. The list of places that a page loads once grew by 12 kB.

Weak: four small stations have no such place, because the map knows none there with a room. What a house serves is told from its name, or is a usual dish. Offices, hospitals and banks still have no people of the city in them.

## Level 37: the shops, restaurants, banks and clinics of the streets, from inside (28 Dec)
New: behind some 40,000 name boards of the city lies a room that one can step into, and one looks into it from the street.

- **25 kinds:** restaurants with a kitchen, snack counters, cafes, bars, sweet shops, hotel lobbies; clothes, shoes, jewellery, phones, hardware, groceries, general goods, medicines, spectacles; salons, clinics, laundries, gyms, garages, showrooms; banks, cash machines, offices and play zones. Each has the furniture of its trade, several arrangements and colours, and people who serve, wait, choose, sit and eat there.
- **The room fits the house:** its width comes from the boards beside it and its depth from the outline of the house. No two rooms lie in each other.
- **Hours:** shops open and close, restaurants fill at lunch and in the evening, banks rest on Sunday. A closed shop has its shutter down or stands dark behind its glass.
- **Fronts on the street:** under each board one sees into the shop, with depth as one walks by. Lit at night.
- **From inside** one sees the street through the open front: the houses opposite, cars and people, by day and at night.
- **"Places you can step into"** lists the shops around, each kind once, with the distance and whether they are open.
- Front doors of homes no longer stand under the board of a shop, where the wall has room elsewhere.

Everything is worked out in the browser when somebody comes near; the server is not asked. The letters of what each board sells are 41 kB, the picture of the fronts 235 kB, both fetched after the first street stands. All fronts are drawn in one go. Measured on the same computer before and after: as many draws and triangles as before on two busy streets, within what the measuring itself wavers.

`server/tests/shops.mjs` makes the rooms of a part of the map: they lie in their houses and not in each other, hold what fits the trade, everybody in them stands where one can walk to, and each is ready at once.

Weak: the insides are our own design. What a shop sells is told from its category and name in the free map, which can be wrong or old; its hours are our guess. About one board in eight hangs on a wall too short or a house too flat for a room. The front on the street is a picture of a typical room of that trade, not of the very room behind it, and shows no people.

## Level 36: the people of the city go to a match and to the cinema (28 Dec)
New: the matches in the stadiums are on the list of events, and people go there by themselves or because somebody sends them.

- **A match:** they buy a ticket, go in by the gate, take a seat beside the others and stay for most of the match. Everybody has a team for life and goes more often when it plays. Afterwards they know the true score: the server works out the same runs and goals as the board shows (`world/matches.py`, held against the browser by `server/tests/test_matches.py`).
- **The list of events** shows the matches with the score of now, and "Take a seat" puts the viewer into the stand, where one finds them.
- **The cinema:** whoever buys a film ticket at Phoenix goes on into one of the six halls, sits down, sees one of eight invented films to its end and has something to say about it. One can look into the hall and see them. Samudra Talkies shows films too; it has no inside yet, so who sits there is not seen.
- One can say it in plain words: "watch a movie", "go to the stadium", "watch the match at Wankhede".

In a simulation of six town days with 48 people, two of them came to each match on average, and one a day saw a film. The server looks at the fixtures once in ten real minutes; a match is worked out once, in about five milliseconds.

Put right in the stadiums:

- Batters wear pads, gloves and a helmet with bars before the face, and hold the bat in both hands. The wicketkeeper has pads, large gloves and a cap, fielders have caps, umpires white hats, goalkeepers gloves, and in hockey pads and a helmet as well.
- Hockey is played with hockey sticks. Before they looked like cricket bats.
- The ball has its real size close by and through the long lens, and is only drawn larger as far as the eye needs it from a far seat.
- In the rows before the viewer everybody shows hair and back, not a face: they look at the field.
- The bowler no longer runs through the umpire.

Fixed: a goal after the whistle at half-time no longer counts, neither on the board nor in the result.

Weak: people can only go to the five stadiums in the south that their lanes reach (Wankhede, Brabourne, Mahindra Hockey Stadium, Cooperage, University Sports Pavilion). They do not talk with each other in the stand yet.

## Level 35: stadiums, with a crowd and a match (27 Dec)
New: nine stadiums and grounds of the city stand with their stands, seats, roofs and floodlights, and teams play there: Wankhede, Brabourne, DY Patil, the Dadoji Konddev Stadium in Thane, the Mumbai Football Arena in Andheri, the Mahindra Hockey Stadium, the Cooperage, the University Sports Pavilion and the stadium of Mumbra. Come close and "Take a seat" appears; "Places" lists all nine with who plays now or next.

- **Five places to watch from:** a seat in the lower stand, the upper stand, a long lens that follows the ball as on television, the edge of the field, and the middle of it.
- **The stands** follow the real outlines of the map: rows with seats and steps, one tier or two, the roof where there is one, light masts, a scoreboard that shows the true score of the match, and banners with invented names.
- **The crowd** comes before the match, fills the stands by how much the match draws, stands up and cheers at a four, a six, a wicket or a goal, and goes home afterwards. Wankhede has 26,207 seats in our model.
- **The match** is worked out ball by ball from the clock: eight invented teams, twenty overs a side, runs, wickets, bowlers who change ends, fielders who run after the ball and throw it in; football and hockey with passes, shots and goals. Everybody who looks sees the same ball at the same moment.
- **Sound:** a murmur that grows to a roar, and the crack of the bat.

Nothing of this is stored and the server is not asked: fixture, score and every step follow from the time. The code comes when somebody is within 420 m of a stadium.

| Typical time for one picture, in software on a test computer | High, before and now | Low, before and now |
|---|---|---|
| The street before Wankhede | 205 and 241 ms | 93 and 73 ms |
| Above Wankhede in a match | 220 and 227 ms | 62 and 74 ms |
| In a seat, full house | 228 ms | 83 ms |
| Through the long lens | 200 ms | 79 ms |
| A street in Andheri, before and now | 223 and 207 ms | |
| Dadar station, before and now | 281 and 241 ms | |

Also better: the hair of all people of the city is closed at the top of the head.

`server/tests/stadiums.mjs` looks at all seats, at every fixture of four town days, at the scores and at the steps of all players: nobody jumps, no two matches at once in one stadium.

Weak: only the place and the outlines of stands and fields are real. Tiers, heights, colours, roofs, masts, teams and matches are our own design.

## Level 34: every home, inside and outside (27 Dec)
New: every house of the map where people live can be entered, 1,211,000 of them: 634,000 small houses, 566,000 blocks of flats, 11,000 towers. Come close to one and "Step into this home" or "See the homes in this house" appears; inside one goes from floor to floor. In a high house one can choose eight floors: the lowest, some between and the highest.

- **What lies on a floor** follows from the real outline and height. A hut is one room with everything in it. A long low house is a chawl, one room beside the other along a gallery. Blocks have flats left and right of the stairs, deep ones and towers have a passage with homes on both sides. Large houses have several wings, each with its own stairs. Homes have from one room to four bedrooms, with kitchen, bath, toilet, passage, sometimes a study or a balcony.
- **No two are alike:** the colours of walls and floors, furniture, curtains, beds, pictures and the small shrine differ from home to home. The same home always looks the same.
- **Somebody lives there:** a made-up family sleeps at night, cooks in the morning and in the evening, sits before the television, and children do their homework. They have nothing to do with the people of the city or with who really lives there.
- **Outside** each of these houses has its own front door where the way in is: a painted door of wood, a hall with letter boxes and stairs behind a folding gate, or a lobby behind glass, with a lamp at night. It is in the wall that looks to the nearest road, and not against the house next door. One comes in just behind it.
- **Windows** of all rooms, also of schools and houses of worship, now show the houses across the street: under the sky by day, with their lights at night. Before they were white at every hour.
- Furniture and doors have the grain of wood in one piece instead of short planks.

Nothing is stored per home and the server is not asked: a floor is made from the outline when somebody opens the door (13 ms in the middle of the sample, the slowest under a quarter of a second). The front doors are painted by the walls themselves, so a street has no more shapes than before.

| Typical time for one picture, in software on a test computer, High | |
|---|---|
| A street in Andheri, three runs each, before and now | 194 to 200 and 183 to 222 ms |
| Dadar station, before and now | 263 and 232 ms |
| A floor of flats in the evening, by eye and from above | 109 and 97 ms |
| The street before that house | 213 ms |

So streets cost what they cost before, within what two runs of the same version differ by.

`server/tests/homes.mjs` walks from the front door into every room. In 21,000 floors, one tile in twenty, each room can be reached and each home has a place to cook, to wash and to sleep; every test run looks at one tile in 240.

Weak: all plans, furniture and families are our own design; only place, outline and height are real. Of very large houses the wings next to the door have homes, the rest stays empty. The view from a window is painted, not the real one. The people of the city themselves can only go into the six homes where they live.

## Level 33: schools and colleges from inside, and the right clothes for prayer (27 Dec)
New: every school and college whose name stands on a building of the map can be entered, 5,647 of them with 20,879 floors. "Look inside" appears at the door, "Places" names the nearest ones with their number of floors, and inside one goes up and down floor by floor. On the ground floor lie the entrance with the cups, the office, the principal's room, the library and a staff room; above them classes along a corridor, laboratories, a computer room, stairs, water and toilets. Classes are full in the two shifts of the day and empty on Sundays. Colleges have lecture halls and older students.

The same engine makes them as makes the houses of worship: from the outline, the height and the name of a building, when somebody opens the door. Nothing is stored and the server is not asked. A floor takes 7 ms, the slowest 144 ms.

Better in houses of worship:
- Turbans, kerchiefs tied at the back, knitted caps, kippahs, headscarves and shawls are now cloth of their own, with folds. Before, the hair was only painted in another colour and looked like dyed hair.
- Everybody is barefoot in temples, Jain temples, vihars, mosques and gurudwaras: visitors and also the people of the city, who put their shoes on again outside. In churches and synagogues shoes stay on.
- Nobody in the street carries these shapes along, so streets cost what they cost before.
- About a hundred buildings are no temples any more: "mandir" is also the name of a workshop for clay figures, a school, a stage, a block of flats or a station. Ten gurudwaras with another spelling are gurudwaras now, and fire temples written "agiyari" stay closed like the others. 5,881 houses of worship are left.
- The canopy in a low gurudwara no longer reaches through the ceiling.

| Typical time for one picture, in software on a test computer, High | |
|---|---|
| A school with classes full, by eye and from above | 127 and 117 ms |
| A large gurudwara in the evening, by eye and from above | 51 and 48 ms |
| The street before it, for comparison | 179 ms |

Weak: the plan of each school is ours; only place, name, outline and height are real. Of very large grounds only the wing behind the board has rooms. Children do not talk or move at their desks.

## Level 32: houses of worship from inside (27 Dec)
New: 5,986 temples, mosques, churches, gurudwaras, Jain temples, vihars and synagogues can be entered: every one whose name the map knows and that stands in the city as a building. Where the map only has a point, it is a small shrine on the nearest free ground, as before. Beside a door the button "Look inside" appears; the list of places names the nearest of each faith and says how full they are now. Each faith has the rooms that visitors know from its houses:

- **Temples:** the shrine with a figure that follows the name (Shiva's stone with Nandi before it, Ganesha, the goddess, Vitthal, a saint, a pair), bells, lamps, garlands, a queue between rails, people sitting on the floor with folded hands. Large ones have side shrines and room to walk round the main one, with the shrine on the right hand.
- **Mosques:** the niche looks to Mecca, 280 degrees on the compass, wherever the door is; carpet in rows, a pulpit, five clocks, taps to wash. At the hour of prayer the rows fill and all stand and kneel together. A dargah has its tomb under cloth and flowers.
- **Churches:** benches, altar, cross, coloured windows, a roof of wood, a place for candles before Mary.
- **Gurudwaras:** the book under its canopy, singers, white sheets, everybody with covered head; the larger ones have the kitchen with rows for the free meal.
- **Jain temples, vihars, synagogues:** in their own ways. Fire temples stay closed: only Zoroastrians go in, and the button says so.

Siddhivinayak, Haji Ali, Mahalaxmi, Mount Mary, ISKCON Juhu, Jivdani, Chaitya Bhoomi and the Global Vipassana Pagoda are among them. Who of the city prays at such a house is seen inside by those who look in.

How it works: nothing is stored for these rooms, and the server is not asked. The browser knows outline, height, name and door of a building from the map that it has loaded anyway, and makes the rooms when somebody opens the door: 6 ms for a usual one, 158 ms for the slowest of all. The same building always gets the same rooms. The same way will serve every home. The test server/tests/worship.mjs builds them all and walks from each door to the altar.

| Typical time for one picture, in software on a test computer, High | |
|---|---|
| A large temple in the evening, by eye and from above | 106 and 95 ms |
| A large mosque at prayer, by eye and from above | 113 and 104 ms |
| The street before that temple, for comparison | 184 ms |

Weak: only outline, height, place and name are real. How a certain house looks inside is not known to us; its rooms are our own design in the way of its faith, and no real statue, emblem or text is copied. The hours of prayer are common knowledge, not the timetable of each house.

## Level 31: 44 more malls, inside (27 Dec)
New: every larger mall that the map names can be entered, from Infiniti in Malad and R City in Ghatkopar to Viviana in Thane, Nexus Seawoods and Orion in Panvel: 44 buildings with 163 floors, 5,160 shops, 83 cinema screens, food courts, department stores, bowling alleys and a parking under each.

- **Each in its own shape:** a program (`tools/city/malls.py`) lays a loop of corridors into the real outline, as deep in the building as a shop needs, ways across, open halls with moving stairs where corridors meet, and doors where a road is near and nothing stands in front of them.
- **No two alike:** five sets of colours for floors and walls, other widths of shops, other names. Some shops have a branch in several malls, most names belong to one mall only. Clothes are below, things for the house in the middle, food and films on top.
- **From the street** each mall has its doors with its name, and nobody parks or sells on the doorstep.
- **Agents** go shopping, eat, sit and meet in 11 of them, those whose doors a known lane reaches, and rather in the ones near them. The others are for viewers until the lanes lead there.
- The list of places one can enter shows the malls with the nearest first, with their distance and floors.

The server knows only the ground floor of those 11 malls and about ten shops in each. All upper floors, the parkings and the other 33 malls are plain files of 2.8 MB in all, about 13 kB for a floor, and one is fetched when somebody opens it.

Lighter, too: goods along the walls are drawn without the sides nobody sees, so the third floor of Phoenix needs 223,000 triangles instead of 243,000.

| Typical time for one picture, in software on a test computer | High | Low |
|---|---|---|
| Nexus Seawoods, second floor (98 shops), standing inside and from above | 148 and 168 ms | 49 and 68 ms |
| Phoenix, in the hall | 146 ms | 51 ms |
| A street beside a station, for comparison | 301 ms | 91 ms |

Weak: only the outlines, the places and the heights are real; the number of floors is worked out from the height. What lies inside is our design, and a mall may be half empty or shut in reality, which the map does not say. In very narrow wings of a building nothing is open. In malls where no agent can go, all people are only seen.

## Level 30: all of Phoenix Marketcity (27 Dec)
New: the parking under the mall and the three floors above the ground floor, so the whole building is open: 316 shops, all with their own name and goods.

- **Parking:** lanes, about 1,200 bays, 850 cars and 120 scooters, pillars with the colours of their zone, and the way up to each hall.
- **First floor:** a department store and 78 shops. **Second floor:** a food court with eleven kitchens and about 60 tables, and 78 shops.
- **Third floor:** a cinema with its foyer and six screens on which a film runs, a bowling alley, a dining hall and 56 more places.
- **The halls** are open from the third floor down to the ground, with a rail to lean on, and moving stairs lead from floor to floor.

Whoever looks in chooses the floor with P, G, 1, 2 and 3 in the bar at the bottom. Whoever follows somebody goes up and down with them. Agents take the moving stairs by themselves: they go up to eat, look, buy or see a film.

How it works: the city stays a plane for the server. A floor lies on the same plane a thousand kilometres farther north, so nobody upstairs is ever near to somebody downstairs, and every old rule about ways and distances holds there too. The browser brings the points back over the house. Only the floor that one looks at is fetched and drawn.

| Typical time for one picture, in software on a test computer, two at a time | High | Low |
|---|---|---|
| Ground floor, in the hall | 160 ms | 52 ms |
| First floor, in the hall and from above | 175 and 162 ms | 55 and 42 ms |
| Third floor, in the hall and from above | 186 and 189 ms | 54 and 44 ms |
| Parking, in a lane and from above | 150 and 179 ms | 47 and 44 ms |
| A street beside a station, for comparison | 330 ms | 108 ms |

Weak: the number of floors and the outline are real, from the map; which shop is where, the names, the cinema and the parking are our own design. The cars in the parking stand still. The people who fill the seats of the screens are only seen, they are no agents.

## Level 29: every shop of Phoenix's ground floor (27 Dec)
New: the 65 shops of the ground floor of Phoenix Marketcity that had their shutters down are open; now all 93 are. Besides more food, clothes and jewellery there are salons with mirrors and chairs, pharmacies, opticians, furniture, rugs and curtains, steel pots, spices, electronics, bicycles, an aquarium shop, art, a photo studio, a play zone with a slide, a bank, a travel desk and a parcel counter. Each shop has its own colours. Agents can buy and sit in all of them; they work in the first 28, the others have staff of their own, so that half the trades of the city do not end up in one mall. Whoever stands in the mall sees more people around: those behind ten walls are no longer drawn instead.

| Typical time for one picture, in software on a test computer, two at a time | High, before and now | Low, before and now |
|---|---|---|
| In the hall | 218 and 222 ms | 57 and 66 ms |
| Along a corridor | 171 and 213 ms | 56 and 56 ms |
| The whole mall from above | 214 and 313 ms | 100 and 98 ms |
| A street beside a station, for comparison | 389 ms | 115 ms |

Found on the way: half of all promises to meet were missed, before this change too, because people slept, sat in a train or went to an event at that hour. Now they get up in time, leave by the real length of the way, begin nothing far away shortly before, and wait for somebody who is nearly there: 45 of 49 promises were kept in eight towns over a week, before 27 of 54.

The plan of the mall weighs 31 kB, before 18 kB; it is fetched when somebody looks in. The server only knows more places.

Weak: names, goods and the arrangement of the shops are our own invention, not the real shops of that mall. The parking and the floors above are still closed.

## Level 94: Irani cafés, the wall of Marine Drive, and cars on the Sea Link (29 Dec)
Three places that everybody in Mumbai knows looked like anywhere else: Kyani had the room of any café, the same people sat on Marine Drive at noon and at midnight, and rickshaws drove over the Sea Link.

- **The old Irani cafés:** 13 of them stand at their real places, among them Kyani, Sassanian, Yazdani, Britannia, Military and Koolar. Inside are marble tables, chairs of bent wood, a floor like a chess board, old mirrors, a long clock, big jars with biscuits on the counter, chai and bun maska. They are fullest early in the morning, and people stand at the door with a glass. Yazdani is a bakery where one buys at the counter. B. Merwan at Grant Road has closed for good, so its shutter stays down.
- **Hours** of Kyani, Yazdani, Britannia, Military, Koolar and Colony as guides give them: Britannia only cooks lunch, and Sundays are shorter or free.
- **Marine Drive:** along the whole curve people sit on the wall in twos and threes and look at the sea. Walkers and runners come from half past five, at noon the wall is nearly empty, at sunset it is full, more so at weekends, and many stay until late. Somebody goes round with a kettle of tea. In the rain most go home.
- **The Sea Link:** a stream of cars and taxis in four lanes each way, about 34,000 a day; 32,312 were counted in 2018. Two- and three-wheelers may not use the bridge, so none does. At night one sees the lamps from far across the bay, white and red.

Sources: [Outlook Traveller](https://oteats.outlooktraveller.com), [District](https://www.district.in) and [The Better India](https://www.thebetterindia.com) for the cafés, [Medium](https://medium.com/cultural-undercurrents/mumbaikars-at-dawn-fe52a30cd3da) and [Tripoto](https://www.tripoto.com/mumbai/trips/everybody-owns-a-piece-of-marine-drive-564c5559d504a) for Marine Drive, [Wikipedia](https://en.wikipedia.org/wiki/Rajiv_Gandhi_Setu) for the bridge. The two roads of the bridge come from Overture Maps (`tools/city/link.py`). The server does nothing for any of it, and on Low fewer people and cars are drawn.

Fixed: the server refused the picture of the shop fronts, because its name has a digit in it. Only visitors who got their files from the bucket saw the shops open.

Checked: `server/tests/irani.mjs` looks at places, hours and rooms, `server/tests/strip.mjs` at how the wall fills up, that nobody sits in another's lap, and that the cars keep their lane, their distance and the deck.

Weak: each room is our own drawing of what these cafés have in common, not a copy. The hours of the other seven are the usual ones. How many people and cars there are at each hour is our estimate, and there is never a jam on the bridge.

## Level 95: a train to Virar while the city loads (29 Dec)
The first page showed the name on a plain colour until the city stood. Nobody could see whether anything happened, and how much was left.

- **A local train runs from Churchgate to Virar.** Past it go the clock tower at the Oval, Marine Drive, the wash place at Mahalaxmi, the mills of Lower Parel, the Sea Link, the church at Bandra, a chawl, the airport with the metro, the towers of Goregaon, the pagoda at Gorai, the fort at Vasai and the hill of Virar. People stand in its doors, others wait on the platform.
- **How far it is, is how far the city is.** The board says the next station and the share: the map, each file of the code, the letters, the line to the city, the streets around the first view and the shaders. It moves only when something has arrived, and never back.
- **The sky is that of the city now:** morning, day, sunset, or night with lit windows. The day and the time stand on the board. The browser remembers the clock, so the next visit begins under the right sky.
- **The end:** the train leaves the picture, the skyline goes down, and the real city is there behind it. It never waits for its own sake.
- **When something goes wrong:** if the code does not come, the page says so and offers to load again. Before, it stayed empty for ever. On a slow line it no longer opens an empty city after twelve seconds as long as streets keep coming.

It is in the page itself, 16 kB packed, with no picture, script or font to wait for, and stands before the style sheet, which the browser used to wait for with an empty page. All that moves is moved by the graphics chip alone, so the train runs on while the page is busy with the city. Whoever has asked the device for less motion gets a picture that stands still. After the train has left nothing of it stays in the page. `?loader` shows the whole way slowly, `?loader=night`, `dawn`, `day` or `dusk` under that sky.

Checked: `server/tests/arrive.mjs` looks at the stations against those of the server, the way of the train, the skies, the end, a page whose code never comes, and that the drawing asks for nothing from elsewhere.

Weak: the buildings are simple shapes, not true to measure, and stand closer together than along the real line. How much of the way each part is, is what it takes on a common computer; elsewhere the train may be slow at first and fast later.

## Level 96: people at the open doors, and trains that fill as in Mumbai (29 Dec)
In the rush people stood inside the open doors, but nobody leaned out, and that is the first thing one knows of a Mumbai local. The trains were also too full at noon, and those of the Western line too empty at their worst hour.

- **At the open doors:** when a train is packed, people stand on the sill, hold the frame with one hand and lean out into the wind, some with one foot in the air; others stand between them and behind. One sees it from beside the track, from the platform, from a bridge and from the door of one's own coach. They pull in when a platform comes and while another train goes by, and stand upright when the train stands. No children, fewer at the doors of the women, nobody at the coach of the elderly, and fewer in the rain.
- **When:** from about eight to eleven towards the city and from about half past five to nine on the way home, on weekdays. At noon, early and at night there is room, and nobody hangs out. A train against the stream is emptier. When a signal fails, every train of that line is packed.
- **From station to station:** a train from Virar starts with seats free, fills at every stop up to Andheri and Bandra, and empties in town; in the evening the other way round. The far suburbs have their rush earlier in the morning and later in the evening than the city.
- **Saturday** has a small rush, **Sunday and holidays** none: then the trains are fullest in the afternoon, and one can stand.

Sources: [Citizen Matters](https://citizenmatters.in/mumbai-suburban-railway-problem-best-brts-solution/) for the peak hours and the stretch between Andheri and Borivali, and [again](https://citizenmatters.in/mumbais-suburban-rail-can-the-major-infrastructure-upgrades-ease-daily-commuter-struggles/) for 14 to 16 people on a square metre and the number of trains, [Free Press Journal](https://www.freepressjournal.in/mumbai/mumbai-suburban-rail-earns-more-despite-lower-ridership-post-pandemic-travel-shift) for the passengers of each railway: 29.5 lakh a day in 1,414 trains of the Western line are as many in each train as on the Central side. So our numbers of trips, which had put most of them on the fast trains to Thane, are weighed anew.

Fixed: whoever got into a train on its last stretch found it empty.

The server does nothing for any of it. The people are the same shapes as before, only up to 260 more of them, the closest first, and none when no train is packed.

Checked: `server/tests/hang.mjs` looks at the hours and directions of every line, at Saturdays, Sundays and holidays, at a train that fills and one that empties, and that nobody leans into a platform or a passing train.

Weak: how full each train is, is our estimate from the figures of the railways, not a count, and the railways don't publish one for each station. On some holidays the real trains are packed, as on Bhai Dooj, when many visit their families while fewer trains run ([Lokmat Times](https://www.lokmattimes.com/mumbai/mumbai-sunday-mega-block-suspension-on-bhai-dooj-fails-to-ease-crowds-commuters-demand-regular-local-train-schedules-during-festivals-a510/amp)), and on the last night of Ganeshotsav; ours are not. Hanging out of a train is dangerous, and in our city nobody falls.

Correction, the morning after: since this release everybody in the crowd wore every garment and every bag at once, and patients stood where they should lie. A remark in the program for the graphics chip had swallowed the code behind it. Fixed, and `server/tests/test_shaders.py` now looks for such remarks in every file.

## Level 97: Holi, Navratri, Eid and Christmas out in the streets (30 Dec)
These four had one decorated ground each. Now they fill the streets where they belong, on their real dates and in the city's own round.

- **Christmas in Bandra:** from 15 December to 1 January, by the date in Mumbai, paper stars hang across Chapel Road, Waroda Road (Ranwar), Mount Mary Road and St John Baptist Road, loops of lamps over Hill Road with stalls of stars, trees and caps below, and lamps wind round the trees of Carter Road. From the 24th the promenade of the Reclamation has arches of light. Each church has a tree, a crib and stars; on the night of the 24th people stand there from half past eight until after midnight, and on the 25th in the morning.
- **Holi:** the evening before, a pile of wood stands where lanes meet, one for about every 130 metres, and burns from seven until after midnight with the lane around it. The next morning friends throw colour in the lanes and on Juhu Beach until the early afternoon, their white clothes full of it, and so are those who only walk by. The colour stays on the road all day.
- **Navratri:** nine nights. Garba from seven to ten, and to midnight on the last three, on the open grounds of the quarters and large on Kora Kendra and at the Pramod Mahajan complex, most in the colour of the night. Nobody has a day off for it.
- **Eid:** in the morning rows of people on their mats before the mosques and on the YMCA ground at Mumbai Central, all towards the west and a little to the north; then the sermon, then everybody embraces everybody. In the evening, and on every night of Ramzan, the food street round Minara Masjid and Mohammed Ali Road is open until long past midnight. Bakri Eid has the prayer, not the food street.

**Dates of 2027:** Eid 10 March, Bakri Eid 17 May, Dasara 9 October ([public holidays of Maharashtra](https://www.officeholidays.com/countries/india/maharashtra/2027)), so Navratri from 30 September. Holika Dahan on Sunday 21 March after sunset and the colours on the 22nd, as in [the notification of the state](https://corridalegal.com/maharashtra-public-holidays-2027/) and [the Hindu calendar for Mumbai](https://hindutone.com/festivals/holi-2027/); the list of the central government has the 23rd. The two Eids and Ramzan follow the moon and can move by a day.

**What the city does:** [Outlook](https://www.outlookindia.com/brand-studio/christmas-in-mumbai-2025-best-lights-bakeries-midnight-mass-guide) and [Free Press Journal](https://www.freepressjournal.in/lifestyle/christmas-2025-in-mumbai-bandras-mount-mary-carter-road-reclamation-illuminate-with-festive-lights) for the streets of Bandra, Mount Mary, Carter Road and the Reclamation, [Free Press Journal](https://www.freepressjournal.in/mumbai/navratri-2025-mumbai-gets-loudspeaker-extension-for-garba-till-midnight-for-last-three-days-reports) for the hours of the garba, [again](https://www.freepressjournal.in/mumbai/eid-celebrations-begin-in-mumbai-after-moon-sighting-thousands-offer-prayers-across-city) for the grounds of the Eid prayer, [National Herald](https://www.nationalheraldindia.com/culture/the-taste-of-togetherness-in-ramzan-at-mumbais-mohammed-ali-road) for the food street.

Fixed on the way: when a street went under water in heavy rain, the late trains recovered although it still poured.

The server only names the day and its part. The browser draws the rest: one mesh around the viewer, and people inside the limit that every event has. Low has a third of them.

Checked: `server/tests/revels.mjs` for the dates, the hours, that nobody stands in a wall, that no car drives through a fire, and that all is taken away again; `test_revels.py` for the calendar. On Low the page works as long per frame as before (13 ms on the test computer); drawing the fullest places takes about a tenth longer.

Weak: how the lamps, stalls and piles look, how many there are and at which corners fires burn is our own drawing, not a record. The colour of each night of Navratri goes by the weekday of the first night, as the papers have done it in other years. NESCO and the other halls where garba is danced under a roof are missing. Nobody bows to the ground in the prayer: they stand, sit back on their knees and fold their hands.

## Level 98: Rickshaws and black and yellow taxis with their meter and their stands (30 Dec)
People of the city already hired rickshaws and taxis and paid a rough fare. Now it goes as in Mumbai.

- **The meter:** the rates since 1 September 2026: 27 rupees for the first kilometre and a half in a rickshaw and 18.22 for each further one, 33 and 21.90 in a taxi, a quarter more from midnight to five. Ten rupees are a coin. The log says it all: "an auto-rickshaw, 2.3 km, 42 rupees on the meter". Whoever opens a person who is on the way sees the meter run.
- **The stands:** 85 stands are where OpenStreetMap has them, 15 for taxis and 70 for rickshaws. Vehicles wait there one behind the other, the first one fills up and drives off, the others move up. By day they wait for people, in the evening rush people wait for them. Of these, 44 lie at the streets that the people of the city use: who is within 150 metres walks there and stands in line, up to seven minutes in the rush.
- **"Not going there":** in the rush a driver now and then refuses a short way, and one waits for the next.
- **Taxis in the suburbs:** a few who can afford it take a black and yellow taxi there too. In the old city there are only taxis, as the law has it.
- **The car itself:** the round old saloons went off the road in October 2023. The taxi is now a small, upright hatchback, as one sees it today.

**Sources:** the rates in [Outlook Business](https://www.outlookbusiness.com/news/taxi-auto-rickshaw-fares-hiked-in-mumbai-region), [Free Press Journal](https://www.freepressjournal.in/mumbai/mumbai-auto-taxi-fare-hike-minimum-fares-rise-to-27-for-autos-33-for-cabs-from-september-1) and [trak.in](https://trak.in/stories/mumbai-auto-and-taxi-fares-to-rise-from-september-1-check-new-rates/), the night in [Lokmat Times](https://www.lokmattimes.com/maharashtra/check-out-new-prices-of-taxi-auto-night-fares-in-mumbai-from-march-1/amp), the end of the old taxis in [Autocar Professional](https://www.autocarpro.in/news/mumbais-kaali-peeli-taxis-to-ply-for-one-last-time-on-30-october-117535). The stands are from OpenStreetMap (ODbL), `tools/city/ranks.py`.

The server does no more than before: a short walk and a wait instead of a ride at once. The lines at the stands are drawn in the browser from the clock, inside the numbers that were there already.

Checked: `server/tests/test_hire.py` for the meter, the way to the stand, the line and the refusal, and that the page and the city have the same rates; `server/tests/ranks.mjs` that nobody in a line jumps, that no car stands in another, that the stand is on the left side of the road, and that nothing stands in a house.

Weak: a map has only some of the city's stands. How many wait, how long, and how often a driver refuses is our own guess. One stand at Seawoods has no road near it on our map and stays empty. From the inside the taxi still has the bench seats of the old one.

## Level 99: a new picture for shared links (30 Dec)

Whoever shares unscriptia.com now sends a picture that says at once what it is: the great station CSMT at dusk, three people of the city, what one of them thinks of the day, and the name. The title and the lines under it say it in plain words. The words are drawn by `tools/share.py`, from a view of our own city; it is still one picture of 153 kB.

Checked: `server/tests/test_city.py` that the page names the picture with its new number, so that nobody keeps the old one. Weak: apps keep a link's picture for some days, so older chats may still show the old one.

## Level 100: nothing hangs in the air any more over the grounds (30 Dec)

Over the field of Wankhede Stadium hung a strip of clay with six stumps on it. The map has the cricket field of the stadium twice: we build the stadium ourselves, and the list of pitches laid the same field once more, on the roof of the plain house that the map draws there and that we take away. So the strip lay twelve metres up on a roof that is gone.

- **Stadiums:** five of the nine had their field a second time, at Wankhede in the air, at Brabourne, DY Patil, Thane and the University ground under the grass, with stumps that looked out in the wrong place. Now every stadium is left out of the list by itself.
- **Courts on roofs:** of 88 courts and pools that really lie on a roof, 27 stuck out over its edge at a corner. They moved a few metres or became a little smaller, until each lies whole on its roof with the painted ground around it. For three tennis courts the roof on our map is too small; they are left out.
- **Tanks and stair huts** no longer stand on a court; they stand beside it.
- **Trees on cricket fields:** 590 trees and palms stood on the strip or well inside the rope of a cricket ground. They are not planted there any more; the ones at the edge stay.
- **Stadium fields:** the innermost ring of dark grass no longer peeks out beside the pitch square.
- One basketball court that ran into a house, and a few that touched one, moved aside.

Checked: `server/tests/courts.mjs` now looks at all of them, down to the last corner, and lets none pass: before it left out cricket and allowed eleven faults. All nine stadiums and a choice of maidans, pitches and playgrounds were looked at from the field and from above.

Weak: a court that moved lies up to eight metres from its place on the map.

## Level 101: over the harbour to Elephanta and to Mandwa for Alibaug (30 Dec)

New: a second big ferry leaves the Gateway of India, the catamaran to Mandwa, and the people of the city take both boats.

- **The catamaran:** 27 times a day from a quarter past six in the morning until a quarter past eight in the evening, as the timetables of the ferry companies have it together. It is a boat of its own: two hulls, a lower deck with rows of seats behind wide windows, an open deck above. One can walk through it, sit down, and look out.
- **Mandwa:** the coast on the other side stands now, 12 kilometres away over the water: the old jetty with its two arms, the jetty of the car ferry, the breakwater, the beach, the road, the village with its low houses, from the open map.
- **The season:** no boat goes to Mandwa from 26 May to 31 August, and none to Elephanta on a Monday, as in reality.
- **The people of the city:** on a free day, now and then, somebody buys a ticket: 260 rupees to Elephanta and back, 185 to Mandwa for each way, ten rupees a coin. They walk over the gangway, sit on the upper deck in the boat that one sees, look at the great cave or at the beach, eat corn or fried fish, and come back over the water. One can say it to one's own agent as well: "go to Elephanta", "go to Alibaug".

**Sources:** the boats to Mandwa and their fares in December 2026 in the [table of the three companies](https://gateway-pass-website.pages.dev/mumbai-to-alibaug-ferry-timings-pnp-ajanta-maldar), the fare to Elephanta and the Monday without a boat on [elephanta.co.in](https://elephanta.co.in/?p=311), the months without a boat to Mandwa from [Lokmat Times](https://www.lokmattimes.com/maharashtra/mumbai-gateway-to-alibaug-water-transport-service-to-remain-shut-for-three-months-a475/amp), with the dates of 2023; jetties, breakwater, beach, roads and houses from OpenStreetMap and Overture Maps (ODbL).

**Repaired on the way:** in two schools a room had no way in. One house has a slit in its outline on the map, and the wall of the slit ran through the corridor; in small offices three tables stood in one row from wall to wall. Slits are left out now, and one can always go between the tables.

The server does no more than before: a trip is a handful of steps in hours, and the boats are drawn in the browser from the clock.

Checked: `server/tests/ferry.mjs` that no boat touches another, the land or a jetty, that everybody who gets in from the stage arrives on the other one, and that the boats lie long enough at the Gateway for the last passenger; `server/tests/test_ferry.py` the whole trip, the money, Mondays and the monsoon, and that the page and the city have the same timetable.

Weak: the boats and the jetties are our own drawing after pictures. In the city's clock they sail about twice as fast as in reality. The last boat comes back late at night. The bus from Mandwa to Alibaug, the car ferry, and the road beyond the village are not there. The map has few names over there.

## Level 102: the flower market at Dadar, and the Tuesday line at Siddhivinayak (30 Dec)

- **The flower market:** under the flyover of Senapati Bapat Marg, beside Dadar station, eighty sellers sit back to back between the pillars: heaps of orange and yellow marigolds, roses, white chrysanthemums, tuberoses, lotus with leaves, and garlands on bamboo racks. The first come at four in the morning by the light of bare bulbs, while small lorries are unloaded and porters carry bundles on their heads. It is fullest from five to eight, thins out by ten, and a few stay until the evening. The heaps get lower as the morning goes on. On a festival more is there, and it sells longer.
- **The line at Siddhivinayak:** on Tuesdays the temple opens at a quarter past three at night and closes half past twelve the next night. The line is there before the door opens, runs to and fro between steel rails, and at its longest 372 people stand in it, out towards the road. Every few seconds the door lets one in and everybody takes a step. During the prayers the door is shut and the line stands still. On other days it is short, on Saturdays and Sundays a little longer. Beside it stalls sell flowers, coconuts and sweets, and people come out with their box.
- **The people of the city:** on a Tuesday some of them go there, sooner when their heart is heavy. They pay for the offering, walk to the end of the line that one sees, move up with everybody else for an hour or two, stand before Ganpati for a few seconds, and remember it. One can say it to one's own agent as well: "go to Siddhivinayak". Whoever would not get in before the door closes is told so.

**Feet on the ground:** in the low sun the shadow of a person began up to half a metre beside the feet, so that everybody seemed to float a little. They stood five centimetres over the painted ground, the ground looked its shadows up eleven centimetres too high, and thin legs fell between the dots of the shadow map. All three are repaired, for the crowd and for the people of the city.

**Sources:** the market in [LBB](https://lbb.in/mumbai/flower-market-dadar), the hours of the temple in [Yatradham](https://blog.yatradham.org/shri-siddhivinayak-temple-timings-mumbai/).

The server does no more than before: standing in line is one step in hours. Sellers, buyers and the line are drawn in the browser from the clock, only near the viewer.

Checked: `server/tests/bloom.mjs` that nothing jumps, that sellers keep clear of the pillars and of both roads, that nobody in the line stands in another, that every ticket moves up to the door and rests during the prayers; `server/tests/test_bloom.py` the whole way of somebody from the end of the line to the door, and that the page and the city count the same line.

Weak: how many sit and stand there is our own guess; on a real Tuesday many more come. The rails stand on the open ground before the temple, because our map does not know the covered ways of the real line. What the stalls look like is our own drawing. The inside of the temple is not that of the real one.

## Level 103: brake lights that shine where they sit (30 Dec)

At night a red ball hung behind the taxis: the glow of the brake lights had one place for every car, and stood twenty centimetres behind a taxi and below its lamps. Now each kind of vehicle has its own, from its body, and the glow thins out softly instead of ending in an edge. `server/tests/ranks.mjs` measures it for taxi, car, rickshaw, bus and scooter.

## Level 104: nearly every house opens (1 Jan)

Counted on the whole map, the way the page looks for a door: 97.1% of the 1.6 million houses could be gone into. Shut were 34,000 sheds, 8,000 buildings under construction, 4,000 public houses and houses round a courtyard, and 1,700 shop boards had no room behind them. Now 99.9% open.

- **Warehouses and workshops:** gates with a rolling shutter, racks with goods, a forklift, or the machines of a trade, with people at work. Where the map has no name, it is a "Warehouse" or a "Workshop" and nothing more: we do not invent a firm. What is made in one follows its size and the known factories nearby.
- **Public houses, courtyards, offices, temples and malls without a name:** the name board says what it is, if there is one; otherwise it is a plain office or a place of worship. Of a house round a courtyard one sees the wing behind the front door.
- **Buildings under construction:** floors of raw concrete with pillars, walls of brick that grow row by row, props under the slab, mixers, sand, cement, steel, green nets, and masons at work from half past seven to half past seven. One bay of the frame is left open as the way in, and the lift shaft stands inside where it stands outside.
- **Shops:** a board on an upper floor, or beside another one on the same wall, has its room too, reached through the house. The card of a house lists everything in it. Boards at the edge of a piece of the map find their house in the next piece.

Fire temples stay shut on purpose: only Zoroastrians go in.

Rooms are made in the browser when a door opens, as before. The server does nothing new, and nothing more is downloaded.

Checked: `server/tests/ways.mjs` asks the doors of 38,000 houses in 24 parts of the city, as the page does, and fails under 99%; `server/tests/care.mjs` walks through the new rooms from the door to everybody in them; `server/tests/homes.mjs` the homes round courtyards.

Weak: how a room is laid out is our own design, not a copy of the real one. About a thousand houses stay shut, most of them because the map draws them inside another house, which opens. A shed that the map marks wrongly is still a shed here.

## Level 105: famous buildings from inside, and the airport (1 Jan)

The buildings that are drawn by hand had no doors. Thirteen rooms are new: the hotel tower beside the Taj, the Municipal Corporation Building, the museum Chhatrapati Shivaji Maharaj Vastu Sangrahalaya, the library in the Town Hall, Crawford Market with its stalls, the Stock Exchange, Nehru Planetarium, Nehru Centre, the arts centre at BKC, World One, the stand of the racecourse, and both terminals of the airport.

- **The airport:** guards at the door, a line of check-in counters with scales and belts, people waiting with their bags, the boards with the flights, frames and scanners at the security check, seats, trolleys and a coffee. No airline is named.
- **From above:** a famous building is cut off as a whole at the height of the open floor, so that no wing and no arcade stands in the view, and is whole again afterwards.

Altamount Road Tower stays shut, because it is somebody's home.

Checked: `server/tests/care.mjs` walks through all of them; `server/tests/opened.mjs` cuts a building with a model of its own and puts it back.

Weak: the walls are those of our drawing, and the rooms are our own design. The real halls look different.

## Level 106: people go in and come out (1 Jan)

Whoever walks along a street now turns aside to a door, goes in and is gone; for everybody who goes in, somebody comes out of another door. In the morning people leave their homes and go into offices, in the evening the other way round; shops, temples, schools and hospitals follow their own hours, and at night hardly a door moves. On foot you can walk into any front door yourself, a home as well.

The number of people in the street stays the same, so it costs no more to draw. The doors of a part of the city are worked out once in the browser, in about 30 ms, one part at a time. The server knows nothing about it.

Checked: `server/tests/enter.mjs` on 24 parts of the city: the doors lie at the street, nobody walks through a house to get there, nobody jumps, and the hours are right.

Weak: a door does not swing open; people pass through it. Who is served over a counter in the street stays outside, and doors far behind a wall or a garden are not used.

## Level 107: made by RG27 (1 Jan)

One short line says who made Unscriptia: below the name on the first page while the city loads, in the lower left corner of the city, on the flat map, and on the page for browsers that lost their 3D picture. It opens rg27.in in a new tab, so nobody loses their place in the city.

The strip below the buttons is 6 points higher for it, so that a finger hits the line and not a button. Where a sheet comes up on a phone, the line stands right above it, and the buttons there stand above the line. On a phone held sideways it goes while the search is open.

Checked: `server/tests/arrive.mjs` (the link is there once, and it is the only address on the first page); pictures of the first page, the city and the flat map from 320 points to a wide screen, by day and at night, with and without sheets.

Corrected the same day: on the first page the line jumped to the top edge as soon as the style of the city arrived, because both used the same name for it, and a list in the panel of an agent, the things they made, lost its place. Both have names of their own now. The dots of the stations and the family on the platform had such a clash too, from the day of the train. `server/tests/arrive.mjs` now checks that no name on the first page is styled by the city.

## Level 108: a character of your own (1 Jan)

Whoever visits can now be somebody in the city. "Play in the city" opens a small stage: a name, a man or a woman, skin, height, build, eyes, nose and walk, twelve kinds of hair, ten tops in sixteen colours, hats, glasses and bags, or a surprise by chance. Then one steps into the street and sees oneself from behind.

He walks, runs with bent arms and high knees, jumps (74 cm, onto a low wall and down again), waves, says namaste, dances, cheers, sits down on the nearest free bench or on the ground, and takes out the phone. People look at him in passing and wave back when he waves. He goes into rooms and walks round the furniture there, stands in the local and the bus, and is seen from outside on a scooter, in a rickshaw and in a taxi. `V` changes between seeing oneself and one's own eyes, the wheel or two fingers bring the camera nearer. On a phone all of it lies under the right thumb.

The camera stays out of houses, walls and things in the street: it comes closer, and goes back softly. In a room so narrow that only hair would be seen, one looks with one's own eyes.

At this level nobody else sees the character, and he is kept in the browser; level 112 changes both. It is one draw call more, with the same body as everybody else, and nothing at all while nobody plays. The look and the steps are our own.

Checked: `server/tests/play.mjs` (30 checks: four hundred characters by chance, broken ones from a browser, jumps, falls, the camera in rooms and coaches, twenty thousand steps round a table), `server/tests/walk.mjs` as before, and pictures on Low at 1280, 390 and 844 points.

Weak: somebody who stands between the camera and the character can fill the picture for a moment. Two players do not see each other.

## Level 109: rupees (1 Jan)

The city counts in rupees, at the prices of Mumbai. A cutting chai is ₹12, a vada pav ₹20, a masala dosa ₹110, a biryani ₹250, a local from Churchgate to Virar ₹15 second class, the metro from ₹10, the bus ₹10, a rickshaw and a taxi by the meter. A shift brings ₹300, with a course ₹450, and ₹50 or ₹100 more with time; a rented room is ₹400 a night, a ticketless ride ₹500. New people come with ₹4,000.

A coin became a hundred rupees, once, in one event of the log: every pocket, till, debt, loan, plan and wish, and the money of those who have moved away. Nobody lost a rupee. Before that, the world as it was is saved in `backups/before-rupees-*.sqlite3`, and this copy is never thrown away. An older version of the code opens the world after it as well. What was written before is told in rupees too: memories, diaries, the log and its export. Goods have the price of today.

What a flat costs is a booking: the housing scheme of this city, which is our own invention, pays the rest. The city's day is four hours long, so wages and rents are for shifts and nights of that length, not for real months.

On the way: whoever came to court after the hearing had been put off sat there until the new date, sometimes for days. They read the new date and go now, and people leave earlier for a hearing, so more of them are in time.

Checked: a real city of seven days goes over in `server/tests/test_rupees.py` (every pocket, a crash in the middle, a second start), and the money of a week was watched in a simulation: about the same share goes into food, rent and ways as before, nobody is without a home, and no money appears or is lost.

Weak: prices are typical ones, not those of one shop; the fare of a local goes by the kilometres of the line in rounded slabs.

## Level 110: a life of one's own (1 Jan)

Whoever plays has a life now. He comes with ₹4,000, and on the left of the screen stand his purse and three bars: food, rest, health. Under them stands what can be done at this very spot, with the keys F, G and H.

- **Eat** at any stall, restaurant, cafe or bakery, at the prices of the city. Temples and gurudwaras give a free plate once a day to whoever has nothing.
- **Work** a shift at any of two thousand places of the city, or behind any shop, office, school or hospital door: ₹300, with the right course ₹450, more after 15 and 40 shifts, and up to ₹1,350 for a doctor. He is seen at it: serving, writing, sweeping, hammering.
- **Learn** at schools and colleges, lesson by lesson. Some work is only for those who have learned it.
- **Sleep** in a rented room for ₹400 a night, in a hotel for ₹1,500, or on a bench for nothing but a bad back. A day goes from one sleep to the next.
- **Pay** for trains, the metro, buses, rickshaws, taxis and the back seat of a scooter, by the meter and the slabs. Without money on a train there is a fine, and debts are paid back out of the next wages.
- **Grow weak:** an empty stomach or no sleep takes health away. Below 30 there is no running and no jumping. At the end one wakes up in hospital with a bill of ₹1,200, or, without the money for it, this life is over and a new one can begin with the same looks.
- "Your life" shows the trades, the courses, the home and everything that happened, and an arrow leads to the nearest food, work, doctor or school, or home.

Time passes only while somebody plays. Everything stays in the browser: the server is asked for nothing, and the list of places (25 kB) is loaded only when somebody plays.

Checked: `server/tests/life.mjs` (34 checks: starving, resting, wages, a week of honest work that leaves about ₹1,000 a day, every kind of place, broken lives from a browser), a test that the list of places fits the city, and pictures at 1280, 390 and 844 points.

Weak: what he buys does not reach the tills of the city, and its people do not know how he is.

## Level 111: a business of one's own (1 Jan)

Whoever has ₹6,000 can open a stall: chai, flowers, fruit, bhel, vada pav or books, under a name of his own. It stands in the street where he opened it, with the name on its board, and can be moved.

- It sells while somebody stands behind the counter: he himself, or people whom he pays. More people come at the hours when the goods are wanted, and nobody in the night.
- The takings lie in a till that holds only so much. Who does not come by to empty it sells nothing more. Wages go off what comes in, ₹7 a minute for each.
- It grows: a stall, a bigger stall, a shop, five shops, and a company with 40 people and shops all over the city. Each step costs more (₹15,000, ₹50,000, ₹2,00,000, ₹8,00,000) and pays off in some days of play. It can be sold for half of what went into it.
- **Parcels:** anywhere where people work he can carry one to a place a few streets away. An arrow shows the way, the fee goes by the distance, and who is there in time gets a quarter more. Late it is a half.

At this level only he sees his stall; level 112 shows it to everybody.

Checked: `server/tests/life.mjs` (with the money of every trade at every size) and pictures on Low.

Weak: the people of the city do not buy at his stall, its customers are numbers.

## Level 112: together (1 Jan)

Those who play see each other. A character belongs to a login, and friends can do things together.

- **One character for each login.** Making one needs an account; looking around does not. The server keeps it (`players` in the database, the login is the key), so there can be no second one, and it opens on every phone and computer, at the place where it was left. Who begins on another device stops the first one. Deleting the account deletes the character, its life and its share of a business. The agents of a login and their limits are as before.
- **Everybody is seen:** how they look, walk, run, jump, sit, dance and work, their stall, and the rickshaw they have hired, with their name above them. Visitors without an account see them too. In a train or a room one sees who is in the same one.
- **Finding a friend:** the button with two people opens the list of everybody who plays, the nearest first, each with "Go there" and "Go along". "Invite a friend" gives a link; who opens it and makes a character comes right to the one who sent it.
- **Going along:** one walks behind the friend by oneself, round corners by the way the friend took, and through the same doors, into the same train, bus, taxi or rickshaw. In a shared rickshaw only who hired it pays.
- **Money** goes from hand to hand when two stand together. Only what somebody has earned can be given away, or every new life would be a gift of ₹4,000.
- **A business together:** who opened one can take in up to three others. All can serve, empty the till, hire and let it grow. The takings are shared equally; when it is sold, each gets back by what they put in.
- **No chat.** Strangers cannot write to each other. Names go through the same filter as those of the agents: no links, no numbers to call, no bad words.

**Who counts.** The browser plays a life and hands it over once a minute and after every big step. The server compares: nobody can bring in more than an honest player could in that time, or the old life stays. Money between players and the whole business are counted only by the server (`api/lives.py`), in one step for both sides, and the browser hears of it as a numbered line that it writes in once.

**The load.** Where the players are is never stored (`api/players.py`). Each says it twice a second, only while moving, and every four seconds when nobody sees him; each viewer hears only of those within about 130 to 260 metres, at most 24; looks are sent once. When nobody plays, nothing of this runs. Measured in our own copy (`server/tests/load.py`): 63 agents with 50 viewers take 0.8% of one processor core; with 30 players in three crowds, all walking without a rest, and 20 more viewers in front of them, 3.9%, and 3 MB more memory. Each player hears about 700 bytes a second of the others. On the disk a character is 2 to 8 kB, written every half minute, all in one go.

Whoever presses "Play in the city" over the sea, where the page begins, used to hear that there is no ground. Now the camera goes to where the character was last, or to the nearest station.

Checked: `server/tests/test_players.py` (33 tests: names, money out of nowhere, a thousand trades by chance that create no rupee, two devices, two browsers over the real line, the same numbers on both sides), `server/tests/mates.mjs` (17 checks: steady steps between two words of the server, a friend followed round a house), and pictures with a second player in the street, a shop, a local, a bus, a rickshaw and on a scooter, on a computer and a phone.

Weak: hunger and health are counted by the browser alone, so somebody who cheats there only cheats himself. Who stands in a bus is not seen from the street. Two friends in a rickshaw see its way a little less than a second apart.

## Level 113: players and agents (1 Jan)

Until now a player and the agents lived side by side. Now they live with each other.

- **A talk.** Whoever stands beside somebody of the city gets the button "Talk to Ravi" (F, or a tap). Eight things can be said: a greeting, how they feel and why, their work, what is new, where to eat (an arrow then shows the way), their friends, their dream, and goodbye. The person stops, turns round and answers in a bubble that everybody near sees. Who is asleep, in a talk, in a rickshaw or in hospital is left alone.
- **No key is used.** Every answer is a sentence written beforehand and filled in with what everybody may know: the mood, the trade, the newest line of the city's paper, the nearest open kitchen and its price. A stranger can never spend the AI money of an owner, whatever he does.
- **Friends.** From 0 to 10, and a step at most once a day of the city for each kind of thing: a talk, a gift, buying at their stall, a shift there, a walk. With three they are friends. "Your life" lists whom one knows and shows the way, also while they walk on.
- **Side by side.** A friend, or an agent of one's own, goes along for a quarter of an hour: beside the player, round corners, through doors, into the same train, bus, taxi or rickshaw on the free seat. Two at a time. Others see them together.
- **Called.** One's own agents come from wherever they are, by the trains and rickshaws of the city.
- **Trade.** The stalls that agents have built sell to players, and the money is the agent's. A shift there is paid like any other, and brings the stall four more things to sell. For ₹300 somebody of the city stands five minutes behind a player's stall, which then sells half as much again. Hungry people of the city buy there too.

**Nobody is hurt by it.** An agent that belongs to somebody else can be talked to, helped, paid and given things, and nothing else: only the owner takes it along, calls or hires it. No player can take money, goods or a home from anybody. Somebody can be held up for at most two and a half minutes an hour, then goes on to wherever he was going, and with money for the way home if he has none. A gift is at most ₹5,000 a day to one person, and only what was earned.

**The load.** Who goes along is drawn by each browser on its own, from where the player is (`play/beside.ts`, `scene/Along.tsx`): the server writes his place down only every hundred metres. The rest is one short question and one short answer, at most thirty a minute for one login. Measured in our own copy (`server/tests/load.py`): 63 agents, 50 viewers and 30 players on their feet, with 20 more looking on, take 4.2% of one processor core; when each of the 30 also asks somebody something every six seconds, 5.2%, and no more memory.

Checked: `server/tests/test_ties.py` (13 tests), `server/tests/folk.mjs` (50 checks: he keeps up at 20, 60 and 144 pictures a second, stands still when the other does, does not go through the corner of a house), and pictures on a computer and a phone, upright and lying: the talk, a walk, a rickshaw, a local, a hotel, a stall, a hired hand.

Weak: what people say comes from a few sentences for each question, so whoever talks for long hears some of them again. Who goes along does not step round other people in the street.

## Level 114: a card of the city, and a bank (1 Jan)

**The card.** Everybody in Unscriptia has one: players, agents and the people of the city. It shows a photograph, the name, where somebody lives and what he works as, and a number of nine signs such as `3NY-TVK-Q62`. The number is worked out from the name under which the city knows somebody, in steps that can each be undone, so two people can never have the same one and nobody has to keep a list (`web/src/play/card.ts`; 600,000 numbers tried, all different). The photograph is taken by the renderer that draws the city, in one frame, when somebody opens the card (`scene/portrait.tsx`). The design is our own, with the seven islands and the sea, and says on its face that it is a card of a game and no document. It can be saved as a picture.

**The bank.** The Seven Islands Bank exists nowhere else. It has counters in the offices beside the stations and in the rooms behind the boards of banks (9:00 to 18:00), and machines there and at every station, day and night. All its money is money of the game, and it says so on every page.

| | |
|---|---|
| Clock | a month is five days of the city (20 hours), a year sixty (10 days) |
| Savings account | 3% a year, added every quarter; no smallest sum |
| Current account | for who runs a business: a full till goes to the bank by itself, for 1%; no interest; ₹5,000 stays in it |
| Fixed deposit | 5.5% for 3 months, 6.5% for 6, 7.25% for 12, from ₹1,000; ended early: the rate for the time that it was there, less 1% |
| Cash machine | notes of ₹100, ₹200 and ₹500, up to ₹10,000 at a time and ₹25,000 a day, five times a month free, then ₹23 |
| Loan | 12% a year and 1% at the start, in 3, 6 or 12 instalments; up to a half of what somebody has earned himself |
| Score | from 300 to 900, 700 for who is new: paid instalments raise it, missed ones lower it |

**Fair to who is away.** An instalment falls due for every 40 minutes that somebody plays, so nobody comes back to a debt that has grown.

**No trick makes money.** The server alone holds the accounts (`api/bank.py`), and what leaves the pocket reaches the account in the same step on the disk. Borrowed money cannot be given away, a loan costs more than any deposit brings, there is one at a time, and whoever misses three instalments loses what is in his accounts; until the rest is paid, a half of what his business brings goes to the bank. A new life closes the accounts, and who begins one with a loan gets no other for a year of the bank. What lay in the accounts is written down for the day when people can inherit.

**What was there stays.** Nobody's money was touched: it lies in the pocket until somebody brings it to the bank.

Also: nobody is offered work as a boatman any more in streets far from the sea.

**The load.** Nothing runs for the bank in between: interest is worked out when somebody looks. Measured in a copy with 63 agents, 50 viewers and 30 players on their feet: 4.2% of one processor core while they walk, 5.6% while each of them also asks somebody something or goes to the bank every six seconds, and 396 MB of memory, as before. After a hard kill in the middle of it nothing was lost.

Checked: `server/tests/test_purse.py` (17 tests, among them 4,000 steps by chance that never make a rupee), `server/tests/purse.mjs` (the card, and that page and server count alike), and pictures on a computer and a phone.

Weak: the bank in the rooms of the city has no clerk who speaks. Agents have a card, but still borrow in their own, older way.

## Level 115: drive yourself (1 Jan)

**At every station one can hire a scooter, a rickshaw or a car,** for six hours of the city (an hour of play). It stands at the side of the road near by, everybody sees him drive it, and friends, players and people of the city alike, get in beside him. It waits where he leaves it.

| | Scooter | Rickshaw | Car |
|---|---|---|---|
| Hire | ₹250 | ₹300 | ₹900 |
| On a free road | 60 km/h | 50 km/h | 80 km/h |
| In the tank at first, and when it is full | 1.5 of 5 litres | 2 of 4 kilos of CNG | 4 of 30 litres |
| One of them lasts | 9 km | 8 km | 4 km |
| Licence | none | the course of the school | the course of the school |

The city counts a litre shorter than it is, so that the pump matters. One fills up at the 252 petrol pumps of the map; whoever is empty pushes, or has a can brought for ₹250.

**The road is real.** The other traffic is the traffic that was there before: it stops for him, and he cannot drive through it, through a wall, a stall, a pole, water or the tracks. In the rain the brakes need half as much room again and the bends are wider. Off the road it goes at the pace of a bicycle.

**The rules.** Keep to the left, stop at a red light, do not go against a one-way street, and 30, 50 or 60 km/h by the kind of road, which the sign beside the speed shows. The first time of each is a warning, after that it costs ₹400 to ₹500. A dent costs its repair.

**Nobody gets hurt.** Who rides a scooter wears a helmet, over a headscarf too; a turban stays as it is. Before people every vehicle brakes by itself, and the crowd steps aside. There are no accidents with people in this city.

**Work.** With a rickshaw one takes passengers: paid by the distance, more for a smooth ride, less for every bump and every fine. Parcels can go by scooter too.

**The load.** The vehicle moves in the browser of whoever drives it (`web/src/scene/drive.ts`, with the numbers in `web/src/play/wheel.ts`). The server hears of it what it heard of somebody in a rickshaw before: one line of where he is, twice a second, and only while somebody can see him. Measured in our own copy (`server/tests/load.py`): 30 players who drive in three convoys, with 63 agents and 70 viewers, take 2.8% of one processor core, less than 30 who walk about in a crowd (3.8% in the same run), because fewer of them are near each other. The memory stays at 395 MB.

Checked: `server/tests/test_wheel.py` with `wheel.mjs` (81 checks: brakes dry and wet, bends, the empty tank, the same drive at 20 and 120 pictures a second, hire, fuel, fines, passengers), a drive by keys through the streets of Andheri with the traffic, the signals and a petrol pump, a friend who gets in, and pictures on a computer and a phone, upright and lying.

Weak: one sees a parked vehicle of another player only while he sits in it. Inside the car one sees the same dashboard whatever the colour.

## Level 116: rich and poor (1 Jan)

**One person can have five businesses.** Each has its own till, its people, its partners and its takings on every one of the last seven days. They all go on while their owner plays, wherever he is, if somebody is paid to stand there.

**Work for other players.** Before a business of somebody else one can work a shift of 45 seconds, also while the owner is away: then it stands in the street all the same.

| The business is | A shift brings | And the owner's till gets |
|---|---|---|
| a stall | ₹220 | ₹55 |
| a bigger stall | ₹260 | ₹65 |
| a shop | ₹320 | ₹80 |
| five shops | ₹380 | ₹95 |
| a company | ₹450 | ₹112 |

After fifteen shifts in the same place the wage is a quarter higher, after forty a half. The customers pay it, as in every other job of the city, so that it costs the owner nothing, and he sees who has worked for him. He can also take nobody on.

**Six great houses** exist only in this city: ships, films, cloth, food, towers and parcels, each with an owner who began with nothing and was rich when the city began. They belong to the background: no agent of anybody is rich from the start, and nobody's money was touched. One meets the owners before their doors in the morning, after lunch and in the evening. In each house one begins as a helper (₹340 a shift) and rises by shifts and courses to junior officer (₹560), manager (₹900) and director (₹1,400).

**Where somebody stands** follows from all that he has, in the pocket, at the bank and in his businesses, less what he owes: from "lives from day to day" to "a crorepati". Only he himself sees the sum.

**The load.** What a house takes follows from the day and the hour and is worked out in the browser. The businesses of all players come as one list, when somebody begins to play and then every five minutes; the server makes it at most twice a minute. Measured in our own copy (`server/tests/load.py`): 30 players with 150 businesses, somebody paid in each, who work for one another, take 5.0% of one processor core with 63 agents and 70 viewers; the same 30 only walking about take 4.3%. The memory stays at 396 MB.

Checked: `server/tests/test_firms.py` with `houses.mjs`: five businesses and not a sixth, what was stored before goes on, days, the better wage, shifts that come too fast or from far away, an owner who is away or takes nobody on, partners in several, and that a thousand steps by chance make no money; and pictures on a computer and a phone.

Weak: the takings of a business still come only while one of its owners plays, or while somebody works there.

## Level 117: interviews, exams and a degree (2 Jan)

**An interview before the better work.** Work that needs a course, and every step up in the six great houses, begins with a talk: five questions, three answers each, three of five right. Somebody sits across the table, always the same person for the same place, and in the great houses the owner himself for the two highest posts. It costs nothing, and whoever does not get through comes again after five minutes of play. Whoever did such work before there were interviews simply goes on, and so do all agents.

**A degree of the Seven Islands University.** Two finished courses, a fee and an exam of eight questions, five of them right, about those two courses and nothing else.

| Degree | Courses before it | Fee | Some of the work in which it counts |
|---|---|---|---|
| Bachelor of Commerce | Accounts, Business | ₹3,000 | clerk, bookseller, officer, manager, director |
| Bachelor of Computer Science | Computers, Accounts | ₹3,500 | programmer, projectionist, officer |
| Bachelor of Arts | Art and stage, Teacher training | ₹2,500 | teacher, writer, reporter, singer |
| Bachelor of Laws | Law, Business | ₹4,000 | lawyer, director |
| Bachelor of Medicine | Medicine, Nursing | ₹6,000 | doctor, nurse |

Every shift in such work brings ₹100 more, and a director needs a degree. The certificate has his photograph in cap and gown and can be saved as a picture. It says on it that it belongs to a game.

**The questions.** 79 of them stand in `web/src/play/questions.ts`, written for this city: what one learns in the course, and how one behaves at work. They come mixed, with the right answer in another place each time. After each answer the right one is marked, so that one learns something by it. No model of any company is asked.

**The load.** All of it happens in the browser. The server keeps a few words more with each life and does nothing else.

Checked: `server/tests/test_school.py` with `school.mjs` (31,561 checks: every question, every mixture of a paper, what comes of it), `test_players.py` (the best wage with every degree stays below what the server believes), and a whole interview and a whole exam, answered by clicks, on a computer and a phone.

Repaired on the way: the course Business was missing from the list of courses, so that nobody could become a manager of a great house. And whoever stood before a closed door while the clock went past the opening hour still read that it was closed.

Weak: the questions are in English only, like the rest of the page.

## Level 118: a phone (2 Jan)

**Numbers.** Two who stand beside each other can swap numbers, and only if both agree. Either can take the other out again at any time, and say that no new request shall come. Up to 60 people are in one phone.

**Chhutta Pay.** Money goes from one savings account to the other over any distance, also to somebody who is not playing just now; whoever has no account gets it into the pocket. Only what somebody has earned himself can be given, nothing that is borrowed, and at most ₹1,00,000 in one day of the city. The name and the mark, a coin in two halves, are our own.

**Calls.** One rings and says one of six ready sentences, the other answers with one that fits. "I am on my way" brings him there, "I am here, I show you where" gives the caller an arrow. Nobody is heard and nobody types, so that nothing ugly can be said between people who do not know each other. A call that is not answered ends after 25 seconds, and between two calls there are 8.

**The load.** A call or a payment is one short request; nothing is asked again and again. Measured in our own copy (`server/tests/load.py`), with 63 agents and 70 viewers: 30 players who call each other two and two every eight seconds without a pause, far more than anybody does, take 7.1% of one processor core, and 30 who only walk about in a crowd 5.4% in the same run. The memory stays at 396 MB.

Checked: `server/tests/test_phone.py` (numbers, blocking, ready words only, money of 1,500 random payments stays the same to the rupee, a player who is away, a deleted login), and the whole way between two players in our own copy: swap, pay, call, answer.

Weak: the phone rings only while one plays; there are no notices when the page is closed.

## Level 119: what a month costs (2 Jan)

Until now a rented room cost ₹400 for each night. Now there is a month, as with the instalments of a loan.

| | |
|---|---|
| A month | 40 minutes of play. It stands still while one is away |
| Rent | ₹1,500, the first one when one moves in |
| Power | ₹7.50 a unit: 30 units a month, 8 for each night, 70 for a cooler |
| Time to pay | 10 minutes of play |
| A late bill | 5% more, once |
| A late power bill | the light is out: the nights are hot, and one wakes up less rested |
| Three late rents | the room goes to somebody else, and what was unpaid is owed: a half of what one earns pays it back |

**Fair to who is away.** All of it counts by the time of play and not by the clock. Somebody who comes back after a week finds the same bills that he left, and the same time to pay them. Whoever had a room from before gets his first bill after a whole month.

**Paying.** Cash, from the savings account, or by itself: then the bank pays each bill as it comes, as long as there is money. The instalments of a loan already went this way.

**No way around it.** Nobody can move to another room while bills are open, and giving a room up costs the power that was used. The bills take less than a half of what the simplest work brings in the same month.

**The load.** The browser counts the months. The server hears of it only when the bank pays: one short step, like any other at the counter.

Checked: `server/tests/test_bills.py` with `bills.mjs` (228 checks, among them 200 lives in which bills come, are paid and get late in any order, and the sums are right to the rupee), a week of an ordinary life in `life.mjs`, and the bills on a computer and a phone.

Weak: there is one kind of room so far, whatever the house and the part of the city. Homes of one's own come next.

## Level 120: a home, a vehicle and fine things (2 Jan)

| What | Price | Back when sold |
|---|---|---|
| Scooter, rickshaw, car | ₹18,000, ₹45,000, ₹1,20,000 | 60% |
| Rajhans Vayu, Rajhans Mahal | ₹12,00,000, ₹16,00,000 | 60% |
| Sunglasses, suit, sherwani, gold watch, gold chain | ₹900, ₹6,000, ₹9,000, ₹12,000, ₹35,000 | 40% |
| A home | ₹1,20,000 at the far edge to about ₹9,00,000 at the southern tip | 90% |

**A home of one's own.** Stand before a house with homes, or go in, and buy one of them. It costs no rent any more, only ₹400 upkeep a month and the power, and a night in it does more good than one in a rented room. One can have three.

**Vehicles.** What is bought stays. Somebody brings it to any road for ₹100, each keeps what is in its own tank, and only one stands in the street at a time. The two fine cars are drawn for this city and after nobody else's: a long, low one for two with a round back, and a tall quiet one with a front like an old palace window. Their maker, Rajhans, and its mark, a swan in a ring, exist only here. Some of them drive about in the traffic, most of them in the south.

**Fine things.** Everyday clothes still cost nothing. The five fine things are sold in the shops for clothes, shoes, jewellery and spectacles; one sees oneself in them before one pays. Only who owns them can put them on.

**Nothing out of nothing.** The server keeps what somebody owns and works out every price itself. Whatever is sold was bought before, and brings less than it cost. Nobody is seen in a fine car or a sherwani that he has not bought, even if his browser says so. A new life begins without homes and vehicles.

**Against made-up money.** A life is played in the browser, and the server checks what it hands over. Until now each time could bring up to ₹2,500 on top of what the time allowed, so a program that handed over its life again and again could have become rich. Now there is one purse for each player that fills up with the time he plays: by ₹18 a second for somebody who has learned nothing, and up to ₹40 for a director, a little more than the best honest player gets without ever pausing. Whatever he earns takes of it. Shifts in a great house and lessons take their time in the same way, so that nobody is a director at once. What is left to a cheater is to do what an honest player does, and as long.

**The load.** Buying, selling and looking are single short requests. Measured in our own copy (`server/tests/load.py`), with 63 agents and 70 viewers: 30 players who buy something and sell it again every six seconds without a pause, far more than anybody does, take 7.4% of one processor core, and 30 who only walk about in a crowd 4.7% in the same run. The memory stays at 395 MB.

Checked: `server/tests/test_goods.py` (the same prices in page and server, 600 random deals in which nobody gets richer, homes, looks, a hard restart, a new life), `test_players.py` (a fine car is seen only under its owner; 16,000 small lies bring no more than one; every honest way to earn stays below the limit, and a whole honest career up to director passes), `wheel.mjs`, `bills.mjs`, and every sheet, both cars and all five things on a computer and a phone.

Weak: homes look inside as they did before, one cannot furnish them yet.

## Level 121: weather and hours that are felt (2 Jan)

The rain, the fog and the heat of Mumbai have been in the sky of this city for long, and trains came late and streets were flooded. Now they are felt by whoever plays. It is still the real weather: outside the monsoon it hardly ever rains here either.

| | What it does |
|---|---|
| Rain on the roads | the traffic and the buses at 62% of their speed in a cloudburst; one needs longer to stand, as before |
| Rain on people | under the umbrella one stays dry; running or on a scooter one is wet through after a minute, and has a cold: tired sooner, until a night in a bed or a doctor |
| Rain and business | chai +25%, vada pav +20%, bhel and fruit -35%, flowers -30%, books -45%; from the shop on, under a roof, only half of what it takes |
| Rain, or before five in the morning | parcels and passengers pay a quarter more |
| Heat from 34 degrees | hunger and tiredness come sooner in the sun; fruit +25%, chai -15% |
| Night | whoever is awake tires a third sooner |
| Fog | the traffic at three quarters of its speed |

Each is said once when it begins, and "Your life" and the sheet of the business tell what it does just now.

**The load.** Nothing new is sent. The server multiplies the takings of a business by one more number. What somebody can have earned at the most went from ₹18 to ₹20 a second, because of the quarter more in the rain.

Checked: `server/tests/test_sky.py` with `sky.mjs` (446 checks: page and server count alike, nothing falls below zero in any weather, old lives go on), and rain, heat and night on a computer and a phone.

Weak: the rides of agents go by their own clock and are not slower in the rain.

## Level 122: missions (2 Jan)

| Mission | What it takes | With whom |
|---|---|---|
| Tiffins in time | three doors, one after the other | alone or with friends |
| Pictures for the paper | three places, in any order | alone or with friends |
| A letter across the city | one desk, 6 to 24 km away | alone or with friends |
| A guest to show around | two places | with one of the people of the city |
| Somebody has lost this | one of the people, who does not stand still | alone |
| Lamps for the lane | six shops in any order, then all meet again | two to four players |
| Two bells at once | two doors within one minute | two to four players |

**Real places.** The server picks them from the 2,300 places on the map around the player, and there is something to do at each of the 101 stations. What is offered stays the same for a day of the city.

**The server looks for itself.** The browser only says "I am here". The server knows where the player is and whether anybody could have come that fast, and it pays. Nobody is paid twice, and late is a half.

**Pay.** ₹150 and 35 paise a metre, less for what one rides by train. Each friend adds a quarter for everybody, the first three of a day bring half as much again, and after 8, 25 and 60 missions people trust one more and pay up to 30% more.

**Strangers.** A player is asked along only by somebody who stands beside him, in ready words, and can say no. Nobody writes anything to anybody.

**Repaired on the way.** A page that never confirmed what it had heard of could make an old payment be forgotten after two hundred more bookings. Now the two oldest become one line with the sum of both, and nothing is lost in either direction. The rupee sign lies in a font file of its own, which is now asked for at the start, like the other letters.

**The load.** Thirty players who ask for missions every three seconds, what there is, one of them, and to give it up again: 9.5% of one core of a small server, 397 MB. Whoever is under way asks only when he is at a place.

Checked: `server/tests/test_missions.py` (something to do at every station, each kind from its beginning to its end, late, too fast, in the wrong order, leaving, too many, nonsense, 1,500 random steps of four players in which the books are right).

**Small repairs.** The paint of a car stays on its body: wheels, glass, chrome and number plates keep their own colours now, on every car. The trim under the front of the Rajhans Vayu no longer hangs loose. Whoever puts on a suit or a sherwani lays the backpack aside, and can take it up again.

Weak: whoever was on a mission when the server starts again has to take it once more.

## Level 123: theft, police, court and jail (2 Jan)

**Small by design.** Only from the pocket of a player who is here, stands beside the thief, has worked already and has at least ₹300; 4 to 12% of it, never more than ₹400. Not twice within half an hour from the same pocket, and not twice within five minutes by the same hand. A bank, a home, a till and everybody who is away are out of reach.

**It can be given back.** One press calls the police, and the money is back at once. If the thief has spent it already, he owes it. Stolen money cannot be handed on.

**Running.** The police are there after 45 seconds. Whoever is 140 metres away by then is not caught, but every police post knows the face for 15 minutes.

**The court.** What he is said to have done, and who has seen it. Whoever owns up gets 60% of it. Whoever denies it may be believed, and if not pays 125%. A fine, or one to ten minutes in jail. Each earlier case adds to it; after two weeks nobody speaks of it.

**The jail.** The House of Correction is a house of this city only. Its gate lies behind every police post, and those who were caught in one part of the city sit together. A shift in the workshop brings ₹60 and takes 25 seconds off; food and a bunk cost nothing. Friends can walk in, and pay the bail. The time goes on while one is away, and a new life opens no gate.

**Out of it.** In "Your life" one can leave all of this aside: nobody reaches into that pocket, and one reaches into nobody's.

**The load.** Thirty players who steal from one another, call the police and stand before the judge, two and two, every three seconds: 7.6% of one core of a small server, 398 MB.

Checked: `server/tests/test_law.py` (each of these rules, a hard restart, nonsense, and 4,000 random steps of two friends who rob, report, deny and bail each other: together they never have more, but for the wages of the workshop).

Weak: the police are not seen running; one hears of them.

## Level 124: teams, races, lane cricket and the richest (2 Jan)

**Races.** The nearest station is the start and the finish. In between lie four gates for a run and five for a ride, drawn anew each week out of the places of the map, in the order that makes a round. Whoever calls a race waits 45 seconds for others. The server looks itself who is at which gate, and nobody gets there faster than it can be done. The twenty best times of a course are kept for the week.

**The pot.** What all put in is what the first ones get: alone all of it back, two 70 and 30, three and more 60, 30 and 10 of a hundred. Whoever leaves before the start has his money back; if nobody comes home, all have.

**Lane cricket.** Six balls each. The server bowls, sometimes slow and sometimes fast, left, straight or right, and works out the runs from the moment in which the bat moves. There is no money in it, so there is nothing to win by cheating.

**Teams.** Up to eight, by asking somebody who stands beside one. A race won against others brings as many points as have come home, up to five, and a match two.

**The richest.** Pocket, bank, homes, vehicles and tills, less the debts, worked out at most every five minutes. One press takes oneself out of it.

**The load.** Thirty players who play lane cricket and look at the boards every two seconds: 9.2% of one core of a small server, 399 MB.

Checked: `server/tests/test_contests.py` (the same course for everybody, the way from gate to gate, the pot to the last rupee, leaving before and after the start, a hard restart, cricket from both sides, teams, nonsense).

Weak: a match is played on the screen, and others in the lane do not see it.

## Level 125: a share market (2 Jan)

**What moves a price.** Each of the six great houses has its luck, a walk that the server takes once in an hour of the city, with a die that cannot be worked out beforehand. The takings of the house follow from it, and the price of its shares in the same moment. Whoever has seen the one has seen the other. Now and then something happens that is worth a line, and moves it more.

**What does not.** What players buy and sell. So friends cannot push a price, and nobody can sell dear to a friend.

**What it costs and brings.** Half a percent of each trade, ₹5 at the least. Every seventh day a share brings 0.3% of its price. Nobody holds more than one part in two hundred of a house. One pays from the pocket or the savings, at the price that one has seen, or not at all. What shares bring cannot be handed on to friends as earned money. When a life ends, its shares are sold, and the sum is written down for who may inherit.

**While the server is away.** It makes up for the hours, at most thirty days of them.

**The load.** Thirty players who buy a share or look at the market, the mayor, a family or the prices (Levels 125 to 129 together) every two seconds: 8.9% of one core of a small server, 399 MB. The prices themselves cost one sum an hour of the city.

Checked: `server/tests/test_shares.py` (price and takings together, every wrong order, the fee to the rupee, the weekly part once and not for shares that were bought after it, three plans that look only at prices over forty runs of sixty days, a hard restart, 600 random steps of two friends who never gain in one moment).

Weak: businesses of players are not on the market; one shares them as before, with a friend.

## Level 126: fame, and a mayor (2 Jan)

**The paper about those who play.** A column in The Lamplight of today: the richest of all when that changes, who has passed ₹25,00,000 and who ₹1,00,00,000, each once, whoever wins a race against others, and the mayor. Whoever has left the list of the richest is not named.

**The vote.** Once in seven days of the city, 28 of our hours. Anybody who has lived here for a quarter of an hour can stand and vote, one login one vote, and may think again until it is counted. It takes two votes at least, and nobody is mayor more than twice in a row.

**The office.** One of four promises, ready-made: trains, the metro, buses and ferries for nothing; lessons for a quarter less; the doctor for a half; double points for the teams. It holds for the week and can do nothing else. There are no parties, no speeches and no names from outside.

**The load.** Measured together with the share market (Level 125): 8.9% of one core for thirty players who ask all the time. The votes are counted once a week.

Checked: `server/tests/test_fame.py` (one vote however often, thinking again, a single vote makes no mayor, twice in a row, those who have just come, who steps back, the paper without those who want to be left alone, a hard restart, a login that goes, 800 random steps).

Weak: the promise changes what something costs on the page, so a page that was changed by hand could ride for nothing in any week. It takes nothing from anybody.

## Level 127: a family, children and heirs (2 Jan)

**To belong together.** Two of those who play can be a family if both say yes, and up to four. Anybody leaves with one press, and nobody is asked why. A home of one is open to all of them. Money stays apart: there is a common purse only if everybody has asked for one, each can put in and take out, and whoever leaves takes his part.

**Children.** A family can take a child of six from the children's home, two at most. Nobody plays a child. It grows a year with each quarter of an hour that one of its family plays, and not while all are away, so it is never neglected by somebody who has a week of his own to live. Once in each year somebody can send it to school, read with it or take it to the park; if nobody has time the school and a grandmother do. At eighteen it takes up a trade that follows from how much care it had, and sends a little home.

**Heirs.** One of the family, or a grown child, can be named. When a life ends and a new one begins, seven tenths of what was left go to the heir; a child of one's own takes half into one's own next life. It is never more than what the one before had earned himself, each time a part of it is lost, and it is paid once. So nobody gets rich by dying, not with two logins either.

**The load.** Measured together with the share market (Level 125): 8.9% of one core for thirty players who ask all the time. Children grow with the clock of those who play, and are written down every half a minute.

Checked: `server/tests/test_family.py` (both must agree, leaving, the purse to the rupee, a child that grows only with play, what becomes of it, an heir paid once, the limit by what was earned, two logins that die in turns, a hard restart, a login that goes).

Weak: a family sees its children only in a list, they do not walk about the city yet.

## Level 128: the body over the years (2 Jan)

**Years.** Everybody begins at twenty-two and is a year older with every two hours that he plays. Time away counts for nothing: whoever comes back after a week or a year is as old and as well as he was. After sixty health fills up a little less far each year, and never to less than seventy. Nobody dies of age.

**Fitness and fevers.** Running and the gym keep one fit, and whoever is fit tires later. A fever comes now and then, seldom to those who eat, sleep and move. It goes after two nights in a bed or with a doctor, and hurts nobody in the meantime; one only tires more quickly.

**Insurance.** ₹150 a month of the city. The doctor is free then, and the hospital costs a tenth. It cannot be taken while one is ill, and ends by itself when there is no money for it.

**The load.** All of it is counted on the page and saved with the life as before; nothing new for the server.

Checked: `server/tests/body.mjs` (every number over long lives of all kinds, old saved lives that know nothing of it, false sums, the insurance to the rupee).

Weak: a fever is a line and a slower step; nobody coughs yet.

## Level 129: prices, wages and tax (2 Jan)

**Prices.** Once a day of the city the server looks at what each of those who play has made, and takes the one in the middle. If people make more than usual, prices rise by one percent at most, and wages follow at half that pace; if they make less, prices fall. All of it stays between 92 and 120 in a hundred, wages between 95 and 115. The one in the middle cannot be pushed by a rich player, by friends who pass money around or by logins that do nothing, and with fewer than five who play prices go back to the usual. On top of it food, rooms and fuel each have a small wave of their own, and food is a little dearer after rain.

**What follows them.** Food, rent, hotels and fuel; the wages of all work, also in the businesses of others; and what a business sells. Homes, vehicles, clothes, shares, loans and the doctor keep their prices, so nobody can buy low and sell high, and no contract changes afterwards.

**Tax.** Only on what somebody takes out of his businesses, never on wages: free up to ₹50,000 in a week of the city, 5% beyond that, 12% beyond ₹5,00,000 and 20% beyond ₹25,00,000. It counts by login, so five businesses are not five times free. What lay in a till on the day it began is not taxed.

**The city's purse.** The tax goes into it, and whoever has worked and has less than ₹1,500 in all can ask for ₹600 once a week. It never gives more than has come in, and the help cannot be handed on to friends.

**The load.** Measured together with the share market (Level 125): 8.9% of one core for thirty players who ask all the time. Prices are counted once a day of the city.

Checked: `server/tests/test_economy.py` and `economy.mjs` (page and server count alike, the tax to the rupee, two owners with a week each, what was there before, the middle against the richest and against four hundred idle logins, wages on both sides, help only out of the purse, a hard restart; and four cities of sixty people over 364 days: prices never leap, work always pays for food and a roof, the rich pay most of the tax).

**Also repaired: the family of one.** Whoever has children but no other player in the family saw "So far you are on your own" and a button "Leave the family". The page now says that no other player is in the family, the button reads "End this family", and before it is pressed the page names the children and says that it cannot be undone.

Weak: the agents have an economy of their own and do not feel these prices.
