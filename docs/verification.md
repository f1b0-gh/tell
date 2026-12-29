# Verify the rules

Run commands from the repository root. See [local setup](running.md#play-in-the-browser) for the web and Rust dependencies. The [public evidence page](https://f1b0-gh.github.io/tell/evidence/) describes the scope of each check.

## Gameplay and proofs

```sh
cargo test --locked --workspace
tools/verify.sh
```

The full script also needs Bash, uv and Lean via elan with [the pinned version](../lean/lean-toolchain). It checks formatting, production Clippy, the [vendored libara package](../vendor/README.md), Rust and Python tests, Lean theorems, Rust and Lean trace agreement, the local server and agent, all five journal versions and simulation checks.

Run `tools/verify_pdp.sh` to check the optional local policy worker, delegated orders, retries and revocation.

For direct checks of Rust gameplay functions, [install the pinned Charon toolchain](formal-v2.md#direct-rust-proofs) and run `tools/verify_rust.sh`. This regenerates the Aeneas translation and checks the proofs against Tell’s Lean model.

Open [How we check the rules](https://f1b0-gh.github.io/tell/evidence/) to follow the v5 council rule from Rust through Aeneas to the Lean theorems for clearing Marta, supporting the charge and requesting a hearing. Each link points to the revision that produced the axiom report.

After installing the web dependencies, run `npm --prefix web run verify:proof` to repeat the direct checks and compare the separate [v4 response record](../web/src/verified.json). See [updating a source reference](formal-v2.md#updating-a-source-reference) when a proof input changes.

The [executable specification](executable-lessons.md) compares Chromium and native Rust across Learn, Play and The Second Arrow. It checks scarce orders, survival, defeat, all 96 combinations of council evidence and verdict, and replay. The [Glen cases](../web/tests/lesson/glen.md) contain spoilers. Two separate Valley cases check the injury previews. CI repeats all nine examples with `npm --prefix web run test:lesson`. Changes to a verified input withhold the result until Atka checks it again.

## Browser tests

For the browser suite, build the release engine and the frontend. Use Node 26 LTS and a locally installed Chrome or Chromium. Set `CHROME` to the executable if needed.

The site tests also build a [Rust static host fixture](../crates/host/examples/static_manifest.rs) and compare it with the Node launcher on a prefixed build. Both use the same deployment manifest. The fixture accepts trusted, local test builds and serves static files only.

```sh
cargo build --locked --release --bin table
npm ci --prefix web --ignore-scripts
rustup target add wasm32-wasip1
npm --prefix web run build
npm --prefix web test
npm --prefix web run test:lesson
npm --prefix web run test:e2e
```

For the Pages edition, run the [file server test](running.md#build-and-deployment).

## Mobile and offline play

Use Node 26 for the WebKit installer and both mobile test suites. The installer uses the Playwright version pinned in the web lockfile. CI runs on Ubuntu 24.04.

```sh
node web/node_modules/playwright-core/cli.js install --with-deps webkit
npm --prefix web run test:mobile
npm --prefix web run test:offline
```

The [touch tests](../web/tests/mobile.mjs) use Chromium and WebKit emulation and verify a solo order and reload after stopping the server. The [engine comparisons](../web/tests/wasm.test.mjs) check native and WebAssembly responses across packs and scenarios. The [offline test](../web/tests/offline.mjs) installs Tell under `/training/` in Chromium and exercises a lost reply, conflicting tabs, branching and an upgrade while the live API is unavailable. A real device must reach the same host over a secure connection. The default loopback server is local to the device running it.

The [guide search](../web/src/search.js) uses Astrok's local matcher for small indexes. Larger public indexes use a dedicated worker only after someone searches. If the worker is blocked, the guide still offers ordinary links. Search receives public text and a query. The host remains responsible for room commands and authorization.

Set `TELL_PDP=1` for revocation coverage in the browser and mobile tests. The mobile suite also injects a larger public index, checks dialog accessibility with axe-core and verifies receipt recovery against the room journal.

## Browser exploration

For bounded Chromium exploration, run `npm --prefix web run test:explore` after building the release engine and web client. The [Bombadil specification](../web/tests/tell.bombadil.ts) uses a fresh loopback database with policy enforcement. It compares the two I3 previews, opens help, checks access in an independent practice room and confirms a single effect in the original room. Set `SECONDS_LIMIT=30` for a longer run or `INJECT_FAULT=1` for the extra-order negative control. A missed required action or detected fault fails the run.

Private reports stay in ignored `local/exploration/`. Pass an absolute trace path in `REPLAY` or `SHRINK` to repeat or minimize a failure with the same fault setting. Each attempt keeps its own trace. The accompanying `claims.json` records browser observations for the [practice article](../web/knowledge/practice.md). Formal evidence and simulation checks have separate scopes.
