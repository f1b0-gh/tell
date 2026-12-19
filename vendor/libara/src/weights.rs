use crate::{Forecast, InvalidMass, TOTAL_BP};
use core::{cmp::Reverse, fmt};

impl<const N: usize> Forecast<N> {
    /// Normalize nonnegative weights by largest remainder, ties by lower index.
    /// Empty and all-zero distributions have no defined proportions.
    /// Uses O(N) stack storage and no allocation. For expected loss use
    /// [weighted_loss] directly so small probabilities retain their contribution.
    pub fn from_weights(weights: [u64; N]) -> Result<Self, InvalidMass> {
        // Even usize::MAX weights of u64::MAX fit u128 on 32/64-bit targets.
        let total: u128 = weights.iter().copied().map(u128::from).sum();
        if total == 0 {
            return Err(InvalidMass { total });
        }
        let mut left = TOTAL_BP;
        let mut bp = [0; N];
        let mut order: [(Reverse<u128>, usize); N] = core::array::from_fn(|i| {
            let scaled = u128::from(weights[i]) * u128::from(TOTAL_BP);
            // Each floor is at most TOTAL_BP and their sum cannot exceed it.
            bp[i] = (scaled / total) as u16;
            left -= bp[i];
            (Reverse(scaled % total), i)
        });
        if left > 0 {
            order.sort_unstable();
            for (_, i) in order.into_iter().take(usize::from(left)) {
                bp[i] += 1;
            }
        }
        Ok(Self(bp))
    }
}

/// A weighted expectation needs positive mass and a representable dot product.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WeightError {
    ZeroMass,
    Overflow,
}
impl fmt::Display for WeightError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::ZeroMass => "weighted expectation requires positive mass",
            Self::Overflow => "weighted calculation exceeds u128",
        })
    }
}
impl core::error::Error for WeightError {}

/// Unreduced sum(weight × loss) / sum(weight). The denominator is positive.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct WeightedLoss {
    numerator: u128,
    denominator: u128,
}

/// Evaluate original weights without converting them to basis points.
///
/// ```
/// use libara::weighted_loss;
/// # fn main() -> Result<(), libara::WeightError> {
/// let risk=weighted_loss(&[1, 99_999], &[120_000, 0])?;
/// assert_eq!(risk.floor_scaled(10_000)?, 12_000);
/// # Ok(()) }
/// ```
pub fn weighted_loss<const N: usize>(
    weights: &[u64; N],
    losses: &[u64; N],
) -> Result<WeightedLoss, WeightError> {
    let mut numerator = 0_u128;
    let mut denominator = 0_u128;
    for (&w, &loss) in weights.iter().zip(losses) {
        let w = u128::from(w);
        denominator = denominator.checked_add(w).ok_or(WeightError::Overflow)?;
        numerator = numerator
            .checked_add(w * u128::from(loss))
            .ok_or(WeightError::Overflow)?;
    }
    if denominator == 0 {
        return Err(WeightError::ZeroMass);
    }
    Ok(WeightedLoss {
        numerator,
        denominator,
    })
}

impl WeightedLoss {
    pub const fn numerator(&self) -> u128 {
        self.numerator
    }
    pub const fn denominator(&self) -> u128 {
        self.denominator
    }
    pub const fn floor(&self) -> u128 {
        self.numerator / self.denominator
    }

    /// Floor the scaled expectation once. A large product of the original
    /// numerator and scale need not be representable.
    pub fn floor_scaled(&self, scale: u64) -> Result<u128, WeightError> {
        let d = self.denominator;
        let r = self.numerator % d;
        let fractional = match r.checked_mul(u128::from(scale)) {
            Some(product) => product / d,
            None => scaled_fraction(r, d, scale),
        };
        self.floor()
            .checked_mul(u128::from(scale))
            .and_then(|v| v.checked_add(fractional))
            .ok_or(WeightError::Overflow)
    }
}

// Long division for the rare case where remainder × scale overflows u128.
// After each bit, (q, r) is divmod(n * processed_prefix, d). Since n < d,
// q is bounded by the prefix. Add residues by subtracting the complement
// when they would cross the denominator, avoiding an overflowing sum.
fn scaled_fraction(n: u128, d: u128, scale: u64) -> u128 {
    let add = |a: u128, b: u128| {
        if a >= d - b {
            (1, a - (d - b))
        } else {
            (0, a + b)
        }
    };
    let (mut q, mut r) = (0_u128, 0_u128);
    for bit in (0..u64::BITS).rev() {
        let (carry, doubled) = add(r, r);
        let (extra, next) = add(doubled, if (scale >> bit) & 1 == 1 { n } else { 0 });
        q = 2 * q + carry + extra;
        r = next;
    }
    q
}
