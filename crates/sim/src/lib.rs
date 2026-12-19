//! Deterministic, clock-free Tell rules. Only PlayerView is a player-facing snapshot.
mod tuning;
pub use tuning::*;
mod map;
pub use map::*;

mod council;
#[cfg(test)]
mod tests;
pub use council::*;
mod types;
pub use types::*;
mod rng;
mod rules;
use rules::Rules;
mod state;
pub use state::Game;
mod view;
pub use view::*;
mod briefing;
pub use briefing::*;
mod spot;
pub use spot::*;
mod incidents;
mod orders;
pub use tell_core::choose;
pub use tell_mechanics::{
    HOURS,
    briefing::{DETECTION, FALSE_ALARM},
    propagation::spread_chance,
    response::{Exposure, ExposureRule, ranged_chance, risk},
    spot::{BARRIER_LIMIT, ORDER_LIMIT, RANGED_STOCK, SPOT_CHANCE, START_MULTIPLIER, SpotResult},
};
use tell_mechanics::{
    response::percent_hit,
    spot::{landing, scheduled, shift_budget},
};
mod opponent;
use opponent::Memory;
pub use opponent::Profile;
mod score;
pub use score::*;
mod journal;
pub use journal::*;

#[cfg(feature = "formal")]
pub mod formal;

mod audit;
pub use audit::Audit;

mod codec;
mod event;
pub use event::Event;
mod ids;
pub use ids::{CaseId, CellId, RoleId, UnitId, ZoneId};
