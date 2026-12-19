# libara

A small Rust library for comparing the expected loss of two actions when an opponent might change its behavior. The caller supplies both forecasts. This first version handles a single decision with a fixed set of outcomes. It uses `no_std` and has no external dependencies.

## Use from another project

For a sibling project rooted next to `ara`, add a dependency to that project's package manifest. Adjust the relative path for a nested crate.

~~~toml
[dependencies]
libara = { path = "../ara/crates/libara" }
~~~

~~~rust
use libara::{Forecast, InvalidMass, compare};

fn main() -> Result<(), InvalidMass> {
    // Outcome order is absent, unwilling, tried and failed, succeeded.
    let scheduled = Forecast::new([7000, 0, 900, 2100])?;
    let faster = Forecast::new([7000, 1800, 1080, 120])?;
    let result = compare(&scheduled, &faster, [0, 0, 0, 100], 1, 13);
    assert_eq!(result.before_per_10k, 220_000);
    assert_eq!(result.after_per_10k, 142_000);
    assert_eq!(result.saved_per_10k(), 78_000);
    Ok(())
}
~~~

Each forecast must total exactly 10,000 basis points. Include absence and waiting explicitly. Both arrays must describe the same population, time window and outcome order. Rust checks the array lengths. The caller is responsible for matching meanings.

The last two arguments are fixed costs per event, paid even when the opponent stays idle. Choose an integer unit fine enough to express costs. The result uses that unit per 10,000 events. The example reproduces the [withdrawal calculation](../decision/README.md) of 22 versus 14.2 points per event. Positive savings favor the second option. Each `change_bp` entry is the second probability minus the first.

Use [ara-decision](../decision/README.md) for the withdrawal-specific opponent model, Monte Carlo sampling and multistage SOC solver. Those calculations have their own input contracts. The [roadmap](../../docs/roadmap.md) describes the planned shared features.

## Work with raw weights

`Forecast::from_weights([u64; N])` normalizes to 10,000 basis points by largest remainder. Lower indices win ties. Empty and all-zero arrays return `InvalidMass`. Stable ordering matters when cell IDs change. The temporary sort array lives on the stack, so use a bounded outcome set.

`weighted_loss(&weights, &losses)` accepts equal-length arrays of `u64`. It returns an exact ratio with `u128` numerator and denominator. Zero total mass returns `WeightError::ZeroMass`. A sum of products too large for `u128` returns `WeightError::Overflow`. Use `floor()` for whole units or `floor_scaled(10_000)?` for the expected loss per 10,000 events. The latter floors once after scaling. A rare but costly event can disappear entirely if each probability is rounded to a basis point first.

If weights cover only eligible targets, their expectation is conditional on acting. Include appropriate weights for absence and waiting before computing an unconditional expectation, or combine those branches separately in the host. A zero-weight set alone cannot distinguish waiting, deterrence and missing data.

## Check isolation

From the ARA root, run the library's own Cargo workspace. You can also copy this directory alone and run `cargo test --locked --offline` inside it.

~~~sh
cargo test --locked --offline --manifest-path crates/libara/Cargo.toml
cargo tree --locked --offline --manifest-path crates/libara/Cargo.toml
~~~

For an offline dependency without an ARA checkout, copy this crate under `vendor/libara` in the consuming repository. Exclude that path from the consumer's workspace membership because the library has its own workspace. Use `libara = { path = "vendor/libara", version = "=0.1.0" }` in the root package or workspace dependencies. Keep a SHA-256 digest of the source archive alongside the vendored copy. A Cargo path dependency alone does not pin the source contents. This crate has not been published.

## Optional Tell example

The [consumer](../../integrations/tell/src/main.rs) needs the sibling `../tell` checkout. It runs Tell's own patrol command from the same starting game and compares two public forecasts without advancing the hour. The library receives only aggregate counts, losses and costs. No seed, private journal or hidden opponent state enters its API.

~~~sh
cargo test --locked --manifest-path integrations/tell/Cargo.toml
cargo run --locked --manifest-path integrations/tell/Cargo.toml
~~~

In the tested Valley opening, patrolling zone 2 lowered its forecast from 352 to 3 basis points. The other four zones gained a combined 352 basis points. Waiting fell by 3 and absence was unchanged. These are shifts in Tell's heuristic. They do not establish how many incidents a patrol prevents.

The example assigns five illustrative loss units to zone 2 and one to each other zone. It omits the opportunity cost of an order. Tell retains its own scoring and forecast rules.
