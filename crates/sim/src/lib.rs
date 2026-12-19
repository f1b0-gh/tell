//! Deterministic, clock-free Tell rules. Only PlayerView is a player-facing snapshot.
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
mod incidents;
mod orders;
pub use incidents::spread_chance;
mod opponent;
pub use opponent::choose;
mod score;
pub use score::*;
mod journal;
pub use journal::*;

#[cfg(feature = "formal")]
pub mod formal;

mod audit;
pub use audit::Audit;
