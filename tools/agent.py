"""One local Tell seat or read-only observer over newline-delimited MCP stdio."""

import argparse
import http.client
import json
import os
import secrets
import subprocess
import sys
from pathlib import Path

import adviser
import observer
from protocol import Act, Beliefs, DelegatedAct, Empty, Join, NewGame, unique
from pydantic import TypeAdapter, ValidationError

MANUAL = Path(__file__).resolve().parents[1] / "docs" / "agent.md"
TOOLS = {
    "new_game": (NewGame, "Open a local practice day. Training seed is optional."),
    "join": (Join, "Take the second cooperative seat with a single-use invitation."),
    "observe": (Empty, "Read current public observations and legal commands."),
    "act": (Act, "Submit exactly one command at the observed revision."),
    "read_manual": (Empty, "Read the bundled public rules and tool reference."),
    "report_beliefs": (
        Beliefs,
        "Lock basis points for presence, case causes and optionally the profile.",
    ),
}
INVESTIGATOR_TOOLS = {
    "observe": TOOLS["observe"],
    "act": (
        DelegatedAct,
        "Investigate a listed case during hours 3–5. Two orders per grant.",
    ),
    "read_manual": TOOLS["read_manual"],
}


def brier(weights, correct):
    return sum((p - (10000 if i == correct else 0)) ** 2 for i, p in enumerate(weights))


def api(port, op, **data):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=25)
    try:
        conn.request(
            "POST",
            "/api",
            json.dumps(dict(op=op, **data)),
            {"Content-Type": "application/json"},
        )
        res = conn.getresponse()
        body = json.loads(res.read())
        if res.status != 200:
            raise ValueError(body.get("error", "Request failed"))
        return body
    finally:
        conn.close()


class Tools:
    def __init__(self, port, tools):
        self.port = port
        self.inputs = {name: TypeAdapter(model) for name, (model, _) in tools.items()}
        self.tools = [
            {
                "name": name,
                "description": description,
                "inputSchema": self.inputs[name].json_schema(),
            }
            for name, (_, description) in tools.items()
        ]

    def call(self, name, args):
        if not isinstance(name, str) or name not in self.inputs:
            raise ValueError("Unknown tool")
        try:
            args = self.inputs[name].validate_python(args)
        except ValidationError as error:
            raise ValueError("Invalid tool arguments") from error
        if name == "read_manual":
            return MANUAL.read_text(encoding="utf-8")
        return self.execute(name, args)


class Observer(Tools):
    def __init__(self, port, token, snapshot):
        super().__init__(port, {**adviser.TOOLS, "read_manual": TOOLS["read_manual"]})
        self.token = token
        self.snapshot = snapshot

    def position(self):
        if self.snapshot is not None:
            return self.snapshot
        return observer.validate(api(self.port, "view", token=self.token))

    def execute(self, name, args):
        return adviser.QUESTIONS[name](self.position(), **args)


class Seat(Tools):
    def __init__(self, port, delegate=None):
        super().__init__(port, TOOLS if delegate is None else INVESTIGATOR_TOOLS)
        self.token = delegate
        self.reports = {}

    def public(self, op, **data):
        if op not in ("start", "join"):
            if not self.token:
                raise ValueError("Open or join a game first")
            data["token"] = self.token
        if op != "view":
            data.setdefault("requestId", secrets.token_hex(16))
        body = api(self.port, op, **data)
        self.token = body.pop("token", self.token)
        for field in ("invite", "forecast", "insights"):
            body.pop(field, None)
        for action in body["actions"]:
            if isinstance(action.get("preview"), dict):
                action["preview"].pop("patrol", None)
        if op in ("start", "join"):
            self.reports.clear()
        if body["outcome"]:
            body["evaluation"] = self.evaluate(body["outcome"])
        return body

    def evaluate(self, out):
        causes = {r: i for i, r in enumerate(out["observed"])}
        answers = [None] * len(causes)
        for i, root in enumerate(out["roots"]):
            if i in causes:
                answers[causes[i]] = ["Natural", "Accidental", "Hostile"].index(
                    root["origin"]
                )
        present = out["home"] is not None
        kind = out.get("profile", "Opportunist") if present else "Absent"
        labels = ["Absent", "Opportunist", "Demonstrative", "Targeted", "Infiltrated"]
        scores = []
        for revision, report in self.reports.items():
            scores.append(
                {
                    "revision": revision,
                    "presence": brier(report["presence"], int(present)),
                    "origins": [
                        brier(w, truth) for w, truth in zip(report["origins"], answers)
                    ],
                    "profile": brier(report["profile"], labels.index(kind))
                    if "profile" in report
                    else None,
                }
            )
        return scores

    def execute(self, name, args):
        if name == "report_beliefs":
            view = self.public("view")
            rev = args["revision"]
            if (
                rev != view["revision"]
                or rev in self.reports
                or view["outcome"] is not None
            ):
                raise ValueError("Report closed, stale or already locked")
            if len(args["origins"]) != len(view["view"]["cases"]):
                raise ValueError("Expected one forecast for every observed case")
            self.reports[rev] = args
            return {"locked": rev}
        return self.public(
            {"observe": "view", "new_game": "start", "act": "order", "join": "join"}[
                name
            ],
            **args,
        )


def respond(seat, msg):
    if (
        not isinstance(msg, dict)
        or msg.get("jsonrpc") != "2.0"
        or not isinstance(msg.get("method"), str)
    ):
        return {
            "jsonrpc": "2.0",
            "id": None,
            "error": {"code": -32600, "message": "Invalid request"},
        }
    if "id" not in msg:
        return None
    reply = {"jsonrpc": "2.0", "id": msg["id"]}
    method = msg["method"]
    params = msg.get("params", {})
    if not isinstance(params, dict):
        reply["error"] = {"code": -32602, "message": "Expected object parameters"}
    elif method == "initialize":
        supported = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
        version = params.get("protocolVersion")
        reply["result"] = {
            "protocolVersion": version if version in supported else supported[0],
            "serverInfo": {"name": "tell-local", "version": "2.0.0"},
            "capabilities": {"tools": {}},
        }
    elif method == "ping":
        reply["result"] = {}
    elif method == "tools/list":
        reply["result"] = {"tools": seat.tools}
    elif method == "tools/call":
        try:
            result = seat.call(params.get("name"), params.get("arguments", {}))
            text = (
                result
                if isinstance(result, str)
                else json.dumps(result, separators=(",", ":"))
            )
            failure = False
        except (ValueError, OSError, http.client.HTTPException) as e:
            text = str(e)
            failure = True
        reply["result"] = {
            "content": [{"type": "text", "text": text}],
            "isError": failure,
        }
    else:
        reply["error"] = {"code": -32601, "message": "Unknown method"}
    return reply


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8859)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--observer", action="store_true", help="Require TELL_OBSERVER_TOKEN"
    )
    mode.add_argument(
        "--snapshot", type=Path, help="Open a public solo snapshot offline"
    )
    parser.add_argument(
        "--ladyness",
        type=Path,
        metavar="NEW_DIR",
        help="Save a model-free Ladyness practice study and exit",
    )
    parser.add_argument(
        "--compare-from", type=Path, help="Earlier public snapshot for a Ladyness study"
    )
    args = parser.parse_args()
    if args.compare_from and not args.ladyness:
        parser.error("--compare-from requires --ladyness")
    token = os.environ.pop("TELL_INVESTIGATOR_TOKEN", None)
    grant = os.environ.pop("TELL_OBSERVER_TOKEN", None)
    if (args.snapshot and grant is not None) or (
        token is not None and (args.observer or grant is not None or args.snapshot)
    ):
        parser.error("Choose one role")
    if token is not None and not token.startswith("investigator."):
        parser.error("Expected an investigator grant")
    if args.observer or grant is not None:
        if not grant or not grant.startswith(observer.OBSERVER):
            parser.error("Expected TELL_OBSERVER_TOKEN")
        seat = Observer(args.port, grant, None)
    elif args.snapshot:
        try:
            seat = Observer(args.port, None, observer.load_snapshot(args.snapshot))
        except (OSError, ValueError, RecursionError):
            parser.error("Invalid public solo snapshot")
    else:
        seat = Seat(args.port, delegate=token)
    if args.ladyness:
        if not isinstance(seat, Observer):
            parser.error("Ladyness requires a snapshot or read-only observer")
        from ladyness_study import create

        try:
            previous = (
                observer.load_snapshot(args.compare_from) if args.compare_from else None
            )
            print(json.dumps(create(args.ladyness, seat.position(), previous)))
        except FileExistsError:
            parser.error("Choose a new Ladyness directory")
        except (
            ValueError,
            OSError,
            subprocess.SubprocessError,
            http.client.HTTPException,
        ) as error:
            parser.error(str(error))
        return
    stream = sys.stdin.buffer
    while line := stream.readline(65537):
        try:
            if len(line) > 65536:
                while line and not line.endswith(b"\n"):
                    line = stream.readline(65537)
                raise ValueError("Message too large")
            reply = respond(seat, json.loads(line, object_pairs_hook=unique))
        except (ValueError, RecursionError, UnicodeError):
            reply = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": "Invalid JSON"},
            }
        if reply is not None:
            print(json.dumps(reply, separators=(",", ":")), flush=True)


if __name__ == "__main__":
    main()
