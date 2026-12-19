use crate::{Command::*, rng::Domain, *};

impl Game<'_> {
    /// Every index here has passed PlayerView::preview on this same revision.
    pub(crate) fn apply(&mut self, cmd: &Command, p: Preview) -> Result<(), Rejection> {
        let s = &mut self.s;
        let specialist = match *cmd {
            Deploy(u, id) | Move(u, id) => {
                s.units[u].position = if u == 2 {
                    Position::Inbound(id)
                } else {
                    Position::At(id)
                };
                s.units[u].endurance -= 1;
                0
            }
            Recall(u) => {
                s.units[u].position = Position::Returning;
                s.units[u].endurance = s.units[u].endurance.saturating_sub(1);
                0
            }
            Resupply(u) => {
                s.units[u].endurance = 8;
                0
            }
            Observe(u) => {
                let at = s.units[u].active().ok_or(Rejection::Unit)?;
                s.observe(at, if u == 2 { 2 } else { 1 });
                s.units[u].endurance -= 1;
                1
            }
            Ranged(id) | Close(id, ..) => {
                let Occupancy::Fire(root, level) = s.board[id] else {
                    return Err(Rejection::Target);
                };
                let (remaining, role) = if let Close(_, r, stage) = *cmd {
                    let direction = direction(id, stage).ok_or(Rejection::Target)?;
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
                    s.cases[h].handled = true;
                } else if remaining < level {
                    s.board[id] = Occupancy::Fire(root, remaining);
                    s.damped[id] = true;
                }
                s.see(id);
                role
            }
            Prevent(id) => {
                s.barriers[id] = true;
                2
            }
            Patrol(z) => {
                s.watched[z] = true;
                1
            }
            Investigate(h) => {
                let root = &s.roots[s.handles[h]];
                let [a, b, _] = self.pack.data.clues[root.origin as usize];
                // Dawn and an end-of-hour-one recurrence may share cell and hour.
                // Keep the address independent of unrelated roots elsewhere.
                let recurrence = usize::from(
                    s.handles[h] != 0 && root.hour == 1 && root.cell == self.pack.opening,
                );
                let n = self
                    .dice
                    .roll(Domain::Clue, root.hour, root.cell, recurrence, 100);
                s.cases[h].clue = Some(if n < u32::from(a) {
                    Clue::Weather
                } else if n < u32::from(a + b) {
                    Clue::Workshop
                } else {
                    Clue::Trace
                });
                3
            }
            MovePost(id) => {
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
            _ => return Err(Rejection::Phase),
        };
        let role = if s.crew[specialist].fit {
            specialist
        } else {
            s.crew
                .iter()
                .position(|c| c.fit)
                .ok_or(Rejection::Resource)?
        };
        s.crew[role].fatigue = (s.crew[role].fatigue + 5).min(100);
        s.visibility[p.zone] = (s.visibility[p.zone] + p.signal).min(31);
        s.orders -= 1;
        Ok(())
    }
}
