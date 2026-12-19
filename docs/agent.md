# Tell local practice agent

Run the loopback server with `python3 tools/serve.py`. Start `python3 tools/agent.py` as a stdio MCP server in the same checkout. Both accept `--port`. Each adapter process holds a single seat in memory. Give an agent only the protocol connection. A local operator with file access can read the private database.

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
