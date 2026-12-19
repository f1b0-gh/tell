"""Verify the standalone pin and optionally compare the sibling library."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "vendor" / "libara"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sibling", type=Path, nargs="?", help="local libara checkout")
    args = parser.parse_args()
    checksums = PACKAGE.with_suffix(".sha256")
    files = set()
    for line in checksums.read_text().splitlines():
        digest, name = line.split("  ", 1)
        path = ROOT / name
        files.add(path.relative_to(PACKAGE))
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise SystemExit(f"Vendored digest mismatch in {name}")
    source_files = {
        p.relative_to(PACKAGE)
        for group in ("src", "tests")
        for p in (PACKAGE / group).rglob("*.rs")
    }
    if source_files != {p for p in files if p.suffix == ".rs"}:
        raise SystemExit("Unpinned or missing libara source")
    revision = json.loads((PACKAGE / ".cargo_vcs_info.json").read_text())["git"]["sha1"]
    cargo = subprocess.run(
        ["cargo", "metadata", "--locked", "--format-version", "1"],
        check=True,
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    packages = json.loads(cargo.stdout)["packages"]
    resolved = [
        (p["version"], Path(p["manifest_path"]))
        for p in packages
        if p["name"] == "libara"
    ]
    if resolved != [("0.1.0", PACKAGE / "Cargo.toml")]:
        raise SystemExit(f"Unexpected libara identities: {resolved}")
    print(f"Verified {len(files)} pinned files and one libara 0.1.0 dependency at {revision}")
    if args.sibling is None:
        return
    expected = source_files | {Path("Cargo.lock")}
    found = {
        p.relative_to(args.sibling)
        for group in ("src", "tests")
        for p in (args.sibling / group).rglob("*.rs")
    } | {Path("Cargo.lock")}
    if found != expected:
        raise SystemExit(f"Source list mismatch in {args.sibling}: {found ^ expected}")
    for path in sorted(expected):
        if (PACKAGE / path).read_bytes() != (args.sibling / path).read_bytes():
            raise SystemExit(f"Sibling source mismatch in {path}")
    print(f"Library sources, tests and lock file match {args.sibling}")


if __name__ == "__main__":
    main()
