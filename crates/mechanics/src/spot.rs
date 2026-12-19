use crate::HOURS;
use serde::Serialize;

pub const START_MULTIPLIER: u16 = 3;
pub const SPOT_CHANCE: u8 = 35;
pub const RANGED_STOCK: u8 = 4;
pub const ORDER_LIMIT: u8 = 4;
pub const BARRIER_LIMIT: u8 = 2;

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub enum SpotResult {
    Cold,
    Occupied,
    Blocked,
    Flared,
}

pub fn shift_budget(fit: u8, alert: bool) -> u8 {
    ORDER_LIMIT.min(fit).saturating_sub(u8::from(alert))
}

pub fn due(dawn: bool, hour: u8) -> u8 {
    if dawn { 2 } else { hour + 2 }
}

pub fn scheduled(dawn: bool, start: u8, hour: u8) -> bool {
    hour < HOURS && due(dawn, start) == hour
}

pub fn landing(roll: u32, chance: u8, clear: bool, barrier: bool) -> SpotResult {
    if roll >= u32::from(chance) {
        SpotResult::Cold
    } else if !clear {
        SpotResult::Occupied
    } else if barrier {
        SpotResult::Blocked
    } else {
        SpotResult::Flared
    }
}
