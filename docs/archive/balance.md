# Balance in Tell v3

> The archived runs predate the Climate rename. For byte comparisons on the original revision, use its pack identifier in place of `climate`. The archived records retain their original labels.

This study and its commands describe the rules at `da080f97`. See [strategic depth](../strategy.md) for v4.

**Paying for a clue can now prevent a specific loss.** In 24,000 fresh games on Valley and Test Basin, the informed policy beat both controls in net tactical wins on both maps and both scenarios. It lost fewer crew members on average in each comparison. The [earlier rules](experiment.md) rewarded saving the investigation order.

## Playing the change

On Trail or Mystery in Valley, Test Basin, Wildfire and Climate, contain an incident, then investigate it while there is still time to act. The survey checks three sites and marks one possible flare-up with its deadline. Build a barrier there for one more order or spend the order elsewhere. The survey shows the sites for the current hour. If you wait and lose sight, you need a fresh report to build.

For a reproducible choice, play Valley Trail seed 0. Use `close I3 0 I4`, then `investigate 0`. End hours 1 and 2. Compare with a branch that adds `prevent H6` before ending hour 1. Check the original case after the ballot. The unprotected branch ignites at H6 and the protected branch stops the flare. On seed 2, the site is G6 and no spark arrives. The player sees the probability in both games.

| Rule | Current effect |
|---|---|
| Time | Four orders at dawn. Each following hour grants one per fit crew member, less one if a fire is within two hexes of the post. Zero is possible. |
| Supplies | Four ranged shots and four close kits per day. Up to two new barriers per hour. Each lasts for the day. |
| Pressure | Natural and accidental base rates are tripled before terrain, wind or barrier modifiers. Opponent readiness and scoring are unchanged. |
| Deadline | The opening can flare at the end of hour 2. Each later independent ignition has one window two hours later, through hour 11. Late investigations still return origin evidence. |
| Flare | A 35% draw can light a clear, unprotected site even after containment. Investigation reveals the site and deadline. It never creates or rerolls the hazard. |

Quiet, Rescue, Network and Frontier retain the earlier rules. Existing games, replay branches and campaign successors use their journal’s rules. New eligible games write [version 3](../../fixtures/replay/v3.json).

## What was measured

The [planned comparison](2026-12-19-tell.md#the-balance-experiment) ranks fewer casualties first, then survival, fewer settlements lost and less lost value. Ballot points cannot decide a tactical win. Net wins are 100 × (wins − losses) / all paired days, with ties retained. Each interval below is a paired 95% percentile bootstrap over whole seeds with 2,000 resamples and seed 43817. These are individual intervals with no adjustment for multiple comparisons.

- **Mixed** uses the clue, the warning and any two-zone lead. A barrier at the warned site competes with urgent responses according to the public site cost and the flare probability.
- **Blind** follows the same purchase rule. It sees the same survey observations on a shared board but ignores the signs, lead and warning when choosing a defence. The two policies can reach different boards after a decision.
- **Saved** skips the investigation and can redirect its order. It retains free containment signs on Trail.

The development runs used seeds starting at 0. A higher flare probability made the survey too powerful, while three orders or one barrier per hour sometimes increased casualties. After choosing four orders, two barriers and 35%, the rules and policies were frozen. The main test used seeds 20000 through 21999 in every group. The maps were familiar, the seeds were fresh. The [replay-checked results](../evidence/balance-v3.jsonl) include 1,236,513 commands in the four main groups and no missing games. Separate samples below check other maps.

## Main results

Each row has 2,000 pairs per comparison. Wins, ties and losses are from Mixed’s perspective. Intervals and net wins are in percentage points.

| Scenario and map | vs Blind W / T / L | Net [95% CI] | vs Saved W / T / L | Net [95% CI] |
|---|---:|---:|---:|---:|
| Mystery, Valley | 906 / 599 / 495 | +20.55 [16.90, 24.05] | 1,060 / 173 / 767 | +14.65 [10.25, 18.95] |
| Mystery, Test Basin | 842 / 712 / 446 | +19.80 [16.40, 23.35] | 1,094 / 203 / 703 | +19.55 [15.50, 23.50] |
| Trail, Valley | 929 / 628 / 443 | +24.30 [20.95, 27.80] | 970 / 358 / 672 | +14.90 [11.00, 18.70] |
| Trail, Test Basin | 893 / 670 / 437 | +22.80 [19.35, 26.40] | 922 / 415 / 663 | +12.95 [9.10, 17.05] |

Totals in each cell are ordered Mixed / Blind / Saved.

| Scenario and map | Days survived | Casualties | Value lost | New fronts from flares |
|---|---:|---:|---:|---:|
| Mystery, Valley | 1,884 / 1,832 / 1,869 | 1,002 / 1,207 / 1,066 | 73,976 / 79,266 / 81,691 | 1,964 / 2,968 / 2,919 |
| Mystery, Test Basin | 1,956 / 1,947 / 1,951 | 735 / 935 / 872 | 58,276 / 62,280 / 63,569 | 2,462 / 3,546 / 3,489 |
| Trail, Valley | 1,889 / 1,828 / 1,865 | 1,020 / 1,255 / 1,192 | 72,810 / 79,719 / 78,529 | 1,962 / 2,948 / 2,944 |
| Trail, Test Basin | 1,949 / 1,948 / 1,951 | 768 / 936 / 891 | 57,020 / 61,846 / 60,963 | 2,411 / 3,523 / 3,498 |

The primary test required the lower net interval against Blind to exceed zero without increasing mean casualties. All four passed. Mixed saved 0.084–0.118 crew members per day on average against Blind. Against Saved, the casualty difference in Valley Mystery still includes zero. Survival alone is a poor discriminator. On Test Basin Trail, Saved survived two more days than Mixed despite losing 123 more crew members.

## Additional maps

After the freeze, a separate Trail sample on seeds 30000 through 30499 added 3,000 verified games. Wildfire gained +17.20 [10.00, 24.40] points against Blind and +10.80 [3.00, 19.20] against Saved. Climate gained +22.20 [14.40, 29.20] and +6.00 [−2.00, 14.00] respectively. Climate’s comparison with Saved was inconclusive in this smaller sample.

The [follow-up](../evidence/maps-v3.jsonl) used fresh seeds 40000 through 41999 on **both** maps after seeing the smaller results. No rules or policies changed. These 12,000 verified Trail games added 584,596 commands. The intervals for net wins now clear zero against both controls on each map. Keep these exploratory checks separate from the four main groups.

| Map | vs Blind W / T / L | Net [95% CI] | vs Saved W / T / L | Net [95% CI] | Casualties, Mixed / Blind / Saved |
|---|---:|---:|---:|---:|---:|
| Wildfire | 949 / 572 / 479 | +23.50 [19.90, 27.00] | 978 / 252 / 770 | +10.40 [6.30, 14.30] | 1,576 / 1,705 / 1,644 |
| Climate | 968 / 579 / 453 | +25.75 [22.05, 29.15] | 952 / 296 / 752 | +10.00 [6.20, 13.75] | 1,315 / 1,503 / 1,399 |

Mixed survived 84.0% of days on Wildfire and 91.2% on Climate. The mean casualty difference against Saved on Wildfire was −0.034 per day with a 95% interval of [−0.080, 0.0125]. These maps offer more pressure than the main pair.

## Remaining questions

- In all 8,000 main Mixed games the opening gave an early warning and there were at least two hours with a subsequent decision. Eligible surviving games with a later handled case numbered 1,863, 1,933, 1,858 and 1,918 in table order. The v3 timing measure counts the opening warning. The v2 measure excluded the opening. The new measure says little about later clue timing or whether players feel obliged to repeat one opening.
- Forecasts improved relative to Blind in all four groups. On Valley Trail, presence Brier fell from 0.444 to 0.393 and average case Brier from 0.634 to 0.544. Yet Mixed called an opponent present on 534 of 664 absent days. The debrief still matters for learning how to interpret weak evidence.
- [Six strategies on 100 development seeds](../evidence/strategies-v3.txt) give a harder picture for beginners. On Valley Trail, Mixed survived 94 days, prevention first 86, response first 24, retreat 12, waiting and patrol alone zero. On Test Basin those counts were 98, 90, 58, 32, 10 and 11. Human difficulty and the value of the second order need [unassisted playtests](../playtests/pilot.md). No human observations have been recorded.

## Determinism and reproduction

The rules and clients are in Jujutsu revision `8303ab4c8a36`. The recorded runs used Linux x86-64, Rust 1.99.1, Python 3.12.3 and Lean 4.36.0. The first six groups ran on the frozen experiment build. After factoring out the three functions checked by Lean and adding the public event text, 120 development games on the two main maps produced byte-identical decision and outcome rows. The larger Wildfire and Climate runs used that later build.

[The simulation](../../crates/sim/src/spot.rs) orders the distance-three ring by proximity to a settlement, breaking ties by cell ID. It keeps up to five sites, rotates by a dedicated draw and samples three positions at even intervals. The paid sign selects one of those positions. A separate spark draw determines whether it can ignite. Independent starts reserve their cells first. Competing flares resolve in original incident order, then old fires spread. A flare belongs to its original case and cannot spread or make a new case during the same update. The debrief distinguishes no spark, occupation, a blocked spark and ignition. The aggregate spread count includes flares, and the flared count reports that subset separately.

[Formal checks](../formal-v2.md) cover the timing, landing and budget predicates separately. The [paired analyzer](../../tools/experiment/analyze.py) rejects missing, duplicate or unverified games. The three paired samples total 39,000 replay-verified games and 1,969,501 commands. These commands stream private decisions directly into aggregates.

```bash
set -euo pipefail
{
  tools/experiment/run.sh 20000..22000
  for pack in wildfire climate; do
    cargo run --quiet --locked --release --bin experiment -- "$pack" trail 30000..30500 |
      uv run --locked python -B tools/experiment/analyze.py 30000..30500
  done
} | cmp - docs/evidence/balance-v3.jsonl
for pack in wildfire climate; do
  cargo run --quiet --locked --release --bin experiment -- "$pack" trail 40000..42000 |
    uv run --locked python -B tools/experiment/analyze.py 40000..42000
done | cmp - docs/evidence/maps-v3.jsonl
cargo run --quiet --locked --release --bin dst -- --scenario trail --seeds 0..100 \
  --packs valley,test-basin --policies wait,retreat,patrol,prevent,response,mixed |
  cmp - docs/evidence/strategies-v3.txt
```
