//! Finite risk comparisons, belief updates and bounded adversarial games.
//! The one-step comparison uses a common, exhaustive set of outcomes.
//! The caller supplies both forecasts, including any response to an intervention.
//! Policy costs and outcome losses use the same integer unit per event.
//!
//! ```
//! use libara::{Forecast, compare};
//! # fn main() -> Result<(), libara::InvalidMass> {
//! // Absent, waiting, action in A, action in B.
//! let baseline = Forecast::new([3000, 3500, 2500, 1000])?;
//! let patrol = Forecast::new([3000, 3500, 500, 3000])?;
//! let result = compare(&baseline, &patrol, [0, 0, 1, 6], 0, 1);
//! assert_eq!(result.change_bp, [0, 0, -2000, 2000]);
//! assert_eq!(result.saved_per_10k(), -20_000);
//! # Ok(()) }
//! ```
#![no_std]
#![forbid(unsafe_code)]

use core::fmt;

mod weights;
pub use weights::{WeightError, WeightedLoss, weighted_loss};
mod inference;
pub use inference::*;
pub mod game;
pub mod resistance;
pub mod sequential;
#[cfg(feature = "simulation")]
pub mod simulation;

/// One basis point represents one event in ten thousand.
pub const TOTAL_BP: u16 = 10_000;

/// The supplied outcomes do not cover exactly one probability distribution.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct InvalidMass {
    pub total: u128,
}

impl fmt::Display for InvalidMass {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "expected {TOTAL_BP} basis points, got {}", self.total)
    }
}
impl core::error::Error for InvalidMass {}

/// Unconditional probabilities in a caller-defined, stable outcome order.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Forecast<const N: usize>([u16; N]);

impl<const N: usize> Forecast<N> {
    /// Rejects missing or excess mass. Specify any no-action outcomes explicitly.
    pub fn new(probabilities_bp: [u16; N]) -> Result<Self, InvalidMass> {
        let total = probabilities_bp.iter().copied().map(u128::from).sum();
        if total != u128::from(TOTAL_BP) {
            return Err(InvalidMass { total });
        }
        Ok(Self(probabilities_bp))
    }

    pub const fn probabilities_bp(&self) -> &[u16; N] {
        &self.0
    }

    /// Total expected loss over 10,000 events without per-outcome rounding.
    pub fn loss_per_10k(&self, losses: &[u32; N], fixed_cost: u32) -> u64 {
        // Validated mass bounds the total by 2 * 10,000 * u32::MAX.
        self.0.iter().zip(losses).fold(
            u64::from(TOTAL_BP) * u64::from(fixed_cost),
            |sum, (&mass, &loss)| sum + u64::from(mass) * u64::from(loss),
        )
    }
}

/// Signed probability shifts and total loss under each option.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub struct Comparison<const N: usize> {
    /// Alternative minus baseline in basis points. The entries sum to zero.
    pub change_bp: [i32; N],
    pub before_per_10k: u64,
    pub after_per_10k: u64,
}

impl<const N: usize> Comparison<N> {
    /// Positive means the alternative reduces expected loss.
    pub fn saved_per_10k(&self) -> i128 {
        i128::from(self.before_per_10k) - i128::from(self.after_per_10k)
    }
}

/// Compare options with common outcome losses and separate fixed costs.
/// The two forecasts must use the same outcome definitions and time horizon.
pub fn compare<const N: usize>(
    before: &Forecast<N>,
    after: &Forecast<N>,
    losses: [u32; N],
    before_cost: u32,
    after_cost: u32,
) -> Comparison<N> {
    Comparison {
        change_bp: core::array::from_fn(|i| i32::from(after.0[i]) - i32::from(before.0[i])),
        before_per_10k: before.loss_per_10k(&losses, before_cost),
        after_per_10k: after.loss_per_10k(&losses, after_cost),
    }
}
