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
/// Only public information enters a policy. Blind pays for the same clues but discards them.
pub fn decide(view: &PlayerView<'_>, policy: Policy) -> Command {
    let informed = policy == Policy::Mixed;
    let investigate = matches!(policy, Policy::Mixed | Policy::Blind);
    let pick = |(h, c): (usize, &CaseView)| -> Origin {
        let Some(clue) = c.clue.filter(|_| informed) else {
            return Origin::Natural;
        };
        let [n, a, h] = crate::forecast::likelihood(view, h, Some(clue));
        if h > n.max(a) {
            Origin::Hostile
        } else if a > n {
            Origin::Accidental
        } else {
            Origin::Natural
        }
    };
    let suspect = view
        .cases
        .iter()
        .enumerate()
        .find(|&c| pick(c) == Origin::Hostile)
        .map(|(_, c)| c);
    if view.phase == Phase::Ballot {
        return Ballot {
            present: if investigate {
                crate::forecast::presence(view, informed) > 5000
            } else {
                false
            },
            calls: view
                .cases
                .iter()
                .enumerate()
                .map(|c| Some(pick(c)))
                .collect(),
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
    #[error("first failing command prefix {prefix:?}: {source}")]
    Prefix {
        prefix: Vec<Command>,
        #[source]
        source: Box<RunError>,
    },
}
pub fn play(pack: &Pack, setup: Setup, policy: Policy) -> Result<Session<'_>, RunError> {
    run_checked(pack, setup, policy, &mut Audit::default())
}
pub fn run_checked<'p>(
    pack: &'p Pack,
    setup: Setup,
    policy: Policy,
    audit: &mut Audit,
) -> Result<Session<'p>, RunError> {
    let mut session = Session::new(pack, setup)?;
    let mut prefix = Vec::new();
    while session.game().result().is_none() {
        let view = session.view();
        let cmd = decide(&view, policy);
        prefix.push(cmd.clone());
        let old = session.game().clone();
        let result = (|| -> Result<(), RunError> {
            if prefix.len() > 73 {
                return Err(RunError::Invariant("too many commands"));
            }
            let invalid = match prefix.len() % 3 {
                0 => Investigate(usize::MAX),
                1 => Ranged(SIZE),
                _ => Deploy(usize::MAX, 0),
            };
            if old.step(&invalid).is_ok() {
                return Err(RunError::Invariant("invalid command accepted"));
            }
            session.submit(cmd.clone())?;
            audit
                .check(&old, session.game(), &cmd)
                .map_err(RunError::Invariant)
        })();
        if let Err(source) = result {
            return Err(RunError::Prefix {
                prefix,
                source: Box::new(source),
            });
        }
    }
    Ok(session)
}
