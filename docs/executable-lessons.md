# Checking the supported game with Atka

The [Kessel Glen specification](../web/tests/lesson/glen.md) contains spoilers. It covers the solo Trail game, including The Second Arrow. The [field guide](http://127.0.0.1:8859/guide/#watch-checks) shows the current result without revealing the findings. The [receipt](../web/tests/lesson/checked.json) records the inputs to all seven Glen examples and the two separate Valley previews.

| Start | What the examples require |
| --- | --- |
| Learn | Compare both routes. Track the changing estimate of a natural fire. Spend the last two orders in all six possible sequences, reject the third job and branch to protect the mill or wait. |
| Play | Reconstruct the fresh browser day from its saved seed. On a fixed day, compare survival through dusk with an early defeat. Replay both endings. |
| Investigate | Reproduce the outgoing watch from ordinary orders. Test an alibi, an independent identification, an ambiguous sighting and a missed courier. Trace the register back to the charge. |
| Investigate · [One order left](demonstrator.md#one-order-left) | Start at decision 8. Spend the last order on the barrier or the register. Reject a second order. Hand over to the same response policy and check the vote, crew losses and replay for each ending. |

Each of the four council paths checks all three verdicts against all eight subsets of the three citable sources. That makes 96 combinations, including 12 inadmissible attempts to cite an unseen register. Duplicate and invented citations must also fail. Changing the vote can change the council’s decision. The opponent, the fire’s origin and the person responsible must remain the same for that day.

Two of these council paths also reproduce [the courier comparison](demonstrator.md). Both use the same opening, the same recommendation and the same public prior. The driver checks the three reading probabilities, expected losses, break-even price and zero-value control before committing. It checks the accuracy and support of each recommendation after the vote. The Inspector links the verified build to the guide without showing the private answers. Changes to the information model, either replay, the compiled story source, UI code or tracked proof inputs invalidate the checked receipt.

The additional `arrow.last-order` example checks a separate pair of endings. It verifies the decision where each ballot opens and confirms that the relief watch leaves testimony to the player. Both branches must replay and rewind to exactly the same state at decision 8. The [offline test](../web/tests/offline.mjs) also drops the reply after the handover commits and retries in a new worker.

The [watch adapter](../web/tests/lesson/watch.mjs) opens the selected game in an isolated Chromium context and checks the actual IndexedDB room against Rust. The two alternate investigations use fixed days from Play. To compare the commands it executes each request on the native host, then replays the requests in the browser’s dedicated solo worker with the deployed WebAssembly binary and the production [WASI bridge](../web/src/game/table.js). A digest covers the complete sequence of JSON replies, including rejections. The adapter checks the game state directly. The separate [interaction tests](../web/tests/second-arrow.mjs) exercise the controls, citations and mobile layout.

These are selected paths through a deterministic game. They do not exhaust all seeds, possible command histories or experiments. The standard of evidence also has [direct Rust proofs](formal-v2.md#direct-rust-proofs).

## Valley practice

The [practice article](../web/knowledge/practice.md) asks which approach to I3 is safer.
For Valley, Trail, seed 4, hour one, the head scout sees 10% injury risk from H3 and
30% from I2. The check compares the two previews before any order is committed. It
doesn't measure how often injuries happen across seeds.

## Repeat the checks

Follow the [browser setup](running.md#play-in-the-browser) and run these commands from
Tell's root with Node 26 LTS, Chrome or Chromium and Rust's `wasm32-wasip1` target installed.

```sh
npm ci --prefix web --ignore-scripts
npm --prefix web run build
npm --prefix web run test:lesson
```

CI runs both reviewed adapters. For Valley, the [preview adapter](../web/tests/lesson/preview.mjs)
starts a fresh game for each row. It compares the initial saved room to the native room, selects I3, Close,
responder zero and the specified approach, then reads the displayed percentage.
All four order markers must remain, the saved room must match exactly, and the journal
must still be empty. No live room, API credentials or network service is needed.
This command checks the committed result and cannot issue a new one.

## Run native Atka

The [web checker](../vendor/astrok-testing/examples.mjs) is an exact copy of
[AstroK’s examples entry](https://github.com/f1b0-gh/astrok/tree/main/packages/testing)
with the Atka profile change. The published `@astrokjs/testing@0.2.0-beta.1`
cannot check this profile. Keep the checker in the implementation inventory
until the updated entry ships. When switching back to the package, review
the dependency lock and record the lesson again.

Use the native `atka-promise` CLI from [Promise](https://github.com/f1b0-gh/promise)
with the `atka-native/1` report format and its matching web runner. The CLI is an
optional maintainer tool. Build it from the Promise workspace with
`cargo build --locked -p atka-promise --bins`. Put it on PATH or set `ATKA_PROMISE` to its absolute path. Set
`CHROME` to your browser executable if it differs from `/usr/bin/google-chrome`.
Install the runner once into a new private directory.

```sh
export ATKA_ASSETS="$PWD/local/atka-assets"
mkdir -p local
"${ATKA_PROMISE:-atka-promise}" install-assets --output "$ATKA_ASSETS"
npm ci --prefix "$ATKA_ASSETS" --ignore-scripts
"${ATKA_PROMISE:-atka-promise}" doctor --target web --node "$(command -v node)" --browser "${CHROME:-/usr/bin/google-chrome}"
npm --prefix web run verify:lesson
```

The [verification script](../web/verify-lesson.mjs) builds the site and native engine,
serves the site on a temporary loopback port and runs Atka's web target. The two
Markdown documents are copied byte for byte beside an [OKF 0.2 index](../web/tests/lesson/index.md).
Each binding receives only the declared input. The verifier retains the expected result.
Only trusted code chooses the binding, program and origin. Run this on a reviewed checkout.
Private reports and traces stay under ignored `local/atka/`. The guide works without
the CLI, its assets, a sibling checkout or access to private reports.

## Review a change

1. Review the expectations in the Glen cases and the Valley table. The
   [Tell profile](../web/src/lesson.mjs) requires coverage for each featured start.
   A change to the specification, article, index or binding declaration
   requires `npm --prefix web run baseline:lesson`. Inspect the change to
   [lo-spec.lock.json](../web/tests/lesson/lo-spec.lock.json) before continuing.
2. Check the Rust and browser changes and the adapter. If `response.rs` changed, point
   the source revision in the profile at a commit containing those bytes. Recording
   needs that commit in local Git history. Tree-sitter locates the Rust `risk` function.
3. Run `npm --prefix web run record:lesson`. Only a passing native run with matching
   observations can refresh [checked.json](../web/tests/lesson/checked.json). The script
   rebuilds the guide and checks that the result appears. Review the receipt and run
   the browser suite before committing.

Astrok checks the complete case list, declared bindings, source lines, observations
and file digests. The adapter declares an implementation fingerprint covering the Rust
sources and manifests, Glen and Valley rules, the authored council scene, frontend code and dependency locks. The npm lockfile
includes the registry URL and integrity hash of each Astrok package. An update to any of
these inputs withholds both results on the next build and shows a review notice. CI rejects an outdated result. The receipt is an unsigned record of reviewed
inputs. Its digests cannot authenticate the person or machine that ran the checks.

The [Aeneas and Lean checks](formal-v2.md#direct-rust-proofs) have their own inputs
and scope. The guide's proof trail follows `percent_hit`. The two injury percentages
are executable examples for a single opening.
