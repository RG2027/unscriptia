"""The heavy files in a bucket of R2 (store/bucket.py), against a small copy of its interface: what goes up, what stays, and that nobody notices when anything is wrong."""
import asyncio
import datetime
import gzip
import hashlib
import json
import re
import shutil
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import pytest
from fastapi.testclient import TestClient

from unscriptia.api.app import create_app
from unscriptia.config import Config
from unscriptia.store import bucket

ORIGIN = "https://city.example"


class Fake(BaseHTTPRequestHandler):
    """One bucket called `files`: the S3 side under /files, the public side under /pub."""
    protocol_version = "HTTP/1.1"

    def answer(self, code, body=b"", **headers):
        self.send_response(code)
        for k, v in headers.items():
            self.send_header(k.replace("_", "-"), v)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        w, u = self.server.world, urlsplit(self.path)
        path, q = unquote(u.path), {k: v[0] for k, v in parse_qs(u.query, keep_blank_values=True).items()}
        w["asked"].append(self.command + " " + path)
        if path.startswith("/pub/"):
            data = w["files"].get(path[5:]) if w["public"] else None
            if not data:
                return self.answer(404)
            return self.answer(200, data[0], **data[1], **({"access_control_allow_origin": self.headers["origin"]} if self.headers.get("origin") and f"<AllowedOrigin>{self.headers['origin']}<" in w["cors"] else {}))
        assert self.headers["authorization"].startswith("AWS4-HMAC-SHA256 Credential=KEY/")
        if "cors" in q:
            return self.answer(200, w["cors"].encode()) if w["cors"] else self.answer(404, b"<Error><Code>NoSuchCORSConfiguration</Code></Error>")
        if "list-type" in q:
            names, start = sorted(n for n in w["files"] if n.startswith(q["prefix"])), int(q.get("continuation-token", 0))
            page = "".join(f"<Contents><Key>{n}</Key><Size>{len(w['files'][n][0])}</Size><ETag>&quot;{hashlib.md5(w['files'][n][0]).hexdigest()}&quot;</ETag></Contents>" for n in names[start:start + 3])
            return self.answer(200, f'<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">{page}{f"<NextContinuationToken>{start + 3}</NextContinuationToken>" if start + 3 < len(names) else ""}</ListBucketResult>'.encode())
        data = w["files"].get(path[len("/files/"):])
        self.answer(200, data[0]) if data else self.answer(404, b"<Error><Code>NoSuchKey</Code></Error>")

    def do_PUT(self):
        w, u, body = self.server.world, urlsplit(self.path), self.rfile.read(int(self.headers["content-length"]))
        assert self.headers["x-amz-content-sha256"] == hashlib.sha256(body).hexdigest()
        if w["refuse"]:
            return self.answer(403, f"<Error><Code>{w['refuse']}</Code></Error>".encode())
        if u.query.startswith("cors"):
            if not w["may_open"]:
                return self.answer(403, b"<Error><Code>AccessDenied</Code></Error>")
            w["cors"] = body.decode()
            return self.answer(200)
        name = unquote(u.path)[len("/files/"):]
        w["files"][name] = (body, {k.replace("-", "_"): self.headers[k] for k in ("content-type", "content-encoding", "cache-control") if self.headers.get(k)})
        w["puts"].append(name)
        self.answer(200)

    def log_message(self, *a):
        pass


@pytest.fixture
def r2():
    s = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    s.world = dict(files={}, puts=[], asked=[], cors="", public=True, may_open=True, refuse="")
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield s
    s.shutdown()
    s.server_close()


@pytest.fixture
def web(tmp_path):
    for name, n in (("city/abc123", 8), ("above/0123456789", 2), ("bus/01234567", 2), ("inside/0123456789", 2)):
        d = tmp_path / name
        d.mkdir(parents=True)
        for i in range(n):
            f = d / (f"{i}_{i}" + (".webp" if "above" in name else ".bin" if "city" in name else ".json"))
            f.write_bytes(f"{name} {i}".encode() if f.suffix == ".webp" else gzip.compress(f'{{"{name}": {i}}}'.encode(), mtime=0))
    (tmp_path / "tex").mkdir()
    (tmp_path / "tex" / "skyday.webp").write_bytes(b"sky")
    (tmp_path / "tex" / "README.txt").write_text("stays here")
    return tmp_path


def env(r2, **more):
    at = f"http://127.0.0.1:{r2.server_address[1]}"
    return {"UNSCRIPTIA_R2_ACCOUNT_ID": "a" * 32, "UNSCRIPTIA_R2_ACCESS_KEY_ID": "KEY", "UNSCRIPTIA_R2_SECRET_ACCESS_KEY": "SECRET", "UNSCRIPTIA_R2_BUCKET": "files", "UNSCRIPTIA_R2_PUBLIC_URL": at + "/pub/", "UNSCRIPTIA_R2_ENDPOINT": at} | more


def move(r2, web, **more):
    s, why = bucket.settings(env(r2, **more))
    assert not why
    return asyncio.run(bucket.move(s, web, "abc123", ORIGIN, wait=.2))


def test_the_signature_is_that_of_amazon():
    auth, request = pytest.importorskip("botocore.auth"), pytest.importorskip("botocore.awsrequest")
    from botocore.credentials import Credentials
    now, s = datetime.datetime(2026, 12, 28, 14, 5, 6, tzinfo=datetime.timezone.utc), dict(endpoint="https://x.r2.cloudflarestorage.com", key="AK", secret="S/K+")
    for method, path, query, headers, body in (("PUT", "/files/city/abc/-1_2.bin", {}, {"content-type": "application/octet-stream", "content-encoding": "gzip"}, b"abc"), ("GET", "/files", {"list-type": "2", "prefix": "city/a b/", "continuation-token": "x/y=="}, {}, b""), ("GET", "/files", {"cors": ""}, {}, b"")):
        digest = hashlib.sha256(body).hexdigest()
        ours = bucket.sign(s, method, path, query, headers, digest, now)
        q = request.AWSRequest(method=method, url=s["endpoint"] + path, params=query, headers=dict(headers, **{"X-Amz-Content-SHA256": digest}), data=body)
        a = auth.S3SigV4Auth(Credentials("AK", "S/K+"), "s3", "auto")
        q.context["timestamp"] = now.strftime("%Y%m%dT%H%M%SZ")
        q.headers["X-Amz-Date"] = q.context["timestamp"]
        theirs = a.signature(a.string_to_sign(q, a.canonical_request(q)), q)
        assert ours["authorization"].endswith("Signature=" + theirs), (method, path)


def test_what_is_missing_goes_up_once(r2, web):
    first, w = move(r2, web), r2.world
    assert first["sent"] == 15 and first["files"].keys() == {"/city/abc123", "/above/0123456789", "/bus/01234567", "/inside/0123456789", "/tex"}
    assert all(u.startswith(f"http://127.0.0.1:{r2.server_address[1]}/pub/") and "//" not in u[7:] for u in first["files"].values()) and not any("README" in n for n in w["files"])
    body, how = w["files"]["city/abc123/3_3.bin"]
    assert body == (web / "city/abc123/3_3.bin").read_bytes() and how == dict(content_type="application/octet-stream", content_encoding="gzip", cache_control=bucket.FOREVER) and "content_encoding" not in w["files"]["above/0123456789/0_0.webp"][1]
    w["puts"].clear(), w["asked"].clear()
    assert move(r2, web) == dict(first, sent=0) and not w["puts"] and len(w["asked"]) <= 2 * 5 + 1, "what is there is not even looked through again"
    del w["files"]["ready/city-abc123.json"], w["files"]["city/abc123/5_5.bin"]  # the way up was cut
    w["files"]["city/abc123/6_6.bin"] = (b"half a file", {})
    assert move(r2, web)["sent"] == 2 and sorted(w["puts"]) == ["city/abc123/5_5.bin", "city/abc123/6_6.bin", "ready/city-abc123.json"]
    (web / "tex" / "skyday.webp").write_bytes(b"new sky")
    assert move(r2, web)["files"]["/tex"] != first["files"]["/tex"], "a changed picture gets a new address"


def test_rules_that_are_there_stay(r2, web):
    r2.world["cors"] = "<CORSConfiguration><CORSRule><AllowedOrigin>https://other.example</AllowedOrigin><AllowedMethod>GET</AllowedMethod></CORSRule></CORSConfiguration>"
    move(r2, web)
    assert re.findall("<AllowedOrigin>(.*?)<", r2.world["cors"]) == ["https://other.example", ORIGIN]


@pytest.mark.parametrize("wrong, words", [(dict(public=False), "public access"), (dict(may_open=False), "CORS policy"), (dict(refuse="AccessDenied"), "Object Read & Write"), (dict(refuse="SignatureDoesNotMatch"), "SECRET_ACCESS_KEY"), (dict(refuse="NoSuchBucket"), "no bucket")])
def test_what_is_wrong_is_said_in_plain_words(r2, web, wrong, words):
    r2.world.update(wrong)
    with pytest.raises(bucket.Wrong, match=words) as e:
        move(r2, web)
    assert "SECRET'" not in str(e.value) and "KEY/" not in str(e.value)


def test_settings(r2):
    assert bucket.settings({}) == (None, "") and bucket.settings({"UNSCRIPTIA_R2_BUCKET": " "}) == (None, "")
    s, why = bucket.settings(env(r2, UNSCRIPTIA_R2_BUCKET="", UNSCRIPTIA_R2_SECRET_ACCESS_KEY=""))
    assert s is None and "UNSCRIPTIA_R2_SECRET_ACCESS_KEY, UNSCRIPTIA_R2_BUCKET" in why
    for k, v in (("PUBLIC_URL", "files.example.com"), ("PUBLIC_URL", "http://files.example.com"), ("PUBLIC_URL", "https://x.y; script-src *"), ("PUBLIC_URL", f"https://{'a' * 32}.r2.cloudflarestorage.com/files"), ("ACCOUNT_ID", "me@example.com"), ("BUCKET", "a/b")):
        s, why = bucket.settings(env(r2, **{"UNSCRIPTIA_R2_" + k: v}))
        assert s is None and k in why, v
    assert bucket.settings(env(r2, UNSCRIPTIA_R2_PUBLIC_URL="https://pub-0a1b.r2.dev/", UNSCRIPTIA_R2_ENDPOINT=""))[0]["endpoint"] == f"https://{'a' * 32}.r2.cloudflarestorage.com"


def test_a_process_of_its_own_does_it(r2, web, monkeypatch):
    for k, v in env(r2).items():
        monkeypatch.setenv(k, v)
    changed = []
    f = bucket.Files(web, "abc123", ORIGIN, lambda: changed.append(1))
    assert not f.at and f.host == f"http://127.0.0.1:{r2.server_address[1]}"
    asyncio.run(asyncio.wait_for(f.run(), 60))
    assert changed == [1] and f.at["/city/abc123"].endswith("/pub/city/abc123") and f.say() == "R2" and len(r2.world["puts"]) == 15 + 5


def test_the_page_learns_the_address_only_when_it_works(tmp_path, monkeypatch):
    app = create_app(Config(data=tmp_path, warm_days=0))
    with TestClient(app) as web:
        r, files = web.get("/api/layout"), app.state.files
        assert "files" not in r.json() and files.say() == "This server. R2: off" and "connect-src 'self' ws:; " in r.headers["content-security-policy"]
        files.s, files.at = dict(url="https://files.example.com/x"), {"/tex": "https://files.example.com/x/tex/1"}
        files.changed()
        r = web.get("/api/layout")
        assert r.json()["files"] == files.at and "connect-src 'self' ws: https://files.example.com; " in r.headers["content-security-policy"]


@pytest.mark.skipif(not shutil.which("node") or not (Path(__file__).parents[2] / "web/node_modules").exists(), reason="needs node and the packages of the page")
def test_the_page_takes_a_file_from_here_when_the_bucket_fails():
    r = subprocess.run(["node", str(Path(__file__).with_name("files.mjs"))], capture_output=True, text=True, timeout=60)
    assert r.stdout.strip() == "all good", r.stderr


def test_a_worker_asks_for_the_rules_of_today(tmp_path):
    with TestClient(create_app(Config(data=tmp_path, warm_days=0))) as web:
        assert web.get("/assets/tile.worker-abc.js").headers["cache-control"] == "no-cache" and web.get("/assets/index-abc.js").headers.get("cache-control") != "no-cache"
