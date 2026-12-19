# Formal checks for solo play

The second revision of the oracle covers **Quiet, Rescue and Mystery with default tuning**. It accepts their journals through Rust replay. The model describes the original single-day rules even when Rust writes a version 2 journal. The full-day exporter rejects v3 journals, Trail and nondefault tuning. The full-day comparison excludes season carry, Trail profiles and extra clues. Separate finite checks cover six functions used by newer modes.

## Run locally

From the repository root, use the pinned toolchains and Python 3.10 or later.

```sh
cargo test --locked -p tell-sim --features formal formal::tests
python3 tools/oracle/compare.py --seeds 8
(cd lean && lake env lean Check.lean)
```

The [comparison runner](../tools/oracle/compare.py) builds the executable. [Check.lean](../lean/Check.lean) lists the theorem dependencies and exercises the fatigue 79/80 and scout endurance 0/1 boundaries. [The verification script](../tools/verify.sh) also checks for proof placeholders. The private oracle input includes hidden facts and should stay out of player responses.

## What Lean proves

The [validator](../lean/Tell/Public.lean) decodes all thirteen command constructors with their arguments. The [operations](../lean/Tell/Operations.lean) track positions, crew, barriers, scouting, local incident numbers and two case flags. The [transition](../lean/Tell/Step.lean) uses that validator for every step. The [invariants](../lean/Tell/Invariant.lean) and [additional proofs](../lean/Tell/Guarantees.lean) apply to the mathematical model.

| Claim | Scope and checked theorems |
|---|---|
| A refusal leaves the state unchanged. Every offered command passes validation. | `rejected_unchanged`, `offered_is_legal`. The finite menu omits ballots, which have a separate length and phase check. |
| A ranged response requires stock and a current fire sighting. Close response requires a kit and an available crew member. | `ranged_requires_current_fire`, `close_requires_crew_and_kit`. Validation also checks staging, terrain and adjacency. |
| Current choices and exact rejection reasons use only public inputs. | `public_noninterference`, `admissible_noninterference`. Change the private board, families, roots, damped cells, root mapping, score or external draws while retaining public resources and observation history. The claim ends before an order reveals new information. |
| Historical root metadata cannot affect future eligibility along a shared input sequence. | `hide_step`, `hide_run`, `history_noninterference`. Start with identical states after erasing root metadata and scores, preserving the number of roots. Supply the same commands, map data and draws. Even after observations or investigations the choices and validation results agree. Clue contents and final scores are outside this projection and may legitimately differ. |
| Endurance is at most 8 and fatigue at most 100. | `endurance_fatigue_bounds` from `reachable_inv`, including resupply, moves, ticks, fatigue caps and rejected commands. |
| A new front cannot immediately spread again. A new root wins a collision. Otherwise the lowest successful source wins. | `spread_one_hop`, `no_chain`, `start_priority`, `minimum_winner`, `spread_family`, `spread_result`. For an unreserved target, any successful edge yields level one and the old family of a minimum successful source. Eligibility checks the old board and barriers even for unordered inputs. |
| Fewer casualties always wins, regardless of every other score field. | `safety_first` proves both comparison directions for arbitrary scores. |

The earlier bounds on resources, signal, board, clock and incident history remain checked. The 73-command day bound includes EndHour and the ballot. Rejected probes consume no budget and do not count toward that bound.

## Additional checks for Trail, campaign, Planet and v3

[Nine additional theorems](../lean/Tell/Trail.lean) check small rules separately from the full-day model. The [Lean vector generator](../lean/TrailVectors.lean) and Rust exporter compare their results over the entire input ranges below.

| Rule | Proof and exhaustive comparison |
|---|---|
| Two-zone lead | `lead_valid` and `lead_ambiguous` show that the sorted pair contains the first zone and that either member could have been first. All 20 zone and partner draws agree. Whether the first zone is a true home or an innocent draw is decided in Rust. |
| Disclosure | `disclosure_iff` shows that only a locked defeat or a locked result on day three or later permits release. All nine combinations of day 1–3 with no result, a defeat or a survival agree. This checks the gate, leaving the fields it protects to the integration tests. |
| Climate severity | `severity_bounds` and `mitigation_monotone` show that severity stays in the allowed range and additional barriers cannot raise it. All 6,144 combinations of four starting values, twelve hours and 0–127 barriers agree. |
| V3 flare outcome | `flare_iff` and `protected_never_flares` require a draw below 35, a clear site and no barrier. Rust and Lean compare all 400 combinations of 100 rolls and two flags, including the distinction between a cold roll, occupation and a blocked spark. |
| V3 deadline | `one_flare_window` limits a root to a single eligible hour before dusk. All 288 combinations of opening flag, ignition hour and resolution hour agree. |
| V3 order limit | `shift_budget` bounds the next budget by both fit crew and four. All ten combinations of 0–4 fit crew and post alert agree. |

Site selection, scheduling each root in the board update, sampling, survey visibility and barrier placement limits are covered by Rust tests and replay. The full v3 transition remains outside the Lean model.

## How Rust and Lean are compared

The [Rust exporter](../crates/sim/src/formal.rs) replays each journal and submits deliberately invalid probes to both `Game::step` and `PlayerView::check`. Unexpected acceptance or disagreement fails the export. For each accepted command it records the complete ordered menu, actual rejection reasons, private draws and resulting projection. Spread candidates arrive in reverse order, including blocked and occupied targets.

The [Lean executable](../lean/Oracle.lean) starts at its own dawn and carries its own computed state forward. It checks the menu and probes before accepting a command. It recomputes geometry-dependent validation, unit movement and timing, specialist fatigue, crew injury, post penalties, timed sightings, local handles, handled and investigated flags, fire levels and families, resources, phase and the ballot score. Seven comparisons per completed day exercise the Rust score ordering against Lean, including a hypothetical perfect result with one additional casualty.

The [trace generator](../crates/host/src/bin/traces.rs) runs seeds 0 through 7 on valley and test-basin. Each group uses Mystery with Wait and Legacy, Rescue with Response and a scripted Quiet day. Legacy preserves the earlier mixed-policy workload.

The [recorded eight-seed run](evidence/oracle-v3.txt) completed 64 days with no mismatches. The 31 core theorem dependency checks passed without proof placeholders.

| Compared result | Count |
|---|---:|
| Accepted transitions and complete ordered menus across all 13 command kinds | 2,017 |
| Invalid probes with matching rejection reasons | 30,445 |
| Cross-family collisions with different possible winners | 23 |
| Contacts with positive immediate injury risk | 16 |
| Score comparisons | 448 |

The refusal totals were 1,433 Away, 64 Ballot, 2,283 Budget, 2,916 Phase, 489 Resource, 14,305 Target and 8,955 Unit. The runner requires all seven reasons and a real cross-family collision.

Independent hand-built inputs test stale sightings, an attempted second hop, a start on an occupied cell, competing successes, root precedence and accident thresholds. The runner also mutates a real collision winner, order count, crew fatigue, sighting, menu, rejection, accepted command, final casualty count and ranking. Each mutation must fail at the expected step and field. Five malformed commands cover an unknown constructor, wrong argument counts, an ill-typed target and a missing ballot field.

## Remaining assumptions

Rust supplies the opening, validated terrain and neighbours, weather rolls, spread candidates and directions, attack eligibility and bounded sample, readiness, exposure details, wind and opponent presence for scoring. Lean does not derive these from a seed or prove pack parsing, contact creation, clue values, forecast calibration, report flags, policy behavior, journal encodings or the browser interface. The sampled comparison is evidence of agreement on these runs. A general refinement proof for Rust remains open.
