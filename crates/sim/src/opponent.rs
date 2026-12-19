use crate::{rng::Domain, *};

/// A half-open interval per positive weight. Out-of-range draws cannot select a cell.
pub fn choose(weights: &[u8], mut draw: u32) -> Option<usize> {
    for (i, &w) in weights.iter().enumerate() {
        if draw < u32::from(w) {
            return Some(i);
        }
        draw -= u32::from(w);
    }
    None
}

pub(crate) struct OpponentView {
    pub hour: u8,
    pub present: bool,
    pub cooldown: bool,
    pub weights: Vec<(Cell, u8)>,
}
impl OpponentView {
    pub fn decide(self, ready: bool, draw: Option<u32>) -> Decision {
        let action = if !self.present {
            Intent::Absent
        } else if self.cooldown {
            Intent::Cooldown
        } else if !ready {
            Intent::Waiting
        } else {
            let values: Vec<_> = self.weights.iter().map(|&(_, w)| w).collect();
            draw.and_then(|n| choose(&values, n))
                .map(|idx| Intent::Strike(self.weights[idx].0))
                .unwrap_or(Intent::Deterred)
        };
        Decision {
            hour: self.hour,
            action,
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
                    weights.push((
                        id,
                        (2 * terrain.value + terrain.access).saturating_sub(s.visibility[t.zone]),
                    ));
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
        let ready = view.present
            && !view.cooldown
            && self.dice.roll(Domain::Ready, view.hour, 0, 0, 4) == 0;
        let total = view.weights.iter().map(|&(_, w)| u32::from(w)).sum::<u32>();
        let draw =
            (ready && total > 0).then(|| self.dice.roll(Domain::Attack, view.hour, 0, 0, total));
        let decision = view.decide(ready, draw);
        self.s.cooldown = false;
        if let Intent::Strike(id) = decision.action {
            self.s.ignite(id, Origin::Hostile);
            self.s.cooldown = true;
        }
        self.s.decisions.push(decision);
    }
}
