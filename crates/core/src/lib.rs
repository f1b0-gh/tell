//! Deterministic state and replay primitives. The caller owns all game rules.
mod dice;
mod journal;
pub use dice::Dice;
pub use journal::{Entry, digest, legacy_digest, verify_entries};

/// Changes to a candidate, including resource debits, disappear on rejection.
pub fn transition<S: Clone, E>(
    before: &S,
    apply: impl FnOnce(&mut S) -> Result<(), E>,
) -> Result<S, E> {
    let mut next = before.clone();
    apply(&mut next)?;
    Ok(next)
}

pub fn spend(balance: &mut u8, amount: u8) -> Option<()> {
    match balance.checked_sub(amount) {
        Some(remaining) => {
            *balance = remaining;
            Some(())
        }
        None => None,
    }
}

#[derive(Clone, Copy, Debug, serde::Serialize, PartialEq, Eq)]
pub struct Observation<T> {
    pub hour: u8,
    pub state: T,
}

impl<T: Copy> Observation<T> {
    pub fn at(&self, hour: u8) -> Option<T> {
        (hour == self.hour).then_some(self.state)
    }
}

/// Each positive weight owns a half-open interval, in iteration order.
pub fn weighted<T>(items: impl IntoIterator<Item = (T, u8)>, mut draw: u32) -> Option<T> {
    for (item, w) in items {
        if draw < u32::from(w) {
            return Some(item);
        }
        draw -= u32::from(w);
    }
    None
}

pub fn choose(weights: &[u8], draw: u32) -> Option<usize> {
    weighted(weights.iter().copied().enumerate(), draw)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejection_discards_partial_spending() {
        let initial = [2, 0];
        let attempt = transition(&initial, |stock| {
            spend(&mut stock[0], 1).ok_or("first")?;
            spend(&mut stock[1], 1).ok_or("second")
        });
        assert_eq!(attempt, Err("second"));
        assert_eq!(initial, [2, 0]);
        assert_eq!(Observation { hour: 5, state: 7 }.at(6), None);
    }
}
