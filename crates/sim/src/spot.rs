//! A delayed front belongs to the original case. Surveying reads a plan
//! fixed at ignition. Neither paying for it nor clearing a cell rerolls it.
use crate::{rng::Domain, *};
use serde::Serialize;
use tell_mechanics::spot::due;

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Warning {
    pub cell: Cell,
    pub due: u8,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Spot {
    pub root: usize,
    pub warning: Warning,
    pub result: SpotResult,
}

impl Game<'_> {
    // The survey checks three sites from the three-hex ring, without ordering
    // them by the private cause. The paid sign identifies one of the three.
    pub(crate) fn survey(&self, index: usize) -> Option<([Cell; 3], Warning)> {
        let due = due(index == 0, self.s.roots[index].hour);
        if !self.rules.timed() || due >= HOURS || self.s.hour > due {
            return None;
        }
        let root = self.s.roots[index];
        let recurrence =
            usize::from(index != 0 && root.hour == 1 && root.cell == self.pack.opening);
        let ring = self.pack.approaches(root.cell);
        if ring.len() < 3 {
            return None;
        }
        let start = self.dice.roll(
            Domain::Landing,
            root.hour,
            root.cell,
            recurrence,
            ring.len() as u32,
        ) as usize;
        let sites = std::array::from_fn(|i| ring[(start + i * ring.len() / 3) % ring.len()]);
        let clue = self.paid_clue(index);
        Some((
            sites,
            Warning {
                cell: sites[clue as usize],
                due,
            },
        ))
    }

    pub(crate) fn resolve_spots(&mut self) {
        if !self.rules.timed() || self.s.hour >= HOURS {
            return;
        }
        // Independent starts reserve their cells first. Older roots win
        // competing landings. No new front spreads during this resolution.
        for index in 0..self.s.roots.len() {
            if !scheduled(index == 0, self.s.roots[index].hour, self.s.hour) {
                continue;
            }
            let Some((_, warning)) = self.survey(index) else {
                continue;
            };
            let root = self.s.roots[index];
            let roll = self
                .dice
                .roll(Domain::Spark, warning.due, root.cell, warning.cell, 100);
            let id = warning.cell;
            let chance = self
                .s
                .briefing
                .as_ref()
                .filter(|_| index == 0)
                .map_or(SPOT_CHANCE, |b| b.opening_chance);
            let result = landing(
                roll,
                chance,
                self.s.board[id] == Occupancy::Clear,
                self.s.barriers[id],
            );
            if result == SpotResult::Flared {
                self.s.board[id] = Occupancy::Fire(index, 1);
            }
            self.s.spots.push(Spot {
                root: index,
                warning,
                result,
            });
        }
    }
}

impl Tuning {
    /// Per-ten-thousand base rates. Multiply before the barrier reduction.
    pub fn incident_rates(&self, spotting: bool) -> (u16, u16) {
        let scale = if spotting { START_MULTIPLIER } else { 1 };
        (
            u16::from(self.natural) * scale,
            u16::from(self.accident) * scale,
        )
    }
}

impl Pack {
    /// Public potential landings, ordered independently of the sign and seed.
    pub fn approaches(&self, source: Cell) -> Vec<Cell> {
        if source >= self.geometry.size() {
            return Vec::new();
        }
        let mut ring: Vec<_> = (0..self.geometry.size())
            .filter(|&id| self.geometry.distance(source, id) == 3)
            .collect();
        // A follow-up incident is most likely on the populated approaches.
        ring.sort_by_key(|&id| {
            self.settlements
                .iter()
                .map(|&s| self.geometry.distance(s, id))
                .min()
        });
        ring.truncate(5);
        ring
    }
}
