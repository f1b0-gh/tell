"""Live loopback checks with a real, temporary SQLite store and Rust engine."""

import concurrent.futures
import json
import os
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from urllib.error import HTTPError

import serve


class RoomServer(unittest.TestCase):
    pdp = None

    def setUp(self):
        work = tempfile.TemporaryDirectory(prefix="tell-rooms-")
        print("Temporary rooms", work.name)
        self.addCleanup(work.cleanup)
        self.db = Path(work.name) / "rooms.sqlite"
        self.engine = Path(os.environ["TELL_ENGINE"])
        self.start()

    def start(self):
        self.server = serve.local(self.db, self.engine, 0, pdp=self.pdp)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.worker = threading.Thread(target=self.server.serve_forever)
        self.worker.start()

    def tearDown(self):
        self.stop()

    def stop(self):
        self.server.shutdown()
        self.server.server_close()
        self.worker.join()

    def post(self, op, **args):
        data = json.dumps(dict(op=op, **args)).encode()
        req = urllib.request.Request(
            self.url + "/api", data, {"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as result:
                return json.load(result)
        except HTTPError as error:
            error.close()
            raise


class RoomTest(RoomServer):
    def test_api_has_no_browser_assets(self):
        for path in ("/", "/index.html", "/app.js", "/style.css", "/guide/"):
            with self.assertRaises(HTTPError) as err:
                urllib.request.urlopen(self.url + path, timeout=5)
            with err.exception as response:
                self.assertEqual(response.code, 405)
                self.assertEqual(response.headers.get_content_type(), "application/json")

    def test_strict_envelope(self):
        for fields in [
            {"seed": True},
            {"seed": "1"},
            {"seed": None},
            {"mode": 1},
            {"seed": 2**64},
            {"room": {}},
            {"requestId": False},
        ]:
            with self.assertRaises(HTTPError) as err:
                self.post("start", **fields)
            self.assertEqual(err.exception.code, 400)
        token = self.post("start", seed=1)["token"]
        for op in ("delegate", "revoke"):
            with self.assertRaises(HTTPError) as err:
                self.post(op, token=token, revision=0)
            self.assertEqual(err.exception.code, 403)

    def test_offline_handover_is_not_a_room_operation(self):
        day = self.post("start", mode="solo", pack="glen", scenario="trail", seed=6)
        token = day["token"]
        for command in [
            {"Close": [14, 0, 9]}, {"Patrol": 4}, "EndHour",
            {"Ranged": 9}, {"Investigate": 1}, "EndHour",
            {"Deploy": [0, 14]}, {"Observe": 0}, {"CheckRegister": 13},
        ]:
            day = self.post("order", token=token, revision=day["revision"], command=command)
        self.assertEqual(day["view"]["orders"], 0)
        with self.assertRaises(HTTPError) as err:
            self.post("relief", token=token, revision=day["revision"], requestId="handover")
        self.assertEqual(err.exception.code, 400)
        self.assertEqual(self.post("view", token=token)["revision"], day["revision"])

    def test_lost_start_receipt(self):
        key = "cbd67c34-a305-4d70-87f6-766160231dae"
        first = self.post("start", requestId=key)
        retry = self.post("start", requestId=key)
        self.assertEqual(first["token"], retry["token"])
        with self.assertRaises(HTTPError):
            self.post("start", requestId=key, mode="coop")

    def test_receipt_recovery_and_branch(self):
        first = self.post(
            "start", seed=20, mode="solo", pack="valley", scenario="trail"
        )
        self.assertNotIn("room", first)
        token = first["token"]
        action = {
            "token": token,
            "requestId": "retry",
            "revision": 0,
            "command": {"Close": [84, 0, 85]},
        }
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            a, b = list(pool.map(lambda _: self.post("order", **action), range(2)))
        self.assertEqual(a, b)
        self.assertEqual(a["view"]["close"], 3)
        self.assertEqual(a["revision"], 1)
        self.stop()
        self.start()
        self.assertEqual(self.post("order", **action), a)
        for change in [
            {"command": "EndHour"},
            {"requestId": "late"},
            {"token": "garbage"},
        ]:
            with self.assertRaises(HTTPError):
                self.post("order", **(action | change))
        fork = self.post("branch", token=token, revision=1, at=0)
        self.assertNotEqual(fork["token"], token)
        self.assertEqual(self.post("view", token=token)["revision"], 1)

    def test_campaign_remains_sealed_until_last_vote(self):
        day = self.post("start", mode="campaign", seed=10)
        for i in [1, 2]:
            for _ in range(73):
                if day["outcome"]:
                    break
                day = self.post("auto", token=day["token"], revision=day["revision"])
            self.assertTrue(day["outcome"]["sealed"])
            day = self.post("next", token=day["token"], revision=day["revision"])
            self.assertEqual(day["day"], i + 1)
            self.assertNotIn("presence_correct", day["summary"][0])
            self.assertEqual(day["history"], [])

    def test_coop_and_denials(self):
        a = self.post("start", mode="coop", scenario="trail", pack="valley")
        b = self.post("join", invite=a["invite"])
        self.assertNotEqual(a["token"], b["token"])
        self.assertEqual(b["seat"], 1)
        with self.assertRaises(HTTPError):
            self.post("join", invite=a["invite"])
        with self.assertRaises(HTTPError):
            self.post("order", token=b["token"], revision=0, command="EndHour")
        move = self.post("auto", policy="mixed", token=a["token"], revision=0)
        self.assertEqual(move["turn"], 1)
        self.assertEqual(self.post("view", token=b["token"])["view"], move["view"])
        self.assertEqual(
            self.post("order", token=b["token"], revision=1, command="EndHour")["turn"],
            0,
        )
        with self.assertRaises(HTTPError):
            self.post("advance", token=a["token"], revision=2)
        with self.assertRaises(HTTPError):
            self.post("view", token=a["token"], room={})
        for path in ["/local/", "/../Cargo.toml", "/.tell/rooms.sqlite"]:
            with self.assertRaises(HTTPError) as err:
                urllib.request.urlopen(self.url + path, timeout=5)
            err.exception.close()

    def test_advance_and_origin(self):
        a = self.post("start", scenario="quiet", seed=3)
        token = a["token"]
        with self.assertRaises(HTTPError):
            self.post("advance", token=token, revision=0)
        self.post("order", token=token, revision=0, command={"Close": [84, 0, 85]})
        self.post("order", token=token, revision=1, command={"Investigate": 0})
        end = self.post("advance", token=token, revision=2)
        self.assertEqual(end["view"]["phase"], "Ballot")
        self.assertIsNone(end["outcome"])
        req = urllib.request.Request(
            self.url + "/api",
            b"{}",
            {"Origin": "https://unrelated.invalid", "Content-Type": "application/json"},
        )
        with self.assertRaises(HTTPError) as err:
            urllib.request.urlopen(req, timeout=5)
        err.exception.close()


if __name__ == "__main__":
    unittest.main()
