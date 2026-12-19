//! Offline diagnostics. These see private states and never enter PlayerView.
use crate::*;
#[derive(Default, Debug)]
pub struct Audit {
    pub spread: u64,
    pub paired: u64,
    pub unused: u64,
    pub quiet: u64,
}
impl Audit {
    pub fn check(
        &mut self,
        old: &Game<'_>,
        new: &Game<'_>,
        cmd: &Command,
    ) -> Result<(), &'static str> {
        old.verify_next(new, cmd)?;
        if matches!(cmd, Command::Ballot { .. } | Command::Testify { .. }) {
            let score = new.result().ok_or("missing outcome")?.score;
            let lost = old.s.crew.iter().filter(|role| !role.fit).count();
            if usize::from(score.casualties) != lost {
                return Err("wrong casualty count");
            }
            // Even perfect attribution, survival and zero damage cannot
            // compensate for losing one more crew member.
            if lost < old.s.crew.len() {
                let sacrifice = Score {
                    casualties: score.casualties + 1,
                    survived: true,
                    settlements: 0,
                    loss: 0,
                    correct: old.s.roots.len(),
                    presence_correct: true,
                };
                if sacrifice >= score {
                    return Err("crew sacrifice rewarded");
                }
            }
        }
        if matches!(cmd, Command::EndHour) {
            let a = &old.s;
            let b = &new.s;
            self.unused += u64::from(a.orders);
            self.quiet += u64::from(!a.board.iter().any(|o| matches!(o, Occupancy::Fire(..))));
            self.spread += a
                .board
                .iter()
                .zip(&b.board)
                .filter(|(before, after)| {
                    **before == Occupancy::Clear
                        && matches!(after, Occupancy::Fire(root,_) if *root<a.roots.len())
                })
                .count() as u64;
        }
        // Hold the observation history fixed. Vary only hidden facts and a cell
        // outside current sight. Compare serialized outputs and public probes.
        if matches!(
            cmd,
            Command::EndHour | Command::Ballot { .. } | Command::Testify { .. }
        ) {
            let a = old.view();
            let mut twin = old.clone();
            twin.s.opponent = if old.s.opponent.is_some() {
                None
            } else {
                Some(0)
            };
            for root in &mut twin.s.roots {
                root.origin = if root.origin == Origin::Natural {
                    Origin::Accidental
                } else {
                    Origin::Natural
                };
            }
            let hidden = (0..a.seen.len()).find(|&id| a.current(id).is_none());
            if let Some(id) = hidden {
                twin.s.board[id] = if old.s.board[id] == Occupancy::Clear {
                    Occupancy::Fire(0, 1)
                } else {
                    Occupancy::Clear
                };
            }
            let b = twin.view();
            if serde_json::to_vec(&a).map_err(|_| "view encoding")?
                != serde_json::to_vec(&b).map_err(|_| "twin encoding")?
                || a.legal_actions() != b.legal_actions()
            {
                return Err("hidden state in observations");
            }
            if let Some(id) = hidden {
                for probe in [Command::Prevent(id), Command::Ranged(id)] {
                    if a.check(&probe) != b.check(&probe)
                        || a.preview(&probe) != b.preview(&probe)
                        || a.check(&probe).is_ok()
                    {
                        return Err("hidden target disclosed");
                    }
                }
            }
            self.paired += 1;
        }
        Ok(())
    }
}
