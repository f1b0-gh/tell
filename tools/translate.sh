#!/usr/bin/env bash
# Extract directly from the production library with the matching Charon release.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
mode=${1:---check}
if (( $# > 1 )) || [[ $mode != --check && $mode != --write ]]; then
    echo 'usage: tools/translate.sh [--check|--write]' >&2
    exit 2
fi
tag=nightly-2026.12.17-ab0f217
archive=1fdbe34716043b274498bd8d565b42394826fbc1f18450156039f16214e1b2e0
scratch=$(mktemp -d "${TMPDIR:-/tmp}/tell-translate.XXXXXXXX")
trap 'rm -rf -- "$scratch"' EXIT
echo "Translation scratch $scratch" >&2
tools=${AENEAS_BIN:-"$scratch/bin"}
if [[ -z ${AENEAS_BIN:-} ]]; then
    [[ $(uname -sm) == 'Linux x86_64' ]] || { echo 'The pinned release needs Linux x86_64.' >&2; exit 1; }
    curl -fsSL --retry 3 "https://github.com/AeneasVerif/aeneas/releases/download/$tag/aeneas-linux-x86_64.tar.gz" -o "$scratch/tools.tgz"
    echo "$archive  $scratch/tools.tgz" | sha256sum --check
    mkdir "$tools"
    tar -xzf "$scratch/tools.tgz" -C "$tools" aeneas charon charon-driver rust-toolchain
fi
tools=$(cd "$tools" && pwd)
(cd "$tools" && sha256sum --check "$root/lean/rust/toolchain.sha256")
roots=(
    spot::landing spot::scheduled spot::shift_budget orders::lead
    opponent::priority briefing::reading briefing::opening_chance briefing::opening_intensity
)
args=()
for symbol in "${roots[@]}"; do args+=(--start-from "crate::$symbol"); done
(
    cd crates/sim
    export CARGO_TARGET_DIR="${CHARON_TARGET_DIR:-$scratch/target}"
    "$tools/charon" cargo --preset=aeneas --sysroot default "${args[@]}" \
        --dest-file "$scratch/tell_sim.llbc" -- --locked --lib
)
"$tools/aeneas" -backend lean -sequential -no-progress-bar -dest "$scratch" "$scratch/tell_sim.llbc"
if [[ $mode == --write ]]; then
    cp "$scratch/TellSim.lean" lean/rust/TellSim.lean
else
    diff -u lean/rust/TellSim.lean "$scratch/TellSim.lean"
fi
