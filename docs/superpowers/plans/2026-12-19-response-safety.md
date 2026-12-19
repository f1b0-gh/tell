# Response Safety Implementation Plan

> **For agentic workers** — Use `superpowers:executing-plans` to implement the tasks in order. Check off each step after recording its result.

**Goal** — Prove that the production calculations behind Ranged success and Close injuries agree with the executable Lean rules.

**Architecture** — Share the percentage comparison and shift eligibility between production callers. Translate the shared calculations in `tell-mechanics` with Charon and Aeneas. See the [layer guide](../../layers.md). Test the surrounding state changes separately.

**Tech stack** — Rust 1.99.1, Charon with nightly-2026-11-25, pinned Aeneas and Lean 4.36.0. Follow [local setup](../../formal-v2.md#direct-rust-proofs).

**Spec** — [Roadmap milestone D](../../roadmap.md#1-prove-the-response-calculations) and [the Lean transition](../../../lean/Tell/Step.lean).

## Global constraints

- Preserve v4 probabilities, policy choices, draw addresses, serialized states and replay heads. Keep hidden inputs out of player views.
- Follow `../skills-dev/skills/rust-discipline/SKILL.md`. Use integer arithmetic. Avoid authored unsafe code, panics, unwraps and expects in production.
- Start each task with `jj status`. Inspect `jj diff --stat` before committing only the listed files. Record exact scratch paths and arrange automatic cleanup.

## Review focus

1. Ranged success drops from 60% to 45% at fatigue 80 on an undisrupted level-2 fire.
2. A roll equal to the displayed percentage fails.
3. Direction 5 wraps to 0. A calm forecast or a strength-only change gives no shift roll.
4. An eligible shift with zero risk remains visible as `Some(0)`.
5. Cover requires an active unit on the fire at commitment. A later recall preserves that protection.

---

### Task 1 · Share the response calculations

**Implemented in the layer split.** The [mechanics](../../../crates/mechanics/src/response.rs) own `percent_hit`, `ranged_chance`, `downwind`, `risk`, `shift_risk` and the choice of exposure rule. The [view](../../../crates/sim/src/view.rs) returns the exposure with its preview to the checked order. [Order application](../../../crates/sim/src/orders.rs) stores it for [resolution](../../../crates/sim/src/incidents.rs).

- [x] Pin the five review cases in [the simulation tests](../../../crates/sim/src/tests.rs). Run `cargo test --locked -p tell-sim --lib response`.
- [x] Check the Quiet Valley level-2 fixture at I3 with eight shots and fatigue 80. Dice seeds 9 and 10 give rolls 44 and 45 against 45%. Both spend a shot. Only the first clears the fire.
- [x] Check cover at hour 2. Compare scout endurance 0 and 8. Commit from J3 and recall. With dice seed 196, contact 43 and shift 20 leave the responder fit because the protected shift chance is 20%.
- [x] Translate `response::percent_hit` and prove strict comparison for every Rust roll and chance. Retain the threshold mutation in `tools/mutations.py`.

### Task 2 · Prove the remaining response functions

**Files** — Select roots in `tools/translate.sh`, generate `lean/rust/TellMechanics.lean`, prove in `lean/rust/Refinement.lean` and audit in `lean/rust/Check.lean`.

**Interfaces** — Use generated `U8` and `U32` inputs. Require `Result.ok` and equality after projecting values. Cover levels 1–3, disruption and wind strengths 0–3, directions 0–5, both flags, percentages 0–100 and rolls 0–99.

- [ ] Add `#print axioms` checks under `Tell.Rust` for `ranged_chance`, `downwind`, `risk`, `shift_risk` and `injured`. Run `tools/verify_rust.sh` and confirm the missing theorem failure.
- [ ] Add the four remaining `response::` functions to the mechanics roots. Run `tools/translate.sh --write`. Inspect the generated functions. If translation fails, simplify the production expression and repeat Task 1 checks. Never edit generated Lean or substitute a proof-only Rust implementation.
- [ ] Prove agreement with `Tell.responseChance`, `Tell.exposed` and `Tell.risk`. Prove both optional shift cases. Compose the translated calculations for a supplied exposure and rolls against `Tell.injured` under the Wind exposure rule. State the separate contracts for Contact and None.
- [ ] Run `tools/verify_rust.sh` and inspect all axiom reports. Require no placeholders or new assumptions.
- [ ] Run `jj commit -m "Prove production response calculations against Tell rules" tools/translate.sh lean/rust/{TellMechanics,Refinement,Check}.lean`. Include any required production simplifications in the same revision.

### Task 3 · Demonstrate what the proofs catch

**Files** — Update `docs/formal-v2.md` and create `docs/evidence/response-safety-v4.txt`.

- [x] In an isolated copy, changing only `percent_hit` from `<` to `<=` failed `tools/translate.sh --check`.
- [x] After `tools/translate.sh --write`, both translated modules compiled and the comparison proof failed. See the [negative control](../../formal-v2.md#direct-rust-proofs).
- [ ] After Task 2, repeat with a one-point change to the Ranged formula. Check that the corresponding proof fails after regeneration.
- [ ] On the clean source run `tools/verify_rust.sh` and `tools/verify.sh`. Require the proofs, day comparisons and v1–v4 replays to pass.
- [ ] Record revision, commands, results and assumptions. Identify exposure construction, draw selection and update order as tested caller behavior. Preserve prior reports.
- [ ] Run `jj commit -m "Record response proof scope and negative control" docs/formal-v2.md docs/evidence/response-safety-v4.txt`.
