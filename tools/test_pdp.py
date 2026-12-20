"""Local Cedar/Dogwood checks against real HTTP, SQLite, Rust and MCP."""

import concurrent.futures
import json
import os
import sqlite3
import subprocess
import sys
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import agent
import test_serve


@unittest.skipUnless(
    os.environ.get("TELL_PDP"), "Run tools/verify_pdp.sh for delegation"
)
class PolicyTest(test_serve.RoomServer):
    def setUp(self):
        self.pdp = Path(os.environ["TELL_PDP"])
        super().setUp()

    def denied(self, op, status=403, **kw):
        with self.assertRaises(HTTPError) as err:
            self.post(op, **kw)
        self.assertEqual(err.exception.code, status)

    def quiet_grant(self):
        owner = self.post("start", seed=20, scenario="quiet")["token"]
        for revision, command in enumerate(
            [{"Close": [84, 0, 85]}, "EndHour", "EndHour"]
        ):
            self.post("order", token=owner, revision=revision, command=command)
        grant = self.post("delegate", token=owner, revision=3)["delegateToken"]
        return owner, grant

    def test_adapter_and_worker_failure(self):
        owner, grant = self.quiet_grant()
        args = {
            "token": grant,
            "revision": 3,
            "command": {"Investigate": 0},
            "requestId": "a",
        }
        # A missing worker or a process that succeeds without a verdict must
        # block the request. The original order must still be actionable.
        for unavailable in (self.db.parent / "missing", Path("/bin/true")):
            with patch.object(self.server, "pdp", unavailable):
                self.denied("order", status=503, **args)
        self.denied("order", status=409, **(args | {"revision": 2}))
        self.denied("order", status=400, **(args | {"room": 1}))
        self.assertEqual(self.post("view", token=owner)["revision"], 3)
        calls = [
            ("tools/list", {}),
            ("tools/call", {"name": "new_game"}),
            (
                "tools/call",
                {"name": "act", "arguments": {"command": "EndHour", "revision": 3}},
            ),
            (
                "tools/call",
                {
                    "name": "act",
                    "arguments": {
                        "command": {"Investigate": 0},
                        "revision": 3,
                        "requestId": "a",
                    },
                },
            ),
        ]
        proc = subprocess.run(
            [
                sys.executable,
                "-B",
                agent.__file__,
                "--port",
                str(self.server.server_port),
            ],
            env={**os.environ, "TELL_INVESTIGATOR_TOKEN": grant},
            input="".join(
                json.dumps({"jsonrpc": "2.0", "id": i, "method": m, "params": p}) + "\n"
                for i, (m, p) in enumerate(calls)
            ),
            capture_output=True,
            check=True,
            text=True,
            timeout=30,
        )
        for secret in (grant, owner):
            self.assertNotIn(secret, proc.stdout + proc.stderr)
        tools, start, end, investigate = [
            json.loads(line)["result"] for line in proc.stdout.splitlines()
        ]
        self.assertEqual(
            {tool["name"] for tool in tools["tools"]}, {"observe", "act", "read_manual"}
        )
        self.assertTrue(start["isError"] and end["isError"])
        self.assertFalse(investigate["isError"])
        self.assertEqual(self.post("view", token=owner)["revision"], 4)

    def test_scope_and_expiry(self):
        for mode in ("coop", "campaign"):
            other = self.post("start", mode=mode)
            self.denied("delegate", token=other["token"], revision=0)
        owner = self.post("start", seed=20, scenario="quiet")["token"]
        grant = self.post("delegate", token=owner, revision=0)
        token = grant["delegateToken"]
        self.assertNotEqual(token, owner)
        self.assertEqual(
            self.post("delegate", token=owner, revision=0)["delegateToken"], token
        )
        self.assertNotIn("delegateToken", self.post("view", token=owner))
        for rev in range(2):
            self.denied("view", token=token)
            self.post("order", token=owner, revision=rev, command="EndHour")
        public = self.post("view", token=token)
        self.assertEqual(public["view"]["hour"], 3)
        for key in (
            "forecast",
            "insights",
            "invite",
            "delegateToken",
            "delegation",
            "room",
        ):
            self.assertNotIn(key, public)
        self.assertNotIn(owner, json.dumps(public))
        for op in ("auto", "next", "advance", "seek", "branch", "delegate", "revoke"):
            params = {"at": 0} if op in ("seek", "branch") else {}
            self.denied(op, token=token, revision=2, requestId="try", **params)
        for cmd in (
            "EndHour",
            {"Ballot": {}},
            {"Ranged": 84},
            {"Investigate": True},
            {"Investigate": 0, "Close": []},
        ):
            self.denied("order", command=cmd, token=token, revision=2, requestId="try")
        self.denied("view", token=token, hour=4, status=400)
        for rev in range(2, 5):
            self.post("order", token=owner, revision=rev, command="EndHour")
        self.denied("view", token=token)

    def test_a_policy_change_or_inconsistent_debit_cannot_commit(self):
        owner, token = self.quiet_grant()
        before = self.post("view", token=owner)
        permission = {"decision": "investigate", "policy": "a" * 64, "remaining": 2}
        for change in ({"policy": "b" * 64, "remaining": 1}, {"remaining": 0}):
            with patch("serve.rights", side_effect=[permission, permission | change]):
                self.denied(
                    "order",
                    status=503,
                    token=token,
                    revision=3,
                    command={"Investigate": 0},
                    requestId="policy-race",
                )
            self.assertEqual(self.post("view", token=owner), before)

    def test_receipt_write_failure_rolls_back_order_and_spend(self):
        owner, token = self.quiet_grant()
        order = {
            "token": token,
            "revision": 3,
            "command": {"Investigate": 0},
            "requestId": "retry",
        }
        before = self.post("view", token=owner)
        with closing(sqlite3.connect(self.db)) as db:
            tables = ("investigations", "investigation_evidence")
            for table in tables:
                with self.subTest(table=table):
                    db.execute(f"""
                        CREATE TRIGGER fail_receipt AFTER INSERT ON {table}
                        BEGIN SELECT RAISE(ABORT, 'simulated failure'); END
                        """)
                    self.denied("order", status=503, **order)
                    self.assertEqual(self.post("view", token=owner), before)
                    for name in tables:
                        self.assertEqual(
                            db.execute(f"SELECT COUNT(*) FROM {name}").fetchone(), (0,)
                        )
                    db.execute("DROP TRIGGER fail_receipt")
            result = self.post("order", **order)
            self.assertEqual(result["revision"], 4)
            self.assertEqual(self.post("order", **order), result)
            self.assertEqual(
                db.execute("SELECT revision FROM investigations").fetchall(), [(4,)]
            )

    def test_commit_retry_restart_and_revoke(self):
        owner = self.post("start", seed=9, scenario="trail")["token"]
        # Three legal investigations and three orders at hour five.
        commands = (
            [{"Ranged": 84}] * 3
            + ["EndHour"] * 3
            + [
                {"Ranged": 39},
                {"Close": [39, 0, 28]},
                "EndHour",
                {"Close": [97, 0, 86]},
            ]
        )
        for rev, cmd in enumerate(commands):
            self.post("order", token=owner, revision=rev, command=cmd)
        rev = len(commands)
        token = self.post("delegate", token=owner, revision=rev)["delegateToken"]
        seat = agent.Seat(self.server.server_port, delegate=token)
        visible = seat.call("observe", {})
        self.assertEqual(
            [a["command"] for a in visible["actions"]],
            [{"Investigate": i} for i in range(3)],
        )
        self.assertNotIn(token, json.dumps(visible))
        for name in ("new_game", "join", "report_beliefs"):
            with self.assertRaises(ValueError):
                seat.call(name, {})
        first = {"command": {"Investigate": 0}, "requestId": "first", "revision": rev}
        self.denied(
            "order",
            status=400,
            token=token,
            **(first | {"command": {"Investigate": 99}}),
        )
        result = seat.call("act", first)
        self.assertEqual(result["revision"], rev + 1)
        self.stop()
        pdp, self.pdp = self.pdp, None
        self.start()
        self.denied("order", token=token, **first)
        self.stop()
        self.pdp = pdp
        self.start()
        self.assertEqual(self.post("order", token=token, **first)["revision"], rev + 1)
        self.denied(
            "order",
            status=409,
            token=token,
            **(first | {"command": {"Investigate": 1}}),
        )

        def attempt(i):
            try:
                return self.post(
                    "order",
                    token=token,
                    requestId=str(i),
                    revision=rev + 1,
                    command={"Investigate": i},
                )
            except HTTPError as err:
                return err.code

        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            outcomes = list(pool.map(attempt, [1, 2]))
        self.assertEqual(sum(isinstance(x, dict) for x in outcomes), 1)
        self.assertTrue(any(x in (403, 409) for x in outcomes))
        self.assertEqual(self.post("view", token=token)["actions"], [])
        view = self.post("view", token=owner)
        self.assertEqual(view["revision"], rev + 2)
        last = next(
            a["command"] for a in view["actions"] if "Investigate" in a["command"]
        )
        self.denied(
            "order", token=token, revision=rev + 2, command=last, requestId="third"
        )
        self.assertEqual(self.post("order", token=token, **first)["revision"], rev + 1)
        # Revoke even if the player has not yet seen the agent's moves.
        self.post("revoke", token=owner, revision=rev)
        self.denied("view", token=token)
        self.denied("order", token=token, **first)
        self.denied("delegate", token=owner, revision=rev + 2)
        self.post("order", token=owner, revision=rev + 2, command=last)


if __name__ == "__main__":
    unittest.main()
