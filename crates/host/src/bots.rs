use tell_sim::{Command::*, *};
use thiserror::Error;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Policy {
    Wait,
    Response,
    Mixed,
    Blind,
}
impl Policy {
    pub fn parse(name: &str) -> Result<Self, &'static str> {
        match name {
            "wait" => Ok(Self::Wait),
            "response" => Ok(Self::Response),
            "mixed" => Ok(Self::Mixed),
            "blind" => Ok(Self::Blind),
            _ => Err("unknown policy"),
        }
    }
}
/// Normalize public weights, distributing ties in stable class order.
pub fn estimate(weights: [u32; 3]) -> Option<[u16; 3]> {
    let w = weights.map(u64::from);
    let total = w.iter().sum::<u64>();
    if total == 0 {
        return None;
    }
    let mut out = w.map(|n| ((n * 10000) / total) as u16);
    let left = 10000 - out.iter().sum::<u16>();
    let mut ids = [0, 1, 2];
    ids.sort_by_key(|&i| std::cmp::Reverse(w[i] * 10000 % total));
    for &i in ids.iter().take(usize::from(left)) {
        out[i] += 1
    }
    Some(out)
}
pub fn evidence(view: &PlayerView<'_>, clue: Clue) -> [u32; 3] {
    let mut w = view
        .pack
        .rules()
        .clues
        .map(|row| u32::from(row[clue as usize]));
    if view.scenario != Scenario::Mystery {
        w[2] = 0
    }
    w
}
/// Only public information enters a policy. Blind pays for the same clues but discards them.
pub fn decide(view: &PlayerView<'_>, policy: Policy) -> Command {
    let informed = policy == Policy::Mixed;
    let investigate = matches!(policy, Policy::Mixed | Policy::Blind);
    let pick = |c: &CaseView| -> Origin {
        let Some(clue) = c.clue.filter(|_| informed) else {
            return Origin::Natural;
        };
        let [n, a, h] = evidence(view, clue);
        if h > n.max(a) {
            Origin::Hostile
        } else if a > n {
            Origin::Accidental
        } else {
            Origin::Natural
        }
    };
    let suspect = view.cases.iter().find(|c| pick(c) == Origin::Hostile);
    if view.phase == Phase::Ballot {
        return Ballot {
            present: suspect.is_some(),
            calls: view.cases.iter().map(|c| Some(pick(c))).collect(),
        };
    }
    if view.orders == 0 || policy == Policy::Wait {
        return EndHour;
    }
    let legal = |c: &Command| view.check(c).is_ok();
    let p = view.pack;
    let mut fires = (0..SIZE)
        .filter(|&i| matches!(view.current(i), Some(Occupancy::Fire(..))))
        .collect::<Vec<_>>();
    fires.sort_by_key(|&i| distance(i, view.post));
    for id in fires {
        if legal(&Ranged(id)) {
            return Ranged(id);
        }
        for &stage in &p.cells()[id].near {
            for r in 0..4 {
                let cmd = Close(id, r, stage);
                if view
                    .preview(&cmd)
                    .is_ok_and(|odds| odds.injury == Some(0) && odds.shift.unwrap_or(0) == 0)
                {
                    return cmd;
                }
            }
        }
    }
    if investigate {
        for h in 0..view.cases.len() {
            if legal(&Investigate(h)) {
                return Investigate(h);
            }
        }
        if let Some(case) = suspect {
            let z = p.cells()[case.first].zone;
            if legal(&Patrol(z)) {
                return Patrol(z);
            }
        }
    }
    // Revisit stale reports first, then move coverage towards disturbance zones.
    for u in [2, 0, 1] {
        let unit = view.units[u];
        if legal(&Resupply(u)) {
            return Resupply(u);
        }
        if let Some(id) = unit.active() {
            if view.current(id).is_none() && legal(&Observe(u)) {
                return Observe(u);
            }
        } else if unit.position == Position::Base {
            let best = (0..SIZE)
                .filter(|&i| legal(&Deploy(u, i)))
                .max_by_key(|&i| {
                    let tile = &p.cells()[i];
                    (
                        view.reports[tile.zone],
                        view.current(i).is_none(),
                        view.units
                            .iter()
                            .filter_map(Unit::active)
                            .map(|id| distance(i, id))
                            .min()
                            .unwrap_or(0),
                        distance(i, view.post),
                    )
                });
            if let Some(i) = best {
                return Deploy(u, i);
            }
        }
    }
    if investigate {
        for i in 0..SIZE {
            if view.reports[p.cells()[i].zone] && legal(&Prevent(i)) {
                return Prevent(i);
            }
        }
    }
    EndHour
}
#[derive(Debug, Error)]
pub enum RunError {
    #[error(transparent)]
    Replay(#[from] ReplayError),
    #[error("invariant failed: {0}")]
    Invariant(&'static str),
}
pub fn play(pack: &Pack, setup: Setup, policy: Policy) -> Result<Session<'_>, RunError> {
    let mut session = Session::new(pack, setup)?;
    while session.game().result().is_none() {
        if session.journal().entries.len() >= 73 {
            return Err(RunError::Invariant("too many commands"));
        }
        let view = session.view();
        let cmd = decide(&view, policy);
        let old = session.game().clone();
        if old.step(&Investigate(usize::MAX)).is_ok() {
            return Err(RunError::Invariant("invalid command accepted"));
        }
        session.submit(cmd.clone())?;
        old.verify_next(session.game(), &cmd)
            .map_err(RunError::Invariant)?;
    }
    Ok(session)
}
