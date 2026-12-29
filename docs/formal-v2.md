# Formal checks for solo play

Tell checks the mechanics in three ways. Lean proves properties of an executable model. Charon and [Aeneas](https://github.com/AeneasVerif/aeneas) translate selected production Rust functions, and Lean proves that those translations implement the corresponding definitions. The Rust and Lean engines also compare entire days on a fixed sample. These checks cover different parts of the game.

## Run locally

From the repository root, use the pinned toolchains and uv.

```sh
cargo test --locked -p tell-sim --features formal formal::tests
uv run --locked python tools/oracle/compare.py --seeds 8
(cd lean && lake env lean Check.lean)
```

The [comparison runner](../tools/oracle/compare.py) builds the executable. [Check.lean](../lean/Check.lean) lists the theorem dependencies and exercises the fatigue 79/80 and scout endurance 0/1 boundaries. [The verification script](../tools/verify.sh) also checks for proof placeholders. The private oracle input includes hidden facts and should stay out of player responses.

## Smaller boards

The [geometry experiment](small-boards.md#verification) adds separate layout checks, 64 games and four malformed-board controls. The original trace counts below still refer to the full-size maps. The [invariant](../lean/Tell/Invariant.lean) takes the cell count as a parameter. [BoardInvariant](../lean/Tell/BoardInvariant.lean) proves preservation across classic and timed moves and proves that a lost hex stays lost in timed play. [Budget](../lean/Tell/Budget.lean) proves that a player with two orders cannot issue a third ordinary order in the same hour, even when changing the type of action.

## Direct Rust proofs

On Linux x86-64, install the pinned Lean toolchain as above, plus the nightly used by Charon. The game itself still builds on the stable compiler in `rust-toolchain.toml`.

```sh
rustup toolchain install nightly-2026-11-25 --profile minimal \
  --component rustc-dev --component rust-src --component llvm-tools-preview
tools/verify_rust.sh
```

[The translation script](../tools/translate.sh) checks the SHA-256 of the [matched release](https://github.com/AeneasVerif/aeneas/releases/tag/nightly-2026.12.17-ab0f217) and its extracted tools. Charon reads the production `tell-core` and `tell-mechanics` libraries with locked dependencies. Its entry points select the actual functions called by the game. Aeneas produces [TellCore.lean](../lean/rust/TellCore.lean) and [TellMechanics.lean](../lean/rust/TellMechanics.lean). A byte difference fails verification, including changed source locations. After an intentional change use `tools/translate.sh --write`, inspect the generated diff, update the proofs and run the check again. Keep the generated files unedited.

[The proof script](../tools/verify_rust.sh) builds the model and checks [Refinement.lean](../lean/rust/Refinement.lean) against the generated functions with the [pinned backend](../lean/rust/lake-manifest.json). Its first run needs network access and enough space for Mathlib. For local reuse, `AENEAS_BIN` may point to a directory with the four pinned tool files. `AENEAS_PACKAGES` may point to an existing Lake packages directory with matching checked-out revisions and built libraries. The script checks the hashes and revisions. CI has a dedicated job for this check.

| Production function | What the proof covers |
|---|---|
| Core `spend` | For any 8-bit balance and charge, sufficient resources give success and exact subtraction. Insufficient resources give refusal and leave the balance unchanged. |
| Mechanics `council::warranted` | Clearing requires the disclosed alibi, its witness and the register. Charging requires an independent identification, its witness and the register. A hearing is supported exactly when the register is absent or records passage alone. |
| Mechanics `response::percent_hit` | For every 32-bit roll and 8-bit chance the result is true exactly when the roll is strictly smaller. This includes equality at zero. |
| `briefing::opening_intensity`, `opening_chance` | Agrees with the model for every intensity input and each of the three bounded risk draws. |
| `briefing::reading` | For all hour, flag and roll inputs, returns the model’s optional observation. A missing watch and a negative reading differ. |
| `opponent::priority` | All combinations of proximity, protection, settlement and approach flags give the model multiplier. The geometry producing those flags is separate. |
| `spot::landing` | For every 32-bit roll, 8-bit chance, occupancy and barrier flag, all four results agree. A protected site cannot flare. |
| `spot::due`, `scheduled` | For starts through hour 12, the deadline and schedule agree without overflow. The caller supplies the opening flag. |
| `spot::shift_budget` | Every crew count and alert flag returns the model budget, at most four and no more than the fit count. |
| `evidence::lead` | For partner draws below four the returned array agrees with the model’s sorted pair. With a first zone below five, `Trail.lead_valid` also proves two distinct valid members. |

The [current axiom report](evidence/rust-council-v5.txt) covers 16 theorems about 12 production functions. The council proof takes only a disclosed finding, the verdict and three citation flags. The game tests check the source IDs, disclosure times, costs, story activation and actual attribution. The caller still chooses the charge, evidence, exposure, threshold and addressed roll. The tests for [response boundaries and pack composition](../crates/sim/src/tests.rs) exercise those choices. The numeric Ranged and injury formulas remain outside direct proof coverage.

For the layer split, changing only the production `percent_hit` comparison from `<` to `<=` in an isolated copy failed the translation check. Regenerating the altered translation and compiling both translated modules succeeded. Checking `Refinement.lean` then failed at `Tell.Rust.percent_hit` with the unsolved equivalence `roll ≤ chance ↔ roll < chance`. The unmodified sources passed regeneration and all 13 checks.

The [original v4 axiom report](evidence/rust-v4.txt) covers the eleven theorems from before the layer split. In an isolated negative control, changing the landing comparison in Rust from `>=` to `>` first caused a translation difference. After regenerating the altered translation, the landing proof itself failed at the threshold.

The success conditions exclude arithmetic failure in the translated computations under the stated assumptions. These source-level proofs rely on the translation, Aeneas library models and Lean's kernel. The Rust compiler, executable, random number generator, calling code and full `Game::step` remain outside their scope.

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

## Additional checks for Trail, campaign, Climate and v3

[Nine additional theorems](../lean/Tell/Trail.lean) check small rules separately from the full-day model. The [Lean vector generator](../lean/TrailVectors.lean) and Rust exporter compare their results over the entire input ranges below.

| Rule | Proof and exhaustive comparison |
|---|---|
| Two-zone lead | `lead_valid` and `lead_ambiguous` show that the sorted pair contains the first zone and that either member could have been first. All 20 zone and partner draws agree. Whether the first zone is a true home or an innocent draw is decided in Rust. |
| Disclosure | `disclosure_iff` shows that only a locked defeat or a locked result on day three or later permits release. All nine combinations of day 1–3 with no result, a defeat or a survival agree. This checks the gate, leaving the fields it protects to the integration tests. |
| Climate severity | `severity_bounds` and `mitigation_monotone` show that severity stays in the allowed range and additional barriers cannot raise it. All 6,144 combinations of four starting values, twelve hours and 0–127 barriers agree. |
| V3 flare outcome | `flare_iff` and `protected_never_flares` require a draw below 35, a clear site and no barrier. Rust and Lean compare all 400 combinations of 100 rolls and two flags, including the distinction between a cold roll, occupation and a blocked spark. |
| V3 deadline | `one_flare_window` limits a root to a single eligible hour before dusk. All 288 combinations of opening flag, ignition hour and resolution hour agree. |
| V3 order limit | `shift_budget` bounds the next budget by both fit crew and four. All ten combinations of 0–4 fit crew and post alert agree. |

## Timed v3 and v4 games

[Depth.lean](../lean/Tell/Depth.lean) extends the classic projection for first-day Mystery and Trail under default tuning. Its seven additional proofs cover the third barrier refusal, a missing watch, the single-reading bound, barrier protection for arbitrary risk, targeting bounds, the order cap and unchanged state after a rejected command. The 31 classic invariant checks apply to their original transition function.

For these games the [private exporter](../crates/sim/src/formal/depth.rs) supplies the potential landing ring and raw draws for each existing root, including the bounded offset, clue rolls, lead draws and addressed spark roll. Lean computes the three survey cells, site, warning, evidence, timings and resolution order. It updates visibility, reservations, spread, case families, post safety and score. Starting with the supplied home, profile, connected candidates and random samples, it recomputes readiness from the supplied readiness draw, targeting weights, attention, cooldown and watch history. It also checks disturbance reports.

The [recorded v4 run](evidence/oracle-v4.txt) matched 3,595 accepted transitions with complete menus, 54,259 rejected probes and 784 score comparisons under timed rules. Including the classic sample gives 176 games, 5,612 transitions, 84,704 rejections and 1,232 score comparisons.

The runner adds 112 games across Valley and Test Basin, Mystery and Trail, Wait and Mixed, versions 3 and 4, and seeds 0, 1, 2, 3, 4, 5 and 11. It requires all four profiles on present days, all landing results and both watch readings. It mutates watch history, flare outcomes, barrier count, attention, warnings and disturbance reports separately. Each corruption must fail at the changed command.

## How Rust and Lean are compared

The [Rust exporter](../crates/sim/src/formal.rs) replays each journal and submits deliberately invalid probes to both `Game::step` and `PlayerView::check`. Unexpected acceptance or disagreement fails the export. For each accepted command it records the complete ordered menu, actual rejection reasons, private draws and resulting projection. Spread candidates arrive in reverse order, including blocked and occupied targets.

The [Lean executable](../lean/Oracle.lean) starts at its own dawn and carries its own computed state forward. It checks the menu and probes before accepting a command. It recomputes geometry-dependent validation, unit movement and timing, specialist fatigue, crew injury, post penalties, timed sightings, local handles, handled and investigated flags, fire levels and families, resources, phase and the ballot score. Seven comparisons per completed day exercise the Rust score ordering against Lean, including a hypothetical perfect result with one additional casualty.

For classic rules, the [trace generator](../crates/host/src/bin/traces.rs) runs seeds 0 through 7 on valley and test-basin. Each group uses Mystery with Wait and Legacy, Rescue with Response and a scripted Quiet day. Legacy preserves the earlier mixed-policy workload.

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

Rust supplies the opening cell and cause, terrain and neighbours, weather rolls, spread candidates and directions, attack eligibility and bounded sample, exposure details, wind and opponent presence for scoring. Classic scenarios also supply readiness. For timed games the bounded draws and candidate lists remain trusted inputs. Lean does not derive these from a seed or prove pack parsing, contact creation, forecast calibration, policy behavior, journal encodings or the browser interface. Campaign carry and alternate tunings are excluded from the full-day comparison. The sampled comparison is evidence of agreement on these runs.

## Updating a source reference

The [evidence article](../web/knowledge/evidence.md) opens with the three v5 council
theorems. Those links point to a fixed revision of the Rust rule, translation,
proofs and axiom report. When updating them, check the cited ranges and the
[rendered article test](../web/tests/proof.test.mjs) together.

The separate v4 receipt binds one reviewed claim to
`tell_mechanics::response::percent_hit`. The [build check](../web/src/proof.mjs)
uses Astrok's Tree-sitter Rust resolver to locate the free function. It compares its
range with Aeneas's source annotation, locates the translated definition, the Lean
theorem and the axiom check, then compares the claim and selected input files with the
[recorded result](../web/src/verified.json). The parser runs at build time. An ordinary
site build only reads that record. It shows a historical reference if the files, claim,
rules version or record no longer match. The web tests fail on a stale record.

1. Complete the Rust and proof changes. Regenerate translations with `tools/translate.sh --write`
   if needed. Commit the reviewed inputs and put the full commit ID in `source_revision`.
   Confirm the three v4 evidence entries are still valid at that commit.
2. Review the input list and symbol mapping whenever modules, proof dependencies or the
   translation format change. Install the web dependencies and the direct proof toolchain.
3. Run `npm --prefix web run record:proof`. The script checks the inputs against the selected
   Git revision, runs `tools/verify_rust.sh`, checks the exact axiom report, and writes the record
   only on success. Review the claim, scope, source ranges and resulting changes together.
4. Run `npm --prefix web run build` and `npm --prefix web test`. CI repeats the translation and
   Lean checks with `npm --prefix web run verify:proof` and compares the record without rewriting it.
   Both proof commands need the cited commit in the local Git history. Site builds work from
   a source archive without Git history.

The record is a reproducible check of reviewed inputs. It has no signature. Reviewers still
decide whether the prose describes the theorem accurately. Neither the parser nor this proof
establishes how gameplay computes a chance or chooses a roll.
