#!/usr/bin/env bash
# Stream private decision rows through the analyzer. Only aggregate results survive.
set -euo pipefail
cd "$(dirname "$0")/../.."
range=${1:?usage: run.sh START..END}
for mode in mystery trail; do
    for pack in valley test-basin; do
        cargo run --quiet --locked --release -p tell-host --bin experiment -- "$pack" "$mode" "$range" |
            uv run --locked python -B tools/experiment/analyze.py "$range"
    done
done
