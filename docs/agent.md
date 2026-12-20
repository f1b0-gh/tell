# Tell local practice agent

For a shared browser session, [build the frontend](../README.md#play-in-the-browser) and run `npm --prefix web start`. For an API-only session, run `uv run --locked python tools/serve.py`. Choose one launcher per port. Start `uv run --locked python tools/agent.py` as a stdio MCP server in the same checkout. Both accept `--port`. Each adapter process holds a single seat in memory. Give an agent only the protocol connection. A local operator with file access can read the private database.

## Read-only adviser

Run the commands below from the Tell checkout. Build the [Astrok field guide](../README.md#play-in-the-browser) with `npm --prefix web run build` for article lookup and Ladyness. The adviser offers five tools over stdio. It cannot start a game, act, vote, branch or submit beliefs.

### Share a browser position

In the guided opening choose **Share → Download public snapshot**. In the full offline game choose **Agent → Share a public snapshot**. The ballot and debrief also offer this download. Return to the latest decision before exporting. Use the actual downloaded file in your MCP client's launch command.

```sh
uv run --locked python tools/agent.py --snapshot "$HOME/Downloads/tell-glen-r2.json"
```

The adapter reads the selected file once. It never opens the browser save or contacts a game server. Download a new snapshot and restart the adapter to follow later decisions. The file contains the public map, sightings, menu, timeline and disclosed relationships. After the ballot it includes the public result. Files are editable, so treat them as practice material. Only open files you trust. Any recipient can keep a copy.

### Follow a live solo game

Start a server with `npm --prefix web start`. Choose **Agent → Grant observer access** on a live solo watch. Give the token only to the local adapter through its environment. In Bash, use the commands below to keep it out of prompts and command history. Add `--port 8860` if you launched the server on that port.

```bash
read -rs -p 'Observer token ' grant
TELL_OBSERVER_TOKEN="$grant" uv run --locked python tools/agent.py --observer
unset grant
```

Each position request checks the grant in the room database. **Stop sharing for the rest of this game** blocks future reads, including after a restart. Branches start with no observer. Co-op and campaigns cannot issue observer grants. Observation works independently of the optional investigator worker. The two grants cannot be combined in one adapter.

### Ask about a decision

| Tool | Example arguments | Result |
|---|---|---|
| `observe` | `{}` | Public map, observations, claim IDs, legal commands and revision |
| `explain` | `{"article":"actions/close"}` | Versioned Astrok guidance, applicable IDs and current evidence |
| `explain` | `{"claim":"charge"}` | The named Millford charge once reported, both accounts, and the gate entry only if checked |
| `explain` | `{"claim":"accusation"}` | Disclosed responses to a claim and the earlier observations and decisions they reference |
| `compare` | `{"revision":0,"commands":[{"Close":[84,0,72]},{"Close":[84,0,83]}]}` | In the Valley practice opening, H3 gives 10% injury risk and I2 gives 30%. Both previews leave all four orders available. |
| `review` | `{"hour":1}` | After the ballot, the hour’s decisions, reported effects, expired orders and final outcome. Omit the hour for the entire timeline. |
| `read_manual` | `{}` | This reference |

Copy two to six different commands from the same observation. A stale revision requires another observation. Comparing `"EndHour"` shows which orders would expire. No future dice rolls are sampled. Article lookup filters the built OKF manifest by language, rules version and pack capabilities. A claim query uses only the disclosed graph at the selected revision.

### Practice with Ladyness

With the [Ladyness](https://github.com/f1b0-gh/ladyness) CLI on `PATH`, add `--ladyness NEW_DIR` to an observer launch. This creates a separate local workspace from one position and exits. Choose a fresh directory for each study.

```sh
uv run --locked python tools/agent.py --snapshot "$HOME/Downloads/tell-glen-r2.json" --ladyness local/watch-r2
ladyness workspace --root local/watch-r2 list
ladyness workspace --root local/watch-r2 serve-mcp
```

Ladyness retains selected public data and an applicable OKF article through `read_data` and `read_knowledge`. If two approaches to the same target with the same responder have different injury risks, `comparison.json` holds the first such pair. The [Valley lesson](http://127.0.0.1:8859/practice/) is a reproducible example. A completed watch adds `review.json`.

In Alpine Trail, compare snapshots taken after containment and investigation. Tell follows the links from `accusation` in the disclosed graph. Ladyness records that chain in `accusation.json` and creates a draft `finding.md` citing the retained evidence. Footprints do not identify a person. Weather signs can make a natural cause more plausible. Neither observation establishes who supports Tell. The first fire cannot be deliberate under the rules, even before those clues arrive.

For [the courier decision](demonstrator.md), download public snapshots at decisions 6 and 7. Adjust the paths to the files you saved.

```sh
uv run --locked python tools/agent.py \
  --snapshot "$HOME/Downloads/tell-glen-r7.json" \
  --compare-from "$HOME/Downloads/tell-glen-r6.json" \
  --ladyness local/courier-r7
```

Open `finding.md` and compare the witnesses and links with the Journal. Ladyness reads `changes.json` with the added and withdrawn evidence. It cites the retained comparison and the disclosed claim chain. During play the earlier events and story must be a prefix of the selected watch. Divergent paths can be compared after both endings are public. Use the original ending as the earlier file and the second ending as the selected file. Matching public snapshots cannot certify that two files came from the same private save.

This is a local handoff using the Ladyness CLI. The generated profile has no model, credentials or remote tools. Drafts remain unreviewed. A saved study persists after live access is revoked. Share only the intended data with any external model.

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

The server commits the order, spent revision, retry receipt and grant decision evidence together. The worker uses lo-policy-journal to identify the policy, schemas, worker source and locked dependencies by a content digest. An owner can open **Journal → Inspect this decision** on the live board to see which investigation succeeded, which policy applied and how many investigations remained at that point. The digest identifies a build input set. It grants no access. Delegates, observer snapshots and historical seeks omit this record. It checks read access before returning an old receipt. A missing, failed or malformed worker response blocks delegated access. Starting without `--pdp` disables grants for that run. Existing grants persist across restarts, so use **Revoke** for permanent withdrawal.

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

In the Ballot phase, use this command when there is no `view.council`. Use exactly one call per observed case. Allowed guesses are `Natural`, `Accidental`, `Hostile` and `null` for unsure.

```json
{"Ballot":{"present":true,"calls":["Accidental",null]}}
```

When a new solo Kessel Glen Trail day discloses `view.council`, use the public `subject` and the following combined command in the Ballot phase. It locks the verdict and the attribution together.

```json
{"Testify":{"present":true,"calls":["Accidental",null],"testimony":{"subject":"marta-millford","verdict":"Inquire","citations":["konrad","elsi"]}}}
```

Choose `Clear`, `Inquire` or `Charge`. Use each disclosed source ID at most once. The empty list is valid. Only cite `register` if you spent an order on the listed `CheckRegister` action during hour three. A witness and an independent record confirming that account support a decisive verdict. A missing register or passage alone leaves the inquiry open. The observer remains read-only. Investigator grants cover only `Investigate`.

Only after lock does the adapter return scores for previous forecasts. Each score is the sum of squared deviations from a one-hot truth in basis points. Divide by 100,000,000 for the Brier score. Lower is better. These self-selected reports are unranked, kept only for this process and cleared on a new seat. Tool replies never include the private seed, journal or bearer token.
