# Does paying for evidence improve defence? Version 2 baseline

> The archived runs predate the Climate rename. For byte comparisons on the original revision, use its pack identifier in place of `climate`. The archived records retain their original labels.

These results and reproduction commands refer to Jujutsu revision `c659e6f3`. See [the v3 evaluation](balance.md) for the current rules and fresh seeds.

**Paying for clues improved forecasts, but saving the order won more tactical comparisons.** On fresh seeds the informed policy beat the matched blind policy by 0.25–1.20 percentage points in net wins. Every 95% interval included zero. The informed policy also incurred two to four more casualties per 2,000 days than blind. The policy that saved the order beat the informed policy by 2.45–8.10 points, with all four intervals above zero in that direction.

## Held-out results

The [held-out run](../evidence/paired-heldout.jsonl) recorded 24,000 verified games and 1,607,639 commands, with no missing pairs. Each row has 2,000 seed pairs per comparison. Wins, ties and losses are from the informed policy's perspective. Net wins and their paired bootstrap intervals are in percentage points.

| Mode and map | Versus blind W / T / L | Net [95% CI] | Versus saved W / T / L | Net [95% CI] |
|---|---:|---:|---:|---:|
| Mystery, valley | 147 / 1,725 / 128 | +0.95 [-0.65, 2.55] | 265 / 1,308 / 427 | -8.10 [-10.55, -5.55] |
| Mystery, test basin | 139 / 1,727 / 134 | +0.25 [-1.35, 1.85] | 235 / 1,458 / 307 | -3.60 [-5.85, -1.25] |
| Trail, valley | 201 / 1,611 / 188 | +0.65 [-1.35, 2.60] | 237 / 1,429 / 334 | -4.85 [-7.20, -2.60] |
| Trail, test basin | 144 / 1,736 / 120 | +1.20 [-0.40, 2.80] | 160 / 1,631 / 209 | -2.45 [-4.40, -0.60] |

Each outcome column below gives totals for mixed / blind / saved, in that order. The last two columns count mixed games with at least one changed action and games meeting the early clue threshold among eligible survivors.

| Mode and map | Survivals | Casualties | Lost value | Order changed | Early / eligible |
|---|---:|---:|---:|---:|---:|
| Mystery, valley | 1,998 / 1,998 / 2,000 | 143 / 141 / 144 | 26,990 / 26,926 / 26,330 | 938 | 1,366 / 1,686 |
| Mystery, test basin | 2,000 / 2,000 / 2,000 | 127 / 125 / 129 | 22,544 / 22,527 / 22,358 | 881 | 1,226 / 1,636 |
| Trail, valley | 1,999 / 1,998 / 1,999 | 139 / 135 / 137 | 26,003 / 26,135 / 25,502 | 1,144 | 1,324 / 1,619 |
| Trail, test basin | 2,000 / 2,000 / 2,000 | 129 / 127 / 131 | 21,191 / 21,265 / 20,933 | 960 | 1,166 / 1,592 |

Among eligible survivors, 73–82% saw an early clue and had at least two subsequent decision windows. Across all games those figures were 68.4%, 61.3%, 66.25% and 58.3% in table order. Survival was near its ceiling for all three policies.

Forecasts improved in every group. For example, on valley Trail days, mixed reduced the mean presence Brier score from 0.437 to 0.402 compared with blind, and the mean case score from 0.582 to 0.492. Mixed still called the opponent present on 540 of 644 absent days. The result supports retaining clues as an aid to attribution. A tactical benefit remains unproven for these policies, and the experiment leaves human decisions open.

## What the three policies test

The primary comparison is **mixed versus blind** on identical map, scenario and world seed. Both take the same immediate containment decisions and buy the same investigations whenever they reach the same observation. Blind tracks which investigations it has paid for, ignores all clue values and leads, and uses the public rates. Once an action changes, later views and purchases can differ. The second comparison, **mixed versus saved**, measures the cost of the investigation order. Saved spends it on defence and can use free evidence.

Mystery uses the original opponent and paid clues. Trail adds a persistent profile, a free weak clue on first containment and a possible home pair with the paid clue. These are single days on both maps. Differences between modes combine changes in behaviour and information. The saved arm in Trail has weak evidence, whereas the saved arm in Mystery has none.

### How the policies choose

* [The policy](../../crates/host/src/bots.rs) only receives a player view. It values a cell at terrain value plus one, adds ten for a settlement, and adds 80 within one step of the post or ten at distance two. These are heuristic priorities for protecting crew. They do not change game scoring.
* It compares the harm avoided by extinguishing a visible fire with the chance of blocking incoming spread at a healthy cell. Ranged attempts use the published success odds. A close response must clear the cell and have zero risk under both winds. Urgent response and barriers against visible spread take priority.
* With spare orders before dusk, both paid policies investigate the most recent eligible non-opening case while at least two orders remain. The opening is known to be innocent. At the ballot they choose the most likely origin for each observed case and call presence above 50%.
* Other choices compete for the next order. Patrol value is the decrease in expected exposed value after adding the actual patrol signal and recalculating where the opponent can strike, including displacement to other zones. It must be positive. Scouts favour uncovered cells, disturbance reports and forecast risk. Precautionary barriers favour nearby reports, more hours of protection and accident risk. The policy reassesses after each action. It never patrols on the last hour. For example, on valley Trail seed 2, zero-based step 34 in hour 6 uses a barrier in zone 4. Masking the evidence changes that order to a scout observation in zone 1.
* [The forecast](../../crates/host/src/forecast.rs) combines independent weak and paid likelihoods with public map-wide start rates at estimated ignition time. It accumulates day evidence and estimates the home zone conditional on presence from each case's hostile probability, first sighting zone and any paired lead. Impossible evidence leaves the prior in place and flags a model mismatch. Trail averages the four profiles' readiness, home weights and connectivity. Case origins use the day prior separately to avoid counting the same clue twice. Unobserved cells are treated as clear. Cooldown, private attention, profile-specific preferences within zones and detection lag remain approximations.

The original mixed and blind policies remain available as `legacy` and `legacyblind`. On valley Mystery seeds 0–999 these reproduced the [historical counts](../evidence/mystery.txt) of 803 and 812 survivals, 1,382 and 1,320 casualties, and 15,288 and 14,768 lost value respectively. The new policies also change scouting, barriers and responses, so gains over the historical policy cannot isolate the effect of clues.

## Analysis plan

* Rank each pair by fewer casualties, survival, fewer settlements lost, then lower lost value. Attribution cannot break a tactical tie. Net wins are (wins − losses) / all pairs. A tactical benefit requires a positive lower bound for the primary net interval and no increase in mean casualties. Check the saved comparison separately before concluding that information pays for itself.
* Use [pilot seeds 0–999](../evidence/paired-pilot.jsonl) for development. Of the 1,000 pairs in each primary comparison, 119–170 differed tactically. With this observed variance, 2,000 pairs give an estimated 95% half-width of roughly 1.5–1.8 percentage points. The policies and analysis were frozen before using fresh seeds 10,000–11,999. These are held-out seeds on known maps.
* Within each map and mode, draw 2,000 bootstrap samples of the original size with replacement using Python's random generator seeded with 43817. Each draw keeps a complete seed pair together. Use the 2.5th and 97.5th percentiles by nearest rank. Intervals are per comparison, with no adjustment for multiple tests. Maps and modes reuse seeds and should not be pooled as independent observations.
* Score presence and origin forecasts at the ballot as sums of squared errors across classes. Divide integer numerators by 100,000,000. Average the origin scores within a game, then average games. Lower is better. Presence groups separate absent, present but silent and active opponents. Activity depends on play.
* A clue window starts when a clue from a non-opening case is visible with orders left. Count distinct hours with an order still available after that clue, including the current hour. The early threshold requires a clue by hour 8 and at least two such windows. Eligible games are survivors with a handled non-opening case. Also report the count over all games. A human playtest is needed to tell whether players find those opportunities worthwhile.
* For every mixed decision with such a clue, recompute the blind action on that exact view. Count an order change once, and a zone change when both actions have target zones that differ. Only the observed order is played in that state, so the alternative's eventual outcome remains unknown.

## Reproduce

Run from the repository root with the pinned Rust toolchain, Bash and uv.

```sh
uv run --locked python -B tools/experiment/test_analyze.py
tools/experiment/run.sh 0..1000
tools/experiment/run.sh 10000..12000
cargo run --quiet --locked --release --bin dst -- --scenario mystery --packs valley --policies legacy,legacyblind --seeds 0..1000
cargo run --quiet --locked --release --bin dst -- --scenario trail --seeds 0..25 --stress --packs valley,test-basin,wildfire,network,frontier,climate
```

[The runner](../../crates/host/src/bin/experiment.rs) emits one private JSON line per decision, including end-hour and ballot commands, followed by one per game. Every line carries the journal version, scenario, pack, seed and policy. Decision rows add the step, hour, budget, action, signal zone, observed case count, non-opening clue counts, presence estimate and any changed alternative. Game rows include the pack digest, cases, nonzero-risk close exposures, first settlement loss, full score, presence and activity, ballot hypothesis, Brier numerators, clue timing, later orders and replay result. Each game is audited and replayed before its rows are emitted.

For a small local example, use the following pipeline. The [analyzer](../../tools/experiment/analyze.py) rejects missing, duplicate or unmatched records, incompatible packs, unverified games, missing forecasts and empty decision lists. Its aggregate output uses `wtl` for wins, ties and losses. Each interval array gives the estimate followed by the lower and upper bounds. The repository retains only summaries. After moving integer normalization and weighted sums to [libara](../../vendor/README.md), rerunning all 12,000 pilot games and 24,000 held-out games produced byte-identical aggregate JSON lines. A separate check compared the complete decision streams before and after the change on seeds 90–99 across the two maps, two modes and three arms. All 120 matched.

```sh
set -o pipefail
cargo run --quiet --release --locked --bin experiment -- valley trail 0..10 |
    uv run --locked python -B tools/experiment/analyze.py 0..10
```

The [stress run](../evidence/paired-stress.txt) verified 750 replays with 25 seeds on six packs. It sampled legal orders deterministically from the public clock and visibility, deliberately favoured risky close contact, moved the post away from seen fronts, patrolled exclusively or prioritised prevention. These inputs exercise boundary cases. On failure the harness reports the pack, mode, policy and seed. It retries from dawn, deleting redundant commands while preserving the trigger and the same rejection or invariant. For a reproducible failure it stops when no single command before the trigger can be removed. For an externally corrupted replay it retains the prefix through divergence.
