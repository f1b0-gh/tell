//! Private inputs and assertions for the v3/v4 mechanical projection.
use super::*;

#[derive(Serialize)]
pub(super) struct Day {
    version: u16,
    intensity: u32,
    chance: u32,
    home: Option<usize>,
    profile: Option<Profile>,
    clues: [[u8; 3]; 3],
}

#[derive(Serialize)]
struct Plan {
    ring: Vec<Cell>,
    offset: u32,
    clue: u32,
    weak: u32,
    lead: u32,
    partner: u32,
    spark: u32,
}

#[derive(Serialize)]
pub(super) struct Rolls {
    ready: u32,
    watch: u32,
    plans: Vec<Plan>,
}

#[derive(Serialize)]
struct Evidence {
    weak: Option<usize>,
    clue: Option<usize>,
    lead: Option<[usize; 2]>,
    warning: Option<Warning>,
}

#[derive(Serialize)]
pub(super) struct Extra {
    built: u8,
    chance: u8,
    watch: Vec<Reading>,
    cooldown: bool,
    attention: [u8; ZONES],
    reports: [bool; ZONES],
    evidence: Vec<Evidence>,
    spots: Vec<Spot>,
}

impl Game<'_> {
    pub(super) fn depth_day(&self, version: u16) -> Day {
        Day {
            version,
            intensity: self.dice.roll(Domain::Dawn, 0, 1, 0, 4),
            chance: self.dice.roll(Domain::Dawn, 0, 0, 0, 3),
            home: self.s.opponent,
            profile: self.s.trail.as_ref().map(|m| m.profile),
            clues: self.pack.data.clues,
        }
    }

    pub(super) fn depth_rolls(&self) -> Rolls {
        let s = &self.s;
        let rate = s.trail.as_ref().map_or(4, |m| {
            u32::from(self.pack.data.tuning.readiness[m.profile as usize])
        });
        let plans = s
            .roots
            .iter()
            .enumerate()
            .map(|(index, root)| {
                let recurrence =
                    usize::from(index != 0 && root.hour == 1 && root.cell == self.pack.opening);
                let draw = |domain, bound| {
                    self.dice
                        .roll(domain, root.hour, root.cell, recurrence, bound)
                };
                let ring = self.pack.approaches(root.cell);
                // The landing cell addresses the spark draw. The checker derives
                // the three survey cells and the landing independently.
                let spark = self.survey(index).map_or(0, |(_, w)| {
                    self.dice.roll(Domain::Spark, w.due, root.cell, w.cell, 100)
                });
                Plan {
                    offset: draw(Domain::Landing, ring.len() as u32),
                    ring,
                    clue: draw(Domain::Clue, 100),
                    weak: draw(Domain::Weak, 100),
                    lead: draw(Domain::Lead, ZONES as u32),
                    partner: draw(Domain::Partner, (ZONES - 1) as u32),
                    spark,
                }
            })
            .collect();
        Rolls {
            ready: self.dice.roll(Domain::Ready, s.hour, 0, 0, rate),
            watch: self.dice.roll(Domain::Watch, s.hour, 0, 0, 100),
            plans,
        }
    }

    pub(super) fn depth_extra(&self) -> Extra {
        let s = &self.s;
        Extra {
            built: s.barriers_built,
            chance: s
                .briefing
                .as_ref()
                .map_or(SPOT_CHANCE, |b| b.opening_chance),
            watch: s
                .briefing
                .as_ref()
                .map_or_else(Vec::new, |b| b.watch.clone()),
            cooldown: s.cooldown,
            attention: s.trail.as_ref().map_or([0; ZONES], |m| m.attention),
            reports: s.reports,
            evidence: s
                .cases
                .iter()
                .map(|c| Evidence {
                    weak: c.weak.map(|x| x as usize),
                    clue: c.clue.map(|x| x as usize),
                    lead: c.lead,
                    warning: c.warning,
                })
                .collect(),
            spots: s.spots.clone(),
        }
    }
}
