use tell_sim::{Command::*, *};
use thiserror::Error;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Policy {
    Wait,
    Response,
    Mixed,
    Blind,
    Saved,
    Always,
    SkipDawn,
    Legacy,
    LegacyBlind,
    Random,
    Prevent,
    Patrol,
    Reckless,
    Retreat,
}
impl Policy {
    pub fn parse(name: &str) -> Result<Self, &'static str> {
        match name {
            "wait" => Ok(Self::Wait),
            "response" => Ok(Self::Response),
            "mixed" => Ok(Self::Mixed),
            "blind" => Ok(Self::Blind),
            "saved" => Ok(Self::Saved),
            "always" => Ok(Self::Always),
            "skip-dawn" => Ok(Self::SkipDawn),
            "legacy" => Ok(Self::Legacy),
            "legacyblind" => Ok(Self::LegacyBlind),
            "random" => Ok(Self::Random),
            "prevent" => Ok(Self::Prevent),
            "patrol" => Ok(Self::Patrol),
            "reckless" => Ok(Self::Reckless),
            "retreat" => Ok(Self::Retreat),
            _ => Err("unknown policy"),
        }
    }
}
/// Every input to action selection is visible to the player. A blind run knows
/// which investigations it paid for but discards the evidence they returned.
pub fn forecast_for(v: &PlayerView<'_>, policy: Policy) -> crate::Forecast {
    crate::forecast::assessment(
        v,
        matches!(
            policy,
            Policy::Mixed | Policy::Saved | Policy::Legacy | Policy::Always | Policy::SkipDawn
        ),
    )
}

pub fn decide(v: &PlayerView<'_>, policy: Policy) -> Command {
    let choice = strategy(v, policy);
    if let Some(case) = v.council
        && let Ballot { present, calls } = choice
    {
        // Automated responders defer a disputed identity to a hearing.
        return Testify {
            present,
            calls,
            testimony: Testimony {
                subject: case.subject,
                verdict: Verdict::Inquire,
                citations: vec![],
            },
        };
    }
    choice
}

fn strategy(v: &PlayerView<'_>, policy: Policy) -> Command {
    if matches!(
        policy,
        Policy::Mixed | Policy::Blind | Policy::Saved | Policy::Always | Policy::SkipDawn
    ) {
        return defend(v, policy);
    }
    if v.phase == Phase::Playing && v.orders > 0 {
        match policy {
            Policy::Random => {
                // A fixed sampler over legal actions, addressed by the public
                // clock and observations. It never uses the world's seed.
                let actions = v.legal_actions();
                let mut x = u32::from(v.hour) * 7 + u32::from(v.orders);
                for n in v.visibility {
                    x = x
                        .wrapping_mul(1664525)
                        .wrapping_add(1013904223 + u32::from(n));
                }
                return actions
                    .get(x as usize % actions.len().max(1))
                    .cloned()
                    .unwrap_or(EndHour);
            }
            Policy::Patrol => {
                return (0..ZONES)
                    .map(Patrol)
                    .find(|c| v.check(c).is_ok())
                    .unwrap_or(EndHour);
            }
            Policy::Prevent => {
                if let Some(cmd) = (0..v.pack.cells().len())
                    .map(Prevent)
                    .find(|c| v.check(c).is_ok())
                {
                    return cmd;
                }
            }
            Policy::Reckless => {
                if let Some(cmd) = v
                    .legal_actions()
                    .into_iter()
                    .filter(|cmd| matches!(cmd, Close(..)))
                    .max_by_key(|cmd| {
                        v.preview(cmd)
                            .map_or(0, |p| p.injury.unwrap_or(0) + p.shift.unwrap_or(0))
                    })
                {
                    return cmd;
                }
            }
            Policy::Retreat => {
                return v
                    .legal_actions()
                    .into_iter()
                    .filter_map(|cmd| {
                        let MovePost(id) = cmd else { return None };
                        let nearest = (0..v.pack.cells().len())
                            .filter(|&i| matches!(v.current(i), Some(Occupancy::Fire(..))))
                            .map(|i| v.pack.geometry().distance(id, i))
                            .min()?;
                        (nearest > 1).then_some((nearest, cmd))
                    })
                    .max_by_key(|(d, _)| *d)
                    .map_or(EndHour, |(_, cmd)| cmd);
            }
            _ => {}
        }
    }
    legacy(v, policy)
}

// Utility per 10,000 decision windows. A post hit consumes a crew member,
// so protect its neighbourhood more heavily than terrain or settlements.
pub(crate) fn damage(v: &PlayerView<'_>) -> [u64; SIZE] {
    let settlements = v.pack.settlements();
    std::array::from_fn(|i| {
        let Some(t) = v.pack.cells().get(i) else {
            return 0;
        };
        let value = v.pack.rules().terrain[t.terrain].value;
        1 + u64::from(value)
            + 10 * u64::from(settlements[t.zone] == i)
            + match v.pack.geometry().distance(i, v.post) {
                0 | 1 => 80,
                2 => 10,
                _ => 0,
            }
    })
}

// A paid survey and the barrier consume two orders. The rotation is uniform,
// so each of the public approaches has the same marginal landing probability.
// A site already protected or occupied contributes zero avoidable damage.
fn survey_gain(v: &PlayerView<'_>, costs: &[u64; SIZE]) -> u64 {
    let Some(case) = v.cases.first() else {
        return 0;
    };
    if v.hour > 2 || v.barriers_left == Some(0) {
        return 0;
    }
    let mut weights = [0u64; 5];
    let mut losses = [0u64; 5];
    for (i, id) in v.pack.approaches(case.first).into_iter().enumerate() {
        weights[i] = 1;
        if !v.barriers[id] && !matches!(v.current(id), Some(Occupancy::Lost | Occupancy::Fire(..)))
        {
            losses[i] = costs[id];
        }
    }
    libara::weighted_loss(&weights, &losses)
        .and_then(|r| r.floor_scaled(100 * u64::from(v.flare_chance(0))))
        .map_or(0, |n| n as u64)
}
fn defend(v: &PlayerView<'_>, policy: Policy) -> Command {
    if v.phase == Phase::Ballot {
        let f = forecast_for(v, policy);
        return Ballot {
            present: f.present > 5000,
            calls: f
                .origins
                .iter()
                .map(|&[n, a, h]| {
                    Some(if h > n.max(a) {
                        Origin::Hostile
                    } else if a > n {
                        Origin::Accidental
                    } else {
                        Origin::Natural
                    })
                })
                .collect(),
        };
    }
    if v.orders == 0 {
        return EndHour;
    }
    let costs = damage(v);
    let mut best = (0, EndHour);
    let severity = v.pack.rules().effective_severity(v.hour, &v.barriers);
    let mut incoming = [0; SIZE];
    for (id, tile) in v.pack.cells().iter().enumerate() {
        let Some(Occupancy::Fire(_, level)) = v.current(id) else {
            continue;
        };
        let mut harm = 10000 * costs[id];
        for &to in tile.near.iter().chain(&tile.links) {
            if v.barriers[to]
                || matches!(v.current(to), Some(Occupancy::Lost | Occupancy::Fire(..)))
            {
                continue;
            }
            let rules = v.pack.rules();
            let sensitivity = rules.terrain[v.pack.cells()[to].terrain].sensitivity;
            let chance = u64::from(rules.tuning.spread_chance(
                sensitivity,
                severity,
                v.wind,
                v.pack.geometry().direction(id, to),
            ));
            harm += 100 * chance * costs[to];
            incoming[to] += (10000 - incoming[to]) * chance / 100;
        }
        let mut offer = |score, cmd| {
            if score > best.0 {
                best = (score, cmd)
            }
        };
        if let Ok(p) = v.preview(&Ranged(id)) {
            offer(harm * u64::from(p.success.unwrap_or(0)) / 100, Ranged(id));
        }
        if level == 1 && v.close > 0 {
            'stage: for &stage in &tile.near {
                for role in [0, 1, 3, 2] {
                    let cmd = Close(id, role, stage);
                    if v.preview(&cmd)
                        .is_ok_and(|p| p.injury == Some(0) && p.shift.unwrap_or(0) == 0)
                    {
                        offer(harm, cmd);
                        break 'stage;
                    }
                }
            }
        }
    }
    for (i, chance) in incoming.iter().enumerate() {
        let score = costs[i] * chance;
        if score > best.0 && v.check(&Prevent(i)).is_ok() {
            best = (score, Prevent(i));
        }
    }
    if matches!(policy, Policy::Mixed | Policy::Always | Policy::SkipDawn) {
        for (h, c) in v.cases.iter().enumerate() {
            if let Some(w) = c.warning
                && w.due >= v.hour
                && v.check(&Prevent(w.cell)).is_ok()
            {
                let score = costs[w.cell] * u64::from(v.flare_chance(h)) * 100;
                if score > best.0 {
                    best = (score, Prevent(w.cell));
                }
            }
        }
    }
    if best.0 > 0 || v.hour == HOURS || v.scenario == Scenario::Quiet {
        return best.1;
    }
    let mut compare_opening = false;
    if policy != Policy::Saved
        && v.orders > 1
        && matches!(v.scenario, Scenario::Mystery | Scenario::Trail)
        && let Some(cmd) = (usize::from(v.spot_chance == 0)..v.cases.len())
            .rev()
            .filter(|&i| v.spot_chance == 0 || v.hour <= v.cases[i].spotted + 1)
            .map(Investigate)
            .find(|c| v.check(c).is_ok())
    {
        if cmd != Investigate(0) || v.briefing.is_none() || policy == Policy::Always {
            return cmd;
        }
        compare_opening = policy != Policy::SkipDawn;
    }
    let f = forecast_for(v, policy);
    let mut offer = |score, cmd| {
        if score > best.0 && v.check(&cmd).is_ok() {
            best = (score, cmd)
        }
    };
    for (z, gain) in crate::forecast::patrol_gains(v, &f, &costs)
        .into_iter()
        .enumerate()
    {
        let listening = v.briefing.is_some() && !v.listening() && v.hour < HOURS;
        offer(gain + 1000 * u64::from(listening && gain > 0), Patrol(z));
    }
    let (_, accident_rate) = v.pack.rules().tuning.incident_rates(v.spot_chance > 0);
    let mut interest = [0; SIZE];
    for (id, tile) in v.pack.cells().iter().enumerate() {
        let z = tile.zone;
        // A per-cell proxy for nearby unseen spread. Barriers protect
        // subsequent shifts and halve accident rates through hour 9.
        let reported = v.reports[z];
        let accident = u64::from(v.hour <= 9 && v.pack.rules().terrain[tile.terrain].access > 0);
        let prevention = u64::from(accident_rate / 2) * accident * u64::from(10 - v.hour.min(10))
            + 300 * u64::from(reported)
            + 20 * u64::from(HOURS - v.hour);
        offer(costs[id] * prevention, Prevent(id));
        if v.current(id).is_none() {
            interest[id] = costs[id] * (15 + u64::from(f.zone[z]) / 20 + 500 * u64::from(reported));
        }
    }
    for u in [2, 0, 1] {
        let scout = v.units[u];
        let scan = |i| {
            let tile: &Tile = &v.pack.cells()[i];
            let mut sum = interest[i] + tile.near.iter().map(|&j| interest[j]).sum::<u64>();
            if u == 2 {
                sum += (0..v.pack.cells().len())
                    .filter(|&j| v.pack.geometry().distance(i, j) == 2)
                    .map(|j| interest[j])
                    .sum::<u64>();
            }
            sum
        };
        if let Some(i) = scout.active() {
            offer(scan(i), Observe(u));
        } else if scout.position == Position::Base && (u == 2 || v.orders > 1) {
            if scout.endurance < 8 {
                offer(if u == 2 { 5000 } else { 500 }, Resupply(u));
            } else {
                for i in 0..v.pack.cells().len() {
                    if v.check(&Deploy(u, i)).is_ok() {
                        let watch = if v.briefing.is_some() && u == 2 && v.hour + 1 < HOURS {
                            3000
                        } else {
                            0
                        };
                        offer(watch + scan(i) / if u == 2 { 1 } else { 2 }, Deploy(u, i));
                    }
                }
            }
        }
    }
    if compare_opening && survey_gain(v, &costs) > 2 * best.0 {
        return Investigate(0);
    }
    best.1
}

fn legacy(view: &PlayerView<'_>, policy: Policy) -> Command {
    let informed = policy == Policy::Legacy;
    let investigate = matches!(policy, Policy::Legacy | Policy::LegacyBlind);
    let pick = |(h, c): (usize, &CaseView)| -> Origin {
        let Some(clue) = c.clue.filter(|_| informed) else {
            return Origin::Natural;
        };
        let [n, a, mut weight] = view.pack.rules().clues.map(|row| row[clue as usize]);
        if h == 0 || !matches!(view.scenario, Scenario::Mystery | Scenario::Trail) {
            weight = 0;
        }
        if weight > n.max(a) {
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
    let mut fires = (0..p.cells().len())
        .filter(|&i| matches!(view.current(i), Some(Occupancy::Fire(..))))
        .collect::<Vec<_>>();
    fires.sort_by_key(|&i| p.geometry().distance(i, view.post));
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
            let best = (0..p.cells().len())
                .filter(|&i| legal(&Deploy(u, i)))
                .max_by_key(|&i| {
                    let tile = &p.cells()[i];
                    (
                        view.reports[tile.zone],
                        view.current(i).is_none(),
                        view.units
                            .iter()
                            .filter_map(Unit::active)
                            .map(|id| p.geometry().distance(i, id))
                            .min()
                            .unwrap_or(0),
                        p.geometry().distance(i, view.post),
                    )
                });
            if let Some(i) = best {
                return Deploy(u, i);
            }
        }
    }
    if investigate {
        for i in 0..p.cells().len() {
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
    #[error("minimized failing commands {prefix:?}: {source}")]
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
        let result = checked_step(&mut session, &cmd, audit);
        if let Err(source) = result {
            return Err(RunError::Prefix {
                prefix: minimize(pack, setup, &prefix, &source),
                source: Box::new(source),
            });
        }
    }
    Ok(session)
}

/// Offline runner with an independent full replay. Keep the failing command
/// and remove irrelevant inputs on both transition and replay failures.
pub fn run_verified<'p>(
    pack: &'p Pack,
    setup: Setup,
    policy: Policy,
    audit: &mut Audit,
) -> Result<Session<'p>, RunError> {
    let session = run_checked(pack, setup, policy, audit)?;
    replay_checked(pack, session.journal(), session.game().result())?;
    Ok(session)
}

fn replay_checked(
    pack: &Pack,
    journal: &Journal,
    expected: Option<&Outcome>,
) -> Result<(), RunError> {
    let source = match replay(pack, journal) {
        Ok(s) if s.game().result() == expected => return Ok(()),
        Ok(_) => RunError::Invariant("replay mismatch"),
        Err(err) => RunError::Replay(err),
    };
    let count = match source {
        RunError::Replay(ReplayError::Step(i)) => i.saturating_add(1),
        _ => journal.entries.len(),
    };
    let prefix = journal
        .entries
        .iter()
        .take(count)
        .map(|e| e.command.clone())
        .collect::<Vec<_>>();
    Err(RunError::Prefix {
        prefix: minimize(pack, journal.setup, &prefix, &source),
        source: Box::new(source),
    })
}

fn checked_step(
    session: &mut Session<'_>,
    cmd: &Command,
    audit: &mut Audit,
) -> Result<(), RunError> {
    let count = session.journal().entries.len() + 1;
    if count > 73 {
        return Err(RunError::Invariant("too many commands"));
    }
    let invalid = match count % 3 {
        0 => Investigate(usize::MAX),
        1 => Ranged(SIZE),
        _ => Deploy(usize::MAX, 0),
    };
    let old = session.game().clone();
    if old.step(&invalid).is_ok() {
        return Err(RunError::Invariant("invalid command accepted"));
    }
    session.submit(cmd.clone())?;
    audit
        .check(&old, session.game(), cmd)
        .map_err(RunError::Invariant)
}

// Replay each candidate from dawn, requiring the same failing command and
// cause. Restart after a deletion so the result is 1-minimal even when an
// earlier command initially depended on another command we just removed.
fn minimize(pack: &Pack, setup: Setup, prefix: &[Command], source: &RunError) -> Vec<Command> {
    let reproduces = |commands: &[Command]| {
        let Ok(mut session) = Session::new(pack, setup) else {
            return false;
        };
        let mut audit = Audit::default();
        for (i, cmd) in commands.iter().enumerate() {
            if let Err(ref err) = checked_step(&mut session, cmd, &mut audit) {
                return i + 1 == commands.len()
                    && match (source, err) {
                        (RunError::Invariant(a), RunError::Invariant(b)) => a == b,
                        (
                            RunError::Replay(ReplayError::Rejected(a)),
                            RunError::Replay(ReplayError::Rejected(b)),
                        ) => a == b,
                        _ => false,
                    };
            }
        }
        match source {
            RunError::Replay(ReplayError::Step(_)) => matches!(
                replay(pack, session.journal()),
                Err(ReplayError::Step(i)) if i + 1 == commands.len()
            ),
            RunError::Replay(ReplayError::Head) => {
                matches!(replay(pack, session.journal()), Err(ReplayError::Head))
            }
            RunError::Invariant("replay mismatch") => replay(pack, session.journal())
                .is_ok_and(|s| s.game().result() != session.game().result()),
            _ => false,
        }
    };
    let mut minimal = prefix.to_vec();
    let mut i = 0;
    while i + 1 < minimal.len() {
        let mut trial = minimal.clone();
        trial.remove(i);
        if reproduces(&trial) {
            minimal = trial;
            i = 0;
        } else {
            i += 1;
        }
    }
    minimal
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shrink_keeps_the_trigger_and_dependency_of_a_duplicate_patrol()
    -> Result<(), Box<dyn std::error::Error>> {
        let p = crate::builtin("valley")?;
        let setup = Setup {
            scenario: Scenario::Mystery,
            seed: 1,
        };
        let prefix = vec![EndHour, Patrol(0), Patrol(3), Patrol(4), Patrol(0)];
        let source = RunError::Replay(ReplayError::Rejected(Rejection::Target));
        assert_eq!(
            minimize(&p, setup, &prefix, &source),
            [Patrol(0), Patrol(0)]
        );
        Ok(())
    }

    #[test]
    fn replay_diagnostic_stops_at_first_divergence() -> Result<(), Box<dyn std::error::Error>> {
        let p = crate::builtin("valley")?;
        let setup = Setup {
            scenario: Scenario::Mystery,
            seed: 1,
        };
        let mut s = Session::new(&p, setup)?;
        for cmd in [Patrol(0), Patrol(1), Patrol(2)] {
            s.submit(cmd)?
        }
        let mut journal = s.journal().clone();
        journal.entries[1].after.clear();
        // An externally corrupted fingerprint cannot be reproduced by a
        // shorter fresh run. Preserve its causal prefix and skip later inputs.
        let error = replay_checked(&p, &journal, None).unwrap_err();
        assert!(matches!(error, RunError::Prefix {prefix,..} if prefix == [Patrol(0),Patrol(1)]));
        Ok(())
    }
}
