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


REASONS = {"Phase", "Budget", "Target", "Unit", "Resource", "Away", "Ballot"}


def oracle(trace):
    return subprocess.run([ORACLE], input=json.dumps(trace)+"\n",
                          capture_output=True, text=True, timeout=30)


def check(trace, expected_failure=None, field=None):
    reply = oracle(trace)
    if expected_failure is not None:
        if (reply.returncode == 0 or f"command {expected_failure} " not in reply.stderr
                or f"field {field} " not in reply.stderr):
            raise RuntimeError(f"mutation check failed for {field} at command {expected_failure}: {reply.stderr}")
    elif reply.returncode or reply.stdout.strip() != f"ok {len(trace['events'])}":
        raise RuntimeError(f"{trace['id']}: {reply.stderr} {reply.stdout}")


def boundary_controls():
    """Hand-derived projections. Independently catch equality and winner mistakes."""
    # Synthetic line of unwalkable terrain. Only the post's neighbours are
    # refreshed each hour. The opening at 1 goes stale on the second turn.
    geometry = dict(tiles=[dict(q=i, r=0, zone=0, walk=False, value=1, near=[])
                           for i in range(127)], settlements=[])
    assets = dict(post=63, barriers=[False]*127, watched=[False]*5,
                  crew=[dict(fit=True, fatigue=0, committed=False) for _ in range(4)],
                  units=[dict(position="Base", endurance=8) for _ in range(3)])
    memory = dict(seen=[None]*127, handles=[0], cases=[dict(handled=False, known=False)])
    memory["seen"][1] = dict(hour=1, state={"Fire": [0, 1]})
    initial = dict(hour=1, phase=0, orders=5, fit=4, ranged=8, close=4,
                   roots=[dict(cell=1, origin="Natural", hour=1)], assets=assets,
                   cells=[0]*127, families=[0]*127, visibility=[0]*5, reduced=[],
                   memory=memory, score=None)
    initial["cells"][1] = initial["families"][1] = 1
    base = dict(present=False, disruption=0, roll=65, weather=[], ready=False,
                candidates=[], sample=0, edges=[], severity=1, wind=0, strength=0,
                newWind=0, newStrength=0, exposures=[])
    trace = dict(opening=1, openingOrigin="Natural", id="collision", initial=initial,
                 geometry=geometry, ranking=[])

    def advance(snapshot, hour):
        snapshot["hour"] = hour
        for cell in [62, 63, 64]:
            snapshot["memory"]["seen"][cell] = dict(hour=hour, state="Clear")

    def end(after, **draws):
        choices = [{"Prevent": n} for n in range(62, 65)]
        choices.extend({"Patrol": z} for z in range(5))
        choices.append("EndHour")
        probes = [dict(command={"Ranged": 5}, reason="Target")]
        if after["hour"] == 2:
            choices.insert(0, {"Ranged": 1})
        else:
            probes.append(dict(command={"Ranged": 1}, reason="Target"))
        return dict(command="EndHour", draws=dict(base, **draws), after=after,
                    choices=choices, probes=probes)

    advance(initial, 1)
    one = copy.deepcopy(initial)
    advance(one, 2)
    one["roots"].append(dict(cell=5, origin="Natural", hour=1))
    roll = dict(cell=5, sensitivity=1, access=1, barrier=False, natural=0, accident=0)
    one["cells"][1], one["cells"][5], one["families"][5] = 2, 1, 2
    two = copy.deepcopy(one)
    advance(two, 3)
    two["cells"][1], two["cells"][5] = 3, 2
    two["cells"][2] = two["families"][2] = 1
    edges = [dict(source=i, target=2, sensitivity=1, direction=6, roll=0) for i in [5, 1]]
    # A successful draw from this hour's new arrival must not propagate again.
    edges.append(dict(source=2, target=3, sensitivity=1, direction=6, roll=0))
    trace.update(events=[end(one, weather=[roll]), end(two, edges=edges, weather=[dict(roll, cell=1)])])
    check(trace)
    two["families"][2] = 2
    check(trace, 1, "families")
    two["families"][2] = 1

    # Hour 3. Cell 3 has two successes and is also an attack candidate.
    # A barrier cuts the accident threshold for cell 4 from 12 to 6.
    three = copy.deepcopy(two)
    advance(three, 4)
    three["cells"][1], three["families"][1] = 4, 0
    three["cells"][2], three["cells"][5] = 2, 3
    for cell, origin in [(3, "Natural"), (6, "Accidental"), (7, "Hostile")]:
        three["roots"].append(dict(cell=cell, origin=origin, hour=3))
        three["cells"][cell] = 1
        three["families"][cell] = len(three["roots"])
    weather = [dict(roll, cell=3), dict(roll, cell=4, barrier=True, natural=2, accident=6),
               dict(roll, cell=6, natural=2, accident=6)]
    candidates = [dict(cell=c, zone=0, access=1, value=1) for c in [3, 6, 7]]
    # The natural start outranks another successful incoming edge.
    trace["events"].append(end(three, weather=weather, candidates=candidates, ready=True,
                               edges=[dict(edges[0], target=3)]))
    check(trace)
    three["families"][3] = 2
    check(trace, 2, "families")
    three["families"][3] = 3
    three["roots"][2]["origin"] = "Accidental"
    check(trace, 2, "roots")


def mutation_controls(trace):
    """Check that the Rust fields actually constrain the Lean run."""
    for malformed in ("bogus", {"Deploy": [0]}, {"Close": [55, 1]},
                      {"Ranged": "55"}, {"Ballot": {"calls": [None]}}):
        changed = copy.deepcopy(trace)
        changed["events"][0]["command"] = malformed
        reply = oracle(changed)
        if reply.returncode == 0 or "Event.command" not in reply.stderr:
            raise RuntimeError(f"expected a command decoding failure for {malformed}")
    last = len(trace["events"]) - 1
    for field in ("orders", "assets", "memory", "choices", "rejection", "legality", "score", "ranking"):
        changed = copy.deepcopy(trace)
        first = changed["events"][0]
        if field == "orders":
            first["after"]["orders"] += 1
        elif field == "assets":
            first["after"]["assets"]["crew"][2]["fatigue"] += 1
        elif field == "memory":
            first["after"]["memory"]["seen"][63] = None
        elif field == "choices":
            first["choices"].pop()
        elif field == "rejection":
            first["probes"][0]["reason"] = "Unit"
        elif field == "legality":
            first["command"] = {"Ranged": 127}
        elif field == "score":
            changed["events"][last]["after"]["score"]["casualties"] += 1
        elif field == "ranking":
            changed["ranking"][0]["better"] = False
        check(changed, last if field in ("score", "ranking") else 0, field)


def contested(events, initial):
    """Find real Rust collisions whose winner changes the incident family."""
    before = initial
    for index, event in enumerate(events):
        draws = event["draws"]
        roots = event["after"]["roots"][len(before["roots"]):]
        reserved = {root["cell"] for root in roots}
        hits = collections.defaultdict(list)
        for edge in draws["edges"]:
            source, target = edge["source"], edge["target"]
            if (target in reserved or before["cells"][target] != 0
                    or before["assets"]["barriers"][target]):
                continue
            chance = 10 * (edge["sensitivity"] + draws["severity"])
            if draws["strength"] and edge["direction"] == draws["wind"]:
                chance += 15 * draws["strength"]
            elif draws["strength"] and edge["direction"] == (draws["wind"] + 3) % 6:
                chance -= 10
            if edge["roll"] < chance:
                hits[target].append(source)
        for target, sources in hits.items():
            families = {before["families"][s] for s in sources}
            if len(families) > 1:
                winner = before["families"][min(sources)]
                if event["after"]["families"][target] != winner:
                    raise RuntimeError(f"wrong Rust winner at command {index}, cell {target}")
                yield index, target, min(families - {winner})
        before = event["after"]


def trail_vectors(cmd):
    rust = subprocess.run(cmd + ["--trail-vectors"], cwd=ROOT, capture_output=True,
                          text=True, check=True)
    lean = subprocess.run(["lake", "env", "lean", "--run", "TrailVectors.lean"],
                          cwd=ROOT / "lean", capture_output=True, text=True, check=True)
    expected = json.loads(lean.stdout)
    actual = json.loads(rust.stdout)
    lengths = {"geometry": 6, "pairs": 20, "gates": 9, "heat": 6144, "landings": 400, "windows": 288, "budgets": 10}
    for result in (expected, actual):
        if {key: len(rows) for key, rows in result.items()} != lengths:
            raise RuntimeError("incomplete rule comparison")
    for key in lengths:
        if expected[key] != actual[key]:
            raise RuntimeError(f"Rust and Lean disagree on {key}")
    sizes = [len(cells) for _, cells in actual["geometry"]]
    if sizes != [7, 19, 37, 61, 91, 127]:
        raise RuntimeError("incorrect board sizes")
    print(f"Geometry agrees on {sum(sizes)} cells and {sum(n*n for n in sizes)} ordered pairs.")
    print("20 lead pairs, 9 campaign disclosure decisions and 6,144 climate states agree.")
    print("400 flare outcomes, 288 timing checks and 10 v3 budgets agree.")


def small_boards(cmd):
    """Cover both board sizes, all four scenarios and both active and passive play."""
    seen = set()
    sizes = {"glen": 19, "ridge": 37}
    count = 0
    with subprocess.Popen(cmd + ["--small"], cwd=ROOT, stdout=subprocess.PIPE,
                          text=True) as proc:
        for line in proc.stdout:
            trace = json.loads(line)
            name = trace["id"].split("/")[0]
            if len(trace["initial"]["cells"]) != sizes[name] or trace["events"][-1]["after"]["phase"] != 2:
                raise RuntimeError(f"incomplete small board trace {trace['id']}")
            check(trace)
            if not seen:
                for field, message in [("size", "unsupported board size"), ("q", "invalid axial layout"),
                                       ("near", "invalid neighbors"), ("post", "invalid dawn")]:
                    bad = copy.deepcopy(trace)
                    tiles = bad["geometry"]["tiles"]
                    if field == "size":
                        tiles.pop()
                    elif field == "post":
                        bad["initial"]["assets"]["post"] = 0
                    elif field == "near":
                        tiles[0]["near"].append(0)
                    else:
                        tiles[0]["q"] += 1
                    reply = oracle(bad)
                    if not reply.returncode or message not in reply.stderr:
                        raise RuntimeError(f"small board mutation check failed for {field}")
            seen.add(trace["id"])
            count += len(trace["events"])
        if proc.wait():
            raise RuntimeError("small board export failed")
    expected = {f"{pack}/{mode}/{policy}/{seed}" for pack in sizes
                for mode in ("Quiet", "Rescue", "Mystery", "Trail")
                for policy in ("Mixed", "Wait") for seed in (0, 1, 4, 10)}
    if seen != expected:
        raise RuntimeError("incomplete small board comparison")
    print(f"{len(seen)} small-board days and {count} transitions agree.")


def depth_controls(cmd):
    """Compare the two timed rulesets, including private and public state."""
    totals = collections.Counter()
    profiles, outcomes, readings = set(), set(), set()
    changed = set()
    with subprocess.Popen(cmd + ["--depth"], cwd=ROOT, stdout=subprocess.PIPE,
                          text=True) as proc:
        for line in proc.stdout:
            trace = json.loads(line)
            events = trace["events"]
            version = trace["day"]["version"]
            if version not in (3, 4) or events[-1]["after"]["phase"] != 2:
                raise RuntimeError("unsupported or unfinished timed day")
            if trace["day"]["home"] is not None:
                profiles.add(trace["day"]["profile"])
            check(trace)
            totals[version] += 1
            totals["accepted"] += len(events)
            totals["rankings"] += len(trace["ranking"])
            final = events[-1]["extra"]
            outcomes.update(s["result"] for s in final["spots"])
            readings.update(r["heard"] for r in final["watch"])
            if version == 3 and final["watch"]:
                raise RuntimeError("v3 received a watch reading")
            for index, event in enumerate(events):
                totals["rejected"] += len(event["probes"])
                x = event["extra"]
                # Change one actual assertion at a time. Exercise positive
                # evidence instead of only mutating empty default states.
                for field in ("watch", "spots", "built", "attention", "evidence", "reports"):
                    if field in changed or not x[field]:
                        continue
                    if field in ("attention", "reports") and not any(x[field]):
                        continue
                    if field == "evidence" and not any(c["warning"] for c in x[field]):
                        continue
                    forged = copy.deepcopy(trace)
                    replacement = forged["events"][index]["extra"]
                    if field == "watch":
                        replacement[field][-1]["heard"] = not x[field][-1]["heard"]
                    elif field == "built":
                        replacement[field] = 0
                    elif field == "evidence":
                        next(c for c in replacement[field] if c["warning"])["warning"]["due"] += 1
                    elif field == "spots":
                        replacement[field].pop()
                    else:
                        replacement[field] = [type(v)() for v in x[field]]
                    check(forged, index, "depth")
                    changed.add(field)
        if proc.wait():
            raise RuntimeError("timed trace generator failed")
    if (totals[3] != 56 or totals[4] != 56 or len(changed) != 6
            or outcomes != {"Cold", "Blocked", "Occupied", "Flared"}
            or readings != {False, True} or totals["rankings"] != 112 * 7
            or profiles != {None, "Opportunist", "Demonstrative", "Infiltrated", "Targeted"}):
        raise RuntimeError(f"incomplete depth coverage {totals} {changed} {outcomes} {readings} {profiles}")
    print(f"56 v3 and 56 v4 days, {totals['accepted']} projected transitions and legal action "
          f"lists, {totals['rejected']} rejections, {totals['rankings']} score comparisons agree.")
    print("All four Trail profiles, all four landing results, both watch readings "
          "and six timed mutation controls passed.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seeds", type=int, default=8)
    args = parser.parse_args()
    if not 1 <= args.seeds <= 1000:
        parser.error("choose between 1 and 1000 seeds")
    subprocess.run(["lake", "build"], cwd=ROOT / "lean", check=True)
    cmd = ["cargo", "run", "--quiet", "--locked", "--release", "-p", "tell-host",
           "--features", "formal", "--bin", "traces", "--", str(args.seeds)]
    trail_vectors(cmd[:-1])
    small_boards(cmd[:-1])
    boundary_controls()
    depth_controls(cmd[:-1])
    coverage = collections.Counter()
    rejected = collections.Counter()
    risky = 0
    rankings = 0
    collisions = 0
    count = 0
    tested_mutation = False
    with subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, text=True) as proc:
        for line in proc.stdout:
            trace = json.loads(line)
            events = trace["events"]
            if not events or events[-1]["after"]["phase"] != 2:
                raise RuntimeError("empty or incomplete trace")
            if len(trace["ranking"]) != 7:
                raise RuntimeError("missing score comparisons")
            rankings += len(trace["ranking"])
            for event in events:
                order = event["command"]
                coverage[order if isinstance(order, str) else next(iter(order))] += 1
                if not event["probes"]:
                    raise RuntimeError("no rejection probes")
                rejected.update(p["reason"] for p in event["probes"])
                i = event["draws"]
                for e in i["exposures"]:
                    down = (e["direction"] - i["wind"]) % 6 in (0, 1, 5)
                    if e["level"] - 1 + down * i["strength"] > e["cover"]:
                        risky += 1
            check(trace)
            for index, target, loser in contested(events, trace["initial"]):
                if not collisions:
                    changed = copy.deepcopy(trace)
                    changed["events"][index]["after"]["families"][target] = loser
                    check(changed, index, "families")
                collisions += 1
            if not tested_mutation:
                mutation_controls(trace)
                tested_mutation = True
            count += 1
        if proc.wait():
            raise RuntimeError("Rust trace generator failed")
    if collisions == 0:
        raise RuntimeError("no cross-family collisions")
    if risky == 0 or count != args.seeds * 8 or not tested_mutation or ACTIONS - coverage.keys():
        raise RuntimeError(f"insufficient coverage: {count} {coverage}")
    if REASONS - rejected.keys():
        raise RuntimeError(f"missing rejection reasons: {REASONS - rejected.keys()}")
    print(f"{count} days, {coverage.total()} projected transitions and legal action lists agree. "
          f"{risky} nonzero-risk contacts, {rankings} score comparisons, "
          f"{collisions} cross-family collisions. Mutation controls passed.")
    print(dict(sorted(coverage.items())))
    print(f"{rejected.total()} rejected commands agree", dict(sorted(rejected.items())))


if __name__ == "__main__":
    main()
