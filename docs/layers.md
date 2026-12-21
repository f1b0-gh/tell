# Tell gameplay layers

The same simulation serves Valley, Kessel Glen, Ridge Pass, Test Basin, Wildfire, Network, Frontier and Climate. A pack describes a setting. A play mode selects Quiet, Rescue, Mystery or Trail. A journal pins the rules used for that particular game.

| Layer | Responsibility | What it receives |
|---|---|---|
| [Deterministic core](../crates/core/src/lib.rs) | Apply a change to an isolated candidate, spend a resource, read a current observation, draw by address, select a weighted item and [verify replay entries](../crates/core/src/journal.rs). | Values, callbacks and numeric draw addresses. The caller defines the state, commands and events. |
| [Reusable mechanics](../crates/mechanics/src/lib.rs) | Resolve [response odds and exposure](../crates/mechanics/src/response.rs), [one-hop propagation and climate](../crates/mechanics/src/propagation.rs), [delayed landings](../crates/mechanics/src/spot.rs), [watch readings](../crates/mechanics/src/briefing.rs), [leads](../crates/mechanics/src/evidence.rs) and [opponent decisions](../crates/mechanics/src/opponent.rs). | Explicit inputs such as a roll, two wind readings or a sequence of weighted targets. The caller supplies graph edges and eligible sources. |
| [Scenario simulation](../crates/sim/src/lib.rs) and [packs](../packs) | Validate data, choose [day rules](../crates/sim/src/rules.rs), maintain hidden truth, order phases, compute legal player views, carry a campaign and encode the journal. | Validated pack, mode, seed, version and submitted commands. |

[The host](../crates/host/src/lib.rs) loads packs, runs policies and projects authorized results for the browser, terminal and agent. It uses the pinned [libara](../vendor/README.md) for forecasts and loss arithmetic. The lower layers have no dependency on the host. Run `uv run --locked python tools/check_layers.py` to check the Cargo dependencies.

For [solo delegation](agent.md#delegate-investigations), the local server authenticates the grant and commits the order, spend and receipt together. A [separate Rust workspace](../tools/pdp/Cargo.toml) embeds `lo-pdp` to decide access. The simulation still validates each order. Replaying a game journal requires neither the grant database nor the policy worker.

## Follow a Close order

1. [PlayerView](../crates/sim/src/view.rs) checks the sighting, target, approach, kit and responder. Its evaluation returns the preview and an exposure containing level, direction and cover. Only the preview goes to the client.
2. The [checked order](../crates/sim/src/ids.rs) carries that exposure into the [state change](../crates/sim/src/orders.rs). The core debits the order and kit on a candidate state. A rejection leaves the original state and journal untouched.
3. [End of hour](../crates/sim/src/incidents.rs) resolves independent starts, delayed landings and one hop of spread before safety. The exposure rule used for the preview also determines the contact and shift thresholds. All contacts resolve first. Only fit responders with an eligible shift face the second roll. A scout recalled after commitment cannot remove the cover already recorded.
4. The scenario assigns draw domains and addresses. The [core sampler](../crates/core/src/dice.rs) derives each roll independently. A successful response or injury requires a roll strictly below the threshold.

## Follow a council decision

In [The Second Arrow](small-boards.md#the-second-arrow), the [simulation](../crates/sim/src/council.rs) exposes the accusation when the watch reports a separate fire at the Watchtower in hour two. The [host](../crates/host/src/bin/table/story.rs) selects paragraphs from the [scene](../packs/glen/story.md) and links them to the decision that revealed each account. The Journal, ballot and read-only adviser see that public history. The complete scene contains alternate endings and stays outside the searchable guide.

The gate check spends one order. The [judgment rule](../crates/mechanics/src/council.rs) takes the disclosed entry, verdict and citation flags. The game checks those IDs before accepting a combined ballot. Only after lock does it compare the recommendation with the actual cause and actor. The safety score remains independent. A branch reconstructs these observations from the selected prefix.

## Browser and field guide

The [Astrok build](../web/astro.config.mjs) turns the [public articles](../web/knowledge) into
pages, in-game explanations, original Markdown downloads and a local search index. The
[publication policy](../web/src/publication.mjs) checks the selected articles and their rules
versions. Keep private room data out of every article, including frontmatter.

Tell installs Astro, OKF, Runtime, Worker, PWA, Syntax and Testing from the
[`@astrokjs` npm scope](https://www.npmjs.com/org/astrokjs). Those seven packages share a version.
Semantic has its own release. Pin all eight in [package.json](../web/package.json) and commit the
[npm lockfile](../web/package-lock.json). Tell supplies its own styles. An ordinary install needs
no sibling Astrok repository.

| Surface | Execution | Saved state |
|---|---|---|
| Live game | The Solid interface sends commands to the room API. The Rust host checks the game rules. | The server stores rooms, receipts and grants. |
| Offline solo | A dedicated worker runs the Rust host compiled to WebAssembly. | IndexedDB on this device stores games and receipts. |
| Field guide | Astro renders static pages. Readers can save approved pages and solo assets for offline use. | The service worker caches the selected public deployment files. |
| Executable lesson | A trusted adapter reads a native preview and the visible browser preview for each practice case. | A reviewed receipt goes in source control. Browser traces stay private. |

The [practice lesson](executable-lessons.md) checks concrete observations. Tree-sitter locates
the Rust code linked from the answer. The [Aeneas and Lean checks](formal-v2.md#direct-rust-proofs)
establish separate properties of specific functions. None of the documentation tools resolves an
order or grants access to a room.

### Compare two solo councils

The [solo worker](../web/src/game/solo.worker.js) checks the saved parent locally. It reads both
public endings in one transaction. After commit, the [comparison](../web/src/game/comparison.js)
requires two revealed, unsealed endings for the same pack, rules, case and council subject. Rewinding
never loads a parent. The worker keeps the parent identifier, saves and journals private.

The worker makes two in-memory `astrok-story/1` editions from the public charge, witnesses,
register when available and council disclosure. Each cited section contains the account ID and
its exact words. The reader compares the accounts and their explicit links. Tell supplies the
first different order, verdict, citations and scores. The guide and its downloadable OKF
sources never contain a player’s testimony.

The [build](../web/src/offline.mjs) pins the Rust command from
[Semantic 0.1.0-beta.1](https://github.com/f1b0-gh/astrok/tree/semantic-v0.1.0-beta.1/crates/astrok-semantic)
and uses its locked dependencies. Upgrade the commit with the npm reader. Both WASI commands use
the same memory-only [stream adapter](../web/src/game/table.js). Saving the guide caches
`semantic.wasm` for offline use. The worker loads it on the first eligible comparison.
If it cannot compare evidence, both votes and their citations remain available.

## Compose a pack

The optional `radius` selects a [hexagonal board](small-boards.md) from 1 through 6. The default is 6. Use `pack.geometry()` for addresses, adjacency and distances. A cell number only has meaning within its pack.

The [tuning block](../crates/sim/src/tuning.rs) supports these independent choices. The two optional fields preserve existing behavior and pack digests when omitted.

| Field | Choices | Effect |
|---|---|---|
| `spread` | `Wind`, `Climate`, `Links`, `None` | Wind uses directional odds. Climate adds warming and mitigation. Links transmit only across declared links. None disables transmission. |
| `exposure` | `Wind` (default), `Contact`, `None` | Wind uses direction and a possible shift. Contact uses level and cover alone. None makes Close safe from contact and shifts. Threats to the post still apply. |
| `timed_surveys` | `true`, `false` or omitted | Enables or disables the timed rules for new Mystery and Trail games. Omission retains the original default for Wind and Climate. Quiet and Rescue always use classic rules. |

For example, set `spread` to `"Links"`, `exposure` to `"Contact"` and `timed_surveys` to `true` to try link propagation with wind-independent response safety and a v4 investigation. This also selects the v4 order budget, stock, barriers, starts, briefing and watch. Replaying a classic journal still selects classic rules. A changed pack digest prevents silent substitution.

The six original packs keep their v4-era behavior. The shared scenario still defines the hex board, crews, fire states, twelve-hour day and ballot. A different game can reuse the core and individual mechanics without adopting that scenario. For instance, the propagation test uses a four-node directed graph with no terrain, crews or wind.

## Verification

`tools/verify.sh` checks the dependency graph, tests, model comparisons and historical journals. `tools/verify_rust.sh` translates production code from both lower layers. See [proof coverage](formal-v2.md) for the exact claims and the distinction between direct proofs, replay comparisons and tests. Custom tuning combinations need their own checks. The day oracle explicitly rejects unsupported tuning.

To check the split against revision `4ffd2e5fed27`, we ran the Mixed policy from dawn through reveal in all six packs and all four modes. We used seed 3 for Quiet, Rescue and Mystery and seed 4 for Trail. Across 24 days, all 1,237 comparisons of the player view and private room, including the journal, matched after updating only the old pack identifier to `climate`.
