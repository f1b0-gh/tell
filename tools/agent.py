"""One local, unranked Tell seat over newline-delimited MCP stdio."""

import argparse
import http.client
import json
import secrets
import sys
from pathlib import Path

MANUAL = Path(__file__).resolve().parents[1] / "docs" / "agent.md"
NUMBER = {"type": "integer", "minimum": 0}
TEXT = {"type": "string"}
VECTOR = {"type": "array", "items": NUMBER, "minItems": 2, "maxItems": 5}


def tool(name, description, properties, required=()):
    return {
        "name": name,
        "description": description,
        "inputSchema": {
            "type": "object",
            "properties": properties,
            "required": list(required),
            "additionalProperties": False,
        },
    }


TOOLS = [
    tool(
        "new_game",
        "Open a local practice day. Training seed is optional.",
        {"pack": TEXT, "scenario": TEXT, "seed": NUMBER},
    ),
    tool(
        "join",
        "Take the second cooperative seat with a single-use invitation.",
        {"invite": TEXT},
        ["invite"],
    ),
    tool("observe", "Read current public observations and legal commands.", {}),
    tool(
        "act",
        "Submit exactly one command at the observed revision.",
        {
            "revision": NUMBER,
            "command": {"oneOf": [TEXT, {"type": "object"}]},
            "requestId": TEXT,
        },
        ["revision", "command"],
    ),
    tool("read_manual", "Read the bundled public rules and tool reference.", {}),
    tool(
        "report_beliefs",
        "Lock basis points for absent/present, ordered case causes, and optionally the profile.",
        {
            "revision": NUMBER,
            "presence": VECTOR,
            "origins": {"type": "array", "items": VECTOR},
            "profile": VECTOR,
        },
        ["revision", "presence", "origins"],
    ),
]


def check_vector(v, n):
    if (
        not isinstance(v, list)
        or len(v) != n
        or any(type(x) is not int or x < 0 for x in v)
        or sum(v) != 10000
    ):
        raise ValueError(f"Expected {n} nonnegative integer weights totaling 10000")


def brier(weights, correct):
    return sum((p - (10000 if i == correct else 0)) ** 2 for i, p in enumerate(weights))


class Seat:
    def __init__(self, port):
        self.port = port
        self.token = None
        self.reports = {}

    def public(self, op, **data):
        if op not in ("start", "join"):
            if not self.token:
                raise ValueError("Open or join a game first")
            data["token"] = self.token
        if op != "view":
            data.setdefault("requestId", secrets.token_hex(16))
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=25)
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
        finally:
            conn.close()
        self.token = body.pop("token")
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

    def call(self, name, args):
        spec = next((x["inputSchema"] for x in TOOLS if x["name"] == name), None)
        if (
            spec is None
            or not isinstance(args, dict)
            or args.keys() - spec["properties"].keys()
            or set(spec["required"]) - args.keys()
        ):
            raise ValueError("Unknown tool or invalid arguments")
        if name == "read_manual":
            return MANUAL.read_text(encoding="utf-8")
        if name == "report_beliefs":
            view = self.public("view")
            rev = args["revision"]
            if (
                type(rev) is not int
                or rev != view["revision"]
                or rev in self.reports
                or view["outcome"] is not None
            ):
                raise ValueError("Report closed, stale or already locked")
            check_vector(args["presence"], 2)
            if not isinstance(args["origins"], list) or len(args["origins"]) != len(
                view["view"]["cases"]
            ):
                raise ValueError("Expected one forecast for every observed case")
            for weights in args["origins"]:
                check_vector(weights, 3)
            if "profile" in args:
                check_vector(args["profile"], 5)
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
        reply["result"] = {"tools": TOOLS}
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
    seat = Seat(parser.parse_args().port)
    stream = sys.stdin.buffer
    while line := stream.readline(65537):
        try:
            if len(line) > 65536:
                while line and not line.endswith(b"\n"):
                    line = stream.readline(65537)
                raise ValueError("Message too large")
            reply = respond(seat, json.loads(line))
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
