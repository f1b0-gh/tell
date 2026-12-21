# Play Tell in the terminal

Install [Rust with rustup](https://rustup.rs/) and run these commands from the repository root. Start a watch with a fixed seed to repeat the example.

```sh
cargo run --locked --bin tell -- play --scenario trail --seed 10
```

Try this opening in Val d’Arven. The previews are free. They show a 75% ranged chance and the injury risk of sending role 0 from I4. Close contact reduces the level-1 fire to zero, which lets the investigator examine case 0.

```text
info I3
preview ranged I3
preview close I3 0 I4
close I3 0 I4
investigate 0
preview prevent G6
prevent G6
forecast
```

G6 is the site for seed 10, with a 65% chance to flare. Compare with seed 3 at 5%, or seed 4 with a level-2 opening. On other days use the site in the warning. A survey gives current sight for this hour. You may need to observe again if you wait.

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
| `mystery` (terminal default) | As in rescue, with a hidden opportunist on two thirds of days in expectation. |
| `trail` (browser default) | A possible persistent adversary, free containment evidence, a stronger paid clue and two possible home zones. |

The [opening, monitoring and targeting rules](strategy.md) apply to Mystery and Trail in valley, test-basin, wildfire and climate. Network and frontier keep their own spread rules. Existing journals retain their original rules.

Choose a [pack](current.md#packs) with `--pack valley`, `glen`, `ridge`, `test-basin`, `wildfire`, `network`, `frontier` or `climate`. The terminal defaults to valley and seed 19. To automate a full day, add `--policy mixed`, `saved`, `response`, `blind`, `always`, `skip-dawn` or `wait`. Compare `always` and `skip-dawn` to test spending an order on case 0.

```sh
cargo run --locked --bin tell -- play --scenario quiet --seed 20 --save day.journal.json
cargo run --locked --bin tell -- resume day.journal.json --save continued.journal.json
cargo run --locked --bin tell -- replay fixtures/replay/v1.json
cargo run --locked --bin tell -- replay fixtures/replay/v2.json
cargo run --locked --bin tell -- replay fixtures/replay/v3.json
cargo run --locked --bin tell -- replay fixtures/replay/v4.json
cargo run --locked --bin tell -- replay fixtures/replay/v5.json --pack glen
cargo run --locked --bin tell -- debug fixtures/replay/v4.json --at 15 --save branch.journal.json
```

Use `quit` to save a partial day. Saving happens on exit or completion and requires a new file. Resume and replay need the same pack. **Keep journals private** since the seed allows reconstruction of the hidden game. In the debugger use `back`, `next` or `goto 12` to step through a verified journal, then `branch` to play from that point.
