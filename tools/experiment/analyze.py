"""Read one experiment's NDJSON stream. Never infer the sample from survivors."""

import argparse
import json
import random
import sys
from statistics import fmean

POLICIES = ("mixed", "blind", "saved")
BOOTSTRAP_SEED = 43817
DRAWS = 2000


def matched(rows, seeds):
    """Match complete days by policy and seed within one version, pack and mode."""
    groups = {policy: {} for policy in POLICIES}
    setup = digest = pending = None
    steps = changes = zones = patrols = 0
    for row in rows:
        identity = row["version"], row["pack"], row["scenario"]
        setup = setup or identity
        policy, seed = row["policy"], row["seed"]
        if identity != setup or policy not in groups or seed not in seeds:
            raise ValueError("unexpected setup, policy or seed")
        if pending and pending != (policy, seed):
            raise ValueError("missing game row")
        if seed in groups[policy]:
            raise ValueError("duplicate game")
        if row["kind"] == "decision":
            if row["step"] != steps:
                raise ValueError("missing or duplicate decision")
            pending = policy, seed
            steps += 1
            if row.get("alternative", row["command"]) != row["command"]:
                changes += 1
                zones += (
                    row["zone"] is not None
                    and row.get("alternative_zone") is not None
                    and row["zone"] != row["alternative_zone"]
                )
            patrols += "Patrol" in row["command"]
            continue
        if row["kind"] != "game" or not steps or steps != row["commands"]:
            raise ValueError("invalid or empty decision list")
        if row["replayed"] is not True:
            raise ValueError("unverified game")
        if not row["cases"] or len(row["cases"]) != len(row["origin_brier"]):
            raise ValueError("incomplete case forecasts")
        digest = digest or row["digest"]
        if digest != row["digest"]:
            raise ValueError("incompatible packs")
        groups[policy][seed] = dict(
            row, changes=changes, zone_changes=zones, patrols=patrols
        )
        steps = changes = zones = patrols = 0
        pending = None
    if (
        pending
        or not seeds
        or any(len(group) != len(seeds) for group in groups.values())
    ):
        raise ValueError("missing decisions, seeds or controls")
    for seed in seeds:
        if len({g[seed]["present"] for g in groups.values()}) != 1:
            raise ValueError("unmatched day setup")
    return {p: [g[s] for s in seeds] for p, g in groups.items()}


def tactical(score):
    return (
        -score["casualties"],
        score["survived"],
        -score["settlements"],
        -score["loss"],
    )


def contrast(mixed, control):
    """Percentile intervals over whole seed pairs. Keep all ties in the sample."""
    pairs = []
    for left, right in zip(mixed, control, strict=True):
        a, b = left["score"], right["score"]
        result = (tactical(a) > tactical(b)) - (tactical(a) < tactical(b))
        pairs.append((result, a["casualties"] - b["casualties"], a["loss"] - b["loss"]))
    n = len(pairs)
    rng = random.Random(BOOTSTRAP_SEED)
    sample = []
    for _ in range(DRAWS):
        net = injuries = damage = 0
        for sign, casualties, loss in rng.choices(pairs, k=n):
            net += sign
            injuries += casualties
            damage += loss
        sample.append((net, injuries, damage))

    def interval(column):
        totals = sorted(draw[column] for draw in sample)
        return [
            round(s / n, 6)
            for s in (
                sum(pair[column] for pair in pairs),
                totals[DRAWS // 40 - 1],
                totals[39 * DRAWS // 40 - 1],
            )
        ]

    wtl = [sum(pair[0] == k for pair in pairs) for k in (1, 0, -1)]
    return dict(wtl=wtl, net=interval(0), casualties=interval(1), loss=interval(2))


def summary(days):
    scores = [d["score"] for d in days]
    eligible = [
        d
        for d in days
        if d["score"]["survived"] and any(c["handled"] for c in d["cases"][1:])
    ]

    def early(d):
        return (
            d["first_clue"] is not None
            and d["first_clue"] <= 8
            and d["later_windows"] >= 2
        )

    def subgroup(members):
        return dict(
            n=len(members),
            loss=sum(d["score"]["loss"] for d in members),
            called_present=sum(d["hypothesis"] for d in members),
            brier=brier(members) if members else None,
        )

    def brier(members):
        return round(fmean(d["presence_brier"] for d in members) / 1e8, 6)

    sums = {
        field: sum(d[field] for d in days)
        for field in (
            "changes",
            "zone_changes",
            "commands",
            "exposed",
            "spread",
            "unused",
            "patrols",
            "later_orders",
            "unresolved",
        )
    }
    if days[0]["version"] == 3:
        for field in ("warnings", "blocked", "flared"):
            sums[field] = sum(d[field] for d in days)
    sums.update(
        {
            field: sum(s[field] for s in scores)
            for field in ("casualties", "survived", "loss", "settlements", "correct")
        }
    )
    return dict(
        **sums,
        observed=sum(len(d["cases"]) for d in days),
        investigations=sum(c["clue"] is not None for d in days for c in d["cases"]),
        changed_days=sum(d["changes"] > 0 for d in days),
        early=sum(map(early, days)),
        eligible=len(eligible),
        early_eligible=sum(map(early, eligible)),
        presence_brier=brier(days),
        origin_brier=round(fmean(fmean(d["origin_brier"]) for d in days) / 1e8, 6),
        absent=subgroup([d for d in days if not d["present"]]),
        silent=subgroup([d for d in days if d["present"] and not d["active"]]),
        active=subgroup([d for d in days if d["active"]]),
    )


def report(rows, seeds):
    days = matched(rows, seeds)
    first = days["mixed"][0]
    return dict(
        version=first["version"],
        pack=first["pack"],
        digest=first["digest"],
        scenario=first["scenario"],
        seeds=[seeds.start, seeds.stop],
        missing=0,
        bootstrap_seed=BOOTSTRAP_SEED,
        draws=DRAWS,
        totals={p: summary(group) for p, group in days.items()},
        mixed_vs_blind=contrast(days["mixed"], days["blind"]),
        mixed_vs_saved=contrast(days["mixed"], days["saved"]),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("seeds", help="expected start..end, exclusive upper bound")
    args = parser.parse_args()
    try:
        start, stop = map(int, args.seeds.split(".."))
        data = report(map(json.loads, sys.stdin), range(start, stop))
    except (ValueError, KeyError, TypeError) as error:
        parser.error(str(error))
    print(json.dumps(data, sort_keys=True))
