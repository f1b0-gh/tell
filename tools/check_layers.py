"""Check the production dependency direction, including optional local edges."""
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
metadata = json.loads(subprocess.check_output(
    ["cargo", "metadata", "--locked", "--offline", "--no-deps", "--format-version", "1"],
    cwd=root,
))
expected = {
    "tell-core": set(),
    "tell-mechanics": {"tell-core"},
    "tell-sim": {"tell-core", "tell-mechanics"},
    "tell-host": {"tell-sim", "libara"},
}
found = {
    p["name"]: {d["name"] for d in p["dependencies"] if "path" in d and d["kind"] != "dev"}
    for p in metadata["packages"]
}
for name, edges in expected.items():
    if found.get(name) != edges:
        raise SystemExit(f"{name} must depend locally on {sorted(edges)}, got {found.get(name, 'missing crate')}")
print("Verified Tell core, mechanics, simulation and host dependencies.")
