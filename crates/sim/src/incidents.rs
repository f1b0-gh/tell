use crate::{rng::Domain, state::State, *};
impl Game<'_> {
    pub(crate) fn starts(&mut self) {
        let hour = self.s.hour;
        if hour == HOURS || self.s.setup.scenario == Scenario::Quiet {
            return;
        }
        let strength = self.pack.data.wind[hour as usize - 1][1];
        let (natural, accident) = self.pack.data.tuning.incident_rates(self.rules.timed());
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
        let hits: [_; SIZE] = tell_mechanics::propagation::propagate(
            |source| match *old.get(source)? {
                Occupancy::Fire(root, _) => Some(root),
                _ => None,
            },
            |source| {
                let t = &p.tiles[source];
                t.near.iter().chain(&t.links).copied()
            },
            |source, target| {
                if s.board[target] != Occupancy::Clear || s.barriers[target] {
                    return false;
                }
                let terrain = &p.data.terrain[p.tiles[target].terrain];
                let chance = p.data.tuning.spread_chance(
                    terrain.sensitivity,
                    severity,
                    wind,
                    p.geometry.direction(source, target),
                );
                percent_hit(
                    self.dice.roll(Domain::Spread, s.hour, source, target, 100),
                    chance,
                )
            },
        );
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
        let exposure = self.pack.data.tuning.exposure;
        let risks = s
            .exposures
            .map(|e| e.map(|e| exposure.chances(e, wind, next)));
        for domain in [Domain::Contact, Domain::Shift] {
            for (role, risk) in risks.iter().enumerate() {
                let Some((contact, shift)) = *risk else {
                    continue;
                };
                if !s.crew[role].fit {
                    continue;
                }
                let chance = if matches!(domain, Domain::Shift) {
                    let Some(chance) = shift else { continue };
                    chance
                } else {
                    contact
                };
                if percent_hit(self.dice.roll(domain, s.hour, role, 0, 100), chance) {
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
            .map(|(i, _)| self.pack.geometry.distance(s.post, i))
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
        s.orders = self.rules.next_budget(fit, nearest <= 2);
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
                && self
                    .pack
                    .settlements
                    .iter()
                    .any(|&v| self.pack.geometry.distance(v, id) <= 2)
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
