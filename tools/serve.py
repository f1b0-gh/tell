"""Loopback-only Tell server. Rust owns every rule and the public projection."""

import argparse
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
from pathlib import Path
import secrets
import socket
import sqlite3
import subprocess
import threading
import zlib

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/app.js": "app.js",
    "/style.css": "style.css",
}
TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}
OPERATIONS = {
    "start": {"mode", "pack", "scenario", "seed"},
    "join": {"invite"},
    "order": {"command"},
    "auto": {"policy"},
    "advance": set(),
    "seek": {"at"},
    "branch": {"at"},
    "next": set(),
    "view": set(),
}
READS = {"view", "seek"}
LIMIT = 16 * 1024


class Refused(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def encode(obj):
    return json.dumps(
        obj, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()


def unique(items):
    result = dict(items)
    if len(result) != len(items):
        raise Refused("Duplicate field")
    return result


def require_str(data, key):
    value = data.get(key)
    if not isinstance(value, str) or not 1 <= len(value) <= 128:
        raise Refused("Missing or invalid " + key)
    return value


def validate(data):
    if not isinstance(data, dict):
        raise Refused("Expected a request object")
    op = require_str(data, "op")
    allowed = {"op", "requestId"}
    if op not in ("start", "join"):
        allowed.update(["token", "revision"])
        require_str(data, "token")
    if op not in OPERATIONS or data.keys() - (allowed | OPERATIONS[op]):
        raise Refused("Unknown operation or field")
    for field in ("at", "seed", "revision"):
        if field in data and (
            type(data[field]) is not int or not 0 <= data[field] < 2**64
        ):
            raise Refused("Invalid numeric field")
    if "requestId" in data:
        require_str(data, "requestId")
    return op


def invoke(engine, payload):
    proc = subprocess.run(
        [engine], input=encode(payload), capture_output=True, timeout=15
    )
    if proc.returncode:
        raise Refused("Engine unavailable", 503)
    result = json.loads(proc.stdout)
    if "error" in result:
        raise Refused(result["error"])
    return result["room"], result["public"]


def insert(db, room):
    invite = secrets.token_urlsafe(16) if room["mode"] == "coop" else None
    token = secrets.token_urlsafe(32)
    rid = db.execute(
        "INSERT INTO rooms(state,invite) VALUES(?,?)", (encode(room), invite)
    ).lastrowid
    db.execute("INSERT INTO seats VALUES(?,?,0)", (token, rid))
    return rid, token, invite


def request(db, engine, data):
    """Run inside a write transaction. Any failure rolls back the whole request."""
    op = validate(data)
    token = data.get("token", "")
    rid, seat, invite = None, 0, None
    key = data.get("requestId")
    # A random request ID also permits a client to retry a lost start/join.
    scope = require_str(data, "invite") if op == "join" else token
    if op == "start" and key is not None:
        # Without a seat yet, the random key itself grants access to the receipt.
        if not re.fullmatch(
            r"[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}",
            key,
        ):
            raise Refused("Use a random UUIDv4 or 16 random bytes as lowercase hex")
        scope = "start:"
    cache = key is not None and op not in READS
    if cache:
        row = db.execute(
            "SELECT payload,response FROM receipts WHERE scope=? AND key=?",
            (scope, key),
        ).fetchone()
        if row:
            if row[0] != encode(data):
                raise Refused("Request ID already used", 409)
            return zlib.decompress(row[1])

    if op == "start":
        payload = {k: v for k, v in data.items() if k != "requestId"}
        payload.setdefault("seed", secrets.randbits(64))
        room, public = invoke(engine, payload)
        rid, token, invite = insert(db, room)
    else:
        if op == "join":
            code = require_str(data, "invite")
            row = db.execute(
                "SELECT id,state FROM rooms WHERE invite=?", (code,)
            ).fetchone()
            if not row:
                raise Refused("Invalid or used invitation", 403)
            rid, raw = row
            seat = 1
            token = secrets.token_urlsafe(32)
            db.execute("INSERT INTO seats VALUES(?,?,?)", (token, rid, seat))
            db.execute("UPDATE rooms SET invite=NULL WHERE id=?", (rid,))
        else:
            row = db.execute(
                """SELECT r.id,r.state,r.invite,s.seat
                FROM rooms r JOIN seats s ON r.id=s.room WHERE s.token=?""",
                (token,),
            ).fetchone()
            if not row:
                raise Refused("Unknown seat", 403)
            rid, raw, invite, seat = row
        room = json.loads(raw)
        revision = len(room["journal"]["entries"])
        if op not in READS and op != "join":
            if data.get("revision") != revision:
                raise Refused("Day changed. Refresh this seat.", 409)
            if room["mode"] == "coop" and op != "branch" and revision % 2 != seat:
                raise Refused("Wait for the other seat", 409)
        payload = {k: data[k] for k in ("at", "command", "policy") if k in data}
        payload.update(op="view" if op == "join" else op, room=room)
        room, public = invoke(engine, payload)
        if op == "branch":
            rid, token, invite = insert(db, room)
            seat = 0
        elif op not in READS and op != "join":
            db.execute("UPDATE rooms SET state=? WHERE id=?", (encode(room), rid))
            if op == "next":
                # Invalidate old revisions even if the new day has the same length.
                new_token = secrets.token_urlsafe(32)
                db.execute("UPDATE seats SET token=? WHERE token=?", (new_token, token))
                # Keep only the day transition replayable by the old seat.
                db.execute("DELETE FROM receipts WHERE scope=?", (token,))
                token = new_token
    public.update(
        token=token,
        seat=seat,
        invite=invite if seat == 0 else None,
        turn=public["revision"] % 2 if room["mode"] == "coop" else 0,
    )
    body = encode(public)
    if cache:
        db.execute(
            "INSERT INTO receipts VALUES(?,?,?,?)",
            (scope, key, encode(data), zlib.compress(body)),
        )
        db.execute(
            "DELETE FROM receipts WHERE rowid <= (SELECT max(rowid) FROM receipts)-4096"
        )
    return body


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send(self, code, payload, kind="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
        )
        self.end_headers()
        self.wfile.write(payload)

    def valid_host(self):
        host = self.headers.get("Host", "")
        return (
            host
            in (
                f"127.0.0.1:{self.server.server_port}",
                f"localhost:{self.server.server_port}",
            )
            and self.headers.get("Origin", "http://" + host) == "http://" + host
        )

    def do_GET(self):
        page = PAGES.get(self.path.partition("?")[0])
        if not page or not self.valid_host():
            self.send(404, b"{}")
            return
        path = ROOT / "web" / page
        self.send(200, path.read_bytes(), TYPES[path.suffix])

    def do_POST(self):
        try:
            if self.path != "/api" or not self.valid_host():
                raise Refused("Local requests only", 403)
            if (
                self.headers.get_content_type() != "application/json"
                or self.headers.get("Transfer-Encoding")
                or len(self.headers.get_all("Content-Length", [])) != 1
            ):
                raise Refused("Expected a JSON body")
            size = int(self.headers["Content-Length"])
            if not 0 < size <= LIMIT:
                raise Refused("Body exceeds limit", 413)
            data = json.loads(self.rfile.read(size), object_pairs_hook=unique)
            with closing(sqlite3.connect(self.server.db, timeout=15)) as db, db:
                db.execute("BEGIN IMMEDIATE")
                result = request(db, self.server.engine, data)
            self.send(200, result)
        except Refused as e:
            self.send(e.status, encode({"error": str(e)}))
        except (ValueError, RecursionError, UnicodeError):
            self.send(400, encode({"error": "Invalid JSON request"}))
        except (sqlite3.Error, subprocess.TimeoutExpired, OSError):
            self.send(
                503, encode({"error": "Session unavailable. Retry the same request."})
            )


class Server(ThreadingHTTPServer):
    daemon_threads = False

    def __init__(self, port, db, engine):
        self.db = db
        self.engine = engine
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(("127.0.0.1", port), Handler)

    def process_request(self, sock, address):
        if not self.slots.acquire(False):
            self.shutdown_request(sock)
            return

        # The absolute transport deadline also covers clients that stop reading.
        def expire():
            try:
                sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass

        timer = threading.Timer(35, expire)
        timer.daemon = True
        timer.start()
        self._timers[sock] = timer
        try:
            super().process_request(sock, address)
        except Exception:
            self._timers.pop(sock).cancel()
            self.slots.release()
            raise

    def process_request_thread(self, sock, address):
        try:
            super().process_request_thread(sock, address)
        finally:
            self._timers.pop(sock).cancel()
            self.slots.release()


def local(db, engine, port):
    db.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with closing(sqlite3.connect(db)) as conn:
        conn.executescript("""
        CREATE TABLE IF NOT EXISTS rooms(id INTEGER PRIMARY KEY,state BLOB,invite TEXT UNIQUE);
        CREATE TABLE IF NOT EXISTS seats(token TEXT PRIMARY KEY,room INTEGER,seat INTEGER,
                                         UNIQUE(room,seat));
        CREATE TABLE IF NOT EXISTS receipts(scope TEXT,key TEXT,payload BLOB,response BLOB,
                                           PRIMARY KEY(scope,key));
        """)
    db.chmod(0o600)
    server = Server(port, db, engine)
    server._timers = {}
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=ROOT / ".tell" / "rooms.sqlite")
    parser.add_argument("--port", type=int, default=8859)
    parser.add_argument("--engine", type=Path)
    args = parser.parse_args()
    if args.engine is None:
        subprocess.run(
            ["cargo", "build", "--release", "--locked", "--bin", "table"],
            cwd=ROOT,
            check=True,
        )
        args.engine = (
            Path(os.environ.get("CARGO_TARGET_DIR", ROOT / "target")) / "release/table"
        )
    with local(args.db, args.engine.resolve(strict=True), args.port) as httpd:
        print(f"Tell at http://127.0.0.1:{httpd.server_port}/", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
