"""Run the two public watches and a separate, fault-injected local grant."""

import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import zlib
from contextlib import closing
from http.client import RemoteDisconnected
from pathlib import Path
from urllib.error import HTTPError

import ladyness_study
import observer
import serve
import test_serve

ROOT = Path(__file__).resolve().parents[1]
ENGINE = os.environ.get("TELL_ENGINE")
PROBE = os.environ.get("TELL_PROBE")
requires_probes = unittest.skipUnless(
    PROBE and ENGINE and os.environ.get("TELL_PDP"),
    "Run tools/verify_pdp.sh for the demonstrator",
)


def fixture(name):
    return json.loads((ROOT / "fixtures/replay" / name).read_text())


def probe(mode, value):
    data = value if isinstance(value, bytes) else json.dumps(value).encode()
    return json.loads(
        subprocess.run(
            [PROBE, mode], input=data, capture_output=True, check=True, timeout=15
        ).stdout
    )


def replay(journal, at):
    room = {
        "mode": "solo",
        "pack": "glen",
        "previous": [],
        "scores": [],
        "journal": journal,
    }
    return serve.invoke(Path(ENGINE), {"op": "branch", "room": room, "at": at})[1]


@requires_probes
class ProjectionTest(unittest.TestCase):
    def test_graph_boundary(self):
        for path in ["packs/glen/story.md", "fixtures/story/crossing.md"]:
            graph = (
                (ROOT / path).read_text().split("```story-graph\n")[1].split("\n```")[0]
            )
            self.assertEqual(
                probe("scene", graph.encode())["rules"], len(json.loads(graph))
            )
        for bad in [
            b'[{"id":"a","id":"b"}]',
            b"[" * 10 + b"]" * 10,
            b" " * 32769 + b"[]",
        ]:
            with self.assertRaises(subprocess.CalledProcessError):
                probe("scene", bad)

    def test_materialized_evidence_matches_every_replay_prefix(self):
        endings = []
        for name in ("v5.json", "v5-missed.json"):
            journal = fixture(name)
            frames = []
            for at in range(len(journal["entries"]) + 1):
                day = replay(journal, at)
                frames.append({"at": at, "story": day["story"]})
            self.assertEqual(probe("prefixes", frames)["prefixes"], len(frames))
            endings.append(observer.snapshot(day))
            if name == "v5.json":
                frames[-1]["story"][0]["text"] = "Broken reconstruction"
                with self.assertRaises(subprocess.CalledProcessError):
                    probe("prefixes", frames)
        removed = ladyness_study.changed_evidence(*endings)["withdrawn"]
        self.assertIn("register", [n["id"] for n in removed])
        self.assertIn(
            "Withdrawn · register · decision 7",
            ladyness_study.change_finding(ladyness_study.changed_evidence(*endings)),
        )

    def test_ladyness_only_receives_the_disclosed_change(self):
        journal = fixture("v5.json")
        before, after = [observer.snapshot(replay(journal, n)) for n in (6, 7)]
        change = ladyness_study.changed_evidence(before, after)
        record = next(n for n in after["story"] if n["id"] == "register")
        self.assertEqual(change["added"], [record])
        self.assertEqual(change["withdrawn"], [])
        with self.assertRaises(ValueError):
            ladyness_study.changed_evidence(after, before)
        with self.assertRaises(ValueError):
            ladyness_study.changed_evidence(
                after, observer.snapshot(replay(fixture("v5-missed.json"), 7))
            )
        self.assertNotRegex(
            json.dumps(change), r'"(seed|token|journal|grant|room|policy)"'
        )
        if (
            not shutil.which("ladyness")
            or not (ROOT / "web/dist/okf/manifest.json").exists()
        ):
            self.skipTest("To run the study build web/ and put ladyness on PATH")
        with tempfile.TemporaryDirectory(prefix="tell-study-") as directory:
            study = Path(directory) / "study"
            first = study.parent / "before.json"
            last = study.parent / "after.json"
            first.write_text(json.dumps(before))
            last.write_text(json.dumps(after))
            cmd = [
                sys.executable,
                "-B",
                ROOT / "tools/agent.py",
                "--snapshot",
                last,
                "--compare-from",
                first,
                "--ladyness",
                study,
            ]
            result = subprocess.run(cmd, check=False, capture_output=True, timeout=40)
            self.assertEqual(result.returncode, 0, result.stderr)
            retained = json.loads(result.stdout)
            self.assertIn("changes.json", retained["inputs"])
            self.assertEqual(json.loads((study / "changes.json").read_text()), change)
            finding = (study / "finding.md").read_text()
            self.assertIn(record["text"], finding)
            self.assertIn("Added · register · decision 7", finding)
            self.assertIn("corroborates elsi", finding)
            self.assertEqual(
                len(json.loads((study / "finding.json").read_text())["evidence"]), 2
            )


@requires_probes
class GrantTest(test_serve.RoomServer):
    def setUp(self):
        self.pdp = Path(os.environ["TELL_PDP"])
        super().setUp()

    def denied(self, command):
        with self.assertRaises(HTTPError) as err:
            self.post("order", **(self.order | {"command": command}))
        self.assertEqual(err.exception.code, 403)

    def test_commit_loss_restart_retry_and_revocation(self):
        journal = fixture("v5.json")
        opening = self.post(
            "start", pack="glen", scenario="trail", seed=journal["setup"]["seed"]
        )
        owner = opening["token"]
        for revision, event in enumerate(journal["entries"]):
            if "CheckRegister" in event["command"]:
                break
            self.post("order", token=owner, revision=revision, command=event["command"])

        class DropAfterCommit(serve.Handler):
            def send(self, status, result):
                if status == 200:
                    self.close_connection = True
                    return
                super().send(status, result)

        observed = []
        for step in probe("plan", None):
            if step == "grant":
                auth = self.post("delegate", token=owner, revision=revision)
                grant = auth["delegateToken"]
                before = self.post("view", token=grant)
                self.assertEqual(before["view"]["hour"], 3)
                command = before["actions"][0]["command"]
                self.assertIn("Investigate", command)
                self.order = {
                    "token": grant,
                    "revision": revision,
                    "command": command,
                    "requestId": "lost-reply",
                }
            elif step == "deny-register":
                self.denied(event["command"])
            elif step == "deny-testimony":
                self.denied(journal["entries"][-1]["command"])
            elif step == "lose-after-commit":
                self.server.RequestHandlerClass = DropAfterCommit
                with self.assertRaises(RemoteDisconnected):
                    self.post("order", **self.order)
            elif step == "restart":
                self.stop()
                self.start()
                with closing(sqlite3.connect(self.db)) as db:
                    rows = db.execute("SELECT response FROM investigations").fetchall()
                    self.assertEqual(len(rows), 1)
                    committed = json.loads(zlib.decompress(rows[0][0]))
            elif step == "retry":
                self.assertEqual(self.post("order", **self.order), committed)
                self.assertNotIn("authority", committed)
                after = self.post("view", token=owner)
                self.assertEqual(after["revision"], revision + 1)
                self.assertEqual(after["view"]["orders"], before["view"]["orders"] - 1)
                self.assertEqual(after["events"][-1]["command"], command)
                self.assertEqual(len(after["authority"]), 1)
                evidence = after["authority"][0]
                self.assertEqual(evidence["remaining"], 1)
                self.assertEqual(evidence["decision"], "allowed")
                self.assertRegex(evidence["policy"], r"^[0-9a-f]{64}$")
                self.assertNotIn(grant, json.dumps(after))
                self.assertNotIn(
                    "authority", self.post("seek", token=owner, at=revision)
                )
                with closing(sqlite3.connect(self.db)) as db:
                    self.assertEqual(
                        db.execute("SELECT count(*) FROM investigations").fetchone(),
                        (1,),
                    )
                    self.assertEqual(
                        db.execute(
                            "SELECT count(*) FROM investigation_evidence"
                        ).fetchone(),
                        (1,),
                    )
            elif step == "revoke":
                revoked = self.post("revoke", token=owner, revision=revision + 1)
                self.assertEqual(revoked["delegation"], "revoked")
                self.denied(command)
                self.order.update(revision=revision + 1, requestId="post-revocation")
                self.denied(command)
            else:
                self.fail("unexpected trace step")
            observed.append(step)
        self.assertEqual(probe("observed", observed), observed)
        with self.assertRaises(subprocess.CalledProcessError):
            probe("observed", observed[:-1])


if __name__ == "__main__":
    unittest.main(verbosity=2)
