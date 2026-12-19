//! Exact finite conditioning and contingent actions. No allocation or implicit priors.
use core::fmt;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Error {
    EmptyPrior,
    Impossible,
    InvalidScale,
    Overflow,
    NoAction,
    InvalidTree,
    Limit,
}
impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::EmptyPrior => "no prior mass",
            Self::Impossible => "observation has zero support",
            Self::InvalidScale => "invalid likelihood or incomplete outcomes",
            Self::Overflow => "exact calculation exceeds u128",
            Self::NoAction => "no feasible action",
            Self::InvalidTree => "invalid history, information set or tree",
            Self::Limit => "incomplete search: resource limit reached",
        })
    }
}
impl core::error::Error for Error {}
pub(crate) fn gcd(mut a: u128, mut b: u128) -> u128 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}
pub(crate) fn add(a: u128, b: u128) -> Result<u128, Error> {
    a.checked_add(b).ok_or(Error::Overflow)
}
pub(crate) fn mul(a: u128, b: u128) -> Result<u128, Error> {
    a.checked_mul(b).ok_or(Error::Overflow)
}
/// Reduced nonnegative fraction. Comparison avoids overflowing cross-products.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Ratio {
    n: u128,
    d: u128,
}
impl Ratio {
    pub const fn numerator(self) -> u128 {
        self.n
    }
    pub const fn denominator(self) -> u128 {
        self.d
    }
    pub fn as_f64(self) -> f64 {
        self.n as f64 / self.d as f64
    }
    pub const fn whole(n: u64) -> Self {
        Self { n: n as u128, d: 1 }
    }
    pub fn new(n: u128, d: u128) -> Result<Self, Error> {
        if d == 0 {
            return Err(Error::InvalidScale);
        }
        let g = gcd(n, d);
        Ok(Self { n: n / g, d: d / g })
    }
    pub fn checked_add(self, other: Self) -> Result<Self, Error> {
        let g = gcd(self.d, other.d);
        Self::new(
            add(mul(self.n, other.d / g)?, mul(other.n, self.d / g)?)?,
            mul(self.d, other.d / g)?,
        )
    }
    pub fn checked_mul(self, other: Self) -> Result<Self, Error> {
        let a = gcd(self.n, other.d);
        let b = gcd(other.n, self.d);
        Self::new(mul(self.n / a, other.n / b)?, mul(self.d / b, other.d / a)?)
    }
    /// Magnitude and direction of a difference, without casting to a signed integer.
    pub fn difference(self, other: Self) -> Result<Difference, Error> {
        let g = gcd(self.d, other.d);
        let x = mul(self.n, other.d / g)?;
        let y = mul(other.n, self.d / g)?;
        Ok(Difference {
            negative: x < y,
            magnitude: Self::new(x.abs_diff(y), mul(self.d, other.d / g)?)?,
        })
    }
}
impl Ord for Ratio {
    fn cmp(&self, other: &Self) -> core::cmp::Ordering {
        let (mut a, mut b, mut c, mut d) = (self.n, self.d, other.n, other.d);
        let mut reverse = false;
        loop {
            let ord = (a / b).cmp(&(c / d));
            let (x, y) = (a % b, c % d);
            if !ord.is_eq() || x == 0 || y == 0 {
                let result = ord.then_with(|| x.cmp(&y));
                return if reverse { result.reverse() } else { result };
            }
            (a, b, c, d) = (b, x, d, y);
            reverse = !reverse;
        }
    }
}
impl PartialOrd for Ratio {
    fn partial_cmp(&self, other: &Self) -> Option<core::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Difference {
    pub negative: bool,
    pub magnitude: Ratio,
}
impl Difference {
    pub fn as_f64(self) -> f64 {
        self.magnitude.as_f64() * if self.negative { -1. } else { 1. }
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Belief<const N: usize> {
    w: [u128; N],
    total: u128,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Update<const N: usize> {
    pub posterior: Belief<N>,
    pub probability: Ratio,
}
impl<const N: usize> Belief<N> {
    pub fn new(weights: [u64; N]) -> Result<Self, Error> {
        Self::reduced(weights.map(u128::from), Error::EmptyPrior)
    }
    fn reduced(mut w: [u128; N], zero: Error) -> Result<Self, Error> {
        let g = w.iter().copied().fold(0, gcd);
        if g == 0 {
            return Err(zero);
        }
        for x in &mut w {
            *x /= g;
        }
        Ok(Self {
            total: w.iter().copied().try_fold(0, add)?,
            w,
        })
    }
    pub const fn weights(&self) -> &[u128; N] {
        &self.w
    }
    pub const fn total(&self) -> u128 {
        self.total
    }
    /// None means no observation. A negative result has its own likelihood vector.
    pub fn condition(&self, reading: Option<[u64; N]>, scale: u64) -> Result<Update<N>, Error> {
        let Some(likelihood) = reading else {
            return Ok(Update {
                posterior: *self,
                probability: Ratio::whole(1),
            });
        };
        if scale == 0 || likelihood.iter().any(|&v| v > scale) {
            return Err(Error::InvalidScale);
        }
        let mut joint = [0; N];
        for ((x, w), l) in joint.iter_mut().zip(self.w).zip(likelihood) {
            *x = mul(w, l.into())?;
        }
        let posterior = Self::reduced(joint, Error::Impossible)?;
        let probability = Ratio::new(
            joint.iter().copied().try_fold(0, add)?,
            mul(self.total, scale.into())?,
        )?;
        Ok(Update {
            posterior,
            probability,
        })
    }
    pub fn loss(&self, losses: [u64; N]) -> Result<Ratio, Error> {
        let n = self
            .w
            .iter()
            .zip(losses)
            .try_fold(0, |acc, (&w, l)| add(acc, mul(w, l.into())?))?;
        Ratio::new(n, self.total)
    }
    /// None excludes an action. Every minimizing action is retained.
    pub fn choose<const A: usize>(
        &self,
        actions: [Option<[u64; N]>; A],
    ) -> Result<Choice<A>, Error> {
        let mut losses = [None; A];
        for (out, action) in losses.iter_mut().zip(actions) {
            *out = action.map(|v| self.loss(v)).transpose()?;
        }
        let best = losses
            .iter()
            .flatten()
            .copied()
            .min()
            .ok_or(Error::NoAction)?;
        Ok(Choice {
            losses,
            best,
            minimizers: losses.map(|x| x == Some(best)),
        })
    }
    /// Each row covers a possible reading, including a no-report fallback if applicable.
    pub fn inspect<const A: usize, const R: usize>(
        &self,
        now: [Option<[u64; N]>; A],
        outcomes: [Reading<N, A>; R],
        scale: u64,
        price: u64,
    ) -> Result<Inspection<N, A, R>, Error> {
        let baseline = self.choose(now)?;
        if scale == 0 {
            return Err(Error::InvalidScale);
        }
        for i in 0..N {
            if outcomes
                .iter()
                .try_fold(0, |s, r| add(s, r.likelihood[i].into()))?
                != u128::from(scale)
            {
                return Err(Error::InvalidScale);
            }
        }
        let mut branches = [None; R];
        let mut continuation = Ratio::whole(0);
        for (out, r) in branches.iter_mut().zip(outcomes) {
            let update = match self.condition(Some(r.likelihood), scale) {
                Err(Error::Impossible) => continue,
                x => x?,
            };
            let choice = update.posterior.choose(r.actions)?;
            continuation =
                continuation.checked_add(update.probability.checked_mul(choice.best)?)?;
            *out = Some((update, choice));
        }
        let cost = continuation.checked_add(Ratio::whole(price))?;
        Ok(Inspection {
            baseline,
            branches,
            cost,
            break_even: baseline.best.difference(continuation)?,
            saved: baseline.best.difference(cost)?,
        })
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Choice<const A: usize> {
    pub losses: [Option<Ratio>; A],
    pub best: Ratio,
    pub minimizers: [bool; A],
}
#[derive(Clone, Copy, Debug)]
pub struct Reading<const N: usize, const A: usize> {
    pub likelihood: [u64; N],
    pub actions: [Option<[u64; N]>; A],
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Inspection<const N: usize, const A: usize, const R: usize> {
    pub baseline: Choice<A>,
    pub branches: [Option<(Update<N>, Choice<A>)>; R],
    pub cost: Ratio,
    pub break_even: Difference,
    pub saved: Difference,
}
