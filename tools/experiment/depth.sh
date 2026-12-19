#!/usr/bin/env bash
# Six policies per seed. Stream the private game rows straight to the analyzer.
set -euo pipefail
cd "$(dirname "$0")/../.."
range=${1:?usage: depth.sh START..END}
for mode in mystery trail; do
    for pack in valley test-basin; do
        cargo run --quiet --locked --release --bin experiment -- "$pack" "$mode" "$range" --depth |
            uv run --locked python -B tools/experiment/depth.py "$range"
    done
done
