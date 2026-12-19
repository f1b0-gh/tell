"""Six verified games per seed. Keep calibration pairs on identical histories."""
import argparse
import json
import random
import sys
from statistics import fmean

from analyze import BOOTSTRAP_SEED, DRAWS, contrast

ARMS = ("mixed", "blind", "saved", "always", "skip-dawn", "fixed")


def pair(rows, seeds):
    groups = {arm: {} for arm in ARMS}
    setup = None
    digests = {}
    for row in rows:
        arm, seed = row["policy"], row["seed"]
        identity = row["pack"], row["scenario"]
        setup = setup or identity
        if (row["version"] != 4 or setup != identity or row["replayed"] is not True
                or arm not in groups or seed not in seeds or seed in groups[arm]
                or row["commands"] < 2 or not 0 <= row["estimate"] <= 10000
                or not 0 <= row["before"] <= 10000 or (row["active"] and not row["present"])):
            raise ValueError("invalid study day")
        if digests.setdefault(arm == "fixed", row["digest"]) != row["digest"]:
            raise ValueError("inconsistent pack")
        groups[arm][seed] = row
    if not seeds or any(len(g) != len(seeds) for g in groups.values()) or len(set(digests.values())) != 2:
        raise ValueError("missing pair or control")
    for seed in seeds:
        for key in ["risk", "intensity", "present"]:
            if len({g[seed][key] for g in groups.values()}) != 1:
                raise ValueError("different dawn")
    return {p: [g[s] for s in seeds] for p, g in groups.items()}


def error(day, key):
    return 2 * (day[key] - 10000 * day["present"]) ** 2


def brier_interval(days):
    rng = random.Random(BOOTSTRAP_SEED)
    diffs = [error(d, "estimate") - error(d, "before") for d in days]
    draws = sorted(sum(rng.choices(diffs, k=len(days))) for _ in range(DRAWS))
    return [round(x / len(days) / 1e8, 6)
            for x in (sum(diffs), draws[DRAWS//40 - 1], draws[39*DRAWS//40 - 1])]


def calibration(days, key):
    def calls(group):
        return [sum(d[key] > 5000 for d in group), len(group)]

    bins = []
    for decile in range(10):
        group = [d for d in days if min(9, d[key]//1000) == decile]
        bins.append([len(group), sum(d[key] for d in group), sum(d["present"] for d in group)])
    return dict(brier=round(fmean(error(d, key) for d in days)/1e8, 6),
                absent=calls([d for d in days if not d["present"]]),
                silent=calls([d for d in days if d["present"] and not d["active"]]),
                active=calls([d for d in days if d["active"]]), bins=bins)


def summary(days):
    return dict(n=len(days), ranged=sum(d["first"] == "ranged" for d in days),
                close=sum(d["first"] == "close" for d in days),
                **{k: sum(d["score"][k] for d in days)
                   for k in ("survived", "casualties", "loss", "settlements")},
                **{k: sum(d[k] for d in days)
                   for k in ("survey", "commands", "later_survey", "later_handled",
                             "later_warnings", "readings", "heard", "active")})


def report(rows, seeds):
    groups = pair(rows, seeds)
    days = groups["mixed"]
    first = days[0]
    by_risk = {}
    for risk in (5, 35, 65):
        selected = {p: [d for d in g if d["risk"] == risk] for p, g in groups.items()}
        if selected["mixed"]:
            by_risk[risk] = dict(mixed=summary(selected["mixed"]),
                                 buy_vs_skip=contrast(selected["always"], selected["skip-dawn"]))
    return dict(version=4, pack=first["pack"], scenario=first["scenario"],
                digest=first["digest"], fixed_digest=groups["fixed"][0]["digest"],
                seeds=[seeds.start, seeds.stop], missing=0, draws=DRAWS, bootstrap_seed=BOOTSTRAP_SEED,
                totals={p: summary(g) for p, g in groups.items()}, by_risk=by_risk,
                mixed_vs={p: contrast(days, groups[p]) for p in ARMS[1:]},
                signals=calibration(days, "estimate"), signs=calibration(days, "before"),
                brier_delta=brier_interval(days))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("seeds")
    args = parser.parse_args()
    start, stop = map(int, args.seeds.split(".."))
    print(json.dumps(report(map(json.loads, sys.stdin), range(start, stop)), sort_keys=True))
