"""One fixed lo-sim experiment in a disposable room. Accept no client data."""

import json
import os
import sqlite3
import subprocess
import tempfile
import threading
import zlib
from contextlib import closing, contextmanager
from http.client import HTTPConnection, RemoteDisconnected
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

import serve


class Step(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    action: Literal[
        "grant", "deny-register", "deny-testimony", "lose-after-commit",
        "restart", "retry", "revoke",
    ]
    status: Literal[200, 403, "lost", "restarted"]
    revision: int = Field(ge=0)
    orders: int = Field(ge=0)
    receipts: int = Field(ge=0)
    debits: int = Field(ge=0)


class Trace(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    policy: str = Field(pattern=r"^[a-f0-9]{64}$")
    remaining: int = Field(ge=0)
    steps: list[Step]


class DropAfterCommit(serve.Handler):
    def send(self, code, payload):
        if code == 200:
            self.close_connection = True
        else:
            super().send(code, payload)


def require(condition):
    if not condition:
        raise RuntimeError("The isolated experiment did not reproduce")


@contextmanager
def room(path, engine, pdp):
    with serve.local(path, engine, 0, pdp) as server:
        worker = threading.Thread(target=server.serve_forever, args=(0.05,))
        worker.start()
        try:
            yield server
        finally:
            server.shutdown()
            worker.join()


def post(server, op, *, expected=200, **args):
    with closing(HTTPConnection("127.0.0.1", server.server_port, timeout=15)) as conn:
        conn.request("POST", "/api", serve.encode(dict(op=op, **args)),
                     {"Content-Type": "application/json"})
        response = conn.getresponse()
        require(response.status == expected)
        return json.loads(response.read())


def experiment(engine, pdp, probe):
    # The simulation trace specifies the operations. Track only public counters
    # and HTTP outcomes. The random seat and grant never leave this function.
    def simulate(mode, value):
        return json.loads(subprocess.run(
            [probe, mode], input=serve.encode(value), capture_output=True,
            check=True, timeout=10,
        ).stdout)

    journal = json.loads((serve.ROOT / "fixtures/replay/v5.json").read_text())
    steps = []
    plan = simulate("plan", None)
    with tempfile.TemporaryDirectory(prefix="tell-experiment-") as directory:
        path = Path(directory) / "room.sqlite"

        def record(server, action, status):
            day = post(server, "view", token=owner)
            with closing(sqlite3.connect(path)) as db:
                receipts = db.execute("SELECT count(*) FROM investigations").fetchone()[0]
            steps.append(Step(
                action=action, status=status, revision=day["revision"],
                orders=day["view"]["orders"], receipts=receipts,
                debits=len(day.get("authority", [])),
            ))
            return day

        with room(path, engine, pdp) as server:
            owner = post(server, "start", pack="glen", scenario="trail",
                         seed=journal["setup"]["seed"])["token"]
            for revision, event in enumerate(journal["entries"]):
                if "CheckRegister" in event["command"]:
                    break
                post(server, "order", token=owner, revision=revision, command=event["command"])

            grant = post(server, "delegate", token=owner, revision=revision)["delegateToken"]
            before = post(server, "view", token=grant)
            require(before["view"]["hour"] == 3)
            command = before["actions"][0]["command"]
            require("Investigate" in command)
            order = dict(token=grant, revision=revision, requestId="lost-reply", command=command)
            record(server, "grant", 200)
            for name, denied in [
                ("deny-register", event["command"]),
                ("deny-testimony", journal["entries"][-1]["command"]),
            ]:
                post(server, "order", expected=403, **(order | {"command": denied}))
                record(server, name, 403)

            server.RequestHandlerClass = DropAfterCommit
            try:
                post(server, "order", **order)
            except RemoteDisconnected:
                pass
            else:
                raise RuntimeError("The reply was delivered")
            finally:
                server.RequestHandlerClass = serve.Handler
            record(server, "lose-after-commit", "lost")

        # Close the first HTTP server, then reopen the same database.
        with room(path, engine, pdp) as server:
            record(server, "restart", "restarted")
            with closing(sqlite3.connect(path)) as db:
                [(raw,)] = db.execute("SELECT response FROM investigations").fetchall()
                committed = json.loads(zlib.decompress(raw))
            require(post(server, "order", **order) == committed and "authority" not in committed)
            after = record(server, "retry", 200)
            require(after["events"][-1]["command"] == command)
            require(grant not in json.dumps(after))
            require("authority" not in post(server, "seek", token=owner, at=revision))
            [evidence] = after["authority"]
            require(evidence["decision"] == "allowed")
            revoked = post(server, "revoke", token=owner, revision=revision + 1)
            require(revoked["delegation"] == "revoked")
            post(server, "order", expected=403, **order)
            post(server, "order", expected=403,
                 **(order | dict(revision=revision + 1, requestId="after-revocation")))
            record(server, "revoke", 403)
            with closing(sqlite3.connect(path)) as db:
                require(db.execute("SELECT count(*) FROM investigation_evidence").fetchone() == (1,))

    observed = [step.action for step in steps]
    require(simulate("observed", observed) == observed == plan)
    for step in steps:
        debit = int(plan.index(step.action) >= plan.index("lose-after-commit"))
        require(step.receipts == step.debits == debit)
        require(step.orders == before["view"]["orders"] - debit)
        require(step.revision == revision + debit)
    return Trace(policy=evidence["policy"], remaining=evidence["remaining"], steps=steps)


if __name__ == "__main__":
    target = Path(os.environ.get("CARGO_TARGET_DIR", serve.ROOT / "target"))
    print(experiment(
        Path(os.environ.get("TELL_ENGINE", target / "release/table")),
        target / "debug/tell-pdp", target / "debug/examples/demonstrator",
    ).model_dump_json(indent=2))
