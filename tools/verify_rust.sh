#!/usr/bin/env bash
# The normal Lean replay oracle needs only core Lean. This stronger check also
# requires the pinned Aeneas backend and Rust nightly with rustc-dev.
set -euo pipefail
cd "$(dirname "$0")/.."
tools/translate.sh --check
cd lean
export ELAN_TOOLCHAIN="$(cat lean-toolchain)"
export LEAN_NUM_THREADS=${LEAN_NUM_THREADS:-4}
lake build Tell.Depth
root=$PWD
cd rust
scratch=$(mktemp -d "${TMPDIR:-/tmp}/tell-refine.XXXXXXXX")
trap 'rm -rf -- "$scratch"' EXIT
echo "Refinement scratch $scratch" >&2
export MATHLIB_NO_CACHE_ON_UPDATE=1
if [[ -z ${AENEAS_PACKAGES:-} ]]; then
    lake env true
    packages=$PWD/.lake/packages
    backend=$packages/aeneas/backends/lean
    if [[ ! -f $backend/.lake/build/lib/lean/Aeneas.olean ]]; then
        mapfile -t imports < <(grep -rhE '^(public |meta |public meta )?import (Mathlib|Batteries)' \
            "$backend"/Aeneas* --include='*.lean' | sed -E 's/.*import ((Mathlib|Batteries)[^ ]*).*/\1/' | sort -u)
        (( ${#imports[@]} > 0 ))
        lake exe cache get "${imports[@]}"
        lake build Aeneas
    fi
else
    packages=$(cd "$AENEAS_PACKAGES" && pwd)
fi
# Read-only reuse of already compiled packages is optional. Verify the pinned
# revisions in either case. Only the manifest's dependency paths are imported.
paths=$(uv run --locked python - "$packages" <<'PY'
from pathlib import Path
import json
import subprocess
import sys
paths = []
for p in json.loads(Path("lake-manifest.json").read_text())["packages"]:
    path = Path(sys.argv[1]) / p["name"]
    rev = subprocess.check_output(["git", "-C", path, "rev-parse", "HEAD"], text=True).strip()
    if rev != p["rev"]:
        raise SystemExit(f"Wrong revision for {p['name']}: {rev}")
    paths.append(str(path / (p["subDir"] or "") / ".lake/build/lib/lean"))
print(":".join(paths))
PY
)
export LEAN_PATH="$scratch:$root/.lake/build/lib/lean:$paths"
lean -o "$scratch/TellCore.olean" TellCore.lean
lean -o "$scratch/TellMechanics.olean" TellMechanics.lean
lean -o "$scratch/Refinement.olean" Refinement.lean
lean Check.lean | tee "$scratch/axioms"
if grep -q 'sorryAx' "$scratch/axioms"; then
    echo 'Unexpected proof placeholder' >&2
    exit 1
fi
