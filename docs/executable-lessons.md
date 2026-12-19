# Checking the practice lesson

The [practice article](../web/knowledge/practice.md) asks which approach to I3 is safer.
For Valley, Trail, seed 4, hour one, the head scout sees 10% injury risk from H3 and
30% from I2. The check compares the two previews before any order is committed. It
doesn't measure how often injuries happen across seeds.

## Repeat the checks

Follow the [browser setup](../README.md#verify-the-rules) and run these commands from
Tell's root with Node 26 LTS, Chrome or Chromium and Rust's `wasm32-wasip1` target installed.

```sh
npm ci --prefix web --ignore-scripts
npm --prefix web run build
npm --prefix web run test:lesson
```

CI runs the same [adapter](../web/tests/lesson/preview.mjs) as lo-spec. It starts a
fresh native game for each row and opens the offline solo game in an isolated Chromium
context. It compares the initial saved room to the native room, selects I3, Close,
responder zero and the specified approach, then reads the displayed percentage.
All four order markers must remain, the saved room must match exactly, and the journal
must still be empty. No live room, API credentials or network service is needed.
This command checks the committed result and cannot issue a new one.

## Run native lo-spec

Use the native [Promise lo-spec CLI](https://github.com/f1b0-gh/promise/tree/main/crates/lo-spec)
with the `lo-spec-native/1` report format and its matching web runner. The CLI is an
optional maintainer tool. Put it on PATH or set `LO_SPEC` to its absolute path. Set
`CHROME` to your browser executable if it differs from `/usr/bin/google-chrome`.
Install the runner once into a new private directory.

```sh
export LO_SPEC_ASSETS="$PWD/local/lo-spec-assets"
mkdir -p local
"${LO_SPEC:-lo-spec}" install-assets --output "$LO_SPEC_ASSETS"
npm ci --prefix "$LO_SPEC_ASSETS" --ignore-scripts
"${LO_SPEC:-lo-spec}" doctor --target web --node "$(command -v node)" --browser "${CHROME:-/usr/bin/google-chrome}"
npm --prefix web run verify:lesson
```

The [verification script](../web/verify-lesson.mjs) builds the site and native engine,
serves the site on a temporary loopback port and runs lo-spec's web target. One adapter
observes both the native engine and the browser's WebAssembly engine. The original article
is copied byte for byte beside a small [OKF 0.2 index](../web/tests/lesson/index.md).
Only trusted code chooses the binding, program and origin. Run this on a reviewed checkout.
Private reports and traces stay under ignored `local/lo-spec/`. The guide works without
the CLI, its assets, a sibling checkout or access to private reports.

## Review a change

1. Review the expectations in the marked table. The two IDs, opening, columns and
   binding form a narrow [Tell profile](../web/src/lesson.mjs). Expand it deliberately
   when adding new cases. A change to prose, the index or the binding declaration also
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
sources and manifests, Valley rules, frontend code and dependency locks. The npm lockfile
includes the registry URL and integrity hash of each Astrok package. An update to any of
these inputs hides the checked answer on the next build and shows a review
notice. CI rejects an outdated result. The receipt is an unsigned record of reviewed
inputs. Its digests cannot authenticate the person or machine that ran the checks.

The [Aeneas and Lean checks](formal-v2.md#direct-rust-proofs) have their own inputs
and scope. The guide's proof trail follows `percent_hit`. The two injury percentages
are executable examples for a single opening.
