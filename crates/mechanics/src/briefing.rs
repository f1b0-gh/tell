use crate::{HOURS, spot::SPOT_CHANCE};
pub const DETECTION: u8 = 80;
pub const FALSE_ALARM: u8 = 5;

pub fn opening_chance(roll: u32) -> u8 {
    match roll {
        0 => 5,
        1 => SPOT_CHANCE,
        _ => 65,
    }
}

pub fn opening_intensity(roll: u32) -> u8 {
    if roll == 2 { 2 } else { 1 }
}

pub fn reading(hour: u8, lookout: bool, patrol: bool, attempted: bool, roll: u32) -> Option<bool> {
    if hour >= HOURS || !(lookout || patrol) {
        return None;
    }
    let threshold = if attempted { DETECTION } else { FALSE_ALARM };
    Some(roll < u32::from(threshold))
}
