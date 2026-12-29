# The courier’s hour

Would you spend one of three remaining orders to check Marta’s alibi?

Gessler’s men want a name. Konrad and Elsi place Marta an hour’s walk apart at the same bell. You are responsible for the villages too. Before sending a runner, pick a job you could do instead.

[Start at decision 6](https://f1b0-gh.github.io/tell/solo/#example=courier). This shortcut plays the first six ordinary orders of **Investigate**. It creates a local solo watch. You can play through dusk without opening the Inspector, connecting a policy service or using a model.

For a first-time player, use the [observation sheet](#first-time-player-observation-sheet) before reading the walkthrough.

## How Tell works

Choose **Tell → How Tell works** or [start the practice game](https://f1b0-gh.github.io/tell/solo/#how-it-works). This opens a fresh solo watch at the [last order](#one-order-left).

Use the top bar to switch between **Map**, **Journal** and **How Tell works**. The two reading pages share the same hour and decision slider. Rewind in **Journal**, then choose **How Tell works → Evidence** to see which links were available then. Select **Map** to return to the board. **Hide “How Tell works” for this game** removes that view and keeps your orders.

### Your game

| Topic | Try it | What to look for |
| --- | --- | --- |
| Orders | Set the price of one order to 1, then 3. Switch to an uninformative record. Preview either job. | libara calculates the break-even price from the public estimate and a teaching model. Only confirmation spends the order. |
| Evidence | Select the charge and follow a witness link. Check the register on the map, then return to **How Tell works → Evidence**. Go back one decision and forward again. | Rust exposes only the OKF relationships available at each step. An allegation and its supporting evidence are distinct. Save the latest snapshot for an optional [Ladyness study](agent.md#practice-with-ladyness). |
| Replay | Choose **Replay and compare**, then expand the links to the specification, Rust rule and Lean theorems. | The Astrok worker replays the saved prefix. Atka tests selected paths in two engines. Aeneas and Lean cover the council’s justification rule. Each check has a different scope. |

### Test room

| Topic | Try it | What to look for |
| --- | --- | --- |
| Permissions | Grant access, try the register and testimony, investigate, then revoke and retry. | lo-pdp evaluates Dogwood’s grant window and budget. Tell limits the command type. Only a successful investigation uses the allowance. lo-policy-journal supplies the policy digest. |
| Lost reply | Follow the same investigation through **Drop the reply → Restart server → Retry same request**. | The SQLite receipt and grant debit survive a server restart. The retry returns the saved response. The lo-sim probe checks the sequence. |

### Recorded and fresh experiments

**Permissions** and **Lost reply** share [one recorded run](../web/src/game/grant-trace.json) from a separate room at the courier’s hour. The controls step through observations. They never delegate your own orders. You can explore the recording offline.

After the browser setup, run the following command for a new experiment.

```sh
npm --prefix web start -- --demo
```

Select **Run locally** under either test room topic. The button requests the full experiment from the loopback server without a game payload or credentials. The [runner](../tools/demo.py) creates a disposable room, uses real HTTP requests, closes the connection after SQLite commits, reopens the database on a new server and retries the same request. It also checks that revocation blocks a retry and a new investigation. The browser replaces the recording only if all seven observations and the policy digest match. A failure leaves the previous result visible with an explanation.

The standard server omits this endpoint. The `--demo` flag is independent of `--pdp`, which enables delegation in live player rooms. The local run exercises a lost reply and a clean server restart. It makes no claim about power failure. Use `tools/verify_pdp.sh` to compare the recording with a fresh run outside the browser. After the web build, `node web/tests/demo-live.mjs` runs the [complete browser check](../web/tests/demo-live.mjs) with the real local host, both endings and a final check that no live rooms were created.

## One order left

[Jump to decision 8](https://f1b0-gh.github.io/tell/solo/#example=last-order) to try the same opening orders on a different day (seed 3477692). The scout has used two orders to reach Pine Wood and check Pine End. The village is clear, so you can build a barrier there. The courier leaves this hour with the register. **You have one order left.**

1. Select **Pine End · E2** and **North Gate · D2** on the map. Preview both jobs for free. Read the witnesses in the Journal, then confirm one order.
2. Select **Hand over until the vote**. The relief watch spends the remaining hours scouting and fighting fires. Each move appears in your replay. You can also choose **End hour** and play on yourself.
3. Give your own answers at the ballot and cite the sources you trust. After locking the ballot, choose **Try another order**. This saves the first ending and returns you to the same decision in a new watch.
4. Take the other job, hand over again and give the same recommendation. Choose **Compare both endings**. What happened to Pine End? Which recommendation could you defend?

<details>
<summary>Reproduce the two checked endings · contains spoilers</summary>

On both runs choose **Yes** for opponent, leave fire causes **Unsure**, choose **Clear Marta** and cite **Elsi**. Also cite the register when available.

| Last order | Decisions played by the relief watch | Crew lost | Villages lost | Council judgment |
| --- | --- | ---: | ---: | --- |
| Check register | 10–32 | 2 | 1 (Pine End) | Accurate and supported |
| Build barrier | 10–30 | 2 | 0 | Accurate and unsupported |

The watches diverge at decision 9. Without the barrier, an accidental fire breaks out at Pine End at the end of hour four. The relief watch fails to contain it in two attempts and reports the village lost in hour eight. With the barrier, Pine End stays clear.

Both watches survive. The same Rust policy responds to the conditions on each path. A barrier halves the risk of an accidental fire in the Glen. It saves the village on [this day](../web/tests/lesson/glen.md#one-order-left).

</details>

## Five-minute walkthrough

1. **Find the disagreement.** At hour three, open **Journal**. Read the disputed charge and the accounts of Konrad and Elsi. To play the lead-in yourself, start at [Investigate](https://f1b0-gh.github.io/tell/solo/#example=investigate), contain Watchtower at C3 with Ranged, investigate the fire there and end hour two.
2. **Make the trade-off.** On the map, select North Gate at D2 and preview the register. Three orders remain. No entry has been read. Name an alternative use for one order. End the hour and the courier leaves with the book.
3. **Try the Inspector.** Choose **Journal → Inspect this decision**. Compare the three possible readings. Set the cost of one order to 1, then 3 loss units. Switch to the uninformative record. None of these choices changes the watch. Close the Journal, select the gate and confirm **Check register**.
4. **Follow the new evidence.** At decision 7, two orders remain. Open the Inspector and follow a link to a witness. Step back to decision 6 and forward to 7 to see when the link became available. Return to the latest decision before continuing.

<details>
<summary>Finish both replays and compare the judgments · contains spoilers</summary>

5. **Lock the first ballot.** To match the fixture exactly, use **End hour** until the ballot opens. This deliberately holds the remaining orders unused. Choose **Yes** for opponent, leave all causes **Unsure**, choose **Clear Marta**, cite **Elsi** and **the register**, then **Lock ballot**. Read the council judgment.
6. **Let the courier leave.** Select **Revisit the courier’s hour → Branch from here**. At decision 6 end the hour without sending the runner. Continue ending hours until dusk. Repeat the same answers and recommendation, citing only Elsi. The register is unavailable.
7. **Compare.** In the new ending, open **Journal → Inspect this decision**. Both judgments are accurate. Only the first has independent support. The first different command is at decision 7 in hour three. The second account has lost the register’s support for Elsi and its challenge to Konrad. Rewind to 6 and neither ending is visible.

The [18-command original](../fixtures/replay/v5.json) and [17-command branch](../fixtures/replay/v5-missed.json) contain the private replay data needed by Rust. Keep them out of adviser inputs. The solo worker remembers the parent locally and only compares two disclosed endings. A missing original leaves ordinary play and replay available.

</details>

## Where the estimate comes from

The [versioned teaching model](../packs/glen/information.json) assigns hypothetical losses to Clear, Charge and Inquire. It assumes a one-in-two chance of responsibility given arson. In **The courier’s hour**, the public arson estimate at decision 6 is 80.96%, giving a prior of 40.48% for responsibility. In **One order left**, the prior at decision 8 is 44.055%. These are separate questions. The calculation has no access to the private cause, the person responsible or the entry in the book.

| Possible reading | Probability in The courier’s hour | Least expected loss under these assumptions |
| --- | ---: | --- |
| Alibi | 39.68% | Clear |
| Identification | 26.99% | Charge |
| Passage | 33.33% | Inquire |

With no check, Inquire has expected loss 3. Adapting to the reading lowers expected loss to 1 before paying for the runner. The break-even cost is **2 loss units**. At 1, reading the book saves 1 on average. At 3, keeping the order saves 1. An uninformative record changes nothing and is worth zero. The [Rust calculation](../crates/host/src/bin/table/information.rs) uses exact ratios from libara and preserves ties. The interface rounds for display. Only choosing an explicit price converts an order into loss units. The council’s citation rules, remaining orders and safety score are independent of this example.

## What to verify

Run from the repository root with the [browser dependencies](running.md#play-in-the-browser) installed. The two replay commands print the endings.

```sh
cargo run --release --locked --bin tell -- replay fixtures/replay/v5.json --pack glen
cargo run --release --locked --bin tell -- replay fixtures/replay/v5-missed.json --pack glen
cargo build --locked --release --bin table
cargo test --locked --bin table
cargo test --locked --test table relief_replays_the_response_policy_but_never_votes
TELL_ENGINE="$PWD/target/release/table" uv run --locked python -B tools/test_serve.py RoomTest.test_offline_handover_is_not_a_room_operation
npm --prefix web test
npm --prefix web run test:lesson
npm --prefix web run test:e2e
npm --prefix web run test:offline
node web/tests/scene-edit.mjs
```

| Step | Check | Scope |
| --- | --- | --- |
| D1 | [Edit an OKF relationship](../web/tests/scene-edit.mjs) | Rebuild native and WebAssembly hosts in a disposable copy. Change Konrad’s relationship, keep the same journal, then reject a link to the still-hidden register. |
| D2 | [Compare two sealed readings](../web/tests/wasm.test.mjs) | Seeds 414 and 994 produce identical public histories after ending two hours. Checking the book gives different readings. The estimates and previews before checking must agree. |
| D3 | [Use the Journal on a narrow phone](../web/tests/second-arrow.mjs) | Preview without writing, inspect 6 and 7, branch, reload and rewind. A [Ladyness study](agent.md#practice-with-ladyness) compares exported public snapshots and cites added or withdrawn evidence. |
| D4 | [Lose the reply](../tools/test_demonstrator.py) | A lo-sim trace drives a real HTTP and SQLite test. Drop the reply after commit, restart the room service on the same database, retry the same request and verify one receipt, command and debit. Separate transaction tests abort each receipt write. This covers a lost reply and service restart, without simulating a power failure. |
| D5 | [Delegate one investigation](agent.md#delegate-investigations) | The live owner can inspect a successful order, its policy digest and remaining allowance. Reject a register check and testimony, then revoke access and refuse both retry and new work. |
| D6 | [Repeat the executable cases](executable-lessons.md) | Compare native Rust with the deployed browser worker, including the two recommendations. Astrok withholds checked status on changed inputs. [Lean](formal-v2.md#direct-rust-proofs) covers the translated justification rules. UI, information prices, storage and replay have separate tests. |
| D7 | [The empty ferry](story-scenes.md#reuse-review) | A second dispute tests the same interpreter, using different people, places, finding and verdict. It is an authoring fixture. |
| D8 | [One order left](#one-order-left) | Preview both orders, spend one, hand over and vote. Compare both endings on phone and desktop. [Drop the reply offline](../web/tests/offline.mjs) and recover the same ballot with no vote cast. The live room rejects the handover. |
| D9 | [How Tell works](#how-tell-works) | Switch full-page views at the same decision, keep later evidence hidden on rewind, replay without a write, verify the separate test room and keep the watch when hiding the view. |

### Optional live room and research checks

For live play start `npm --prefix web start -- --pdp` and open the server root. Use a separate solo room and follow the [grant instructions](agent.md#delegate-investigations). Only the owner sees permission history in the Inspector after a successful delegated order. Earlier saves without decision evidence have no such record. The Inspector shows no credentials.

```sh
tools/verify_pdp.sh
TELL_PDP="${CARGO_TARGET_DIR:-$PWD/target}/debug/tell-pdp" npm --prefix web run test:e2e
```

The optional [Rust probes](../tools/pdp/examples/demonstrator.rs) use lo-sharedlog to accumulate newly disclosed graph nodes. The test compares the result with a full replay at all 37 positions, including both initial states. A deliberately corrupted reconstruction must fail. The lo-parser-json probe checks size, depth and duplicate keys on both graph sources. Tell still validates their meaning. These probes stay outside normal gameplay. To include the local Ladyness process in the first command, build the guide and put `ladyness` on PATH. The snapshot comparison runs without it.

## First-time player observation sheet

**Status — no human observations recorded.** Store one sheet per participant under ignored `local/`. Keep answers separate from automated evidence and from the [Valley pilot](roadmap.md). Use a fresh browser session. Give the player only the [courier link](https://f1b0-gh.github.io/tell/solo/#example=courier) and ask them to decide what to do before the end of the hour. Leave the Inspector closed. Record spontaneous actions and any help given.

For the shorter exercise, give a fresh participant only the [one-order link](https://f1b0-gh.github.io/tell/solo/#example=last-order). Record which start they used. Observe whether they discover the second ending unaided. After both runs, ask what changed for Pine End and for Marta.

| Record | Player’s own words or observed action |
| --- | --- |
| Anonymous session, build, viewport and any assistance | |
| First action and the order they chose | |
| What did you give up by doing that? | |
| Which clue changed your plan? | |
| Does evidence of arson tell you who was responsible? | |
| After opening the Inspector, what would you revise? | |
| After playing both endings, why might the same verdict deserve a different judgment? | |

Count an explanation as unassisted only if the player can describe the available evidence, a displaced action and why the two judgments differ without being given the answer. Record uncertainty and failed attempts too.
