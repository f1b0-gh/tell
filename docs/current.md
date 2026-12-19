# Tell gameplay pilot

The [original plan](superpowers/plans/2026-12-19-tell.md) separates proving rules, delivering a playable investigation and qualifying a public release. The current build is a local practice game. [Play it](../README.md#play-in-the-browser) or [inspect the evidence](balance.md).

## What the simulation tells us

In the [new paired study](balance.md), using clues improved net tactical wins by 19.80–24.30 percentage points over a policy that paid for the same information but ignored it, and by 12.95–19.55 points over saving the order. Average casualties fell in all four main comparisons against both controls. In the [earlier study](experiment.md), saving the order won more often.

The main simulations meet the tactical criterion for milestone D. Human playability remains open. The informed policy always took the opening survey, frequently accused an absent opponent and survived more than 94% of days on these two maps. A simple response-first policy survived only 24 of 100 Valley Trail development days. Use the [first-player protocol](playtests/pilot.md) to check whether players spot the trade-off and understand what the investigation tells them. No unassisted observations have been recorded.

## Playing Trail

The opening at I3 is natural or accidental. Even with an active opponent, the opening can never be hostile. Later roots form independent cases. A spreading front belongs to its original case. Clearing a cell from that case yields a weak clue once. A paid investigation gives an independent draw from a second likelihood table and a sorted pair of zones. A hostile origin puts the home zone in the pair. An innocent origin can produce any pair, including one that happens to contain the home.

On Valley, Test Basin, Wildfire and Planet, early investigation in Trail or Mystery also identifies a possible flare-up. Even a contained incident can flare at a separate cell. The opening is due at the end of hour 2. Later incidents can flare two hours after ignition, through hour 11. Protecting the surveyed site costs one more order and blocks a 35% risk on a clear site. There are four orders at dawn and two barrier placements per hour. See [the full rules and examples](balance.md#playing-the-change).

The [opponent](../crates/sim/src/opponent.rs) is absent on one third of days in expectation. When present, it has a fixed home. Trail draws a profile uniformly once. A successful strike changes zone attention. Each profile still needs readiness, an eligible clear target and positive attack weight. A quiet day can include a waiting or deterred opponent.

| Profile | Difference in target selection |
|---|---|
| Opportunist | Avoids zones with prior attention. |
| Demonstrative | Favours settlements and zones that have already attracted attention. |
| Targeted | Restricts strikes to its home zone. |
| Infiltrated | Prefers cells within two steps of the post. |

A patrol raises the zone signal. The policy estimates how much exposed value changes across **all** zones, including displacement to worse targets. The preview uses public sightings, a model of home location and average profile behaviour. An unseen cell is assumed clear. The forecast cannot see cooldown, private attention or actual targets. Percentages are estimates. The [libara package](../vendor/README.md) supplies deterministic probability and loss arithmetic.

After the ballot, the debrief reruns the hour without each patrol in turn. It holds the other orders and environmental starts fixed and recalculates the bounded target draw against the alternative weights. This answers where the opponent would have aimed that hour. For a different sequence of later decisions, branch a solo timeline.

## Packs

Each [pack](../packs) supplies geometry, terrain, wind, evidence rates and a validated version 2 tuning block. Physical movement, observation, scoring, equipment and the twelve-hour clock are shared. The variants are small experiments with the same incident rules.

| Pack | Scenario difference |
|---|---|
| [valley](../packs/valley/rules.json) | Val d’Arven, the reference map with directional spread and one long link. |
| [test-basin](../packs/test-basin/rules.json) | A second layout with lower severity for matched comparisons. |
| [wildfire](../packs/wildfire/rules.json) | Redwood Ridge increases natural starts and spread severity. |
| [network](../packs/network/rules.json) | Night Shift spreads along explicit links at 75%. Physical neighbours alone cannot transmit. |
| [frontier](../packs/frontier/rules.json) | Northwatch has independent starts and no spreading edges. Untreated cells still age. |
| [planet](../packs/planet/rules.json) | Equinox increases spread severity in hours 5 and 9. Each four completed barriers offset one increase. Severity stays between the pack baseline and 3. |

## Replay and shared sessions

- The [simulation](../crates/sim/src/lib.rs) accepts commands without wall time or transport state. Public validation precedes conversion to checked unit, role, case, cell and zone identifiers. Random draws use the seed, a domain, the hour, two event addresses and a retry counter. The Python [reference implementation](../tools/rng_reference.py) independently produces [128 earlier vectors](../fixtures/replay/draws-v2.json) and [16 flare vectors](../fixtures/replay/draws-v3.json), including 20 total that require rejection sampling.
- The [journal](../crates/sim/src/journal.rs) starts with the digest of the validated pack, including defaulted tuning. For v2 and v3 the digest input uses compact JSON with recursively sorted object keys. Arrays preserve order. At dawn and after each accepted command, hash `[[version,pack,previous,command,state],carry]` with BLAKE3. At dawn the previous head is the empty string and the command is null. Replay regenerates the [structured event](../crates/sim/src/event.rs) and its text, compares every entry and checks the final head. Changing the event format or wording requires compatibility work. These are replay checks, with no signature or claim against deliberate rewriting by the machine owner.
- [Version 1](replay-v1.md) keeps the original encoding and accepts only compatible default tuning. [Version 2](../fixtures/replay/v2.json) includes a complete 68-command Trail game. [Version 3](../fixtures/replay/v3.json) includes a 56-command game with the new rules. Tests replay every prefix of both Trail journals and check a further step. CLI journals contain hidden truth. A browser receives the public projection from [the Rust host](../crates/host/src/bin/table.rs). The browser never supplies its own room state.
- The [Python loopback service](../tools/serve.py) accepts same-origin local requests. SQLite transactions bind seat, revision, accepted command and retry receipt. A repeated request with the identical payload returns the original response while its receipt is retained. The server bounds its cache to 4,096 receipts. Retrying a stale revision without one fails. Start request IDs act as recovery credentials and must be random. Preserve seat tokens, invitation codes and the database as private data.
- Solo branches use new rooms. The local co-op mode alternates two seats after each command, shares all observations, and permits a solo fork only after both players can see the result. The [agent adapter](agent.md) removes human forecasting aids and locks self-reported beliefs before evaluation. Anyone who can read the server's private data can reconstruct a game. Keep this service on the local machine.
- A campaign ends at defeat or on day three. Each next dawn derives from a surviving locked day. The opponent, home and attention persist. Fit crew recover 40 fatigue points. Injured crew return at 80. Weather changes by day and equipment resets. The host replays prior journals and verifies the score and derived carry before continuing. Daily attribution and private histories remain sealed until the last ballot. Switching day rotates the seat token. A browser reload in the same tab can recover a seat after a server restart.

## Verification and release limits

Run [the verification script](../tools/verify.sh) for production Clippy, Rust tests, Python checks, the Lean model, three golden replays, live loopback service tests and a short simulation run. See [the proof boundary](formal-v2.md) for what the 40 Lean checks establish and what relies on sampled Rust traces. The separate finite checks cover two-zone leads, disclosure, climate, flare outcomes, deadlines and order budgets. The complete Trail, campaign and variant transitions, browser rendering and SQLite remain outside the proved model.

The local checks passed 64 Rust workspace tests in the release build and 11 upstream library tests. The [recorded oracle results](evidence/oracle-v3.txt) include 2,017 accepted transitions with public menus and 30,445 invalid commands. The independent random vectors and all nine selected mutations passed. [The strategy comparison](evidence/strategies-v3.txt) covered 1,200 complete replays.

To verify a local library checkout as well, run `python3 tools/check_libara.py ../libara`. The comparison checks the upstream Rust sources, tests and lock file. The vendored build also works with that checkout absent.

The [push workflow](../.github/workflows/check.yml) also runs the independent draw generator and Chrome suite. Its native matrix tests the same journals on Linux and macOS, with x86-64 and ARM64 runners. The [nightly workflow](../.github/workflows/nightly.yml) schedules five adversarial policies on 5,000 seeds per pack, 150,000 games total, plus nine [mutations](../tools/mutations.py). The scheduled matrix has yet to run on GitHub. Local verification used Linux x86-64 and Chrome 156. The browser suite exercised a paid survey, protection, an early campaign defeat, a three-day survival, and a partner joining without changing the selected tab.

Longer seasons, delayed liaison, more incident types, ranked or asymmetric multiplayer, signed competitive records and full variant-specific rules remain separate release work. The current roles, three-day carry, co-op and agent reports are local prototypes. The technical tests leave open whether people can play without help or benefit from the same tactics.
