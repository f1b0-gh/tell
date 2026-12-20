"""Loopback-only Tell room API. Rust owns every rule and the public projection."""

import argparse
import json
import os
import re
import secrets
import socket
import sqlite3
import subprocess
import threading
import zlib
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from observer import OBSERVER, snapshot
from protocol import GRANT_DECISION, INVESTIGATION, REQUEST, unique
from pydantic import ValidationError

ROOT = Path(__file__).resolve().parents[1]
READS = {"view", "seek"}
GRANT_OPS = {"delegate", "revoke"}
SHARING = {"share", "unshare"}
DELEGATE = "investigator."
LIMIT = 16 * 1024


class Refused(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def encode(obj):
    return json.dumps(
        obj, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()


def invoke(engine, payload):
    proc = subprocess.run(
        [engine], check=False, input=encode(payload), capture_output=True, timeout=15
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


def manage_grant(db, op, rid, public):
    """One grant per solo room. Reissuing the same grant cannot reset its budget."""
    row = db.execute("SELECT token,revoked FROM grants WHERE room=?", (rid,)).fetchone()
    view = public["view"]
    if op == "delegate":
        if view["phase"] != "Playing" or view["hour"] > 5 or (row and row[1]):
            raise Refused("Delegation closed", 403)
        if not row:
            row = (DELEGATE + secrets.token_urlsafe(32), 0)
            db.execute("INSERT INTO grants(room,token) VALUES(?,?)", (rid, row[0]))
        public["delegateToken"] = row[0]
    if op == "revoke":
        if not row:
            raise Refused("No grant", 403)
        db.execute("UPDATE grants SET revoked=1 WHERE room=?", (rid,))
    public["delegation"] = (
        "available" if not row else "revoked" if row[1] or op == "revoke" else "granted"
    )
    if row:
        # Owner only. Receipts describe historical permission, never a promise
        # of future authority. A seek must not disclose a later grant or debit.
        decisions = db.execute(
            """SELECT e.revision,e.policy,e.remaining FROM investigation_evidence e
               JOIN grants g ON e.grant_id=g.id WHERE g.room=? AND e.revision<=?
               ORDER BY e.revision""",
            (rid, public["at"]),
        )
        public["authority"] = [
            {
                "revision": rev,
                "policy": policy,
                "remaining": left,
                "decision": "allowed",
            }
            for rev, policy, left in decisions
        ]


def manage_observer(db, op, rid, public):
    row = db.execute("SELECT token FROM observers WHERE room=?", (rid,)).fetchone()
    if op == "share":
        if not row:
            row = (OBSERVER + secrets.token_urlsafe(32),)
            db.execute("INSERT INTO observers VALUES(?,?)", (rid, row[0]))
        if not row[0]:
            raise Refused("Observer access revoked", 403)
        public["observerToken"] = row[0]
    if op == "unshare":
        if not row:
            raise Refused("No observer", 403)
        db.execute("UPDATE observers SET token=NULL WHERE room=?", (rid,))
        row = (None,)
    public["observer"] = "available" if not row else "granted" if row[0] else "revoked"


def observe(db, engine, data):
    # Resolve authorization before any receipt lookup, in the same transaction
    # as the read. An observer never obtains the seat or an earlier reply.
    if data["op"] != "view":
        raise Refused("Read-only observer", 403)
    row = db.execute(
        "SELECT r.state FROM observers o JOIN rooms r ON o.room=r.id WHERE o.token=?",
        (data["token"],),
    ).fetchone()
    if not row:
        raise Refused("Unknown observer", 403)
    _, public = invoke(engine, {"op": "view", "room": json.loads(row[0])})
    return encode(snapshot(public))


def investigate(command):
    try:
        INVESTIGATION.validate_python(command)
    except ValidationError:
        return False
    return True


def rights(pdp, rid, grant, revoked, committed, public):
    # Only authoritative server inputs cross the worker boundary. No secrets,
    # player input, seed or private game state are needed for a decision.
    snapshot = {
        "room": rid,
        "grant": grant,
        "revoked": bool(revoked),
        "committed": committed,
        "revision": public["revision"],
        "playing": public["view"]["phase"] == "Playing",
        "hour": public["view"]["hour"],
    }
    try:
        result = subprocess.run(
            [pdp, "--evidence"],
            check=True,
            input=encode(snapshot),
            capture_output=True,
            timeout=5,
        )
        evidence = GRANT_DECISION.validate_python(
            json.loads(result.stdout, object_pairs_hook=unique)
        )
    except (OSError, subprocess.SubprocessError, ValueError, RecursionError) as error:
        raise Refused("Policy unavailable", 503) from error
    if evidence["decision"] == "deny":
        raise Refused("Grant inactive", 403)
    return evidence


def delegated(db, engine, pdp, data):
    op = data["op"]
    if not pdp or op not in ("view", "order"):
        raise Refused("Operation not delegated", 403)
    row = db.execute(
        """SELECT g.id,g.room,g.revoked,r.state FROM grants g
           JOIN rooms r ON r.id=g.room WHERE g.token=?""",
        (data["token"],),
    ).fetchone()
    if not row:
        raise Refused("Unknown grant", 403)
    grant, rid, revoked, raw = row
    room = json.loads(raw)
    if room["mode"] != "solo":
        raise Refused("Solo practice only", 403)
    committed = [
        r[0]
        for r in db.execute(
            "SELECT revision FROM investigations WHERE grant_id=? ORDER BY revision",
            (grant,),
        )
    ]
    _, public = invoke(engine, {"op": "view", "room": room})
    permission = rights(pdp, rid, grant, revoked, committed, public)
    can_act = permission["decision"] == "investigate"
    if op == "order":
        command = data.get("command")
        if not investigate(command):
            raise Refused("Operation not delegated", 403)
        key = data.get("requestId")
        if not key:
            raise Refused("Missing request ID")
        # A retry needs current read access even when the last order is spent.
        prior = db.execute(
            "SELECT revision,command,response FROM investigations WHERE grant_id=? AND key=?",
            (grant, key),
        ).fetchone()
        if prior:
            if prior[0] - 1 != data.get("revision") or prior[1] != encode(command):
                raise Refused("Request ID already used", 409)
            return zlib.decompress(prior[2])
        if not can_act:
            raise Refused("Investigation budget exhausted", 403)
        if data.get("revision") != public["revision"]:
            raise Refused("Day changed. Refresh this seat.", 409)
        room, public = invoke(engine, {"op": "order", "room": room, "command": command})
        committed.append(public["revision"])
        after = rights(pdp, rid, grant, revoked, committed, public)
        if (
            after["policy"] != permission["policy"]
            or after["remaining"] + 1 != permission["remaining"]
        ):
            raise Refused("Inconsistent policy decision", 503)
        can_act = after["decision"] == "investigate"
        db.execute("UPDATE rooms SET state=? WHERE id=?", (encode(room), rid))

    # A delegated client never receives the seat token or human strategy aids.
    reply = {
        k: public[k]
        for k in (
            "mode",
            "pack",
            "day",
            "days",
            "view",
            "events",
            "severity",
            "cells",
            "revision",
            "at",
            "outcome",
            "listening",
        )
    }
    reply["actions"] = [
        a for a in public["actions"] if can_act and investigate(a["command"])
    ]
    body = encode(reply)
    if op == "order":
        db.execute(
            "INSERT INTO investigations VALUES(?,?,?,?,?)",
            (grant, public["revision"], key, encode(command), zlib.compress(body)),
        )
        db.execute(
            "INSERT INTO investigation_evidence VALUES(?,?,?,?)",
            (grant, public["revision"], permission["policy"], after["remaining"]),
        )
    return body


def request(db, engine, data, pdp=None):
    """Run inside a write transaction. Any failure rolls back the whole request."""
    try:
        data = REQUEST.validate_python(data)
    except ValidationError as error:
        raise Refused("Invalid request fields") from error
    op = data["op"]
    token = data.get("token", "")
    if token.startswith(OBSERVER):
        return observe(db, engine, data)
    if token.startswith(DELEGATE):
        return delegated(db, engine, pdp, data)
    rid, seat, invite = None, 0, None
    key = data.get("requestId")
    # A random request ID also permits a client to retry a lost start/join.
    scope = data["invite"] if op == "join" else token
    if op == "start" and key is not None:
        # Without a seat yet, the random key itself grants access to the receipt.
        if not re.fullmatch(
            r"[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}",
            key,
        ):
            raise Refused("Use a random UUIDv4 or 16 random bytes as lowercase hex")
        scope = "start:"
    cache = key is not None and op not in READS | GRANT_OPS | SHARING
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
            code = data["invite"]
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
        if op in GRANT_OPS and (not pdp or room["mode"] != "solo"):
            raise Refused("Delegation unavailable", 403)
        if op in SHARING and room["mode"] != "solo":
            raise Refused("Only solo games support observers", 403)
        if op not in READS and op not in ("join", "revoke", "unshare"):
            if data.get("revision") != revision:
                raise Refused("Day changed. Refresh this seat.", 409)
            if room["mode"] == "coop" and op != "branch" and revision % 2 != seat:
                raise Refused("Wait for the other seat", 409)
        payload = {k: data[k] for k in ("at", "command", "policy") if k in data}
        payload.update(
            op="view" if op == "join" or op in GRANT_OPS | SHARING else op, room=room
        )
        room, public = invoke(engine, payload)
        if op == "branch":
            rid, token, invite = insert(db, room)
            seat = 0
        elif op not in READS | GRANT_OPS | SHARING and op != "join":
            db.execute("UPDATE rooms SET state=? WHERE id=?", (encode(room), rid))
            if op == "next":
                # Invalidate old revisions even if the new day has the same length.
                new_token = secrets.token_urlsafe(32)
                db.execute("UPDATE seats SET token=? WHERE token=?", (new_token, token))
                # Keep only the day transition replayable by the old seat.
                db.execute("DELETE FROM receipts WHERE scope=?", (token,))
                token = new_token
    if pdp and room["mode"] == "solo" and op != "seek":
        manage_grant(db, op, rid, public)
    if room["mode"] == "solo":
        manage_observer(db, op, rid, public)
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

    def send(self, code, payload):
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if code == 405:
            self.send_header("Allow", "POST")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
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
        self.send(405, encode({"error": "Use POST /api"}))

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
                result = request(db, self.server.engine, data, self.server.pdp)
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

    def __init__(self, port, db, engine, pdp):
        self.db = db
        self.engine = engine
        self.pdp = pdp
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


def local(db, engine, port, pdp=None):
    db.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with closing(sqlite3.connect(db)) as conn:
        conn.executescript("""
        CREATE TABLE IF NOT EXISTS rooms(id INTEGER PRIMARY KEY,state BLOB,invite TEXT UNIQUE);
        CREATE TABLE IF NOT EXISTS seats(token TEXT PRIMARY KEY,room INTEGER,seat INTEGER,
                                         UNIQUE(room,seat));
        CREATE TABLE IF NOT EXISTS observers(room INTEGER PRIMARY KEY,token TEXT UNIQUE);
        CREATE TABLE IF NOT EXISTS receipts(scope TEXT,key TEXT,payload BLOB,response BLOB,
                                           PRIMARY KEY(scope,key));
        """)
        if pdp:
            conn.executescript("""
            CREATE TABLE IF NOT EXISTS grants(
                id INTEGER PRIMARY KEY, room INTEGER NOT NULL UNIQUE,
                token TEXT NOT NULL UNIQUE, revoked INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS investigations(
                grant_id INTEGER NOT NULL, revision INTEGER NOT NULL, key TEXT NOT NULL,
                command BLOB NOT NULL, response BLOB NOT NULL,
                PRIMARY KEY(grant_id,revision), UNIQUE(grant_id,key));
            CREATE TABLE IF NOT EXISTS investigation_evidence(
                grant_id INTEGER NOT NULL, revision INTEGER NOT NULL,
                policy TEXT NOT NULL, remaining INTEGER NOT NULL,
                PRIMARY KEY(grant_id,revision));
            """)
    db.chmod(0o600)
    server = Server(port, db, engine, pdp)
    server._timers = {}
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=ROOT / ".tell" / "rooms.sqlite")
    parser.add_argument("--port", type=int, default=8859)
    parser.add_argument("--engine", type=Path)
    parser.add_argument(
        "--pdp", action="store_true", help="Enable local solo investigator grants"
    )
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
    pdp = None
    if args.pdp:
        target = Path(os.environ.get("CARGO_TARGET_DIR", ROOT / "target")).resolve()
        subprocess.run(
            [
                "cargo",
                "build",
                "--locked",
                "--manifest-path",
                "tools/pdp/Cargo.toml",
                "--target-dir",
                target,
            ],
            cwd=ROOT,
            check=True,
        )
        pdp = (target / "debug/tell-pdp").resolve(strict=True)
    with local(args.db, args.engine.resolve(strict=True), args.port, pdp) as httpd:
        print(f"Tell API at http://127.0.0.1:{httpd.server_port}/api", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
