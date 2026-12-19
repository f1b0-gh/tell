use crate::{
    ids::{Order, Order::*},
    rng::Domain,
    *,
};

pub(crate) fn lead(first: usize, draw: usize) -> [usize; 2] {
    let second = draw + usize::from(draw >= first);
    [first.min(second), first.max(second)]
}

fn clue(row: [u8; 3], n: u32) -> Clue {
    if n < u32::from(row[0]) {
        Clue::Weather
    } else if n < u32::from(row[0]) + u32::from(row[1]) {
        Clue::Workshop
    } else {
        Clue::Trace
    }
}
impl Game<'_> {
    pub(crate) fn paid_clue(&self, index: usize) -> Clue {
        let root = self.s.roots[index];
        let recurrence =
            usize::from(index != 0 && root.hour == 1 && root.cell == self.pack.opening);
        let n = self
            .dice
            .roll(Domain::Clue, root.hour, root.cell, recurrence, 100);
        clue(self.pack.data.clues[root.origin as usize], n)
    }
    /// Every index here has passed PlayerView::preview on this same revision.
    pub(crate) fn apply(&mut self, cmd: Order, p: Preview) -> Result<(), Rejection> {
        let report = if let Investigate(h) = cmd {
            let index = self.s.handles[h.index()];
            Some((self.paid_clue(index), self.survey(index)))
        } else {
            None
        };
        let s = &mut self.s;
        let specialist = match cmd {
            Deploy(u, id) | Move(u, id) => {
                let u = u.index();
                let id = id.index();
                s.units[u].position = if u == 2 {
                    Position::Inbound(id)
                } else {
                    Position::At(id)
                };
                s.units[u].endurance -= 1;
                0
            }
            Recall(u) => {
                let u = u.index();
                s.units[u].position = Position::Returning;
                s.units[u].endurance = s.units[u].endurance.saturating_sub(1);
                0
            }
            Resupply(u) => {
                let u = u.index();
                s.units[u].endurance = 8;
                0
            }
            Observe(u) => {
                let u = u.index();
                let at = s.units[u].active().ok_or(Rejection::Unit)?;
                s.observe(at, if u == 2 { 2 } else { 1 });
                s.units[u].endurance -= 1;
                1
            }
            Ranged(id) | Close(id, ..) => {
                let id = id.index();
                let Occupancy::Fire(root, level) = s.board[id] else {
                    return Err(Rejection::Target);
                };
                let (remaining, role) = if let Close(_, r, stage) = cmd {
                    let r = r.index();
                    let direction = direction(id, stage.index()).ok_or(Rejection::Target)?;
                    s.close -= 1;
                    s.crew[r].committed = true;
                    s.exposures[r] = Some(Exposure {
                        level,
                        direction,
                        cover: s.units.iter().any(|u| u.active() == Some(id)),
                    });
                    (level - 1, r)
                } else {
                    let chance = p.success.ok_or(Rejection::Target)?;
                    let success =
                        self.dice
                            .roll(Domain::Response, s.hour, id, s.ranged as usize, 100)
                            < u32::from(chance);
                    s.ranged -= 1;
                    (if success { 0 } else { level }, 2)
                };
                if remaining == 0 {
                    s.board[id] = Occupancy::Clear;
                    let h = s
                        .handles
                        .iter()
                        .position(|&i| i == root)
                        .ok_or(Rejection::Target)?;
                    if s.setup.scenario == Scenario::Trail && !s.cases[h].handled {
                        let origin = s.roots[root];
                        let idx = usize::from(
                            root != 0 && origin.hour == 1 && origin.cell == self.pack.opening,
                        );
                        let n = self
                            .dice
                            .roll(Domain::Weak, origin.hour, origin.cell, idx, 100);
                        s.cases[h].weak =
                            Some(clue(self.pack.data.tuning.weak[origin.origin as usize], n));
                    }
                    s.cases[h].handled = true;
                } else if remaining < level {
                    s.board[id] = Occupancy::Fire(root, remaining);
                    s.damped[id] = true;
                }
                s.see(id);
                role
            }
            Prevent(id) => {
                let id = id.index();
                s.barriers[id] = true;
                s.barriers_built += u8::from(self.spotting);
                2
            }
            Patrol(z) => {
                let z = z.index();
                s.watched[z] = true;
                1
            }
            Investigate(h) => {
                let h = h.index();
                let root = &s.roots[s.handles[h]];

                // Dawn and an end-of-hour-one recurrence may share cell and hour.
                // Keep the address independent of unrelated roots elsewhere.
                let recurrence = usize::from(
                    s.handles[h] != 0 && root.hour == 1 && root.cell == self.pack.opening,
                );
                let (sign, survey) = report.ok_or(Rejection::Target)?;
                s.cases[h].clue = Some(sign);
                if s.setup.scenario == Scenario::Trail {
                    // Sorting conceals which member of a pair is privileged.
                    let first = if root.origin == Origin::Hostile {
                        s.opponent.ok_or(Rejection::Target)?
                    } else {
                        self.dice
                            .roll(Domain::Lead, root.hour, root.cell, recurrence, ZONES as u32)
                            as usize
                    };
                    let j = self.dice.roll(
                        Domain::Partner,
                        root.hour,
                        root.cell,
                        recurrence,
                        (ZONES - 1) as u32,
                    ) as usize;
                    s.cases[h].lead = Some(lead(first, j));
                }
                if let Some((sites, warning)) = survey {
                    s.cases[h].warning = Some(warning);
                    for id in sites {
                        s.see(id);
                    }
                }
                3
            }
            MovePost(id) => {
                let id = id.index();
                s.post = id;
                for c in &mut s.crew {
                    if c.fit {
                        c.fatigue = (c.fatigue + 15).min(100)
                    }
                }
                s.observe(id, 1);
                s.orders -= 1;
                return Ok(());
            }
        };
        let role = if s.crew[specialist].fit {
            specialist
        } else {
            s.crew
                .iter()
                .position(|c| c.fit)
                .ok_or(Rejection::Resource)?
        };
        s.crew[role].fatigue = (s.crew[role].fatigue + self.pack.data.tuning.fatigue).min(100);
        s.visibility[p.zone] = (s.visibility[p.zone] + p.signal).min(31);
        s.orders -= 1;
        Ok(())
    }
}
