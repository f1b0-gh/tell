use crate::{rng::Domain, *};

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub enum Profile {
    Opportunist,
    Demonstrative,
    Targeted,
    Infiltrated,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub(crate) struct Memory {
    pub profile: Profile,
    pub attention: [u8; ZONES],
}
impl Memory {
    pub(crate) fn new(dice: &rng::Dice) -> Self {
        let profile = match dice.roll(Domain::Profile, 0, 0, 0, 4) {
            0 => Profile::Opportunist,
            1 => Profile::Demonstrative,
            2 => Profile::Targeted,
            _ => Profile::Infiltrated,
        };
        Self {
            profile,
            attention: [0; ZONES],
        }
    }
}

pub(crate) struct OpponentView {
    pub hour: u8,
    pub present: bool,
    pub cooldown: bool,
    pub weights: Vec<(Cell, u8)>,
}
impl OpponentView {
    pub fn decide(self, ready: bool, draw: Option<u32>) -> Decision {
        Decision {
            hour: self.hour,
            action: tell_mechanics::opponent::decide(
                self.present,
                self.cooldown,
                ready,
                draw,
                &self.weights,
            ),
            weights: self.weights,
            draw,
        }
    }
}
impl Game<'_> {
    pub(crate) fn opponent_view(&self) -> OpponentView {
        let s = &self.s;
        let mut weights = Vec::new();
        if let Some(home) = s.opponent {
            for (id, t) in self.pack.tiles.iter().enumerate() {
                let terrain = &self.pack.data.terrain[t.terrain];
                if self.pack.connected[home][t.zone]
                    && terrain.access > 0
                    && s.board[id] == Occupancy::Clear
                {
                    let mut weight =
                        (2 * terrain.value + terrain.access).saturating_sub(s.visibility[t.zone]);
                    if let Some(memory) = &s.trail {
                        let same = t.zone == home;
                        if memory.profile == Profile::Targeted && !same {
                            continue;
                        }
                        // Each profile observes the same deterrence threshold. Prior
                        // strikes attract a showman, and repel an opportunist.
                        let attention = memory.attention[t.zone];
                        let draw = match memory.profile {
                            Profile::Demonstrative => {
                                1 + u8::from(self.pack.settlements.contains(&id))
                                    + u8::from(attention > 0)
                            }
                            Profile::Infiltrated => {
                                1 + u8::from(self.pack.geometry.distance(s.post, id) <= 2)
                            }
                            _ => 1,
                        };
                        if memory.profile == Profile::Opportunist {
                            weight = weight.saturating_sub(attention);
                        }
                        if same {
                            weight *= self.pack.data.tuning.home[memory.profile as usize];
                        }
                        weight = weight.saturating_mul(draw);
                    }
                    if s.briefing.is_some() && !self.pack.data.tuning.fixed_targets {
                        weight =
                            weight.saturating_mul(self.pack.target_factor(id, s.post, &s.barriers));
                    }
                    weights.push((id, weight));
                }
            }
        }
        OpponentView {
            hour: s.hour,
            present: s.opponent.is_some(),
            cooldown: s.cooldown,
            weights,
        }
    }
    pub(crate) fn attack(&mut self) {
        let view = self.opponent_view();
        let rate = self.s.trail.as_ref().map_or(4, |m| {
            u32::from(self.pack.data.tuning.readiness[m.profile as usize])
        });
        let ready = view.present
            && !view.cooldown
            && self.dice.roll(Domain::Ready, view.hour, 0, 0, rate) == 0;
        let total = view.weights.iter().map(|&(_, w)| u32::from(w)).sum::<u32>();
        let draw =
            (ready && total > 0).then(|| self.dice.roll(Domain::Attack, view.hour, 0, 0, total));
        let decision = view.decide(ready, draw);
        self.s.cooldown = false;
        if let Intent::Strike(id) = decision.action {
            self.s.ignite(id, Origin::Hostile);
            if let Some(memory) = &mut self.s.trail {
                let zone = self.pack.tiles[id].zone;
                memory.attention[zone] = (memory.attention[zone] + 1).min(3);
            }
            self.s.cooldown = true;
        }
        self.listen(matches!(
            decision.action,
            Intent::Strike(_) | Intent::Deterred
        ));
        self.s.decisions.push(decision);
    }
}

impl Pack {
    /// An opponent can see the post, settlements and constructed defences.
    /// A barrier reduces the targeting bonus but cannot stop a direct strike.
    pub fn target_factor(&self, id: Cell, post: Cell, barriers: &[bool]) -> u8 {
        if post >= self.geometry.size() || id >= self.geometry.size() {
            return 1;
        }
        tell_mechanics::opponent::priority(
            self.geometry.distance(id, post) <= 1,
            barriers.get(id) != Some(&false),
            self.settlements.contains(&id),
            self.settlements
                .iter()
                .any(|&v| self.geometry.distance(id, v) == 1 && barriers.get(v) == Some(&false)),
        )
    }
}
