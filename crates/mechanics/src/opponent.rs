#[derive(Clone, Copy, Debug, serde::Serialize, PartialEq, Eq)]
pub enum Intent<T> {
    Absent,
    Cooldown,
    Waiting,
    Deterred,
    Strike(T),
}

pub fn decide<T: Copy>(
    present: bool,
    cooldown: bool,
    ready: bool,
    draw: Option<u32>,
    weights: &[(T, u8)],
) -> Intent<T> {
    if !present {
        Intent::Absent
    } else if cooldown {
        Intent::Cooldown
    } else if !ready {
        Intent::Waiting
    } else {
        draw.and_then(|n| tell_core::weighted(weights.iter().copied(), n))
            .map(Intent::Strike)
            .unwrap_or(Intent::Deterred)
    }
}

pub fn priority(near_post: bool, guarded: bool, settlement: bool, approach: bool) -> u8 {
    if near_post {
        if guarded { 3 } else { 12 }
    } else if guarded {
        1
    } else if settlement {
        6
    } else if approach {
        2
    } else {
        1
    }
}
