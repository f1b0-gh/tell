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
translate_crate() {
    local package=$1 module=$2
    shift 2
    local symbol llbc="$scratch/$module.llbc"
    local -a args=()
    for symbol in "$@"; do args+=(--start-from "crate::$symbol"); done
    (
        cd "crates/$package"
        export CARGO_TARGET_DIR="${CHARON_TARGET_DIR:-$scratch/target}"
        "$tools/charon" cargo --preset=aeneas --sysroot default "${args[@]}" \
            --dest-file "$llbc" -- --locked --lib
    )
    "$tools/aeneas" -backend lean -sequential -no-progress-bar -dest "$scratch" "$llbc"
    if grep -Eq '^[[:space:]]*(axiom|opaque)\b' "$scratch/$module.lean"; then
        echo "Unsupported definition in $module.lean" >&2
        exit 1
    fi
}

translate_crate core TellCore spend
translate_crate mechanics TellMechanics \
    spot::landing spot::scheduled spot::shift_budget evidence::lead \
    council::warranted response::percent_hit opponent::priority briefing::reading \
    briefing::opening_chance briefing::opening_intensity

for module in TellCore TellMechanics; do
    if [[ $mode == --write ]]; then
        cp "$scratch/$module.lean" "lean/rust/$module.lean"
    else
        diff -u "lean/rust/$module.lean" "$scratch/$module.lean"
    fi
done
