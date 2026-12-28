"""The heavy files of the city (the map, textures, pictures from above, plans of malls, bus routes) in a bucket of Cloudflare R2, so that visitors load them from there and not from this server.

Off until all five settings are in .env (see .env.example). Then the server does the rest at its next start, in a process of its own beside the city:
what the bucket does not have yet goes up, once for every version of the files; what is there stays as it is. Then it looks at the files the way a browser of a
visitor would. Only when that works does the page get their address. When anything is wrong, everybody goes on getting the files from this server, and the admin page says why.
Nothing in the bucket is ever deleted from here.
"""
import asyncio
import base64
import datetime
import gzip
import hashlib
import hmac
import json
import logging
import os
import re
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote, urlsplit

log = logging.getLogger("unscriptia")
SETTINGS = {"account": "UNSCRIPTIA_R2_ACCOUNT_ID", "key": "UNSCRIPTIA_R2_ACCESS_KEY_ID", "secret": "UNSCRIPTIA_R2_SECRET_ACCESS_KEY", "bucket": "UNSCRIPTIA_R2_BUCKET", "url": "UNSCRIPTIA_R2_PUBLIC_URL"}
AT_ONCE = 8  # files on their way at the same time: some minutes for the whole city, and hardly any work for the server
AGAIN = 1800  # seconds until the next try after one that went wrong
FOREVER = "public, max-age=31536000, immutable"


class Wrong(Exception):
    """Something that the owner can put right, in plain words. Never holds a key."""


def settings(env=os.environ):
    """(settings, what is wrong with them). Both are empty while the bucket is not wanted."""
    s = {k: env.get(name, "").strip().strip("\"'") for k, name in SETTINGS.items()}
    if not any(s.values()):
        return None, ""
    if missing := [name for k, name in SETTINGS.items() if not s[k]]:
        return None, "Still empty in .env: " + ", ".join(missing)
    s["endpoint"] = env.get("UNSCRIPTIA_R2_ENDPOINT", "").strip().rstrip("/") or f"https://{s['account']}.r2.cloudflarestorage.com"
    s["url"] = s["url"].rstrip("/")
    if not re.fullmatch(r"[0-9a-fA-F]{32}", s["account"]):
        return None, "UNSCRIPTIA_R2_ACCOUNT_ID is not an account ID: it has 32 letters and digits"
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", s["bucket"]):
        return None, "UNSCRIPTIA_R2_BUCKET is not the name of a bucket"
    local = re.fullmatch(r"http://127\.0\.0\.1:\d+(/[\w./-]*)?", s["url"])  # the tests
    if not local and not re.fullmatch(r"https://[a-z0-9.-]+\.[a-z]{2,}(/[\w./-]*)?", s["url"]):
        return None, "UNSCRIPTIA_R2_PUBLIC_URL is not an address like https://files.example.com"
    if urlsplit(s["url"]).netloc.endswith(".r2.cloudflarestorage.com"):
        return None, "UNSCRIPTIA_R2_PUBLIC_URL is the address for uploads; it has to be the public one (r2.dev or your own domain)"
    return s, ""


def folders(web, city):
    """What goes to the bucket: {path on this site: (folder here, folder in the bucket)}. The name of a folder changes with what is in it, so no browser ever holds an old file for a new one."""
    out = {f"/city/{city}": (web / "city" / city, f"city/{city}")}
    for name in ("above", "bus", "inside"):
        out |= {f"/{name}/{d.name}": (d, f"{name}/{d.name}") for d in sorted((web / name).iterdir()) if d.is_dir()}
    h = hashlib.sha256()
    for f in sorted((web / "tex").glob("*.webp")):
        h.update(f.name.encode() + hashlib.sha256(f.read_bytes()).digest())
    out["/tex"] = (web / "tex", f"tex/{h.hexdigest()[:12]}")
    return out


def headers_of(name):
    """The same as this server sends (api/app.py). Tiles, plans and routes were packed when they were made."""
    kind = {".bin": "application/octet-stream", ".json": "application/json", ".webp": "image/webp"}[Path(name).suffix]
    return {"content-type": kind, "cache-control": FOREVER} | ({} if name.endswith(".webp") else {"content-encoding": "gzip"})


def sign(s, method, path, query, headers, digest, now=None):
    """Signature version 4 of the S3 interface, for the region "auto" of R2."""
    now = now or datetime.datetime.now(datetime.timezone.utc)
    stamp, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    h = {k.lower(): v for k, v in headers.items()} | {"host": urlsplit(s["endpoint"]).netloc, "x-amz-date": stamp, "x-amz-content-sha256": digest}
    names = ";".join(sorted(h))
    ask = "\n".join([method, path, "&".join(f"{quote(k, safe='')}={quote(v, safe='')}" for k, v in sorted(query.items())), *(f"{k}:{h[k]}" for k in sorted(h)), "", names, digest])
    scope = f"{day}/auto/s3/aws4_request"
    k = b"AWS4" + s["secret"].encode()
    for part in (day, "auto", "s3", "aws4_request"):
        k = hmac.new(k, part.encode(), hashlib.sha256).digest()
    seal = hmac.new(k, "\n".join(["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(ask.encode()).hexdigest()]).encode(), hashlib.sha256).hexdigest()
    return h | {"authorization": f"AWS4-HMAC-SHA256 Credential={s['key']}/{scope}, SignedHeaders={names}, Signature={seal}"}


class Bucket:
    def __init__(self, s, http):
        self.s, self.http = s, http

    async def ask(self, method, key="", query=None, body=b"", headers=None):
        path, query = quote(f"/{self.s['bucket']}" + (f"/{key}" if key else "")), query or {}
        for n in range(5):
            h = sign(self.s, method, path, query, headers or {}, hashlib.sha256(body).hexdigest())
            try:
                r = await self.http.request(method, self.s["endpoint"] + path, params=sorted(query.items()), content=body, headers=h)
                if r.status_code < 500 and r.status_code != 429:
                    return r
            except OSError:
                pass
            except Exception as e:
                if type(e).__module__.split(".")[0] != "httpx":
                    raise
            await asyncio.sleep(min(20, 1.5 * 2 ** n))
        raise Wrong("Cloudflare does not answer. It is tried again by itself")

    @staticmethod
    def check(r, what):
        if r.status_code in (200, 204):
            return r
        code = re.search(r"<Code>(\w+)</Code>", r.text or "")
        raise Wrong({"SignatureDoesNotMatch": "Cloudflare refuses UNSCRIPTIA_R2_SECRET_ACCESS_KEY: it does not belong to the access key ID", "InvalidAccessKeyId": "Cloudflare does not know UNSCRIPTIA_R2_ACCESS_KEY_ID",
                     "NoSuchBucket": "There is no bucket with the name in UNSCRIPTIA_R2_BUCKET in this account", "AccessDenied": f"The key may not {what} in this bucket. It needs \"Object Read & Write\" for it"}
                    .get(code and code[1], f"Cloudflare said {r.status_code}{' ' + code[1] if code else ''} when the server wanted to {what}"))

    async def have(self, prefix):
        """{name: (size, MD5)} of what lies in a folder already."""
        out, more = {}, None
        while True:
            r = self.check(await self.ask("GET", query={"list-type": "2", "prefix": prefix + "/"} | ({"continuation-token": more} if more else {})), "read")
            root = ET.fromstring(r.content)
            ns = root.tag[:root.tag.index("}") + 1] if root.tag[0] == "{" else ""
            for c in root.iter(ns + "Contents"):
                out[c.findtext(ns + "Key")[len(prefix) + 1:]] = (int(c.findtext(ns + "Size")), (c.findtext(ns + "ETag") or "").strip('"'))
            more = root.findtext(ns + "NextContinuationToken")
            if not more:
                return out

    async def bring(self, here, prefix):
        """Brings up what the bucket lacks of a folder, and leaves a note that it is whole. Returns how many files went up."""
        files = sorted(f for f in here.iterdir() if f.suffix in (".bin", ".json", ".webp"))
        note, sum_ = f"ready/{prefix.replace('/', '-')}.json", hashlib.sha256("".join(f"{f.name}{f.stat().st_size}" for f in files).encode()).hexdigest()
        r = await self.ask("GET", note)
        if r.status_code == 200 and r.json().get("sum") == sum_:
            return 0
        if r.status_code != 404:
            self.check(r, "read")
        have, sent, left = await self.have(prefix), 0, iter(files)

        async def carry():
            nonlocal sent
            for f in left:
                body = f.read_bytes()
                if have.get(f.name) == (len(body), hashlib.md5(body).hexdigest()):
                    continue
                self.check(await self.ask("PUT", f"{prefix}/{f.name}", body=body, headers=headers_of(f.name)), "write")
                sent += 1
                await asyncio.sleep(.004)
        await asyncio.gather(*(carry() for _ in range(AT_ONCE)))
        self.check(await self.ask("PUT", note, body=json.dumps(dict(sum=sum_, files=len(files))).encode(), headers={"content-type": "application/json"}), "write")
        return sent

    async def open_for(self, origin):
        """Lets the pages of this site read the bucket (CORS), if the key may set that. Rules that are there stay."""
        r = await self.ask("GET", query={"cors": ""})
        rules = "".join(re.findall(r"<CORSRule>.*?</CORSRule>", r.text, re.S)) if r.status_code == 200 else ""
        if r.status_code not in (200, 404) or f"<AllowedOrigin>{origin}</AllowedOrigin>" in rules:
            return
        body = f"<CORSConfiguration>{rules}<CORSRule><AllowedOrigin>{origin}</AllowedOrigin><AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><MaxAgeSeconds>86400</MaxAgeSeconds></CORSRule></CORSConfiguration>".encode()
        await self.ask("PUT", query={"cors": ""}, body=body, headers={"content-type": "application/xml", "content-md5": base64.b64encode(hashlib.md5(body).digest()).decode()})

    async def seen(self, here, prefix, origin):
        """Does a browser of a visitor get a file of this folder, whole and with leave to read it? Empty if so, else what is wrong. The number at the end keeps an old answer out of the cache of Cloudflare."""
        f = min((f for f in here.iterdir() if f.suffix in (".bin", ".json", ".webp")), key=lambda f: f.stat().st_size)
        try:
            r = await self.http.get(f"{self.s['url']}/{prefix}/{f.name}", params={"look": time.time_ns()}, headers={"origin": origin, "accept-encoding": "gzip"})
        except Exception as e:
            return f"UNSCRIPTIA_R2_PUBLIC_URL does not answer ({type(e).__name__})"
        if r.status_code != 200:
            return f"UNSCRIPTIA_R2_PUBLIC_URL answers {r.status_code}. Is public access switched on for the bucket, and is it the address of this bucket?"
        if r.content != (f.read_bytes() if f.suffix == ".webp" else gzip.decompress(f.read_bytes())):
            return "The public address sends other files than the ones in the bucket"
        if r.headers.get("access-control-allow-origin") not in ("*", origin):
            return f"The bucket does not let {origin} read it yet. In Cloudflare: the bucket, Settings, CORS policy, and there the rule from docs/HOSTING.md"
        return ""


async def move(s, web, city, origin, wait=90):
    """Everything there is to do. Returns {path on this site: address in the bucket}."""
    import httpx
    async with httpx.AsyncClient(timeout=60, limits=httpx.Limits(max_connections=AT_ONCE + 2)) as http:
        b, all_ = Bucket(s, http), folders(web, city)
        sent = 0
        for here, prefix in all_.values():
            sent += await b.bring(here, prefix)
        await b.open_for(origin)
        end = time.monotonic() + wait
        for here, prefix in all_.values():
            while why := await b.seen(here, prefix, origin):
                if time.monotonic() > end:
                    raise Wrong(why)
                await asyncio.sleep(min(5, wait / 4))
        return dict(files={path: f"{s['url']}/{prefix}" for path, (_, prefix) in all_.items()}, sent=sent)


class Files:
    """Beside the city: where visitors get the heavy files from. `at` is empty as long as they come from this server."""

    def __init__(self, web, city, origin, changed, env=os.environ):
        self.web, self.city, self.origin, self.changed = web, city, origin, changed
        self.s, self.why = settings(env)
        self.at, self.busy = {}, False
        if self.s and not origin:
            self.s, self.why = None, "UNSCRIPTIA_ORIGIN is empty: the bucket is only for the public site"
        if self.why:
            log.warning("R2: %s. The files come from this server.", self.why)

    @property
    def host(self):
        """The address that pages may load from, for the Content-Security-Policy."""
        return "{0.scheme}://{0.netloc}".format(urlsplit(self.s["url"])) if self.s else ""

    def say(self):
        return "R2" if self.at else f"This server. R2: {'files are on their way there' if self.busy and not self.why else self.why or 'off'}"

    async def once(self):
        """One try, in a process of its own: packing keys, reading and sending files never holds up the city."""
        p = await asyncio.create_subprocess_exec(sys.executable, "-m", __spec__.name, str(self.web), self.city, self.origin, cwd=Path(__file__).resolve().parents[2], stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        try:
            out, _ = await p.communicate()
        finally:
            if p.returncode is None:
                p.kill()
        try:
            return json.loads(out.decode().strip().splitlines()[-1])
        except (IndexError, ValueError):
            return dict(why="The upload stopped in the middle. It is tried again by itself")

    async def run(self):
        while self.s and not self.at:
            self.busy = True
            r = await self.once()
            self.busy = False
            if "files" in r:
                self.at, self.why = r["files"], ""
                log.info("R2: visitors get the heavy files from the bucket now (%s new files went up).", r["sent"])
                return self.changed()
            self.why = str(r.get("why"))[:400]
            log.warning("R2: %s. The files come from this server.", self.why)
            await asyncio.sleep(AGAIN)


def main(web, city, origin):
    s, why = settings()
    if hasattr(os, "nice"):
        os.nice(15)
    try:
        print(json.dumps(asyncio.run(move(s, Path(web), city, origin)) if s else dict(why=why)))
    except Wrong as e:
        print(json.dumps(dict(why=str(e))))
    except Exception as e:  # the message could hold an address with a name in it: only its kind
        print(json.dumps(dict(why=f"Something went wrong on the way ({type(e).__name__}). It is tried again by itself")))


if __name__ == "__main__":
    main(*sys.argv[1:4])
