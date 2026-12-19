# Response Safety Implementation Plan

> **For agentic workers** — Use `superpowers:executing-plans` to implement the tasks in order. Check off each step after recording its result.

**Goal** — Prove that the production calculations behind Ranged success and Close injuries agree with the executable Lean rules.

**Architecture** — Share the percentage comparison and shift eligibility between production callers. Translate the five small Rust functions with Charon and Aeneas. Test the surrounding state changes separately.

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

**Files** — In `crates/sim/src/`, change `types.rs` for arithmetic, `view.rs` for previews, `orders.rs` and `incidents.rs` for resolution, and `tests.rs` for regression tests.

**Interfaces** — Add these helpers alongside `ranged_chance`, `downwind` and `risk`.

```rust
pub(crate) fn percent_hit(roll: u32, chance: u8) -> bool
pub(crate) fn shift_risk(level: u8, wind: [u8; 2], next: [u8; 2], dir: u8, cover: bool) -> Option<u8>
```

- [ ] Add `response_boundaries` with these assertions.

```rust
assert!(percent_hit(44, 45));
assert!(!percent_hit(45, 45));
assert_eq!(ranged_chance(false, 3, 3), 0);
assert_eq!(ranged_chance(true, 1, 0), 75);
assert_eq!(risk(3, [5, 3], 0, true), 40);
assert_eq!(shift_risk(1, [0, 1], [5, 1], 0, true), Some(0));
assert_eq!(shift_risk(2, [0, 1], [0, 2], 0, false), None);
assert_eq!(shift_risk(2, [0, 1], [5, 0], 0, false), None);
```

- [ ] Run `cargo test --locked -p tell-sim --lib response_boundaries`. Expect missing helpers.
- [ ] Implement `roll < u32::from(chance)`. Return `Some(risk(level, next, dir, cover))` only when the direction changes and `downwind(next, dir)` holds.
- [ ] Use the helpers in preview and resolution. Preserve the contact pass before shifts and skip shifts for injured crew. Preserve the original Response, Contact and Shift draw keys.
- [ ] Extend [`exact_fatigue_cover_and_shift`](../../../crates/sim/src/tests.rs) on the same Quiet Valley fixture. Set only `g.dice` to `rng::Dice::new(seed)` for each branch. At hour 1, fatigue 80 and eight shots, dice seeds 9 and 10 give Response rolls 44 and 45 at I3. The first clears the fire and the second leaves it at level 2. Both spend one shot.
- [ ] At hour 2, put scout 0 on the fire. Endurance 0 gives 20% contact and 30% shift risk. Endurance 8 gives 10% and 20%. With dice seed 196, commit `Close(id, 1, stage)` from J3, then `Recall(0)`. Check stored cover and end the hour. Contact 43 and shift 20 leave responder 1 fit. Recomputing cover after recall would injure that responder. Keep the existing injury branch.
- [ ] Run `cargo test --locked -p tell-sim --lib`. Require both branches and the full suite to pass. Check translation drift with `tools/translate.sh --check`. If source locations changed, regenerate with `--write` and inspect the diff.
- [ ] Run `jj commit -m "Share response odds across preview and resolution" crates/sim/src/{types,view,orders,incidents,tests}.rs lean/rust/TellSim.lean`. Include the generated path only if its source locations changed.

### Task 2 · Prove the translated functions

**Files** — Select roots in `tools/translate.sh`, generate `lean/rust/TellSim.lean`, prove in `lean/rust/Refinement.lean` and audit in `lean/rust/Check.lean`.

**Interfaces** — Use generated `U8` and `U32` inputs. Require `Result.ok` and equality after projecting values. Cover levels 1–3, disruption and wind strengths 0–3, directions 0–5, both flags, percentages 0–100 and rolls 0–99.

- [ ] Add `#print axioms Tell.Rust.percent_hit` and corresponding checks for `ranged_chance`, `downwind`, `risk`, `shift_risk` and `injured`. Run `tools/verify_rust.sh` and confirm the missing theorem failure.
- [ ] Add the five `types::` functions to the roots. Run `tools/translate.sh --write`. Inspect the generated functions. If translation fails, simplify the production expression and repeat Task 1 checks. Never edit generated Lean or substitute a proof-only Rust implementation.
- [ ] Prove the strict comparison and agreement with `Tell.responseChance`, `Tell.exposed` and `Tell.risk`. Prove both optional shift cases. Compose the translated calculations for a supplied exposure and rolls against `Tell.injured`.
- [ ] Run `tools/verify_rust.sh` and inspect all axiom reports. Require no placeholders or new assumptions.
- [ ] Run `jj commit -m "Prove production response calculations against Tell rules" tools/translate.sh lean/rust/{TellSim,Refinement,Check}.lean`.

### Task 3 · Demonstrate what the proofs catch

**Files** — Update `docs/formal-v2.md` and create `docs/evidence/response-safety-v4.txt`.

- [ ] In an isolated copy of the committed source, change only `percent_hit` from `<` to `<=`. Require `tools/translate.sh --check` to fail on drift.
- [ ] Regenerate there with `tools/translate.sh --write`. Require `tools/verify_rust.sh` to fail on the comparison proof. Record the failure and clean up the copy.
- [ ] On the clean source run `tools/verify_rust.sh` and `tools/verify.sh`. Require the proofs, day comparisons and v1–v4 replays to pass.
- [ ] Record revision, commands, results and assumptions. Identify exposure construction, draw selection and update order as tested caller behavior. Preserve prior reports.
- [ ] Run `jj commit -m "Record response proof scope and negative control" docs/formal-v2.md docs/evidence/response-safety-v4.txt`.
