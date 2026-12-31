# Tell gameplay pilot

[Play solo](https://f1b0-gh.github.io/tell/), [run a local room](running.md#play-in-the-browser) or [inspect the evidence](strategy.md). The [roadmap after v4](roadmap.md) prioritizes proving the response odds, testing the opening choice and observing first-time players before qualifying the solo campaign.

The first solo visit opens [One order left](demonstrator.md#one-order-left) in [Kessel Glen](small-boards.md). Choose **Investigate** for The Second Arrow. Open **Tell → Experiments** for other maps, rule variants and practice seeds. Its scripted results are separate from the full-size studies below.

## What the game checks

The [executable specification](executable-lessons.md) covers Learn, Investigate, Play and both endings of One order left. It compares native Rust and browser WebAssembly across the resource choices, the ordinary ballot and the four council evidence states. The [field guide](https://f1b0-gh.github.io/tell/guide/#watch-checks) reports the status without spoiling the case.

## Try a checked Valley opening

The [guide](../web/knowledge/practice.md) and offline solo game share a practice setup for
Valley, Trail, seed 4. At hour one, a Close preview from H3 shows a 10% injury risk for the
head scout. From I2 it shows 30%. The [executable lesson](executable-lessons.md) compares native
Rust with the Chromium display and checks that the saved room and all four orders stay intact.
This example checks the displayed risks for one opening. The simulation below measures outcomes
over many games.

## What the simulation tells us

In [48,000 v4 games](strategy.md), Mixed beat the clue-blind policy by 22.25–25.50 net tactical points and the policy that saved investigation orders by 10.20–16.45 points. Mean casualties fell in all four comparisons against each control. At 35% and 65% opening risk a survey improved tactical results. At 5% the intervals include zero. [Version 3](archive/balance.md) had a benefit from investigation but always bought the opening survey.

Another 4,000 games compared forced first responses. Ranged won more often at level 2 on both maps. At level 1, Valley favored Ranged while Test Basin was inconclusive. Monitoring improved Brier scores and reduced false calls on absent days. More silent opponents were missed. Survival for Mixed ranged from 93.25% to 97.95%. These are scripted results. Use the [first-player protocol](playtests/pilot.md) to check whether players spot the trade-off and understand what the investigation tells them. No unassisted observations have been recorded.

## Playing Trail

The opening fire is natural or accidental. It starts at I3 in Valley, D3 in [Kessel Glen](small-boards.md) and E3 in Ridge Pass. Even with an active opponent, the opening can never be hostile. Later roots form independent cases. A spreading front belongs to its original case. Clearing a cell from that case yields a weak clue once. A paid investigation gives an independent draw from a second likelihood table and a sorted pair of zones. A hostile origin puts the home zone in the pair. An innocent origin can produce any pair, including one that happens to contain the home.

On Valley, Test Basin, Wildfire, Climate, Kessel Glen and Ridge Pass, early investigation in Trail or Mystery can also identify a possible flare-up. This needs at least three sites at distance three from the incident. Even a contained incident can flare at a separate cell. The opening is due at the end of hour 2. Later incidents can flare two hours after ignition, through hour 11. The day starts with four orders and a level-1 or level-2 fire. The briefing announces a 5%, 35% or 65% opening flare risk. All later cases use 35%. Protecting a clear surveyed site costs another order. Two barriers can be built each hour. See [the rules and study](strategy.md).

The [opponent](../crates/sim/src/opponent.rs) is absent on one third of days in expectation. When present, it has a fixed home. Trail draws a profile uniformly once. A successful strike changes zone attention. Each profile still needs readiness, an eligible clear target and positive attack weight. A quiet day can include a waiting or deterred opponent.

| Profile | Difference in target selection |
|---|---|
| Opportunist | Avoids zones with prior attention. |
| Demonstrative | Favours settlements and zones that have already attracted attention. |
| Targeted | Restricts strikes to its home zone. |
| Infiltrated | Prefers cells within two steps of the post. |

A patrol or active lookout records one observation each monitored hour through hour 11. An attempted strike yields a signal 80% of the time, including deterred attempts. Other hours yield a signal 5% of the time if monitored. Unwatched hours provide no evidence. The forecast shows the estimate from signs alone alongside the estimate including readings.

A patrol raises the zone signal. The policy estimates how much exposed value changes across **all** zones, including displacement to worse targets. The preview uses public sightings, a model of home location and average profile behaviour. An unseen cell is assumed clear. The forecast cannot see cooldown, private attention or actual targets. Percentages are estimates. The [libara package](../vendor/README.md) supplies deterministic probability and loss arithmetic.

After the ballot, the debrief reruns the hour without each patrol in turn. It holds the other orders and environmental starts fixed and recalculates the bounded target draw against the alternative weights. This answers where the opponent would have aimed that hour. For a different sequence of later decisions, branch a solo timeline.

## Packs

The [gameplay layers](layers.md) separate deterministic operations, reusable mechanics and the scenario simulation. Each [pack](../packs) supplies geometry, terrain, wind, evidence rates and a validated version 2 tuning block. Physical movement, observation, scoring, equipment and the twelve-hour clock are shared. The variants are small experiments with the same incident rules.

| Pack | Scenario difference |
|---|---|
| [glen](../packs/glen/rules.json) | Kessel Glen, the featured 19-hex watch with the Millford council case in solo Trail. |
| [ridge](../packs/ridge/rules.json) | Ridge Pass, an experimental 37-hex board. |
| [valley](../packs/valley/rules.json) | Val d’Arven, the reference map with directional spread and one long link. |
| [test-basin](../packs/test-basin/rules.json) | A second layout with lower severity for matched comparisons. |
| [wildfire](../packs/wildfire/rules.json) | Redwood Ridge increases natural starts and spread severity. |
| [network](../packs/network/rules.json) | Night Shift spreads along explicit links at 75%. Physical neighbours alone cannot transmit. |
| [frontier](../packs/frontier/rules.json) | Northwatch has independent starts and no spreading edges. Untreated cells still age. |
| [climate](../packs/climate/rules.json) | Equinox increases spread severity in hours 5 and 9. Each four completed barriers offset one increase. Severity stays between the pack baseline and 3. |

Use `climate` for the Equinox map in the CLI and agent. Existing browser rooms migrate to this identifier on load. The map data and journal digest are unchanged. Archived studies keep the names recorded at the time.

## Replay and shared sessions

- The [simulation](../crates/sim/src/lib.rs) accepts commands without wall time or transport state. Public validation precedes conversion to checked unit, role, case, cell and zone identifiers. Random draws use the seed, a domain, the hour, two event addresses and a retry counter. The Python [reference implementation](../tools/rng_reference.py) independently produces [128 earlier vectors](../fixtures/replay/draws-v2.json), [16 flare vectors](../fixtures/replay/draws-v3.json) and [16 dawn and watch vectors](../fixtures/replay/draws-v4.json), including 22 total that require rejection sampling.
- The [journal](../crates/sim/src/journal.rs) starts with the digest of the validated pack, including defaulted tuning. For v2 through v5 the digest input uses compact JSON with recursively sorted object keys. Arrays preserve order. At dawn and after each accepted command, hash `[[version,pack,previous,command,state],carry]` with BLAKE3. At dawn the previous head is the empty string and the command is null. Replay regenerates the [structured event](../crates/sim/src/event.rs) and its text, compares every entry and checks the final head. Changing the event format or wording requires compatibility work. These are replay checks, with no signature or claim against deliberate rewriting by the machine owner.
- [Version 1](archive/replay-v1.md) keeps the original encoding and accepts only compatible default tuning. [Version 2](../fixtures/replay/v2.json) includes a complete 68-command Trail game. [Version 3](../fixtures/replay/v3.json) includes a 56-command game with timed flares. [Version 4](../fixtures/replay/v4.json) includes a 57-command game with monitoring. [Version 5](../fixtures/replay/v5.json) records the 18 commands of a solo [Kessel Glen inquiry](small-boards.md#the-second-arrow) from the opening through the council vote. The [17-command companion](../fixtures/replay/v5-missed.json) shares the first six commands and lets the courier leave. Other maps and modes keep their previous formats. Tests replay every prefix of these Trail journals and check a further step. CLI journals contain hidden truth. A live browser session receives the public projection from [the Rust host](../crates/host/src/bin/table.rs). The host never accepts browser-supplied room state.
- [Astrok](../web/astro.config.mjs) checks the [publication policy](../web/src/publication.mjs) before exporting reviewed Markdown, the OKF manifest and a search index loaded on demand. [Compiled articles](../web/src/manual.mjs) supply full pages and in-game explanations. Help uses the public journal `rulesVersion`, locale and visible mechanics. Replays without matching guidance say so. The [evidence page](../web/knowledge/evidence.md) labels older results as stale. Opening the [practice article](../web/knowledge/practice.md) is read-only. Its launch link opens a new tab with a reviewed setup and a separate seat.
- A [Solid component](../web/src/game/Watch.jsx) owns the live session. Its [command queue](../web/src/game/session.js) pauses after an uncertain delivery and keeps the original bytes in memory for explicit retry. Starting a command invalidates older polls. Help selection has no authority over legal actions or grants.
- On a phone the [map and order sheet](../web/src/game/Watch.jsx) use Astrok's optional mobile controls. Pinching, dragging and cancellation suppress activation. Returning to the foreground invalidates reads and checks the public revision, day, turn, invitation and delegation. Unchanged observations preserve the draft. A suspended write with an unknown outcome waits for explicit recovery.
- The [web build](../web/src/offline.mjs) generates install icons with Sharp and uses [Astrok's PWA package](https://www.npmjs.com/package/@astrokjs/pwa/v/0.2.0-beta.2) to publish a standalone manifest and opt-in service worker. It caches the reviewed guide, Markdown, OKF manifest, search data, icons, static assets, solo game, offline landing page and WebAssembly engine. The worker verifies build digests and skips mutations, authorization headers, query strings and the room API. A new generation waits for existing clients to close before deleting superseded caches for its scope.
- At `/solo/` a [dedicated worker](../web/src/game/solo.worker.js) runs the same Rust `table` executable via [a bounded WASI adapter](../web/src/game/table.js). It returns `ENOSYS` for clock queries. Only this worker receives the `wasm-unsafe-eval` script permission. Each request uses a fresh instance with a 64 MiB memory limit. An IndexedDB transaction compares the saved revision and commits the journal, latest request receipt and game list together. A lost reply can be recovered by retrying the same bytes. Seeking leaves the journal intact, and branching creates a new local game. The device owner can inspect or change local data, including hidden truth. Host rooms never import these games or accept their local identifiers as credentials.
- The [Node frontend](../web/frontend.mjs) loads routes, MIME types and page-specific script hashes from `astrok-deployment.json`, verifies file lengths and digests, and forwards same-origin JSON requests to `/api`. The [Rust fixture](../crates/host/examples/static_manifest.rs) tests the static serving contract with trusted builds. It checks lengths and uses the supplied script hashes.
- The [Python loopback API](../tools/serve.py) handles `POST /api`. SQLite transactions bind seat, revision, accepted command and retry receipt. A repeated request with the identical payload returns the original response while its receipt is retained. The server bounds its cache to 4,096 receipts. Retrying a stale revision without one fails. Start request IDs act as recovery credentials and must be random. Preserve seat tokens, invitation codes and the database as private data.
- Solo branches use new rooms. The local co-op mode alternates two seats after each command, shares all observations, and permits a solo fork only after both players can see the result. The [agent adapter](agent.md) removes human forecasting aids and locks self-reported beliefs before evaluation. Anyone who can read the server's private data can reconstruct a game. Keep this service on the local machine.
- A campaign ends at defeat or on day three. Each next dawn derives from a surviving locked day. The opponent, home and attention persist. Fit crew recover 40 fatigue points. Injured crew return at 80. Weather changes by day and equipment resets. The host replays prior journals and verifies the score and derived carry before continuing. Daily attribution and private histories remain sealed until the last ballot. Switching day rotates the seat token. A browser reload in the same tab can recover a seat after a server restart.

## Verification and release limits

Run [the verification script](../tools/verify.sh) for production Clippy, Rust tests, Python checks, the Lean model, six recorded replays from v1 through v5, live loopback service tests and a short simulation run. See [the proof boundary](formal-v2.md) for what the model and [direct Rust proofs](formal-v2.md#direct-rust-proofs) establish and what relies on sampled Rust traces. The separate finite checks cover two-zone leads, disclosure, climate, flare outcomes, deadlines and order budgets. Full Rust transitions, campaign carry, browser rendering and SQLite remain outside the direct proofs.

The [oracle results](evidence/oracle-v4.txt) cover 64 classic days and 112 days under timed rules. The [direct checks](formal-v2.md#direct-rust-proofs) cover [16 theorems](evidence/rust-council-v5.txt) about twelve production functions, including the council’s verdict rule. The independent generator reproduced 160 random draw vectors, including 22 vectors that required retries. The mutation suite detected all twelve changes.

To verify a local library checkout as well, run `uv run --locked python tools/check_libara.py ../libara`. The comparison checks the upstream Rust sources, tests and lock file. The sibling checkout has since added sources. The pinned 0.1.0 package remains the dependency and can be verified independently with `uv run --locked python tools/check_libara.py`.

The [push workflow](../.github/workflows/check.yml) also runs the independent draw generator and Chrome suite. Its native matrix tests the same journals on Linux and macOS, with x86-64 and ARM64 runners. The [nightly workflow](../.github/workflows/nightly.yml) schedules five adversarial policies on 5,000 seeds per pack, 150,000 games total, plus twelve [mutations](../tools/mutations.py). The [29 December 2026 run](https://github.com/f1b0-gh/tell/actions/runs/52495758209) passed on `f512d90`. Local verification used Linux x86-64 and Chrome 156. The browser suite exercised a paid survey, protection, an early campaign defeat, a three-day survival, and a partner joining without changing the selected tab.

Longer seasons, delayed liaison, more incident types, ranked or asymmetric multiplayer, signed competitive records and full variant-specific rules remain separate release work. The current roles, three-day carry, co-op and agent reports are local prototypes. The technical tests leave open whether people can play without help or benefit from the same tactics.
