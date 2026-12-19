//! Exact finite-horizon value of optional binary measurements.
//! Likelihoods are conditionally independent given the hidden state. A test
//! may be purchased once. Each branch can stop or take a different next test.
use crate::{Belief, Error, Ratio};

/// Integer likelihoods for the positive outcome, with a common denominator.
#[derive(Clone, Copy, Debug)]
pub struct Test<const N: usize> {
    pub positive: [u64; N],
    pub scale: u64,
    pub price: u64,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Next {
    Act(usize),
    Measure(usize),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Plan {
    pub next: Next,
    pub best: Ratio,
    pub immediate: Ratio,
    pub visited: u32,
}

/// Up to eight tests, depth at most eight. Every visited belief is billed
/// against `limit`, including leaves. Exhaustion returns an error, never a
/// partial optimum. Equal loss favors stopping, then the lowest index.
pub fn plan<const N: usize, const A: usize>(
    prior: Belief<N>,
    actions: [Option<[u64; N]>; A],
    tests: &[Test<N>],
    horizon: usize,
    limit: u32,
) -> Result<Plan, Error> {
    if tests.len() > 8 || horizon > 8 {
        return Err(Error::Limit);
    }
    for test in tests {
        if test.scale == 0 || test.positive.iter().any(|&p| p > test.scale) {
            return Err(Error::InvalidScale);
        }
    }
    let mut search = Search {
        actions,
        tests,
        left: limit,
    };
    let (next, best, immediate) = search.visit(prior, 0, horizon)?;
    Ok(Plan {
        next,
        best,
        immediate,
        visited: limit - search.left,
    })
}

struct Search<'a, const N: usize, const A: usize> {
    actions: [Option<[u64; N]>; A],
    tests: &'a [Test<N>],
    left: u32,
}
impl<const N: usize, const A: usize> Search<'_, N, A> {
    fn visit(
        &mut self,
        prior: Belief<N>,
        used: u8,
        depth: usize,
    ) -> Result<(Next, Ratio, Ratio), Error> {
        self.left = self.left.checked_sub(1).ok_or(Error::Limit)?;
        let base = prior.choose(self.actions)?;
        let mut next = Next::Act(
            base.minimizers
                .iter()
                .position(|&a| a)
                .ok_or(Error::NoAction)?,
        );
        let mut best = base.best;
        if depth > 0 {
            for (i, &test) in self.tests.iter().enumerate() {
                let bit = 1u8 << i;
                if used & bit != 0 {
                    continue;
                }
                let mut expected = Ratio::whole(test.price);
                for likelihood in [test.positive, test.positive.map(|v| test.scale - v)] {
                    let update = match prior.condition(Some(likelihood), test.scale) {
                        Err(Error::Impossible) => continue,
                        other => other?,
                    };
                    let loss = self.visit(update.posterior, used | bit, depth - 1)?.1;
                    expected = expected.checked_add(update.probability.checked_mul(loss)?)?;
                }
                if expected < best {
                    best = expected;
                    next = Next::Measure(i);
                }
            }
        }
        Ok((next, best, base.best))
    }
}
