# Hosting Unscriptia on your own server

Same setup as the Dynavids backend, next to it on the same server. No Docker. Address: `https://unscriptia.com`; `www.unscriptia.com` leads to it.

```
full tests on your PC > push to main > "Run workflow" > GitHub: short check, build > rsync to releases/<id>
  > tried on port 18870 with a copy of the world > world saved > backend + frontend switched > healthy? yes: done
                                                                                               no: old version back
```

## Folders, port, names

| On the server | What it is |
|---|---|
| `/home/rahul/apps/unscriptia/backend/releases/<id>` | the backend, one folder per version; the last 5 are kept |
| `/home/rahul/apps/unscriptia/frontend/releases/<id>` | the built web app of the same version |
| `.../backend/current`, `.../frontend/current` | links to the version that runs; always the same `<id>` |
| `/home/rahul/apps/unscriptia/backend/env3.12` | its own Python environment (a link into `backend/envs`, so going back also brings the old packages back) |
| `/home/rahul/apps/unscriptia/backend/data` | **the world**: database and backups. A deploy never erases it |
| `/home/rahul/apps/unscriptia/backend/.env` | the secret key; never sent by a deploy |
| `/home/rahul/apps/unscriptia/backend/logs` | one log per deploy |
| `/etc/unscriptia-deploy.conf` | settings, written by the setup command |
| `unscriptia-api` | the systemd service: user rahul, 1 worker, on `127.0.0.1` |
| `/usr/local/sbin/unscriptia-ctl` | the only thing rahul may run as root without a password for this: restart, stop, status of that service |
| nginx site `zz-unscriptia.conf` | HTTPS for the domain |

**Port: 8870** if it is free, otherwise the next free one. Never 8862. Port + 10000 is used for a minute during a deploy, for the check. The setup command prints the port; it is also in `/etc/unscriptia-deploy.conf`.

The backend also serves the web app, from the frontend folder of its own version. So page and backend can never be different versions, and nginx only needs one rule.

## What do I put in .env?

**Nothing. The setup command makes it**, with one line (you add the admin key yourself in step 6):
```
UNSCRIPTIA_SECRET=<64 random characters, made for you>
```
**Keep a copy of this file in a safe place.** Without it, saved AI keys cannot be read. AI keys do not go here: every user adds their own on the page. More settings are possible, see the end.

## Steps

**1. DNS**, where you bought the domain: two `A` records, `@` and `www`, both with the IPv4 address of the server. Remove other `A` and `AAAA` records of these two names. With Cloudflare, choose "DNS only".

**2. Copy the setup files to the server** (on your PC, in the project folder; your server address in place of `SERVER`; add `-P PORT` after `scp` if SSH is not on port 22):
```powershell
scp -r deploy rahul@SERVER:unscriptia-setup
```

**3. Run the setup command once** (on the server, as rahul):
```
sudo UN_EMAIL=YOUR@EMAIL bash ~/unscriptia-setup/setup_server.sh
```
The e-mail is for Let's Encrypt, which gives the HTTPS certificate; giving it accepts their terms. If something is missing, the command stops before changing anything and says what to do. If the DNS is not ready, it does the rest and says `NOT YET`; run the same command again later.

**4. GitHub secrets**: Unscriptia repository > Settings > Secrets and variables > Actions > Secrets. The same five names **and values** as in app-dynavids. GitHub does not show saved values, so type them again.

| Secret | Value |
|---|---|
| `VPS_HOST` | address of the server |
| `VPS_USER` | `rahul` |
| `VPS_PASSWORD` | the SSH password of rahul |
| `VPS_PORT` | SSH port, usually `22` |
| `VPS_KNOWN_HOSTS` | the known_hosts lines of the server |

If you do not have the `VPS_KNOWN_HOSTS` value any more, this prints it (on your PC):
```powershell
ssh-keyscan -p 22 SERVER
```

**5. Send the first version**: push to main, then Actions > Unscriptia CI/CD > **Run workflow**. It checks and deploys in one go. The first time takes some minutes longer, because the Python packages are installed.

**6. The admin page.** Choose a key of 16 characters or more. On the server, add this line to `~/apps/unscriptia/backend/.env`:
```
UNSCRIPTIA_ADMIN_KEY=your own key
```
Then restart, open https://unscriptia.com/admin and type the key:
```
bash ~/apps/unscriptia/backend/current/deploy/release.sh restart
```
On your own PC the same line goes into `.env` in the project folder. Never into the code or the repository.

**7. Every release after that:** run all tests on your own PC (`.venv/bin/python -m pytest server/tests -q`, on Windows `.venv\Scripts\python`), push, then **Run workflow**. A push alone starts nothing.

What GitHub checks before it touches the server: the server scripts, the tests in `deploy/core-tests.txt` (the saved world and everybody in it, accounts and keys, the deploy itself) and the build of the page. If something in `deploy/` or in the list of Python packages differs from the live version, it also rehearses the whole deploy on a throwaway machine; that takes about four minutes more. On the server a new version still has to start on a copy of the world first, and the old one comes back by itself if the new one does not run.

## Later

On the server, as rahul: `bash ~/apps/unscriptia/backend/current/deploy/release.sh` and one of

| | |
|---|---|
| `status` | which version runs, and is it healthy |
| `restart` | needed after a change in `.env` |
| `rollback` | back to the version before, backend and frontend together |
| `backup` | an extra backup now |
| `make-admin NAME` | give a user the admin page |

- **Messages of the service:** `sudo journalctl -u unscriptia-api -n 50`
- **Another domain, port or certificate:** `sudo UN_DOMAIN=NAME bash ~/apps/unscriptia/backend/current/deploy/setup_server.sh`, or `UN_API_PORT=NUMBER`, or `UN_CERT=FOLDER`. What you do not name stays as it was. The world and `.env` are kept.
- **Changed `setup_server.sh`, `unscriptia-ctl`, `systemd` or `nginx` files:** a deploy sends them but does not install them. After the deploy, run the setup command from `current` once.
- **Backups:** in `backend/data/backups`: every 6 hours (the newest 7 are kept), `before-deploy.sqlite3` from just before the last deploy, `before-rupees-*.sqlite3` from just before the city went over to rupees (kept for good), and your extra ones. Copy them to another machine too.
- **Put a backup back:** `sudo systemctl stop unscriptia-api`; in `backend/data`, delete `world.sqlite3-wal` and `world.sqlite3-shm` and copy the backup over `world.sqlite3`; `sudo systemctl start unscriptia-api`.
- **When a new version fails:** the old one comes back with the world as it is. Only if it cannot start with that world, the copy from just before the deploy is used, and the other one is kept as `backups/after-failed-deploy.sqlite3`.
- A deploy restarts the city. Visitors reconnect by themselves after some seconds.

## Found by search engines and AI assistants

These files are part of the web app and go out with every deploy (`web/public`, `web/index.html`):

| File | For |
|---|---|
| `/robots.txt` | lets every search engine and AI crawler in; `/admin` and `/api/` stay out |
| `/sitemap.xml` | the list of pages: one, plus `llms.txt` |
| `/llms.txt` | what Unscriptia is, in plain words, for AI assistants. Change it when the city changes |
| `/share.jpg` | the picture in WhatsApp, X, LinkedIn, Telegram. New one: `python tools/share.py picture.png` |
| `/manifest.webmanifest`, icons | "Add to home screen" on phones |

After the first deploy, once:
1. [Google Search Console](https://search.google.com/search-console): add the domain `unscriptia.com`, prove it with the TXT record that Google shows, then Sitemaps > `https://unscriptia.com/sitemap.xml`, and URL inspection > `https://unscriptia.com/` > Request indexing.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters): "Import from Google Search Console". Some AI assistants search with Bing.
3. Send the link to yourself in WhatsApp and look at the preview. LinkedIn keeps old previews: [Post Inspector](https://www.linkedin.com/post-inspector/) reads them again.

With Cloudflare in front, look at Security > Bots: "Block AI bots" must be off, or `robots.txt` is of no use.

On another domain, replace `https://unscriptia.com` in `web/index.html`, `robots.txt`, `sitemap.xml` and `llms.txt`. Links to one person's life (`/#/life/...`) show the preview of the whole site: the part after `#` never reaches the server.

## Where it differs from Dynavids

| | Why |
|---|---|
| own port, Python environment, service, nginx site | so nothing of Dynavids changes |
| one workflow and one release number for backend and frontend | they must always be the same version |
| no workers, always 1 process | the whole city lives in one process |
| a changed package list gets a new environment beside the old one | a rollback also gets its old packages |
| the world is saved before every switch | so a bad version cannot spoil it |
| GitHub rehearses a changed way to the server on a throwaway Linux machine | problems show up before they reach the server |

`VPS_PASSWORD` lets GitHub log in as rahul, who also owns Dynavids. So protect this repository as well as that one.

## Other settings

Add them to `backend/.env`, then `release.sh restart`. None is needed.

| Setting | Default | Meaning |
|---|---|---|
| `UNSCRIPTIA_ADMIN_KEY` | none | opens /admin. Without it the admin page stays shut |
| `UNSCRIPTIA_TOWN_DAY_HOURS` | 4 | real hours in one city day |
| `UNSCRIPTIA_AGENTS_PER_USER` | 2 | |
| `UNSCRIPTIA_WORLD_CALLS_PER_DAY` | 20000 | hard stop for the whole city |
| `UNSCRIPTIA_REAL_WEATHER` | 1 | the real weather of Mumbai, one request in half an hour to api.met.no that names the address of this site (`UNSCRIPTIA_ORIGIN`). 0 turns it off |
| `UNSCRIPTIA_REAL_NEWS` | 1 | what goes wrong in the real Mumbai today happens in the city too, one request in three hours to api.gdeltproject.org that names the address of this site. 0 turns it off |
| `UNSCRIPTIA_DECIDE_KEY` | none | a key of OpenRouter for the AI of the house, see below. Without it the rules decide |
| `UNSCRIPTIA_DECIDE_USD` | none | its daily limit in dollars. Without it nothing is asked. `0`: only free models |
| `UNSCRIPTIA_DECIDE_FREE` | `z-ai/glm-5.3:free,google/gemma-4-26b-a4b-it:free,openrouter/free` | free models, in this order |
| `UNSCRIPTIA_DECIDE_PAID` | `deepseek/deepseek-v4.1-flash` | one cheap model, asked when no free one answers. Empty: none |
| `UNSCRIPTIA_DECIDE_PRICE` | `0.10,0.50` | the highest price for it, in dollars for a million tokens in and out |
| `UNSCRIPTIA_DECIDE_CALLS` | 300 | most questions a day |
| `UNSCRIPTIA_MAX_VIEWERS` | 500 | |
| `UNSCRIPTIA_WARM_DAYS` | 3 | city days that a new, empty city lives before anyone arrives. 0 turns it off |
| `UNSCRIPTIA_FLIGHTS` | 1 on a public site, else 0 | real aircraft from adsb.lol: one request for all viewers, at most every 216 seconds and 400 a day, only while somebody watches. 0 turns it off |
| `UNSCRIPTIA_SIGNUPS_PER_IP_DAY` | 3 | new accounts per address and day |

### The AI of the house

It thinks over the big decisions of the people who have no AI of their own: a judge's verdict, a doctor's diagnosis, a friend's advice, facing an angry boss, forgiving, a marriage, a loan, what to save for, going to the films, who gets a lead, a vote, going to the High Court. About 80 questions a day. Everything else in the city stays with the rules, and the rules also decide when nobody answers.

1. Make a key at openrouter.ai, and give the key itself a credit limit there.
2. On the server, add two lines to `~/apps/unscriptia/backend/.env`:
```
UNSCRIPTIA_DECIDE_KEY=your key
UNSCRIPTIA_DECIDE_USD=0.10
```
3. Restart: `bash ~/apps/unscriptia/backend/current/deploy/release.sh restart`. The admin page then says "AI of the house: on", how many questions it had today and what they cost.

OpenRouter gives 50 free answers a day, and 1,000 to an account that has ever bought 10 credits. What a question can cost at most is held back from the limit before it is sent. Questions hold only what the city made up; an agent that belongs to a user is never in them.

### The heavy files in R2

The map, the textures, the pictures from above, the plans of the malls and the bus routes are about 12,500 files and 70 MB. They can come from a bucket of Cloudflare R2, so that every new visitor takes nothing from this server but the page itself. Without these settings everything goes on as before.

1. In Cloudflare, R2: make a new bucket, only for this.
2. The bucket, Settings, public access: connect a domain of yours that is on Cloudflare, such as `files.example.com`. The `r2.dev` address works too, but Cloudflare limits how fast it answers and means it for trying out.
3. The bucket, Settings, CORS policy: paste this, with the address of your site.
```
[{"AllowedOrigins": ["https://unscriptia.com"], "AllowedMethods": ["GET", "HEAD"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 86400}]
```
4. R2, API tokens: make one with "Object Read & Write" for this one bucket. It shows an access key ID and a secret access key. (A token for all buckets could set step 3 by itself, but it could also reach your other buckets.)
5. On the server, add five lines to `~/apps/unscriptia/backend/.env`:
```
UNSCRIPTIA_R2_ACCOUNT_ID=the account ID, 32 letters and digits, on the R2 page
UNSCRIPTIA_R2_ACCESS_KEY_ID=from step 4
UNSCRIPTIA_R2_SECRET_ACCESS_KEY=from step 4
UNSCRIPTIA_R2_BUCKET=the name of the bucket
UNSCRIPTIA_R2_PUBLIC_URL=the address from step 2, with https://
```
6. Restart: `bash ~/apps/unscriptia/backend/current/deploy/release.sh restart`.

The server then looks into the bucket and uploads what is missing, in a process of its own with low priority. What is there already is not sent again. Then it fetches a file of each kind the way a visitor's browser would. Only when that works does the page load them from R2. The admin page says where the files come from, and in plain words what is wrong when they still come from this server; it is tried again every half hour and at every restart. A release with a new map uploads the new files by itself. If the bucket ever fails, a visitor's browser takes the file from this server instead.

Nothing in the bucket is ever deleted from here, so old maps stay in it, about 70 MB each. R2 gives 10 GB for free. `UNSCRIPTIA_R2_ENDPOINT` is only needed for a bucket with a jurisdiction, such as the EU.

The files `deploy/Dockerfile`, `compose.yml` and `Caddyfile` are from an earlier plan. They are not used here and were never run.

## Packed files
`npm run build` writes each script and style sheet of the page three times: plain, `.br` and `.gz`. The server picks the one the browser understands, so no work is done per visitor. All of them must be copied to the server; `deploy/send.sh` does that.
