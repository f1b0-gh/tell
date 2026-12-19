"""Observer isolation, stdio and the browser exchange format."""

import json
import os
import shutil
import subprocess
import sys
import unittest
from urllib.error import HTTPError

import agent
import test_serve
from ladyness_study import accusation_finding


class ObserverTest(test_serve.RoomServer):
    def open_watch(self, seed=4, **options):
        start = self.post("start", seed=seed, **options)
        self.assertEqual(start.get("observer"), "available")
        self.owner = start["token"]
        shared = self.post("share", token=self.owner, revision=0)
        self.token = shared["observerToken"]
        self.assertNotEqual(self.owner, self.token)
        return self.post("view", token=self.token)

    def test_council_observer_gets_only_the_disclosed_prefix(self):
        day = self.open_watch(seed=6, pack="glen", scenario="trail")

        def submit(command):
            self.post("order", token=self.owner, revision=day["revision"], command=command)
            return self.post("view", token=self.token)

        self.assertNotIn("council", day["view"])
        for command in [{"Close": [14, 0, 9]}, {"Patrol": 4}, "EndHour",
                        {"Ranged": 9}, {"Investigate": 1}, "EndHour"]:
            day = submit(command)
        self.assertIsNone(day["view"]["council"]["finding"])
        self.assertNotIn("register", [n["id"] for n in day["story"]])
        self.assertNotIn("responsible", json.dumps(day))
        day = submit({"CheckRegister": 13})
        self.assertIn("register", [n["id"] for n in day["story"]])
        (chain,) = self.run_mcp([("explain", {"claim": "charge"})])
        self.assertEqual(chain["claim"], "charge")
        self.assertIn("signed tally", accusation_finding(chain))
        self.assertNotIn("responsible", json.dumps(chain))
        self.assertNotIn("responsible", json.dumps(day))
        while day["view"]["phase"] == "Playing":
            day = submit("EndHour")
        self.assertIsNone(day["outcome"])
        vote = {"subject": "marta-millford", "citations": ["elsi", "register"], "verdict": "Clear"}
        day = submit({"Testify": {
            "present": True, "calls": [None] * len(day["view"]["cases"]), "testimony": vote,
        }})
        self.assertEqual(day["outcome"]["council"]["testimony"], vote)
        self.assertTrue(day["outcome"]["council"]["warranted"])

    def test_only_view_and_revocation_survives_restart(self):
        day = self.open_watch()
        for op, args in [
            ("order", {"command": "EndHour"}),
            ("branch", {"at": 0}),
            ("auto", {}),
            ("seek", {"at": 0}),
            ("share", {}),
            ("unshare", {}),
            ("delegate", {}),
            ("advance", {}),
            ("next", {}),
            ("revoke", {}),
        ]:
            with self.assertRaises(HTTPError) as err:
                self.post(op, token=self.token, revision=0, **args)
            self.assertEqual(err.exception.code, 403)
        again = self.post("share", token=self.owner, revision=0)
        self.assertEqual(again["observerToken"], self.token)
        raw = json.dumps(day)
        self.assertNotRegex(
            raw,
            r'"(token|room|journal|seed|seats|invite|patrol|insights|roots|history)"',
        )
        self.assertNotIn("forecast", day)
        self.assertNotIn(self.owner, raw)
        self.assertEqual(day["revision"], 0)
        self.assertEqual(day["view"]["orders"], 4)
        self.post("unshare", token=self.owner)
        self.stop()
        self.start()
        self.assertEqual(self.post("view", token=self.owner)["observer"], "revoked")
        with self.assertRaises(HTTPError):
            self.post("view", token=self.token)
        with self.assertRaises(HTTPError):
            self.post("share", token=self.owner, revision=0)

    def test_only_solo_can_share_and_branch_has_no_observer(self):
        for mode in ("coop", "campaign"):
            token = self.post("start", mode=mode)["token"]
            with self.assertRaises(HTTPError) as err:
                self.post("share", token=token, revision=0)
            self.assertEqual(err.exception.code, 403)
        self.open_watch()
        fork = self.post("branch", token=self.owner, revision=0, at=0)
        self.assertEqual(fork["observer"], "available")
        self.post("auto", token=fork["token"], revision=0)
        self.assertEqual(self.post("view", token=self.token)["revision"], 0)

    def run_mcp(self, calls, path=None, fail=False):
        env = os.environ.copy()
        args = ["--snapshot", str(path)] if path else ["--observer"]
        if not path:
            env["TELL_OBSERVER_TOKEN"] = self.token
        requests = [{"jsonrpc": "2.0", "id": 0, "method": "tools/list"}]
        requests.extend(
            {
                "jsonrpc": "2.0",
                "id": i,
                "method": "tools/call",
                "params": {"name": name, "arguments": params},
            }
            for i, (name, params) in enumerate(calls, 1)
        )
        proc = subprocess.run(
            [
                sys.executable,
                "-B",
                agent.__file__,
                "--port",
                str(self.server.server_port),
                *args,
            ],
            env=env,
            input="".join(json.dumps(r) + "\n" for r in requests),
            text=True,
            capture_output=True,
            timeout=30,
            check=False,
        )
        self.assertNotIn(self.owner, proc.stdout + proc.stderr)
        self.assertNotIn(self.token, proc.stdout + proc.stderr)
        if fail:
            self.assertNotEqual(proc.returncode, 0)
            self.assertFalse(proc.stdout)
            return
        self.assertEqual(proc.returncode, 0, proc.stderr)
        tools, *results = [
            json.loads(line)["result"] for line in proc.stdout.splitlines()
        ]
        self.assertEqual(
            {t["name"] for t in tools["tools"]},
            {"observe", "compare", "explain", "review", "read_manual"},
        )
        self.assertEqual(len(results), len(calls))
        return [
            None if r["isError"] else json.loads(r["content"][0]["text"])
            for r in results
        ]

    def test_live_and_file_compare_only_current_legal_previews(self):
        day = self.open_watch(pack="valley", scenario="trail")
        path = self.db.parent / "watch.json"
        path.write_text(json.dumps(day))
        routes = [{"Close": [84, 0, 72]}, {"Close": [84, 0, 83]}, "EndHour"]
        request = ("compare", {"revision": 0, "commands": routes})
        calls = [
            ("observe", {}),
            request,
            ("act", {}),
            ("new_game", {}),
            ("review", {}),
            (
                "compare",
                {"revision": 0, "commands": [routes[0], {"Close": [84, False, 83]}]},
            ),
            ("compare", {"revision": 0, "commands": [routes[0], {"Ranged": 0}]}),
            ("observe", {"path": "/etc/passwd"}),
        ]
        live = self.run_mcp(calls)
        self.assertEqual(live, self.run_mcp(calls, path))
        self.assertIn(routes[0], live[0]["commands"])
        a, b, end = live[1]["choices"]
        self.assertEqual([a["preview"]["injury"], b["preview"]["injury"]], [10, 30])
        self.assertEqual([a["approach"], b["approach"]], ["H3", "I2"])
        self.assertEqual(end["unusedOrders"], 4)
        self.assertTrue(all(x is None for x in live[2:]))
        self.assertEqual(day, self.post("view", token=self.token))
        self.post("order", token=self.owner, revision=0, command=routes[0])
        self.assertEqual(self.run_mcp([request]), [None])
        self.assertEqual(self.run_mcp([request], path), [live[1]])
        self.post("unshare", token=self.owner)
        self.assertEqual(self.run_mcp([("observe", {}), request]), [None, None])

    def test_import_rejects_unexpected_or_premature_data(self):
        day = self.open_watch()
        path = self.db.parent / "bad.json"
        for value in [
            day | {"token": self.owner},
            day | {"outcome": {"roots": []}},
            day | {"view": day["view"] | {"seed": 1}},
            day | {"events": [{"command": {"token": self.owner}}]},
            day | {"actions": [{"command": {"Close": [9999, 0, 0]}, "preview": None}]},
        ]:
            path.write_text(json.dumps(value))
            self.run_mcp([], path, fail=True)

    def test_idle_hours_count_all_expired_orders(self):
        dawn = self.open_watch(scenario="quiet")
        for revision in range(2):
            self.post("order", token=self.owner, revision=revision, command="EndHour")
        day = self.post("view", token=self.owner)
        while day["outcome"] is None:
            day = self.post("auto", token=self.owner, revision=day["revision"])
        (report,) = self.run_mcp([("review", {})])
        first, second = report["events"][:2]
        self.assertEqual(first.get("unusedOrders"), dawn["view"]["orders"])
        self.assertEqual(second.get("unusedOrders"), first["ordersLeft"])

    def test_review_only_after_ballot(self):
        self.open_watch(scenario="quiet")
        day = self.post("view", token=self.owner)
        while day["view"]["phase"] == "Playing":
            day = self.post("auto", token=self.owner, revision=day["revision"])
        self.assertEqual(self.run_mcp([("review", {})]), [None])
        end = self.post("auto", token=self.owner, revision=day["revision"])
        report, first = self.run_mcp([("review", {}), ("review", {"hour": 1})])
        self.assertEqual(report["outcome"]["score"], end["outcome"]["score"])
        self.assertEqual(report["events"][-1]["revision"], end["revision"])
        self.assertEqual({e["hour"] for e in first["events"]}, {1})
        self.assertNotRegex(json.dumps(report), r'"(weights|draw|seed|decisions)"')

    def test_accusation_only_references_disclosed_evidence(self):
        self.open_watch(seed=1, pack="glen", scenario="trail")
        query = ("explain", {"claim": "accusation"})
        first, future = self.run_mcp([query, ("explain", {"claim": "clue-0"})])
        self.assertIsNone(future)
        self.assertIsNotNone(first)
        self.assertNotIn("clue-0", json.dumps(first))
        opening = accusation_finding(first)
        self.assertIn("Challenges the allegation", opening)
        self.assertNotIn("Lightning", opening)
        self.assertNotIn("Boot prints", opening)
        for rev, command in enumerate([{"Close": [14, 0, 9]}, {"Investigate": 0}]):
            self.post("order", token=self.owner, revision=rev, command=command)
        (report,) = self.run_mcp([query])
        nodes = {n["id"]: n for n in report["nodes"]}
        self.assertEqual(nodes["accusation"]["kind"], "allegation")
        self.assertEqual(nodes["cause-0"]["kind"], "hypothesis")
        self.assertIn("Lightning", nodes["cause-0"]["text"])
        self.assertIn("clue-0", nodes)
        self.assertIn("decision-2", nodes)
        self.assertIn("trace-0", nodes)
        finding = accusation_finding(report)
        self.assertTrue(finding.startswith(opening))
        before, after = finding.split("### Decision 2")
        self.assertIn("Boot prints", before)
        self.assertIn("Limits what can be inferred", before)
        self.assertNotIn("Lightning", before)
        self.assertIn("Hypothesis · Challenges the allegation", after)
        self.assertIn(nodes["cause-0"]["text"], after)

    @unittest.skipUnless(
        (agent.MANUAL.parents[1] / "web/dist/okf/manifest.json").exists(),
        "Build the Astrok guide",
    )
    def test_explain_matches_guide_capabilities_and_rules(self):
        day = self.open_watch()
        query = ("explain", {"article": "actions/close"})
        guide, climate, traversal = self.run_mcp(
            [
                query,
                ("explain", {"article": "climate"}),
                ("explain", {"article": "../agent"}),
            ]
        )
        self.assertEqual(guide["id"], "actions/close")
        self.assertEqual(guide["rulesVersion"], 4)
        self.assertIn("injury", guide["markdown"])
        self.assertEqual(guide["orders"], 4)
        self.assertIsNone(climate)
        self.assertIsNone(traversal)
        path = self.db.parent / "legacy.json"
        path.write_text(json.dumps(day | {"rulesVersion": 2}))
        self.assertEqual(self.run_mcp([query], path), [None])

    @unittest.skipUnless(
        shutil.which("ladyness")
        and (agent.MANUAL.parents[1] / "web/dist/okf/manifest.json").exists(),
        "Requires Ladyness CLI and built guide",
    )
    def test_ladyness_keeps_only_selected_public_evidence(self):
        day = self.open_watch(pack="valley", scenario="trail")
        path = self.db.parent / "source.json"
        path.write_text(json.dumps(day))
        root = self.db.parent / "study"
        proc = subprocess.run(
            [
                sys.executable,
                "-B",
                agent.__file__,
                "--snapshot",
                str(path),
                "--ladyness",
                str(root),
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        session = json.loads(proc.stdout)["session"]
        raw = subprocess.check_output(
            ["ladyness", "workspace", "--root", root, "inspect", session], text=True
        )
        self.assertNotIn(self.owner, raw)
        self.assertNotIn(self.token, raw)
        evidence = json.loads(raw)["evidence"]
        self.assertEqual(
            {e["tool"] for e in evidence},
            {"read_data", "read_knowledge", "propose_finding"},
        )
        (draft,) = json.loads(raw)["proposals"]
        self.assertIsNone(draft["decision"])
        self.assertIn("Gessler", draft["document"])
        self.assertIn("Challenges the allegation", draft["document"])
        self.assertNotIn("Boot prints", draft["document"])
        self.assertEqual(
            [evidence[i]["arguments"]["path"] for i in draft["evidence"]],
            ["accusation.json"],
        )
        self.assertTrue(all(e["outcome"] == "success" for e in evidence))
        choices = json.loads((root / "comparison.json").read_text())["choices"]
        self.assertEqual(
            [(c["approach"], c["preview"]["injury"]) for c in choices],
            [("H3", 10), ("I2", 30)],
        )
        self.assertFalse(json.loads((root / "profile.json").read_text()).get("model"))


if __name__ == "__main__":
    unittest.main()
