//! Public information on v4 days. An unwatched hour produces no reading.
use crate::{
    rng::{Dice, Domain},
    *,
};
use serde::Serialize;
use tell_mechanics::briefing::{opening_chance, opening_intensity, reading};

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Reading {
    pub hour: u8,
    pub heard: bool,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct Briefing {
    pub intensity: u8,
    pub opening_chance: u8,
    pub watch: Vec<Reading>,
}

impl Briefing {
    pub(crate) fn new(dice: &Dice) -> Self {
        Self {
            intensity: opening_intensity(dice.roll(Domain::Dawn, 0, 1, 0, 4)),
            opening_chance: opening_chance(dice.roll(Domain::Dawn, 0, 0, 0, 3)),
            watch: Vec::new(),
        }
    }
}

impl Game<'_> {
    pub(crate) fn listen(&mut self, attempted: bool) {
        let s = &mut self.s;
        let Some(report) = &mut s.briefing else {
            return;
        };
        let roll = self.dice.roll(Domain::Watch, s.hour, 0, 0, 100);
        if let Some(heard) = reading(
            s.hour,
            s.units[2].active().is_some(),
            s.watched.contains(&true),
            attempted,
            roll,
        ) {
            report.watch.push(Reading {
                hour: s.hour,
                heard,
            });
        }
    }
}

impl PlayerView<'_> {
    pub fn flare_chance(&self, handle: usize) -> u8 {
        if handle == 0
            && let Some(b) = &self.briefing
        {
            return b.opening_chance;
        }
        self.spot_chance
    }

    pub fn listening(&self) -> bool {
        self.briefing.is_some()
            && self.phase == Phase::Playing
            && self.hour < HOURS
            && (self.units[2].active().is_some() || self.watched.contains(&true))
    }
}
