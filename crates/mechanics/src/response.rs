use serde::{Deserialize, Serialize};
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Exposure {
    pub level: u8,
    pub direction: u8,
    pub cover: bool,
}
pub fn ranged_chance(rested: bool, level: u8, disruption: u8) -> u8 {
    (60i16 + 15 * i16::from(rested)
        - 10 * i16::from(disruption)
        - 15 * i16::from(level.saturating_sub(1)))
    .clamp(0, 100) as u8
}
pub fn downwind([wind, s]: [u8; 2], dir: u8) -> bool {
    s > 0 && matches!(wind.abs_diff(dir), 0 | 1 | 5)
}
pub fn risk(level: u8, wind: [u8; 2], dir: u8, cover: bool) -> u8 {
    let strength = if downwind(wind, dir) { wind[1] } else { 0 };
    (10 * (i16::from(level.saturating_sub(1)) + i16::from(strength) - i16::from(cover)))
        .clamp(0, 100) as u8
}

pub fn percent_hit(roll: u32, chance: u8) -> bool {
    roll < u32::from(chance)
}

/// An eligible shift may have zero risk. A missing roll is distinct.
pub fn shift_risk(level: u8, wind: [u8; 2], next: [u8; 2], dir: u8, cover: bool) -> Option<u8> {
    if wind[0] == next[0] || !downwind(next, dir) {
        None
    } else {
        Some(risk(level, next, dir, cover))
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum ExposureRule {
    #[default]
    Wind,
    Contact,
    None,
}

impl ExposureRule {
    pub fn chances(self, e: Exposure, wind: [u8; 2], next: [u8; 2]) -> (u8, Option<u8>) {
        match self {
            Self::Wind => (
                risk(e.level, wind, e.direction, e.cover),
                shift_risk(e.level, wind, next, e.direction, e.cover),
            ),
            Self::Contact => (risk(e.level, [0, 0], e.direction, e.cover), None),
            Self::None => (0, None),
        }
    }
}
