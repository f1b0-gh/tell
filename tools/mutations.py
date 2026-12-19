"""Small fixed set of behavioural mutations. The checkout is always read-only."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
# A compile failure, zero matches or unrelated failure never kills a mutant.
MUTATIONS = [
    (
        "mechanics/src/response",
        "roll < u32::from(chance)",
        "roll <= u32::from(chance)",
        "response_rolls_use_preview_and_committed_cover",
    ),
    (
        "mechanics/src/briefing",
        "!(lookout || patrol)",
        "!(lookout && patrol)",
        "watch_history_is_immutable_and_requires_monitoring",
    ),
    (
        "sim/src/opponent",
        "distance(id, post) <= 1",
        "distance(id, CENTER) <= 1",
        "adversary_retargets_when_the_post_moves_without_reading_private_clues",
    ),
    (
        "mechanics/src/spot",
        "else if barrier {",
        "else if !barrier {",
        "inquiry_locates_a_preexisting_hazard_and_a_barrier_stops_it",
    ),
    (
        "mechanics/src/propagation",
        "hits[target].get_or_insert(root);",
        "hits[target] = Some(root);",
        "collision_chooses_lowest_source_and_new_cells_wait",
    ),
    (
        "sim/src/view",
        "self.crew[2].fatigue < 80",
        "self.crew[2].fatigue <= 80",
        "exact_fatigue_cover_and_shift",
    ),
    ("sim/src/score", "Reverse(s.casualties)", "s.casualties", "ballot"),
    ("core/src/lib", "draw < u32::from(w)", "draw <= u32::from(w)", "opponent"),
    (
        "sim/src/orders",
        "root.cell, recurrence, 100",
        "root.cell, 0, 100",
        "dawn_and_recurrence_have_distinct_clue_addresses",
    ),
    (
        "core/src/dice",
        "input[2..10].copy_from_slice(&(a as u64).to_le_bytes());",
        "input[2..10].copy_from_slice(&(b as u64).to_le_bytes());",
        "independent_draw_vectors",
    ),
    (
        "sim/src/view",
        "out.signal = self.pack.data.tuning.patrol;",
        "out.signal = 7;",
        "patrol_changes_only_zone_weights",
    ),
    (
        "sim/src/view",
        "orders: s.orders,",
        "orders: s.orders + u8::from(s.opponent.is_some()),",
        "views",
    ),
]


def check(directory, test, mutated):
    name = "tests::" + test
    proc = subprocess.run(
        ["cargo", "test", "--locked", "-p", "tell-sim", "--lib", name, "--", "--exact"],
        env={**os.environ, "CARGO_TARGET_DIR": str(directory / "target")},
        cwd=directory,
        text=True,
        capture_output=True,
    )
    expected = "FAILED" if mutated else "ok"
    if (
        bool(proc.returncode) != mutated
        or f"test {name} ... {expected}" not in proc.stdout
        or "running 1 test" not in proc.stdout
    ):
        raise SystemExit(
            f"Unexpected result for {test}\n{proc.stdout[-800:]}\n{proc.stderr[-800:]}"
        )


def run():
    with tempfile.TemporaryDirectory(prefix="tell-mutations-") as work:
        root = Path(work)
        print(f"Isolated mutation workspace {root}", flush=True)
        for file in ("Cargo.toml", "Cargo.lock", "rust-toolchain.toml"):
            shutil.copyfile(ROOT / file, root / file)
        for folder in ("crates", "fixtures", "packs", "vendor"):
            if (ROOT / folder).is_dir():
                shutil.copytree(
                    ROOT / folder,
                    root / folder,
                    ignore=shutil.ignore_patterns("target"),
                )
        for module, before, after, test in MUTATIONS:
            src = root / "crates" / (module + ".rs")
            source = src.read_text()
            if source.count(before) != 1 or before == after:
                raise SystemExit("Stale mutation in " + module + " for " + test)
            check(root, test, False)
            src.write_text(source.replace(before, after))
            check(root, test, True)
            src.write_text(source)
            print("Detected", test, flush=True)
        print(f"All {len(MUTATIONS)} selected mutations detected")


if __name__ == "__main__":
    run()
