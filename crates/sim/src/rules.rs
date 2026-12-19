//! Assemble a day from pack capabilities, play mode and the replay version.
//! Older journals retain their rules even when a new game would choose v4.
use crate::{ORDER_LIMIT, Pack, RANGED_STOCK, SPOT_CHANCE, Scenario, Spread, shift_budget};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Rules {
    Classic,
    Balanced,
    Strategic,
}

impl Pack {
    pub(crate) fn supports_surveys(&self, scenario: Scenario) -> bool {
        let tuning = &self.data.tuning;
        matches!(scenario, Scenario::Trail | Scenario::Mystery)
            && tuning
                .timed_surveys
                .unwrap_or(matches!(tuning.spread, Spread::Wind | Spread::Climate))
    }

    pub(crate) fn new_rules(&self, scenario: Scenario) -> Rules {
        if self.supports_surveys(scenario) {
            Rules::Strategic
        } else {
            Rules::Classic
        }
    }
}

impl Rules {
    pub fn timed(self) -> bool {
        self != Self::Classic
    }
    pub fn order_limit(self) -> u8 {
        if self.timed() { ORDER_LIMIT } else { 5 }
    }
    pub fn ranged_stock(self) -> u8 {
        if self.timed() { RANGED_STOCK } else { 8 }
    }
    pub fn spot_chance(self) -> u8 {
        if self.timed() { SPOT_CHANCE } else { 0 }
    }
    pub fn next_budget(self, fit: u8, alert: bool) -> u8 {
        if self.timed() {
            shift_budget(fit, alert)
        } else {
            1 + fit - u8::from(alert)
        }
    }
}
