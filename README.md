# Tell

Defend five settlements through a twelve-hour day. Spend limited orders on scouting, firefighting, prevention and investigation. At the end, decide what caused each incident you saw and whether anyone was acting against you.

This is the playable **solo rules v1** pilot. It includes a deterministic Rust engine, a terminal client, two maps, private replays and a Lean 4 model of the core mechanics.

## Play a day

With Rust installed through rustup, run from the repository root. The [toolchain file](rust-toolchain.toml) pins the compiler.

```sh
cargo run --locked --bin tell -- play --seed 10
```

Try this opening in Val d’Arven. The previews are free. They show a 75% ranged chance and the injury risk of sending role 0 from I4. Close contact reduces the level-1 fire to zero, which lets the investigator examine case 0.

```text
info I3
preview ranged I3
preview close I3 0 I4
close I3 0 I4
investigate 0
forecast
```

The first fire is always natural or accidental. Even a suspicious clue about it leaves the chance of a hidden opponent unchanged. Later incidents can be hostile. The forecast is a heuristic based on public information.

| To do this | Enter |
|---|---|
| See the board, inspect a cell or list controls | `map`, `info G7`, `help` |
| Send scout 0 out and check its surroundings | `deploy 0 G6`, then `observe 0` |
| Move a unit or bring it home | `move 0 G5`, `recall 0`, then `resupply 0` after its return |
| Block incoming spread on a visible clear cell | `prevent G6` |
| Discourage attacks in zone 2 | `patrol 2` |
| Relocate the post with units home and crew available | `post G6` |
| Let the mixed policy choose one command | `auto` |
| Resolve the hour or leave the session | `end`, `quit` |

Units 0 and 1 are scouts. Unit 2 is a lookout that arrives the next hour. Roles are numbered 0–3 and zones 0–4. A `!` marks a currently reported fire, `~` an old sighting and `?` an unknown cell. Use `preview` before an order to check availability, visibility cost and applicable odds.

End the hour even if you have orders left or no visible fires. Losing all four crew or a third settlement ends the day early. At the ballot, use `vote yes` or `vote no` for opponent presence, followed by one answer per observed case in number order. For example, `vote yes a ?` means an opponent was present, case 0 was accidental and case 1 is uncertain. Other answers are `n` for natural and `h` for hostile. Locking the ballot reveals missed incidents, causes, the opponent's decisions and the score. Fewer casualties outrank every other score field, including survival.

## Practice, save and replay

| Scenario | What can happen after the opening |
|---|---|
| `quiet` | Existing fires can spread. No new independent incidents. |
| `rescue` | Weather and accidents add new incidents. |
| `mystery` (default) | As in rescue, with a hidden opportunist on two thirds of days in expectation. |

Use `--pack test-basin` for the second map. The defaults are `valley` and seed 19. To play a whole day automatically, add `--policy mixed`, `response`, `blind` or `wait` to the play command.

```sh
cargo run --locked --bin tell -- play --scenario quiet --seed 20 --save day.journal.json
cargo run --locked --bin tell -- resume day.journal.json --save continued.journal.json
cargo run --locked --bin tell -- replay fixtures/replay/v1.json
```

Use `quit` to save a partial day. Saving happens on exit or completion and requires a new file. Resume and replay need the same pack. **Keep journals private** since the seed allows reconstruction of the hidden game. This local practice client has no ranked or multiplayer service.

## Verify the rules

```sh
cargo test --locked --workspace
tools/verify.sh
```

The second command also requires Bash, Python 3.10+ and Lean via elan with [the pinned version](lean/lean-toolchain). It runs formatting, Clippy, Rust tests, the Kessel arithmetic, Lean proofs, command-by-command comparisons, a fixed replay and a two-map simulation check.

See the [verification report and reproducible experiments](docs/assurance.md), [baseline and rule choices](docs/baseline.md), [pilot rules](docs/tell-rules-v0.md), [critical review](docs/tell-critical-review.md) and [implementation plan](docs/superpowers/plans/2026-12-19-tell.md). The plan also covers future work such as the browser client, campaign, additional adversaries and multiplayer.
