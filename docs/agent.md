# Tell local practice agent

For a shared browser session, [build the frontend](../README.md#play-in-the-browser) and run `npm --prefix web start`. For an API-only session, run `uv run --locked python tools/serve.py`. Choose one launcher per port. Start `uv run --locked python tools/agent.py` as a stdio MCP server in the same checkout. Both accept `--port`. Each adapter process holds a single seat in memory. Give an agent only the protocol connection. A local operator with file access can read the private database.

## Delegate investigations

The optional worker uses [`lo-pdp` with its Dogwood feature](https://github.com/f1b0-gh/lo-commons/tree/98f96ff9eacae0f6696897551bcb55a95236d739/crates/lo-pdp). Fetching the [pinned revision](../tools/pdp/Cargo.toml) requires Git read access to the private `f1b0-gh/lo-commons` repository. Set `CARGO_NET_GIT_FETCH_WITH_CLI=true` to use your configured Git credentials if needed. Ordinary play and the main verification workflow work independently of this repository.

1. Start `npm --prefix web start -- --pdp` and open [Tell](http://127.0.0.1:8859/). Choose **Solo**. The first run builds a separate Rust policy decision point (PDP).
2. Before the end of hour 5, select **Agent → Grant investigator access**. Give the private token to the adapter through its `TELL_INVESTIGATOR_TOKEN` environment variable. Keep the token out of prompts and command history. For a local Bash session, use the commands below.
3. During hours 3, 4 and 5, the adapter exposes `read_manual`, `observe` and `act`. Copy an available `{"Investigate":0}` command from the current action list. Use the current revision and reuse the same request ID on a retry. The two successful investigations share the player's order pool. After the second, the agent can still observe until the end of hour 5.
4. Choose **Revoke for the rest of this game** to stop access immediately. A room has one grant. Showing its token again preserves the budget. A branch starts a separate solo room. Co-op and campaigns have no investigator grants.

```bash
read -rs -p 'Investigator token ' grant
TELL_INVESTIGATOR_TOKEN="$grant" uv run --locked python tools/agent.py
unset grant
```

In this mode, the agent cannot take a new seat, automate play, end the hour, branch, report beliefs, or vote. The remaining sections describe the full practice adapter.

### Local enforcement and limits

The [server](../tools/serve.py) resolves the token to its room in a SQLite write transaction. The browser and MCP adapter use the same HTTP service. [Pydantic contracts](../tools/protocol.py) validate requests and generate MCP input schemas. Rust still checks whether the selected case is eligible.

The [worker](../tools/pdp/src/main.rs) uses `lo_pdp::dogwood::Policy` to validate and evaluate a [Cedar permit and Dogwood temporal forbid](../tools/pdp/investigator.dw) locally. The server supplies the complete history of successful investigations for the authenticated grant, retained separately from ordinary retry receipts. The worker validates the revisions and the [event schema](../tools/pdp/events.dwschema) and replays at most two observations per decision. Logical ticks 1 and 2 precede the request at tick 3, keeping both records inside the temporal window. Only the game hour controls expiration. There is no wall clock, seed, private board or bearer credential in the decision input.

The server commits the order, spent revision and retry receipt together. It checks read access before returning an old receipt. A missing, failed or malformed worker response blocks delegated access. Starting without `--pdp` disables grants for that run. Existing grants persist across restarts, so use **Revoke** for permanent withdrawal.

Keep the database and adapter environment private. The worker trusts the host to supply complete history. Direct Lean proofs of policy evaluation, storage and revocation remain open.

Run the [policy tests](../tools/test_pdp.py) and the [browser checks](../web/tests/play.cjs) with delegation enabled from the repository root.

```bash
tools/verify_pdp.sh
npm ci --prefix web --ignore-scripts
rustup target add wasm32-wasip1
npm --prefix web run build
npm --prefix web test
TELL_PDP="${CARGO_TARGET_DIR:-$PWD/target}/debug/tell-pdp" npm --prefix web run test:e2e
```

## Tools

- `new_game` starts a solo day. Optional arguments are `pack`, `scenario` and a training `seed`. Choose valley, wildfire, network, frontier, climate or test-basin. Choose trail, mystery, rescue or quiet.
- `join` takes the second co-op seat with a single-use `invite`. The two players share observations and take turns. Observe again when your partner has played.
- `observe` returns the public board, deck of observations, sorted action menu, timeline and revision. A cell is actionable using a current sighting, which has the same hour as the view. Terrain and barriers persist between hours.
- `act` takes `revision` and one `command`. Copy the complete JSON value from an action. Use a unique string `requestId` for retries. A stale revision or rejected action spends nothing. Check `view.order_limit` and the actual remaining `view.orders` each hour. The free `"EndHour"` resolves new incidents, due flare-ups, spread, safety and post damage. Crew safety dominates survival, settlement losses, terrain loss and attribution in that order.
- `report_beliefs` takes `revision`, `presence`, `origins` and optionally `profile`. Submit once at a revision before the result. Presence is ordered absent, present. Give one origin vector per observed case in handle order, with natural, accidental and hostile probabilities. The profile vector is absent, opportunist, demonstrative, targeted and infiltrated. Each vector sums to 10,000 nonnegative integer basis points.
- `read_manual` returns this page. Only the public action preview and observations are available. The human forecast and suggested patrol effects are omitted.

The first incident is innocent. Quiet permits only its spread. Rescue adds weather and accidental starts. Mystery and Trail can have an opponent. Containment in Trail gives a weak clue. Paid investigation of a handled case gives an independent clue and in Trail two possible home zones. A hostile case includes the real home. An innocent case yields a random pair. Patrolling one zone can divert attacks elsewhere.

If `view.spot_chance` is positive, an early `Investigate` surveys three cells once. Its case can gain a `warning` with a cell ID and the end hour `due`. The opening is due in hour 2, later cases two hours after ignition through hour 11. For case 0 use `view.briefing.opening_chance` when a briefing exists. The other cases use `view.spot_chance`. The draw applies to a clear unprotected site even without investigation. Use `Prevent` on a currently visible clear site to protect it for the day. Check `view.barriers_left` for the two-per-hour limit. With these rules you start with four orders and four shots of each response type. Each new hour allows one order per fit crew member, less one if a fire is within two hexes of the post, down to zero.

On a day with a `view.briefing`, the opening intensity can be 1 or 2. Hostile starts favor exposed approaches, especially around the post. A barrier reduces that preference but cannot prevent a direct attack.

A patrol in any zone or an active lookout gives a single reading at the end of hours 1–11. A lookout in transit or out of endurance cannot listen. Each `view.briefing.watch` entry contains a completed `hour` and a Boolean `heard`. The probability of a signal is 80% given an attempted attack, even if deterred, and 5% otherwise. An unwatched hour produces no entry. Keep quiet readings separate from missing observations.

## Ballot and evaluation

In the Ballot phase, send the following command shape. Use exactly one call per observed case. Allowed guesses are `Natural`, `Accidental`, `Hostile` and `null` for unsure.

```json
{"Ballot":{"present":true,"calls":["Accidental",null]}}
```

Only after lock does the adapter return scores for previous forecasts. Each score is the sum of squared deviations from a one-hot truth in basis points. Divide by 100,000,000 for the Brier score. Lower is better. These self-selected reports are unranked, kept only for this process and cleared on a new seat. Tool replies never include the private seed, journal or bearer token.
