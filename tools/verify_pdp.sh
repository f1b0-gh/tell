#!/usr/bin/env bash
# Verify optional local authorization without adding Dogwood to the game build.
set -euo pipefail
cd "$(dirname "$0")/.."
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}"
manifest=tools/pdp/Cargo.toml
cargo fmt --manifest-path "$manifest" --check
cargo clippy --locked --manifest-path "$manifest" --all-targets --no-deps -- -D warnings
cargo test --locked --manifest-path "$manifest"
cargo build --locked --manifest-path "$manifest"
cargo build --locked --manifest-path "$manifest" --example demonstrator
export TELL_PROBE="$CARGO_TARGET_DIR/debug/examples/demonstrator"
cargo build --release --locked --bin table
export TELL_PDP="$CARGO_TARGET_DIR/debug/tell-pdp"
export TELL_ENGINE="$CARGO_TARGET_DIR/release/table"
uv run --locked python -B tools/test_pdp.py
uv run --locked python -B tools/test_demonstrator.py
