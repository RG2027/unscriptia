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

## Questions
- The city has 6 areas and still only 5 residents of its own. Do you want more? They cost nothing.
