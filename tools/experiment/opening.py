"""One row per seed with both verified first-response alternatives."""
import json
import sys

from analyze import BOOTSTRAP_SEED, DRAWS, contrast


def report(rows, seeds):
    pairs = {}
    identity = None
    for row in rows:
        day = row["pack"], row["digest"], row["scenario"]
        identity = identity or day
        seed = row["seed"]
        if (row["version"] != 4 or day != identity or seed in pairs or seed not in seeds
                or row["replayed"] is not True or row["intensity"] not in (1, 2)
                or row["mixed"] not in ("close", "ranged")
                or any(row[k]["commands"] < 2 for k in ("close", "ranged"))):
            raise ValueError("invalid opening pair")
        pairs[seed] = row
    if not identity or len(pairs) != len(seeds):
        raise ValueError("missing opening pair")
    result = {}
    for intensity in (1, 2):
        group = [pairs[s] for s in seeds if pairs[s]["intensity"] == intensity]
        if group:
            close = [day["close"] for day in group]
            ranged = [day["ranged"] for day in group]
            result[intensity] = dict(n=len(group), mixed_close=sum(d["mixed"] == "close" for d in group),
                                     close_vs_ranged=contrast(close, ranged))
    return dict(version=4, pack=identity[0], digest=identity[1], scenario=identity[2],
                seeds=[seeds.start, seeds.stop], draws=DRAWS, bootstrap_seed=BOOTSTRAP_SEED,
                by_intensity=result)


if __name__ == "__main__":
    start, stop = map(int, sys.argv[1].split(".."))
    print(json.dumps(report(map(json.loads, sys.stdin), range(start, stop)), sort_keys=True))
