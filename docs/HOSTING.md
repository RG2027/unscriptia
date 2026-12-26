# Hosting

Docker is not installed on the PC this was written on, so **these files have not been run yet**.

1. A small Linux server with Docker, and a domain name that points to it.
2. Create `deploy/.env` with `DOMAIN` and `UNSCRIPTIA_SECRET` (48 random characters). Losing the secret makes saved AI keys unreadable.
3. `docker compose -f deploy/compose.yml up -d --build`. Caddy gets the HTTPS certificate by itself.
4. Sign up on the page, then `docker compose -f deploy/compose.yml exec town python run.py make-admin NAME`.

**Backups:** every 6 hours into `/data/backups`, the newest 7 are kept. Copy them to another machine. They hold encrypted keys, but not the secret.
**Restore:** stop `town`, replace `/data/world.sqlite3` with a backup, delete `world.sqlite3-wal` and `-shm`, start.
**Restart:** safe at any moment. Every event is on disk before anyone sees it.

| Setting | Default | Meaning |
|---|---|---|
| `UNSCRIPTIA_MODE` | `local` | `public` for hosting: HTTPS only, no Ollama, no private addresses |
| `UNSCRIPTIA_TOWN_DAY_HOURS` | 4 | real hours in one city day |
| `UNSCRIPTIA_AGENTS_PER_USER` | 2 | |
| `UNSCRIPTIA_WORLD_CALLS_PER_DAY` | 20000 | hard stop for the whole city |
| `UNSCRIPTIA_MAX_VIEWERS` | 500 | |
| `UNSCRIPTIA_WARM_DAYS` | 3 | city days that a new, empty city lives before anyone arrives, so visitors meet people with a past. 0 turns it off |
| `UNSCRIPTIA_SIGNUPS_PER_IP_DAY` | 3 | new accounts per address and day |
