//! Deterministic, clock-free Tell rules. Only PlayerView is a player-facing snapshot.
mod tuning;
pub use tuning::*;
mod map;
pub use map::*;

#[cfg(test)]
mod tests;
mod types;
pub use types::*;
mod rng;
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
pub use incidents::spread_chance;
mod opponent;
use opponent::Memory;
pub use opponent::{Profile, choose};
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
