# Tell

Defend five settlements through a twelve-hour day. Spend limited orders on scouting, firefighting, prevention and investigation. At the end, decide what caused each incident you saw and whether anyone was acting against you.

[Play solo](https://f1b0-gh.github.io/tell/) or [read the field guide](https://f1b0-gh.github.io/tell/guide/). Try [the courier](https://f1b0-gh.github.io/tell/solo/#example=courier) to compare two council decisions. Solo saves stay in this browser. In the guide, select **Save guide and solo offline** to play without a connection.

## Play in the browser

Run the local server for live rooms, co-op and campaigns.

Use Node 26 LTS with npm, [uv](https://docs.astral.sh/uv/) for the room API and [rustup](https://rustup.rs/) for Rust. From the repository root, install the locked packages and build the Astrok frontend once. Rebuild after changing the engine, packs, game interface or field guide.

If you use nvm, run `nvm install` once from the repository root. In each new shell,
run `nvm use` before building or testing. If your shell cannot find nvm, load it first
with `. "${NVM_DIR:-$HOME/.nvm}/nvm.sh"`. Check that `node --version` starts with `v26.`.

```sh
npm ci --prefix web --ignore-scripts
rustup target add wasm32-wasip1
npm --prefix web run build
npm --prefix web start
```

On subsequent runs use `npm --prefix web start`. This starts the frontend and launches the local API through uv. The first launch installs [Python dependencies](uv.lock) and builds the engine with the [pinned Rust compiler](rust-toolchain.toml). Use `npm --prefix web start -- --port 8860` for another port.

The [web project](web/package.json) installs seven Astrok packages at `0.2.0-beta.1` and [@astrokjs/semantic](https://www.npmjs.com/package/@astrokjs/semantic/v/0.1.0-beta.1) at `0.1.0-beta.1` directly from npm. The first build also needs GitHub access. Cargo builds the [matching comparison engine](https://github.com/f1b0-gh/astrok/tree/semantic-v0.1.0-beta.1/crates/astrok-semantic) from its pinned revision into Tell’s local target directory. The [lockfile](web/package-lock.json) pins their registry URLs and integrity checksums. Install development dependencies too. The guide checks practice evidence at build time with `@astrokjs/testing`.

The same Rust engine runs on the room server and in the offline solo game. The interface and guide use Astro and Solid 2. See [how the layers fit together](docs/layers.md#browser-and-field-guide).

For a path prefix, build with `npm --prefix web run build -- --base /training/` and open the address printed at startup. The room API stays at `/api`. Run the usual build again to restore the default paths below.

The [GitHub Pages workflow](.github/workflows/pages.yml) publishes only `web/dist` after testing the static edition. To reproduce it locally, run `PUBLIC_TELL_SOLO_ONLY=1 npm --prefix web run build -- --base /tell/` and then `(cd web && node --test tests/pages.mjs)` with Chrome installed. This build opens solo play at both the site root and `solo/`. Run the usual build again before starting the room server.

### Start in Kessel Glen

Guillaume Tell has just shot the apple from his son’s head. A bell rings at Pine End. The woods are burning, and Bailiff Gessler’s men blame Tell’s friends. You lead the valley watch. Protect five villages until dusk, then tell the council what the evidence supports.

A new browser session starts a day on the 19 hexes of Kessel Glen. Open **Tell** to resume a saved watch or choose one of these solo starts in a separate tab. Choose **Investigate** to play **The Second Arrow**.

| Start | Your first decision |
| --- | --- |
| [Learn](http://127.0.0.1:8859/solo/#example=glen) | Replay a guided first hour. Which route keeps the crew safe, and what can wait? |
| [Investigate](http://127.0.0.1:8859/solo/#example=investigate) | Take over in hour two. Protect Millford and decide whether the evidence supports Gessler’s charge against Marta. |
| [Play](http://127.0.0.1:8859/solo/#example=play) | Start a fresh day with the full controls. An opponent may strike, wait or be absent. |

Learn and Investigate repeat the same opening each time. Play draws a new seed once per game. Reloading resumes the saved game. A Journal branch keeps its seed so you can test another strategy against the same circumstances.

#### The Second Arrow in Investigate

Contain the Watchtower fire at C3. In **Journal**, compare Konrad’s account with Elsi’s. The two witnesses place Marta an hour’s walk apart at the same bell. Boot prints can change the odds of arson without identifying her.

In hour three, tap **North Gate · D2** and preview the gate register. Confirm **Check register** to spend one order before the courier leaves, or use that order to protect the valley. Tick the sources you want to cite in the Journal. At dusk, answer the fire and opponent questions and decide whether to clear Marta, request a hearing or support the charge. The debrief separates what happened from what your sources supported. Select **Revisit the courier’s hour** and branch to compare decisions. Once both councils have voted, open **Journal → Inspect this decision** to see which accounts changed, what they said and which witnesses they backed or challenged.

For a short decision, try [One order left](http://127.0.0.1:8859/solo/#example=last-order). Protect Pine End or check Marta’s alibi before the courier leaves. Hand the remaining hours to the watch, vote, then try the other order and compare the endings.

For a five-minute comparison, [jump to the courier’s hour](http://127.0.0.1:8859/solo/#example=courier). Try the decision first. Then open **Journal → Inspect this decision** to see how much an independent source might be worth. The [walkthrough](docs/demonstrator.md) shows how to compare the same recommendation with different evidence, reproduce the checks and run a first-time playtest.

#### How Tell works

Choose **Tell → How Tell works** or [open the practice game](http://127.0.0.1:8859/solo/#how-it-works) on the port printed by your server. You have one order left. Would you protect the village or check Marta’s alibi?

Use **Map** to play, **Journal** to review what the watch knows and **How Tell works** to explore the reasoning. Both reading pages share a decision slider. Rewind in one and switch to the other to examine the same moment.

- **Your game** lets you compare the orders, follow the evidence and replay your choices.
- **Test room** lets you explore an investigator’s permissions and see what happens when the server’s reply is lost. The recording works offline. For a fresh run, start `npm --prefix web start -- --demo` and select **Run locally**. This optional flag builds the policy worker and the lo-sim probe. Each run uses its own temporary database.

See the [walkthrough](docs/demonstrator.md#how-tell-works).

#### Your first hour in Learn

You have four orders this hour. Select **Watchtower · C3** or **Pine End · E2** to preview a route for free. Press **Send crew** to spend your first order, then **Investigate the fire** to spend your second. That leaves two orders for three jobs. Will you protect the mill, patrol the pass or send a scout to the shepherds? Choose **Try another plan** to compare outcomes. **Skip guide** opens the full controls in the same game.

Hour two opens the full controls with a guide that follows your decisions. Tap the green village label for a free preview. Tap the amber footprints at Pine Wood (D3) to review the trace and the weather signs. If you left Millford exposed, try saving it now. Even an hour-old sighting needs checking before you can build. Confirm an order, choose another move or select **Hide guide**. The [field guide](web/knowledge/guide.md) explains how to read the watch through dusk.

Open **Tell → Experiments** for the other maps, alternate rules and practice seeds. The live watch also offers campaigns and local co-op there. These setups are still in development. Existing games, replay files and direct lesson links continue to work. See the [small-board guide](docs/small-boards.md) for launch links, results and Lean checks.

### Try the practice lesson

Open [An approach to I3](http://127.0.0.1:8859/practice/) and choose **Practice offline**. Select I3, then **Close**. Keep the head scout selected and compare H3 with I2. The previews leave all four orders available. Return to the guide and expand **Compare injury risks** to check your answer against the native Rust engine and the browser. The practice game is separate from your current room.

### Play a full day

Open [the local game](http://127.0.0.1:8859/). A fresh watch uses **Trail** in Kessel Glen. Select the fire at Pine Wood (D3), compare **Ranged** with **Close**, and check the crew risk before committing. Containment gives a weak clue. **Investigate** costs another order. Investigating early marks a possible flare-up and its deadline. Choose **Preview barrier** to protect that site for one more order, or save the order for another threat.

At dawn, open **Journal** to check the fire intensity and the opening flare chance of **5%, 35% or 65%**. The first flare is due at the end of hour 2, even if you skip the survey. A fire at intensity 2 takes two successful Close orders or one successful Ranged order to clear. Later cases have a 35% flare chance. A flare needs a clear, unprotected site. You start with four orders, four ranged shots and four close kits. You can build two barriers per hour.

A **Patrol** listens for attacks this hour. An active **lookout** listens each hour after arrival. Check the **Journal** for signals and quiet readings. A signal is possible even on a day without an opponent. Watching the same hour twice gives one reading.

- **Solo** lets you review the Journal, replay an earlier decision and branch into an independent game.
- **Experiments → Campaign** follows the same hidden threat and crew fatigue for up to three days. Daily results withhold the answer until defeat or the final ballot.
- **Experiments → Local co-op** gives two seats the same public board. Open a second tab on the same machine and join with the invitation. Seats take turns after each command.

### Where to look

| I want to… | Use |
| --- | --- |
| Find a fire or check the wind | **Map**. Select the fire count for sightings. The wind arrow separates this hour’s wind from the next. |
| Spend an order | **Orders**. Select a site, compare previews and confirm the cost. Expand **Site details** for terrain and zone data. |
| Find a scout who can help | **Crew**. Check locations, endurance and fatigue. |
| Understand a clue or revisit a decision | **Journal**. Choose **Follow evidence** on a case or use the slider to rewind. |
| Compare an automated strategy | **Agent**. Read the selected policy and run one step. External clients can take an [unranked MCP seat](docs/agent.md). |
| Check a rule or turn off tips and estimates | **Field guide**. Open the book in the header. |

### Follow the evidence

Open [Kessel Glen](http://127.0.0.1:8859/solo/#example=glen). Choose **Watchtower · C3** and send the crew. **Map** and **Journal** stay at the top throughout the watch. Switching views costs no orders.

1. Open **Journal**. The prints at Pine Wood show someone passed through. Read what you can tell the council about Gessler’s accusation.
2. Select **Preview investigation**. Confirm on the map to spend one order. Reopen the Journal. With estimates on, the weather signs raise the estimated chance of a natural cause from 45.65% to 71.59%. The prints still identify nobody.
3. Choose **Follow evidence** to see the orders and discoveries behind that change. Follow **Supporting clue** back to the weather signs or **Challenges the claim** back to Gessler’s accusation. Select **Pine Wood · D3** to locate the site.
4. Spend your last two orders. The Journal explains which job went undone and why it matters in hour two. Tap the footprints on either map to return to the same case.

Following an evidence link leaves the game at the same decision. Use the Journal’s slider or **Previous decision** to review earlier knowledge. In solo play choose **Branch from here** to try a different plan in a separate game.

For an optional external adviser, use **Share** in the guided opening or **Agent** in a solo game. [Configure read-only MCP or create a Ladyness study](docs/agent.md#read-only-adviser). The browser can download a public snapshot offline. No model or conversation is required.

Open the [field guide](http://127.0.0.1:8859/guide/) to search the rules. The same [Markdown sources](web/knowledge) supply the in-game help and the [OKF manifest](http://127.0.0.1:8859/okf/manifest.json). Select **Why this risk?** under a Close order to read the explanation without leaving the board. Follow [An approach to I3](http://127.0.0.1:8859/practice/) and select **Try this opening** to practice in a separate tab. Your original order stays selected. [How we check the rules](http://127.0.0.1:8859/evidence/) identifies the rules version behind each proof, replay and balance result.

On a phone, tap a hex to see a magnified selection. Tap the strip below the map to open **Orders**. Drag or pinch inside the map, or use the zoom and fit buttons. The coordinate picker also reaches every cell. In landscape the orders sit beside the map. Selecting a cell or comparing approaches spends nothing. **Send crew** confirms a Close order.

After you switch apps, Tell checks the seat with the host. A changed revision or revoked grant clears the pending order. If a reply is lost, keep the tab open and select **Retry**. Tell resends the original request with its original revision and ID so the host can return a saved receipt. Reloading the tab discards that pending request and loads the saved seat.

For offline play, open the [field guide](http://127.0.0.1:8859/guide/) on the device while connected. Select **Save guide and solo offline** at the bottom of an article and wait for confirmation. Choose **Play solo offline** to start or resume [a game on this device](http://127.0.0.1:8859/solo/). The guide, search, **Practice offline** example, solo orders, built-in policies, Journal and branching work without a connection. You can also use your browser's install or Add to Home Screen command. Close all Tell tabs to apply a waiting update.

Offline solo uses the Rust engine compiled to WebAssembly. Saves stay in this browser's IndexedDB for the same origin and path prefix. Clearing site data or browser storage eviction can erase them. Reconnecting never uploads a save or sends orders to the host. Open the live watch for shared rooms, campaigns and investigator access.

For optional delegation, launch with `npm --prefix web start -- --pdp`. In Solo, open **Agent → Grant investigator access**. A [local investigator](docs/agent.md#delegate-investigations) can read the board during hours 3–5 and spend up to two orders on investigations. You keep the ballot. Only this optional worker needs Git read access to the private `f1b0-gh/lo-commons` repository to fetch `lo-pdp` on first build.

Try [An approach to I3](http://127.0.0.1:8859/practice/) for a reproducible opening in a separate tab. For a first practice day, choose **Quiet** to learn containment or **Rescue** to handle new incidents without an opponent.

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

The [opening, monitoring and targeting rules](docs/strategy.md) apply to Mystery and Trail in valley, test-basin, wildfire and climate. Network and frontier keep their own spread rules. Existing journals retain their original rules.

Choose a [pack](docs/current.md#packs) with `--pack valley`, `glen`, `ridge`, `test-basin`, `wildfire`, `network`, `frontier` or `climate`. The terminal defaults to valley and seed 19. To automate a full day, add `--policy mixed`, `saved`, `response`, `blind`, `always`, `skip-dawn` or `wait`. Compare `always` and `skip-dawn` to test spending an order on case 0.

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

## Verify the rules

```sh
cargo test --locked --workspace
tools/verify.sh
```

The full script also needs Bash, uv and Lean via elan with [the pinned version](lean/lean-toolchain). It checks formatting, production Clippy, the [vendored libara package](vendor/README.md), Rust and Python tests, Lean theorems, Rust and Lean trace agreement, the local server and agent, all five journal versions and simulation checks.

Run `tools/verify_pdp.sh` to check the optional local policy worker, delegated orders, retries and revocation.

For direct checks of Rust gameplay functions, [install the pinned Charon toolchain](docs/formal-v2.md#direct-rust-proofs) and run `tools/verify_rust.sh`. This regenerates the Aeneas translation and checks the proofs against Tell’s Lean model.

Open [How we check the rules](http://127.0.0.1:8859/evidence/) to follow the response check from the Rust function to the Aeneas translation, Lean theorem and axiom report. After installing the web dependencies, run `npm --prefix web run verify:proof` to repeat the verification and compare the [reviewed record](web/src/verified.json). See [updating a source reference](docs/formal-v2.md#updating-a-source-reference) when a proof input changes.

The [executable specification](docs/executable-lessons.md) compares Chromium and native Rust across Learn, Play and The Second Arrow. It checks scarce orders, survival, defeat, all 96 combinations of council evidence and verdict, and replay. The [Glen cases](web/tests/lesson/glen.md) contain spoilers. Two separate Valley cases check the injury previews. CI repeats all nine examples with `npm --prefix web run test:lesson`. Changes to a verified input withhold the result until lo-spec checks it again.

For the browser suite, build the release engine and the frontend. Use Node 26 LTS and a locally installed Chrome or Chromium. Set `CHROME` to the executable if needed.

The site tests also build a [Rust static host fixture](crates/host/examples/static_manifest.rs) and compare it with the Node launcher on a prefixed build. Both use the same deployment manifest. The fixture accepts trusted, local test builds and serves static files only.

```sh
cargo build --locked --release --bin table
npm ci --prefix web --ignore-scripts
rustup target add wasm32-wasip1
npm --prefix web run build
npm --prefix web test
npm --prefix web run test:lesson
npm --prefix web run test:e2e
```

For mobile checks, install Playwright's matching WebKit build and its system libraries, then run both suites.

```sh
node web/node_modules/playwright-core/cli.js install --with-deps webkit
npm --prefix web run test:mobile
npm --prefix web run test:offline
```

The [touch tests](web/tests/mobile.mjs) use Chromium and WebKit emulation and verify a solo order and reload after stopping the server. The [engine comparisons](web/tests/wasm.test.mjs) check native and WebAssembly responses across packs and scenarios. The [offline test](web/tests/offline.mjs) installs Tell under `/training/` in Chromium and exercises a lost reply, conflicting tabs, branching and an upgrade while the live API is unavailable. A real device must reach the same host over a secure connection. The default loopback server is local to the device running it.

The [guide search](web/src/search.js) uses Astrok's local matcher for small indexes. Larger public indexes use a dedicated worker only after someone searches. If the worker is blocked, the guide still offers ordinary links. Search receives public text and a query. The host remains responsible for room commands and authorization.

Set `TELL_PDP=1` for revocation coverage in the browser and mobile tests. The mobile suite also injects a larger public index, checks dialog accessibility with axe-core and verifies receipt recovery against the room journal.

For bounded Chromium exploration, run `npm --prefix web run test:explore` after building the release engine and web client. The [Bombadil specification](web/tests/tell.bombadil.ts) uses a fresh loopback database with policy enforcement. It compares the two I3 previews, opens help, checks access in an independent practice room and confirms a single effect in the original room. Set `SECONDS_LIMIT=30` for a longer run or `INJECT_FAULT=1` for the extra-order negative control. A missed required action or detected fault fails the run.

Private reports stay in ignored `local/exploration/`. Pass an absolute trace path in `REPLAY` or `SHRINK` to repeat or minimize a failure with the same fault setting. Each attempt keeps its own trace. The accompanying `claims.json` records browser observations for the [practice article](web/knowledge/practice.md). Formal evidence and simulation checks have separate scopes.

## Evidence and design

- [Gameplay layers and pack configuration](docs/layers.md)
- [What comes next](docs/roadmap.md#what-to-do-next), [criteria for completing the Valley pilot](docs/roadmap.md#decision-on-d) and [response proof plan](docs/superpowers/plans/2026-12-19-response-safety.md)
- [Current implementation and limits](docs/current.md) and [formal coverage](docs/formal-v2.md)
- [Strategic depth and 52,000 games](docs/strategy.md)
- [Balance changes and paired results](docs/balance.md), [earlier experiment](docs/experiment.md) and [human playtest script](docs/playtests/pilot.md)
- [Critical review](docs/tell-critical-review.md), [original implementation plan](docs/superpowers/plans/2026-12-19-tell.md) and [proposed rules](docs/tell-rules-v0.md)
- [Historical rules baseline and private source inventory](docs/baseline.md) and [original verification](docs/assurance.md)
