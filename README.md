# Tell

Defend five settlements through a twelve-hour day. Spend limited orders on scouting, firefighting, prevention and investigation. At the end, decide what caused each incident you saw and whether anyone was acting against you.

## Play in the browser

Run the following command at the repository root with Python 3.10+ and Rust installed through rustup. The [toolchain file](rust-toolchain.toml) pins the compiler. The first launch builds the Rust engine.

```sh
python3 tools/serve.py
```

Open [the local game](http://127.0.0.1:8859/). The default is **Trail** in Val d’Arven. Select the fire at I3, compare **Ranged** with **Close**, and check the crew risk before committing. Containment gives a weak clue. **Investigate** costs another order. Investigating early marks a possible flare-up and its deadline. Choose **Preview barrier** to protect that site for one more order, or save the order for another threat.

The opening has a 35% chance to flare at the marked site at the end of hour 2 if the site stays clear and unprotected. The risk exists even when you skip the investigation. You start with four orders, four ranged shots and four close kits. You can build two barriers per hour.

- **Solo** lets you review the timeline, replay an earlier decision and branch into an independent game.
- **Campaign** follows the same hidden threat and crew fatigue for up to three days. Daily results withhold the answer until defeat or the final ballot.
- **Co-op** gives two seats the same public board. Open a second tab on the same machine and join with the invitation. Seats take turns after each command.
- **Agent** plays one command at a time. Compare Mixed with Save investigation orders. External clients can take an [unranked MCP seat](docs/agent.md).

For a first practice day, choose **Quiet** to learn containment or **Rescue** to handle new incidents without an opponent.

The server binds to loopback. Reloading the tab recovers the seat. The private SQLite store lives in `.tell/` and seat tokens are in tab session storage. Treat both as private. This pilot has no public matchmaking or ranking.

## Play in the terminal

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

G6 is the site for seed 10. On other days use the site in the warning. A survey gives current sight for this hour. You may need to observe again if you wait.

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

The [new flare and supply rules](docs/balance.md) apply to Mystery and Trail in valley, test-basin, wildfire and planet. Network and frontier keep their own spread rules. Existing journals retain their original rules.

Choose a [pack](docs/current.md#packs) with `--pack valley`, `test-basin`, `wildfire`, `network`, `frontier` or `planet`. The terminal defaults to valley and seed 19. To automate a full day, add `--policy mixed`, `saved`, `response`, `blind` or `wait`.

```sh
cargo run --locked --bin tell -- play --scenario quiet --seed 20 --save day.journal.json
cargo run --locked --bin tell -- resume day.journal.json --save continued.journal.json
cargo run --locked --bin tell -- replay fixtures/replay/v1.json
cargo run --locked --bin tell -- replay fixtures/replay/v2.json
cargo run --locked --bin tell -- replay fixtures/replay/v3.json
cargo run --locked --bin tell -- debug fixtures/replay/v3.json --at 15 --save branch.journal.json
```

Use `quit` to save a partial day. Saving happens on exit or completion and requires a new file. Resume and replay need the same pack. **Keep journals private** since the seed allows reconstruction of the hidden game. In the debugger use `back`, `next` or `goto 12` to step through a verified journal, then `branch` to play from that point.

## Verify the rules

```sh
cargo test --locked --workspace
tools/verify.sh
```

The full script also needs Bash, Python 3.10+ and Lean via elan with [the pinned version](lean/lean-toolchain). It checks formatting, production Clippy, the [vendored libara package](vendor/README.md), Rust and Python tests, Lean theorems, Rust and Lean trace agreement, the local server and agent, all three journal versions and simulation checks.

For the browser suite, build the release engine and install the locked test dependency. Use Node 22 and a locally installed Chrome or Chromium. Set `CHROME` to the executable if needed.

```sh
cargo build --locked --release --bin table
npm ci --prefix web --ignore-scripts
npm --prefix web run build
npm --prefix web run test:e2e
```

## Evidence and design

- [Current implementation and limits](docs/current.md) and [formal coverage](docs/formal-v2.md)
- [Balance changes and paired results](docs/balance.md), [earlier experiment](docs/experiment.md) and [human playtest script](docs/playtests/pilot.md)
- [Critical review](docs/tell-critical-review.md), [implementation plan](docs/superpowers/plans/2026-12-19-tell.md) and [proposed rules](docs/tell-rules-v0.md)
- [Historical rules baseline and private source inventory](docs/baseline.md) and [original verification](docs/assurance.md)
