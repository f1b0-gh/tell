use crate::{rng::Domain, state::State, *};
pub fn spread_chance(
    sensitivity: u8,
    severity: u8,
    [wind, strength]: [u8; 2],
    dir: Option<u8>,
) -> u8 {
    let mut value = 10 * (i16::from(sensitivity) + i16::from(severity));
    if strength > 0 {
        if dir == Some(wind) {
            value += 15 * i16::from(strength)
        } else if dir == Some((wind % 6 + 3) % 6) {
            value -= 10
        }
    }
    value.clamp(0, 100) as u8
}
impl Game<'_> {
    pub(crate) fn starts(&mut self) {
        let hour = self.s.hour;
        if hour == HOURS || self.s.setup.scenario == Scenario::Quiet {
            return;
        }
        let strength = self.pack.data.wind[hour as usize - 1][1];
        let (natural, accident) = self.pack.data.tuning.incident_rates(self.spotting);
        for origin in [Origin::Natural, Origin::Accidental] {
            for (id, t) in self.pack.tiles.iter().enumerate() {
                if self.s.board[id] != Occupancy::Clear {
                    continue;
                }
                let ground = &self.pack.data.terrain[t.terrain];
                let (domain, rate) = match origin {
                    Origin::Natural => (
                        Domain::Natural,
                        u32::from(natural) * u32::from(ground.sensitivity + strength),
                    ),
                    Origin::Accidental if ground.access != 0 && (3..=9).contains(&hour) => (
                        Domain::Accident,
                        u32::from(accident) / if self.s.barriers[id] { 2 } else { 1 },
                    ),
                    _ => continue,
                };
                if self.dice.roll(domain, hour, id, 0, 10000) < rate {
                    self.s.ignite(id, origin);
                }
            }
        }
        if matches!(self.s.setup.scenario, Scenario::Mystery | Scenario::Trail) {
            self.attack();
        }
    }

    pub(crate) fn spread(&mut self, old: &[Occupancy]) {
        let s = &mut self.s;
        let p = self.pack;
        let wind = p.data.wind[s.hour as usize - 1];
        let severity = p.data.effective_severity(s.hour, &s.barriers);
        let mut hits = [None; SIZE];
        for (source, &occ) in old.iter().enumerate() {
            let Occupancy::Fire(root, _) = occ else {
                continue;
            };
            let tile = &p.tiles[source];
            let mut targets = tile.near.clone();
            targets.extend_from_slice(&tile.links);
            targets.sort_unstable();
            for target in targets {
                if s.board[target] != Occupancy::Clear || s.barriers[target] {
                    continue;
                }
                let terrain = &p.data.terrain[p.tiles[target].terrain];
                let chance = p.data.tuning.spread_chance(
                    terrain.sensitivity,
                    severity,
                    wind,
                    direction(source, target),
                );
                if self.dice.roll(Domain::Spread, s.hour, source, target, 100) < u32::from(chance) {
                    // Sources visit in cell order. First success wins, regardless of adjacency storage.
                    hits[target].get_or_insert(root);
                }
            }
        }
        for (id, &occ) in old.iter().enumerate() {
            if let Some(root) = hits[id] {
                s.board[id] = Occupancy::Fire(root, 1);
            } else if let Occupancy::Fire(root, level) = occ
                && !s.damped[id]
            {
                s.board[id] = if level == 3 {
                    Occupancy::Lost
                } else {
                    Occupancy::Fire(root, level + 1)
                };
            }
        }
        s.damped.fill(false);
    }

    fn safety(&mut self) {
        let s = &mut self.s;
        let wind = self.pack.data.wind[s.hour as usize - 1];
        let next = self.pack.data.wind[s.hour as usize];
        for (domain, w) in [(Domain::Contact, wind), (Domain::Shift, next)] {
            for (role, exposure) in s.exposures.iter().enumerate() {
                let Some(e) = exposure else { continue };
                if !s.crew[role].fit {
                    continue;
                }
                if matches!(domain, Domain::Shift)
                    && (wind[0] == next[0] || !downwind(next, e.direction))
                {
                    continue;
                }
                let chance = risk(e.level, w, e.direction, e.cover);
                if self.dice.roll(domain, s.hour, role, 0, 100) < u32::from(chance) {
                    s.crew[role].fit = false;
                }
            }
        }
        s.exposures.fill(None);
        for c in &mut s.crew {
            c.committed = false;
        }
    }

    pub(crate) fn end_hour(&mut self) {
        let old = self.s.board.clone();
        self.starts();
        self.resolve_spots();
        self.spread(&old);
        self.safety();
        let lost = self.lost_zones();
        let s = &mut self.s;
        let nearest = s
            .board
            .iter()
            .enumerate()
            .filter(|(_, t)| matches!(t, Occupancy::Fire(..)))
            .map(|(i, _)| distance(s.post, i))
            .min()
            .unwrap_or(u8::MAX);
        if nearest <= 1 {
            if let Some(c) = s.crew.iter_mut().find(|c| c.fit) {
                c.fit = false;
            }
            if s.ranged > 0 {
                s.ranged -= 1;
            } else {
                s.close = s.close.saturating_sub(1);
            }
        }
        let fit = s.crew.iter().filter(|c| c.fit).count() as u8;
        if s.hour == HOURS || fit == 0 || lost >= 3 {
            s.orders = 0;
            s.phase = Phase::Ballot;
            return;
        }
        s.hour += 1;
        s.orders = if self.spotting {
            shift_budget(fit, nearest <= 2)
        } else {
            1 + fit - u8::from(nearest <= 2)
        };
        s.watched.fill(false);
        s.barriers_built = 0;
        for n in &mut s.visibility {
            *n = n.saturating_sub(self.pack.data.tuning.decay);
        }
        s.tick_units();
        s.reports.fill(false);
        for (id, &before) in old.iter().enumerate() {
            if before == Occupancy::Clear
                && matches!(s.board[id], Occupancy::Fire(..))
                && self.pack.settlements.iter().any(|&v| distance(v, id) <= 2)
            {
                s.reports[self.pack.tiles[id].zone] = true;
            }
        }
        s.observe_base(self.pack);
    }
}
impl State {
    fn tick_units(&mut self) {
        for u in &mut self.units {
            if u.position != Position::Base {
                u.endurance = u.endurance.saturating_sub(1);
            }
            u.position = match u.position {
                Position::Returning => Position::Base,
                _ if u.endurance == 0 => Position::Base,
                Position::Inbound(to) => Position::At(to),
                other => other,
            };
        }
    }
}
