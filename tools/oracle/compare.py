"""Recompute the public mechanics projection after every accepted command."""
import argparse
import collections
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
ORACLE = ROOT / "lean/.lake/build/bin/oracle"
ACTIONS = {"Deploy", "Move", "Recall", "Resupply", "Observe", "Ranged", "Close",
           "Prevent", "Patrol", "Investigate", "MovePost", "EndHour", "Ballot"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seeds", type=int, default=8)
    args = parser.parse_args()
    if not 1 <= args.seeds <= 1000:
        parser.error("choose between 1 and 1000 seeds")
    subprocess.run(["lake", "build"], cwd=ROOT / "lean", check=True)
    cmd = ["cargo", "run", "--quiet", "--locked", "--release", "-p", "tell-host",
           "--features", "formal", "--bin", "traces", "--", str(args.seeds)]
    coverage = collections.Counter()
    count = 0
    tested_mutation = False
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, text=True) as proc:
        for line in proc.stdout:
            trace = json.loads(line)
            events = trace["events"]
            if not events or events[-1]["after"]["phase"] != 2:
                raise RuntimeError("empty or incomplete trace")
            for event in events:
                coverage[event["input"]["kind"]] += 1
            reply = subprocess.run([ORACLE], input=line, capture_output=True, text=True)
            if reply.returncode or reply.stdout.strip() != f"ok {len(events)}":
                raise RuntimeError(f"Trace {count} {trace['id']}: {reply.stderr} {reply.stdout}")
            if not tested_mutation:
                events[0]["after"]["orders"] += 1
                bad = subprocess.run([ORACLE], input=json.dumps(trace)+"\n",
                                     capture_output=True, text=True)
                if bad.returncode == 0 or "command 0" not in bad.stderr:
                    raise RuntimeError("negative control failed")
                tested_mutation = True
            count += 1
        if proc.wait():
            raise RuntimeError("Rust trace generator failed")
    if count != args.seeds * 8 or not tested_mutation or ACTIONS - coverage.keys():
        raise RuntimeError(f"insufficient coverage: {count} {coverage}")
    print(f"{count} days, {coverage.total()} projected transitions agree. Altered order count rejected.")
    print(dict(sorted(coverage.items())))


if __name__ == "__main__":
    main()
