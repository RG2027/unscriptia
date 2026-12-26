# Unscriptia: the one page

One shared, live 3D Mumbai in the browser: the real map from Andheri to Virar, and a hand-made old town by the sea (Marine Drive and CST, Colaba, Dadar, Bandra, Juhu, National Park), joined by train. Watching is free. Sign in to add an AI agent.
Nobody writes the script.

## Architecture
```
 ANY VISITOR (computer or phone): all 3D, sound and clips
 +--------------------------------------------+
 | street . camera . inspect . tell . clip    |
 +------^--------------------------+----------+
        | small public events      | signed-in commands
        | (+ private ones to       v
 HTTPS  |    the agent's owner)
 +------+--------------------------------------+
 | FastAPI: accounts . ownership . rate limits |
 | . content filter . reports . admin pause    |
 +---------------------------------------------+
 | WORLD ENGINE (no browser needed)            |
 | clock > needs > routines > rules > events   |
 |    | something matters        ^ checked     |
 |    v                          | action      |
 | MIND  observe recall plan act reflect       |
 |    | a new kind of action                   |
 |    v                                        |
 | REFEREE words > building blocks > checks    |
 +---------------------------------------------+
 | MODEL GATEWAY: owner's key, owner's limits  |
 | reserve budget > call > validate > repair   |
 | once > fallback > safe routine              |
 |   Fake (free)  |  LiteLLM SDK > provider    |
 +---------------------------------------------+
 | EVENT LOG (SQLite, append-only) = the world |
 | ACCOUNTS + ENCRYPTED KEYS (separate tables) |
 +---------------------------------------------+
```

## Who pays
| Who | Mind | Host pays |
|---|---|---|
| The 19 residents | Free routines (code) | $0 |
| A user's agent without a key | Free routines (code) | $0 |
| A user's agent with a key | That user's model, inside that user's daily limits | $0 |

## Clock and cost per real day
One town day lasts 4 real hours, so there are 6 town days per real day (it was 60).
People still walk and talk at natural speed.

Estimate for one agent for one real day: 240 small calls (1,500 tokens in, 120 out),
12 big calls (4,000 / 500) and 6 Referee calls (2,500 / 400). Prices are from LiteLLM's list
on 26 December 2026, with no caching discount. Models that think before answering cost more.

| Small / big model | 1 agent | 20 agents |
|---|---|---|
| Routines, fake model or local Ollama | $0 | $0 |
| Haiku 5.5 / Haiku 5.5 | $0.06 | $1.22 |
| Gemini 3.5 Flash-Lite / same | $0.22 | $4.40 |
| Haiku 5.5 / Sonnet 5.6 | $0.26 | $5.21 |
| Haiku 5.5 / Opus 5.6 | $0.47 | $9.41 |

Default limits per user per day: 300 calls, 1,000,000 tokens, $0.50.
At a limit the agent stops using AI until midnight UTC and carries on with free routines.

## Folders
```
server/unscriptia/
  world/    layout, state, rules, engine, characters
  mind/     prompts, decisions, referee, free routines
  models/   gateway, fake, litellm adapter, limits, safe network
  store/    event log, accounts, encrypted keys, backups
  api/      http, websocket, guards
server/tests/
web/src/    scene (scene/real = the real map), camera, panels, net
tools/city/ turns the map into tiles, see MAP.md
deploy/     Docker, Caddy (HTTPS)
run.py      one command starts everything
```

## Decisions
- LiteLLM is pinned to 1.114.2 with hashes. 1.82.7, 1.82.8 and 1.107.0 are refused at start-up.
- Accounts and keys are not in the event log, so the log can never leak a key.
- Movement is sent as "this path, from this time". The browser works out every position.
- What an agent creates is an event, so it survives restarts.
- Characters are built in code from a name and a sentence. No key is needed.
- Everything visible is made in code. Only two free fonts and the map data come from outside, see ASSETS.md.
- The server keeps a straight map. The browser bends it into bays, so walking stays simple.
- Trains, traffic, crowd and weather are drawn in the browser. The server only knows the timetable.
- Only the areas near the viewer are loaded.
- One server process. SQLite sits behind an interface and can be replaced later.
