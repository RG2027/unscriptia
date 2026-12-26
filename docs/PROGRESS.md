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

## Level 13: photo textures, open trains, real faces (26 Dec, UNFINISHED, branch `cloud-work`)
Work stopped half way to move to another computer. The first commit of this branch holds Level 12, the last state that passed all tests, plus the texture files and their server route; the second holds the unfinished work. To get a good version of one file back: `git checkout <first commit> -- web/src/scene/<file>`.

**Done**
- Five CC0 photo textures (Poly Haven): originals in `tools/textures-raw`, small WebP versions (1.88 MB) in `web/public/tex`, made with `node tools/textures.mjs tools/textures-raw`. The server hands them out at `/tex/...`; its test passes. Sources are in `ASSETS.md`.

**Half done**: the types are right in each changed file, but the whole was never built or seen together, and the full tests were not run.

| Part | Files in `web/src/scene` | Written | Known faults |
|---|---|---|---|
| Walls, shops, road | `real/materials.ts`, `real/signs.ts` | 64 invented shop boards, recessed windows, stains, pipes, AC units, cracks and manholes | Never seen working. The last run had a shader compile error (reserved word `cast`); renamed but not run again. Check the browser console first |
| Trains, strangers, truck | `real/moving.ts`, `vehicles.ts` | Open doors with an interior and passengers, varied strangers, painted truck | Seen only in a test scene. Coach has 10,054 to 11,330 triangles (limit 9,000: fewer passengers `room`, handles, round boxes); legs poke through the walking saree (lower `stride` and knee bend); shawl sinks into the chest (add a row at y 1.15); trousers poke through shirt hems; hands are pointed; coach ceiling is dark |
| Faces, hair, clothes | `character.ts`, `geo.ts` | Sculpted head, eyelids, ears, lips, 12 hair styles, beards, skin and cloth shader, pockets, straps | Collars look like tents with a skin gap behind; gap between shoulder and sleeve; trousers bulge at the hips; two bindis with a saree; ear lobes stick out; turban looks stacked; satchel strap floats; seam in long hair; straps too high on sweaters. Walking and sitting not checked |

**Still to do**
1. Build (`npx tsc --noEmit -p .` and `npx vite build` in `web`), then fix shader errors.
2. Fix the faults in the table, checking with pictures by day, dusk, night, in rain and on low quality.
3. Use the photo textures: new `real/photos.ts` (load once, repeat, mipmaps, a neutral 1 x 1 texture until they arrive; on low quality no `-n` files) and use them in `materials.ts`. The wall photo is blue: take only its light and dark, so that houses keep their colours. Stay under 16 textures per material.
4. Run everything: `pytest server/tests` (191 passed at Level 12), `controls.mjs`, `panels.mjs`, `hear.mjs`, `tools/look/sunk.mjs` (must show `low: []`), then measure frames per second and memory against Level 12.

Helpers in `tools/look` were copied from a private folder on a Windows PC: their paths (`D:/Projects/unscriptia`, `.venv/Scripts`, the `msedge` channel, the import path of `../web`) need changing first. `vite.agent.mjs` also needs a proxy for `/city`, or no map tiles load.

**Rules that stay**: no deploy, `main` untouched and `AUTO_DEPLOY` off until the owner says so; no real brands or logos; only free-licence assets, listed in `ASSETS.md`; code and on-screen text in English.
