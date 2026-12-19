"""Exact check of the public evidence card, independent of engine arithmetic."""
import json
from fractions import Fraction as F
from pathlib import Path

card = json.loads((Path(__file__).resolve().parents[1] / 'fixtures/kessel/decision.json').read_text())
prior, table = card["prior"], card["likelihood"]
assert all(sum(row) == 100 for row in table)
gain = F(*card["pass_probability"]) * (card["pass_loss"] - card["trail_loss"])
farm = F(*card["farm_probability"]) * card["farm_loss"]
total = F(0)
for i, weights in enumerate([(100,100,100), *zip(*table, strict=True)]):
    absent, present = (sum(n * p for n,p in zip(row,weights,strict=True)) for row in prior)
    belief = F(present, absent + present)
    patrol = gain * belief
    assert belief == [F(2,3), F(5,9), F(13,22), F(17,20)][i]
    assert (patrol > farm) == (i == 3)
    if i:
        total += F(absent + present, 600) * max(patrol, farm)
    else:
        both = patrol + farm
assert total - farm == F(2,45) and both - total == F(38,45)
print("Kessel: prevent, prevent, prevent, patrol. Clue value 2/45. Two-order cost 38/45.")
