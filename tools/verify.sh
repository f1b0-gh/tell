#!/usr/bin/env bash
# Run from any directory. Keep normal Cargo and Lake caches for incremental runs.
set -euo pipefail
cd "$(dirname "$0")/.."
cargo fmt --all --check
cargo clippy --locked -p tell-sim -p tell-host --features formal --lib --bins --no-deps -- -D warnings
cargo test --locked --workspace --features formal
python3 tools/check_decision.py
python3 tools/oracle/compare.py
axioms=$(cd lean && lake env lean Check.lean)
printf '%s\n' "$axioms"
if grep -q 'sorryAx' <<< "$axioms"; then
    echo "Unexpected proof placeholder" >&2
    exit 1
fi
cargo run --quiet --locked --release --bin tell -- replay fixtures/replay/v1.json
cargo run --quiet --locked --release --bin dst -- --seeds 0..10 --scenario mystery
