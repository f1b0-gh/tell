#!/usr/bin/env bash
# Run from any directory. Keep normal Cargo and Lake caches for incremental runs.
set -euo pipefail
cd "$(dirname "$0")/.."
export PYTHONDONTWRITEBYTECODE=1
uv run --locked python tools/check_layers.py
uv run --locked python tools/check_libara.py
cargo fmt --all --check
cargo clippy --locked -p tell-core -p tell-mechanics -p tell-sim -p tell-host --features formal --lib --bins --no-deps -- -D warnings
cargo test --locked --workspace --features formal
cargo test --locked --offline --all-features --manifest-path vendor/libara/Cargo.toml
uv run --locked python tools/check_decision.py
uv run --locked python tools/experiment/test_analyze.py
uv run --locked python tools/experiment/test_depth.py
uv run --locked python tools/oracle/compare.py
axioms=$(cd lean && lake env lean Check.lean)
printf '%s\n' "$axioms"
if grep -q 'sorryAx' <<< "$axioms"; then
    echo "Unexpected proof placeholder" >&2
    exit 1
fi
cargo build --release --locked --bin table --bin tell --bin dst
target=$(cargo metadata --locked --no-deps --format-version 1 | uv run --locked python -c 'import json,sys; print(json.load(sys.stdin)["target_directory"])')
export TELL_ENGINE="$target/release/table"
uv run --locked python tools/test_serve.py
uv run --locked python tools/test_agent.py
uv run --locked python tools/test_observer.py
for journal in fixtures/replay/{v1,v2,v3,v4}.json; do
    "$target/release/tell" replay "$journal"
done
for journal in fixtures/replay/{v5,v5-missed}.json; do
    "$target/release/tell" replay "$journal" --pack glen
done
"$target/release/dst" --seeds 0..10 --scenario mystery
"$target/release/dst" --stress --packs valley,glen,ridge,test-basin,wildfire,network,frontier,climate --seeds 0..3 --scenario trail
