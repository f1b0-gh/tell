use crate::Cell;
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub enum Scenario {
    /// Rescue with just the initial incident. Spread and all crew rules still apply.
    Quiet,
    /// Weather and accidental starts, no opponent.
    Rescue,
    /// The presence of an opportunist is hidden.
    Mystery,
    /// Two independent clues and one persistent opponent profile, or none.
    Trail,
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Setup {
    pub seed: u64,
    pub scenario: Scenario,
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub enum Origin {
    Natural,
    Accidental,
    Hostile,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub enum Clue {
    Weather,
    Workshop,
    Trace,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub enum Phase {
    Playing,
    Ballot,
    Revealed,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub enum Command {
    Deploy(usize, Cell),
    Move(usize, Cell),
    Recall(usize),
    Resupply(usize),
    Observe(usize),
    Ranged(Cell),
    Close(Cell, usize, Cell),
    Prevent(Cell),
    Patrol(usize),
    Investigate(usize),
    MovePost(Cell),
    EndHour,
    Ballot {
        present: bool,
        calls: Vec<Option<Origin>>,
    },
}
#[derive(Clone, Copy, Debug, Serialize, Error, PartialEq, Eq)]
pub enum Rejection {
    #[error("not available in this phase")]
    Phase,
    #[error("no orders left")]
    Budget,
    #[error("invalid or unavailable target")]
    Target,
    #[error("unit unavailable or out of range")]
    Unit,
    #[error("crew or asset unavailable")]
    Resource,
    #[error("return all units first")]
    Away,
    #[error("one attribution per observed case is required")]
    Ballot,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq, Default)]
pub enum Occupancy {
    #[default]
    Clear,
    /// Internal root index in truth, local handle in observations.
    Fire(usize, u8),
    Lost,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Sighting {
    pub hour: u8,
    pub state: Occupancy,
}
#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct CaseView {
    pub first: Cell,
    pub spotted: u8,
    pub handled: bool,
    pub clue: Option<Clue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub weak: Option<Clue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lead: Option<[usize; 2]>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warning: Option<crate::Warning>,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Crew {
    pub fit: bool,
    pub fatigue: u8,
    pub committed: bool,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub enum Position {
    Base,
    At(Cell),
    Inbound(Cell),
    Returning,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Unit {
    pub position: Position,
    pub endurance: u8,
}
impl Unit {
    pub fn active(&self) -> Option<Cell> {
        match self.position {
            Position::At(id) if self.endurance > 0 => Some(id),
            _ => None,
        }
    }
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Exposure {
    pub level: u8,
    pub direction: u8,
    pub cover: bool,
}
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Preview {
    pub signal: u8,
    pub zone: usize,
    pub success: Option<u8>,
    pub injury: Option<u8>,
    pub shift: Option<u8>,
}
pub fn ranged_chance(rested: bool, level: u8, disruption: u8) -> u8 {
    (60i16 + 15 * i16::from(rested)
        - 10 * i16::from(disruption)
        - 15 * i16::from(level.saturating_sub(1)))
    .clamp(0, 100) as u8
}
pub(crate) fn downwind([wind, s]: [u8; 2], dir: u8) -> bool {
    s > 0 && matches!(wind.abs_diff(dir), 0 | 1 | 5)
}
pub fn risk(level: u8, wind: [u8; 2], dir: u8, cover: bool) -> u8 {
    let strength = if downwind(wind, dir) { wind[1] } else { 0 };
    (10 * (i16::from(level.saturating_sub(1)) + i16::from(strength) - i16::from(cover)))
        .clamp(0, 100) as u8
}
