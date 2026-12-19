"""Compare private deterministic test traces against the Lean mechanics projection."""
import argparse
import collections
import copy
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
ORACLE = ROOT / "lean/.lake/build/bin/oracle"
ACTIONS = {"Deploy", "Move", "Recall", "Resupply", "Observe", "Ranged", "Close",
           "Prevent", "Patrol", "Investigate", "MovePost", "EndHour", "Ballot"}


def check(trace, expected_failure=None, field=None):
    reply = subprocess.run([ORACLE], input=json.dumps(trace)+"\n",
                           capture_output=True, text=True, timeout=30)
    if expected_failure is not None:
        if (reply.returncode == 0 or f"command {expected_failure} " not in reply.stderr
                or f"field {field} " not in reply.stderr):
            raise RuntimeError(f"mutation check failed: {reply.stderr}")
    elif reply.returncode or reply.stdout.strip() != f"ok {len(trace['events'])}":
        raise RuntimeError(f"{trace['id']}: {reply.stderr} {reply.stdout}")


def boundary_controls():
    """Hand-derived projections. Independently catch equality and winner mistakes."""
    initial = dict(hour=1, phase=0, orders=5, fit=4, ranged=8, close=4,
                   roots=[dict(cell=1, origin="Natural", hour=1)],
                   cells=[0]*127, families=[0]*127, visibility=[0]*5, reduced=[])
    initial["cells"][1] = initial["families"][1] = 1
    base = dict(kind="EndHour", cell=1, zone=0, specialist=True, fatigue=0,
                disruption=0, roll=65, weather=[], ready=False, candidates=[], sample=0,
                edges=[], severity=1, wind=0, strength=0, newWind=0, newStrength=0,
                exposures=[], adjacent=[], alert=[], settlements=[])
    trace = dict(opening=1, openingOrigin="Natural", id="79/80", initial=initial)
    for fatigue in [79, 80]:
        after = copy.deepcopy(initial)
        after.update(orders=4, ranged=7, visibility=[4, 0, 0, 0, 0])
        if fatigue == 79:
            after["cells"][1] = after["families"][1] = 0
        event = dict(input=dict(base, kind="Ranged", fatigue=fatigue), after=after)
        check(dict(trace, events=[event]))
        event["input"]["fatigue"] = 159 - fatigue
        check(dict(trace, events=[event]), 0, "cells")

    one = copy.deepcopy(initial)
    one["hour"] = 2
    one["roots"].append(dict(cell=5, origin="Natural", hour=1))
    roll = dict(cell=5, sensitivity=1, access=1, barrier=False, natural=0, accident=0)
    one["cells"][1], one["cells"][5], one["families"][5] = 2, 1, 2
    two = copy.deepcopy(one)
    two.update(hour=3)
    two["cells"][1], two["cells"][5] = 3, 2
    two["cells"][2] = two["families"][2] = 1
    edges = [dict(source=i, target=2, sensitivity=1, direction=6, roll=0) for i in [5, 1]]
    trace.update(id="collision", events=[
        dict(input=dict(base, weather=[roll]), after=one),
        dict(input=dict(base, edges=edges), after=two)])
    check(trace)
    two["families"][2] = 2
    check(trace, 1, "families")
    two["families"][2] = 1

    # Hour 3. Cell 3 has two successes and is also an attack candidate.
    # A barrier cuts the accident threshold for cell 4 from 12 to 6.
    three = copy.deepcopy(two)
    three["hour"] = 4
    three["cells"][1], three["families"][1] = 4, 0
    three["cells"][2], three["cells"][5] = 2, 3
    for cell, origin in [(3, "Natural"), (6, "Accidental"), (7, "Hostile")]:
        three["roots"].append(dict(cell=cell, origin=origin, hour=3))
        three["cells"][cell] = 1
        three["families"][cell] = len(three["roots"])
    weather = [dict(roll, cell=3), dict(roll, cell=4, barrier=True, natural=2, accident=6),
               dict(roll, cell=6, natural=2, accident=6)]
    candidates = [dict(cell=c, zone=0, access=1, value=1) for c in [3, 6, 7]]
    trace["events"].append(dict(input=dict(base, weather=weather, candidates=candidates,
                                            ready=True), after=three))
    check(trace)
    three["roots"][2]["origin"] = "Accidental"
    check(trace, 2, "roots")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seeds", type=int, default=8)
    args = parser.parse_args()
    if not 1 <= args.seeds <= 1000:
        parser.error("choose between 1 and 1000 seeds")
    subprocess.run(["lake", "build"], cwd=ROOT / "lean", check=True)
    cmd = ["cargo", "run", "--quiet", "--locked", "--release", "-p", "tell-host",
           "--features", "formal", "--bin", "traces", "--", str(args.seeds)]
    boundary_controls()
    coverage = collections.Counter()
    risky = 0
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
                i = event["input"]
                for e in i["exposures"]:
                    down = (e["direction"] - i["wind"]) % 6 in (0, 1, 5)
                    if e["level"] - 1 + down * i["strength"] > e["cover"]:
                        risky += 1
            check(trace)
            if not tested_mutation:
                events[0]["after"]["orders"] += 1
                check(trace, 0, "orders")
                tested_mutation = True
            count += 1
        if proc.wait():
            raise RuntimeError("Rust trace generator failed")
    if risky == 0 or count != args.seeds * 8 or not tested_mutation or ACTIONS - coverage.keys():
        raise RuntimeError(f"insufficient coverage: {count} {coverage}")
    print(f"{count} days, {coverage.total()} projected transitions agree. {risky} nonzero-risk contacts. Budget, fatigue, collision and origin mutations rejected.")
    print(dict(sorted(coverage.items())))


if __name__ == "__main__":
    main()
