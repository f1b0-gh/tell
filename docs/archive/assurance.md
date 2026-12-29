# What is verified in solo rules v1

> Historical baseline. See the [current pilot](../current.md), [expanded Lean checks](../formal-v2.md) and [paired policy results](experiment.md) for the current implementation. To reproduce the original mixed and blind runs with the new engine, use `legacy` and `legacyblind`.

The Rust engine runs the game. A separate Lean function calculates the next state for a specified subset of the rules, given explicit inputs. Lean proofs cover that mathematical model. Comparing its output with real Rust games checks the connection on sampled traces. A proof that every Rust execution agrees with Lean remains open.

## Reproduce the checks

From the repository root with rustup, elan, uv and Bash available, run the following commands. The workspace pins Rust 1.99.1 and Lean 4.36.0.

```sh
tools/verify.sh
cargo test --locked --release --workspace --features formal
```

[The verification script](../../tools/verify.sh) is also the entry point for [CI](../../.github/workflows/check.yml). It checks formatting, production Clippy with warnings denied, the workspace tests, exact Kessel arithmetic, the Lean build and oracle, theorem dependencies, the [v1 replay](replay-v1.md) and 80 complete simulated days. The local runs passed 31 Rust tests in each build profile. The CI workflow has not been run on GitHub.

## Proof boundary

Read the [transition model](../../lean/Tell/Step.lean), [proofs](../../lean/Tell/Invariant.lean) and [list of checked theorems](../../lean/Check.lean) together. The check rejects a dependency on `sorryAx`.

| Property | Evidence | Scope |
|---|---|---|
| Bounds from dawn | `reachable_inv` | Hours 1–12, three phases, at most five orders, four fit crew, eight ranged and four close uses, 127 cell codes in 0–4, five zone signals in 0–31. Active levels are 1–3. Code 4 means lost. |
| Loss and resources | `lost_monotone`, `lost_stays_lost`, `resources_monotone` | Lost count cannot fall, each lost cell stays lost, and crew count and response stocks cannot increase. |
| Timing and progress | `clock_monotone`, `no_orders`, `progress`, `trace_bound` | The clock stays fixed or advances one hour. Only ending the hour advances play at zero orders. Every modeled admissible run from dawn has at most 73 commands, including the ballot. |
| Incident history | `roots_preserved`, `no_dusk_starts` | A step preserves earlier root cells, hours and causes as a prefix. No new root appears when resolving hour 12. |
| Deterministic replay | `replay_unique` | Two admissible runs from the same projected state with the same sequence of inputs, including draws, have the same final projection. |
| Opponent | `adversary_pure`, `choose_eligible` | Equal opponent inputs including the draw give the same decision regardless of the defender's beliefs. A selected candidate has strictly positive surplus. The construction of eligible candidate lists is outside this proof. |
| Incident resolution and safety | Rust versus Lean on every sampled command | Natural and accidental thresholds and exclusions, adversary selection, simultaneous spread, family assignment, ageing, ranged and close effects, contact and shift injury totals, post penalties, alerts, defeat, phase and visibility. |
| Permissions, movements and information | Rust fixtures and simulation checks | Public targeting, rejection, local case handles, sighting age, unit positions, endurance, role identity, ballots, clues, scores, journal replay and paired views. Hidden-state isolation has no general noninterference proof. |
| Design and playability | Exact paper calculation and sampled bot outcomes | Human comprehension, forecast calibration, value of information across all strategies and long-term campaign balance are unverified. |

The modeled admissibility predicate enforces phase, order budget and ballot timing. Rust checks the detailed preconditions of each order. The [private trace exporter](../../crates/sim/src/formal.rs) supplies the chosen opening, terrain and adjacency inputs, weather, available edges, eligible cells, readiness, bounded samples, specialist fitness and fatigue, committed exposures and post neighbourhoods. Rust also computes the weight total used to bound the attack draw. Lean resolves competing starts from separate per-cell rolls, then filters attack candidates against its own reservations. It does not derive random numbers from a seed, validate pack geometry or reproduce observations, investigation logic, scoring or the JSON fingerprint.

## Cross-checks

[The comparison runner](../../tools/oracle/compare.py) builds the [Lean oracle](../../lean/Oracle.lean). It checks dawn, then feeds each computed Lean state into the next step. It fails on unknown actions, an empty or unfinished generated trace, insufficient coverage, lack of progress or the first different command and field.

```sh
uv run --locked python tools/oracle/compare.py --seeds 8
(cd lean && lake env lean Check.lean)
```

The standard comparison uses eight seeds on each map with two mystery policies, one rescue policy and a scripted quiet day. Across 64 days, 2,017 projected transitions agreed, covering all 13 command kinds and 16 contacts with nonzero immediate injury risk. The [recorded output](../evidence/oracle.txt) includes command counts and theorem dependencies. Independent controls reverse the fatigue 79/80 boundary, change the winner of a spread collision, substitute an accidental cause for a natural one and corrupt an order count. Each incorrect trace must fail at the intended command and field.

A separate terminal check used valley mystery seed 20. The sequence `close I3 0 I4`, `investigate 0`, twelve `end` commands and `vote yes a ?` yielded the same journal bytes in one session and with save/resume before hour resolution and again before voting. The resulting 15-command head was `d2d3974c30a3c36e2c9ae6063b8b8b0ac6e26beccc9ecb56f09384f265dde939`.

## Deterministic simulation tests

```sh
cargo run --release --locked --bin dst -- --scenario rescue --seeds 0..1000 --policies wait,response,mixed
cargo run --release --locked --bin dst -- --scenario mystery --seeds 0..1000 --policies wait,response,mixed,blind
```

The runner verifies every replay automatically. Each policy receives a player view. Wait ends the hour, response scouts and fights, mixed also investigates and uses clues to guide patrols, and blind uses the investigation rule while ignoring the clues. Once an action differs, the resulting observations and number of investigations can also differ.

The [rescue](../evidence/rescue.txt) and [mystery](../evidence/mystery.txt) runs use the same seeds 0 through 999 in each group. All 14,000 days replayed with matching command fingerprints and outcomes. Every accepted step also had an invalid-command probe and a transition check. The [audit](../../crates/sim/src/audit.rs) checks casualty accounting and compares the score with a hypothetical perfect result that sacrifices one more crew member when possible.

| Scenario and map | Wait | Response | Mixed | Blind |
|---|---:|---:|---:|---:|
| Rescue, valley | 11 | 910 | 924 | — |
| Rescue, test basin | 420 | 988 | 990 | — |
| Mystery, valley | 5 | 812 | 803 | 812 |
| Mystery, test basin | 348 | 963 | 967 | 968 |

Entries count days survived out of 1,000. Each mystery group had 648 days with an opponent. Across both batches there were 526,115 accepted commands and 168,809 paired observation comparisons. Before every hour resolution and ballot, the harness varies hidden causes, opponent presence and, where possible, one cell outside current sight while holding the observation history fixed. It compares serialized views, legal action lists and hidden-target probes. These are constructed pairs and need not be separately reachable histories.

In the raw output, `starts` counts natural, accidental and hostile roots after dawn. `spread` counts new active cells belonging to older incidents. `unused` counts unspent orders and `quiet` counts hours with no active cells immediately before resolution. `loss` sums lost terrain values. `paired` counts the observation comparisons.

**Balance remains open.** In valley mystery games, mixed had nine fewer survivals, 62 more casualties and 520 more lost value than blind over 1,000 days. The test basin also showed no survival advantage. This comparison evaluates those particular policies on fixed seeds. It gives no evidence yet for a general survival benefit from investigating.

The [Kessel exercise](../../tools/check_decision.py) gives a concrete case where a physical trace makes patrol preferable to prevention. Its expected information value is 2/45 of a loss unit. Paying a full order and giving up the second defence costs 38/45 in that example. The next useful experiment is to compare paid investigation with a free weak clue on containment, keeping the maps and seeds fixed and measuring casualties, attribution and survival separately.
