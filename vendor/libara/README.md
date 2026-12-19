# libara

`libara` is a dependency-free, `no_std` Rust library for adversarial risk analysis. It compares two actions when an opponent might react differently to each one. The caller supplies the forecasts, the possible consequences and the cost of each action.

Version 0.1.0 includes finite belief updates, contingent decisions and small two-player games. It requires no simulator, model service, network or sibling repository. The [roadmap](ROADMAP.md) gives worked examples and acceptance criteria. The original 0.1.0 archive predates these additions. Pin the source revision or archive digest when selecting an API.

## Sequential decisions

Use [sequential::plan](src/sequential.rs) to decide whether to act now or buy another observation. Provide integer state losses, a prior, per-test prices and binary likelihoods. Tests must be conditionally independent given the state. The solver recomputes the best continuation on each branch. At most eight different tests are available and a visit budget bounds work. Exhausting it returns `Error::Limit`. The [reference tests](tests/sequential.rs) include early stopping, unreachable outcomes and exhaustive small one-step comparisons.

## Use from Rust

For development with adjacent checkouts, add the following dependency to the consuming package. Adjust the path relative to its Cargo manifest.

~~~toml
[dependencies]
libara = { path = "../libara", version = "=0.1.0" }
~~~

Suppose a control makes an intervention more expensive but lowers the chance of a harmful outcome. In both forecasts the opponent is absent 70% of the time. The faster control also changes the probability of trying.

~~~rust
use libara::{Forecast, InvalidMass, compare};

fn main() -> Result<(), InvalidMass> {
    // Both forecasts use absence, abstention, failed attempt, successful attempt.
    let scheduled = Forecast::new([7000, 0, 900, 2100])?;
    let faster = Forecast::new([7000, 1800, 1080, 120])?;
    let result = compare(&scheduled, &faster, [0, 0, 0, 100], 1, 13);
    assert_eq!(result.before_per_10k, 220_000);
    assert_eq!(result.after_per_10k, 142_000);
    assert_eq!(result.saved_per_10k(), 78_000);
    Ok(())
}
~~~

Each forecast totals 10,000 basis points. A successful attempt costs 100 units. The fixed costs of 1 and 13 units apply even when no one tries. Expected loss falls from 22 to 14.2 units per event. The library reports totals per 10,000 events to retain fractional differences using integer arithmetic.

| Operation | Contract |
|---|---|
| `Forecast::new` | Accept exactly 10,000 basis points. Include absence and waiting explicitly. |
| `Forecast::from_weights` | Normalize nonnegative `u64` weights by largest remainder. Lower indices win ties. Empty and all-zero arrays return `InvalidMass`. |
| `compare` | Compare two forecasts using common outcome losses and separate fixed costs. Positive savings favor the second option. Each `change_bp` entry is the second probability minus the first. |
| `weighted_loss` | Return the unrounded ratio `sum(weight × loss) / sum(weight)`. Zero mass and arithmetic overflow have distinct errors. |

The two forecasts must cover the same population, time horizon and outcome order. Rust checks array lengths. The host checks the meanings of those entries. Normalization uses stack space proportional to the number of outcomes.

## Effective resistance on a small graph

The [resistance module](src/resistance.rs) computes the voltage drop produced by one unit of current between two vertices. Edges are undirected. Their positive integer weights are conductances, so parallel connections add. A disconnected pair returns `None`.

~~~rust
use libara::resistance::{Network, ResistanceError};

fn main() -> Result<(), ResistanceError> {
    let mut g = Network::<4>::default();
    for (a, b) in [(0, 1), (1, 3), (0, 2), (2, 3)] {
        g.connect(a, b, 1)?;
    }
    assert_eq!(g.effective(0, 3)?, Some(1.0));
    Ok(())
}
~~~

The solver eliminates nonterminals with the star–mesh transformation using `f64`. It consumes its input as scratch and stores N² doubles. Use it for bounded local networks. The application decides which links it can observe and whether to merge boundary nodes. A local resistance measures that chosen network. It does not give the probability that a vertex is a target.

Use `split_current(source, first, second)` to measure how much current reaches each of two grounded terminals when the source is held at one volt. It returns the two currents in order. Their sum is the supply current. Normalizing by this sum gives a share only if the sum is positive.

## Keep rare events in the calculation

A rare outcome can round to zero basis points and still carry substantial loss. Compute the expectation from the original weights before rounding probabilities for display.

~~~rust
use libara::{weighted_loss, WeightError};

fn main() -> Result<(), WeightError> {
    let risk = weighted_loss(&[1, 99_999], &[120_000, 0])?;
    assert_eq!(risk.numerator(), 120_000);
    assert_eq!(risk.denominator(), 100_000);
    assert_eq!(risk.floor_scaled(10_000)?, 12_000);
    Ok(())
}
~~~

Both arrays contain `u64` values. The numerator and denominator use `u128`. Use `floor()` for whole units or `floor_scaled(scale)` to round down once after scaling. If the weights cover only eligible targets, the result is conditional on acting. Include the other branches separately when calculating unconditional risk.

## Decide whether to observe

A possible loss of 100 has prior odds of one to four. Intervention always costs eight. A sensor costs one and reports positive with probabilities 0.8 and 0.1 in the two states.

~~~rust
use libara::{Belief, Error, Ratio, Reading};

fn main() -> Result<(), Error> {
    let b = Belief::new([1, 4])?;
    let actions = [Some([100, 0]), Some([8, 8])];
    let results = [[8, 1], [2, 9]].map(|likelihood| Reading { likelihood, actions });
    let probe = b.inspect(actions, results, 10, 1)?;
    assert_eq!(probe.baseline.best, Ratio::whole(8));
    assert_eq!(probe.cost, Ratio::new(173, 25)?);
    assert_eq!(b.condition(Some([2, 9]), 10)?.posterior.weights(), &[1, 18]);
    Ok(())
}
~~~

The price-inclusive loss is 6.92. A missing observation passed to `condition(None, scale)` keeps the prior. Model informative silence as its own likelihood vector. Each column of readings in `inspect` must sum to the scale. A `None` action is infeasible on that branch. Keep the observation identity and processing order at the caller.

## Games, uncertainty and limits

| API | Inputs and interpretation |
|---|---|
| `Belief::choose` | Exact losses and every minimizer. Arithmetic uses reduced unsigned ratios and checked intermediates. An unrepresentable intermediate returns `Error::Overflow`. |
| `game::Strategic::solve` | Supply a type distribution, each type's beliefs after each signal and separate loss tables. Use identical beliefs for concealed choices. Pick a `Tie` rule explicitly. `joint` retains absence and abstention when encoded as distinct types or actions. `consequences` mixes conditional outcome distributions. |
| `game::Tree` | Supply a topologically ordered binary tree. Label indistinguishable histories with one information set per player. Each bit selects a branch. `respond` enumerates every plan against a fixed opponent, `trace` reports reachable mass and `continuation` prices terminal losses from any node. |
| `game::robust` | Compare prior-weighted loss with the maximum regret across supplied scenarios. Zero-weight scenarios still count in the latter objective. |
| `simulation::paired` | Enable feature `simulation`. Supply a joint finite population and two loss arrays. SplitMix64 draws the same scenario for both alternatives. Record the seed, draw count and caller's policy revision. The variance of the paired mean measures simulation error conditional on those inputs. |

The default tree budget is 256 nodes, 16 edges per path and 4,096 plans per response. Hard limits are 1,024 nodes, 32 edges and 64 information sets per player. Enumerating `k` information sets takes `2^k` evaluations. Choose a smaller policy budget for untrusted inputs. Search refuses an exceeded bound with `Error::Limit`. A response sequence alone cannot establish equilibrium.

The tree borrows the node array. Validation uses a 1,024-entry parent bitmap, 128 optional history records and bounded recursion. Beliefs, plans and readings use stack arrays proportional to their type dimensions. On x86-64, a 127-cell belief occupies 2,048 bytes. The normalization ordering array holds 127 pairs of a `u128` remainder and index. These sizes exclude compiler-generated temporaries and call frames.

## Verify the library

Run from the root of this checkout. The library is tested with Rust 1.99.1 and uses edition 2024.

~~~sh
cargo fmt --all --check
cargo test --locked --offline
cargo test --locked --offline --all-features
cargo clippy --locked --offline --all-targets --all-features -- -D warnings
cargo tree --locked --offline
~~~

The [forecast tests](tests/forecast.rs) exercise displacement and ties. The [weight tests](tests/weights.rs) cover a 127-cell distribution, rare outcomes and overflow. The [decision tests](tests/decisions.rs) cover two sites, deadlines, hidden signals, responses and seeded simulation.

## Consumers and versioning

[CyARA](https://github.com/f1b0-gh/cyara) uses the adjacent checkout for `compare`, `policies` and `adaptive`. Tell uses its original vendored copy for public patrol forecasts. Each application owns observations, actions and scoring.

Publishing is disabled. To keep a consumer buildable without a sibling checkout, vendor a reviewed package, exclude its directory from the parent workspace and depend on that single path throughout the application. Pin its version and archive digest. A Cargo path alone does not pin the file contents.

The original 0.1.0 archive used by Tell had SHA-256 `77004dd59cfa857dcb5320c8b0bd7f563c645ac95d962ea202f3cce1fb1ae06d`. A private copy is retained locally under `runs/libara-0.1.0/`. The original Rust source, tests and lockfile remain at `b4ca0a3b`. The historical checksum applies only to the original archive.
