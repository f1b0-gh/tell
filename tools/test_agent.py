import os
import json
from pathlib import Path
import tempfile
import threading
import unittest
import subprocess
import sys
import serve


class AgentTest(unittest.TestCase):
    def test_stdio_seat(self):
        with (
            tempfile.TemporaryDirectory(prefix="tell-seat-") as work,
            serve.local(
                Path(work) / "agent.sqlite", Path(os.environ["TELL_ENGINE"]), 0
            ) as service,
        ):
            print("Temporary seat", work)
            worker = threading.Thread(target=service.serve_forever)
            worker.start()
            try:

                def call(i, name, **args):
                    return dict(
                        jsonrpc="2.0",
                        id=i,
                        method="tools/call",
                        params=dict(name=name, arguments=args),
                    )

                reqs = [
                    dict(jsonrpc="2.0", id=0, method="initialize", params={}),
                    dict(jsonrpc="2.0", method="notifications/initialized"),
                    dict(jsonrpc="2.0", id=1, method="tools/list"),
                    call(2, "new_game", scenario="quiet", seed=20),
                    call(3, "report_beliefs", revision=0, presence=[5000, 4999]),
                    call(
                        4,
                        "report_beliefs",
                        revision=0,
                        presence=[10000, 0],
                        origins=[[5000, 5000, 0]],
                    ),
                    call(5, "act", revision=0, command={"Close": [84, 0, 85]}),
                    call(6, "act", revision=0, command="EndHour"),
                    call(7, "observe", token="spoof"),
                    call(8, "observe"),
                ]
                reqs.extend(
                    call(i + 8, "act", revision=i, command="EndHour")
                    for i in range(1, 13)
                )
                reqs.append(
                    call(
                        21,
                        "act",
                        revision=13,
                        command={"Ballot": dict(present=False, calls=[None])},
                    )
                )
                proc = subprocess.run(
                    [
                        sys.executable,
                        "-B",
                        str(Path(__file__).with_name("agent.py")),
                        "--port",
                        str(service.server_port),
                    ],
                    input="".join(json.dumps(r) + "\n" for r in reqs),
                    text=True,
                    capture_output=True,
                    timeout=60,
                    check=True,
                )
                replies = {
                    x["id"]: x["result"]
                    for x in map(json.loads, proc.stdout.splitlines())
                }
                self.assertEqual(len(replies), 22)
                self.assertTrue(all(replies[k]["isError"] for k in (3, 6, 7)))
                self.assertFalse(replies[4]["isError"])
                view = json.loads(replies[8]["content"][0]["text"])
                self.assertEqual(view["revision"], 1)
                for key in ["forecast", "token", "seed", "room", "head", "evaluation"]:
                    self.assertNotIn(key, view)
                self.assertNotIn('"patrol":', json.dumps(view["actions"]))
                final = json.loads(replies[21]["content"][0]["text"])
                self.assertEqual(final["evaluation"][0]["presence"], 0)
                self.assertEqual(final["evaluation"][0]["origins"], [50000000])
            finally:
                service.shutdown()
                worker.join()


if __name__ == "__main__":
    unittest.main()
