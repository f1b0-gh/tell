//! Private test export. Lean derives legal actions from map data and its own sightings.
//! Construct all oracle inputs before applying the corresponding Rust transition.
use crate::{Command::*, rng::Domain, *};
use serde::Serialize;
mod depth;

/// Enumerate the finite inputs of the rules shared with the Lean v3 checks.
pub fn spot_vectors() -> (Vec<SpotResult>, Vec<bool>, Vec<u8>) {
    let flags = [false, true];
    let landings = (0..100)
        .flat_map(|roll| {
            flags.into_iter().flat_map(move |clear| {
                flags.map(|barrier| landing(roll, SPOT_CHANCE, clear, barrier))
            })
        })
        .collect();
    let windows = flags
        .into_iter()
        .flat_map(|dawn| {
            (1..=HOURS)
                .flat_map(move |start| (1..=HOURS).map(move |hour| scheduled(dawn, start, hour)))
        })
        .collect();
    let budgets = (0..=4)
        .flat_map(|fit| flags.map(|alert| shift_budget(fit, alert)))
        .collect();
    (landings, windows, budgets)
}

/// Enumerate every primary zone and partner draw, in stable order.
pub fn lead_vectors() -> Vec<[usize; 2]> {
    (0..ZONES)
        .flat_map(|first| {
            (0..ZONES - 1).map(move |draw| tell_mechanics::evidence::lead(first, draw))
        })
        .collect()
}

#[derive(Serialize)]
struct Snapshot {
    hour: u8,
    phase: u8,
    orders: u8,
    fit: usize,
    ranged: u8,
    close: u8,
    cells: Vec<u8>,
    families: Vec<usize>,
    roots: Vec<Root>,
    visibility: [u8; ZONES],
    reduced: Vec<Cell>,
    assets: Assets,
    memory: Memory,
    score: Option<Score>,
}

#[derive(Serialize)]
struct Assets {
    crew: [Crew; 4],
    units: [Unit; 3],
    barriers: Vec<bool>,
    watched: [bool; ZONES],
    post: Cell,
}
#[derive(Serialize)]
struct Memory {
    seen: Vec<Option<Sighting>>,
    handles: Vec<usize>,
    cases: Vec<CaseStatus>,
}
#[derive(Serialize)]
struct CaseStatus {
    handled: bool,
    known: bool,
}
#[derive(Serialize)]
struct Geometry {
    tiles: Vec<Ground>,
    settlements: [Cell; ZONES],
}
#[derive(Serialize)]
struct Ground {
    q: i8,
    r: i8,
    zone: usize,
    walk: bool,
    value: u8,
    near: Vec<Cell>,
}
#[derive(Serialize)]
struct Probe {
    command: Command,
    reason: Rejection,
}
#[derive(Serialize)]
struct Comparison {
    other: Score,
    better: bool,
}
#[derive(Serialize)]
struct Weather {
    cell: Cell,
    sensitivity: u8,
    access: u8,
    barrier: bool,
    natural: u32,
    accident: u32,
}
#[derive(Serialize)]
struct Edge {
    source: Cell,
    target: Cell,
    sensitivity: u8,
    direction: u8,
    roll: u32,
}
#[derive(Serialize)]
struct Contact {
    role: usize,
    level: u8,
    direction: u8,
    cover: bool,
    contact: u32,
    shift: u32,
}
#[derive(Serialize)]
struct Candidate {
    cell: Cell,
    zone: usize,
    value: u8,
    access: u8,
}
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Draws {
    present: bool,
    disruption: u8,
    roll: u32,
    weather: Vec<Weather>,
    ready: bool,
    candidates: Vec<Candidate>,
    sample: u32,
    edges: Vec<Edge>,
    severity: u8,
    wind: u8,
    strength: u8,
    new_wind: u8,
    new_strength: u8,
    exposures: Vec<Contact>,
}
#[derive(Serialize)]
struct Event {
    command: Command,
    draws: Draws,
    choices: Vec<Command>,
    probes: Vec<Probe>,
    after: Snapshot,
    rolls: Option<depth::Rolls>,
    extra: Option<depth::Extra>,
}
#[derive(Serialize)]
pub struct Trace {
    opening: Cell,
    #[serde(rename = "openingOrigin")]
    opening_origin: Origin,
    id: String,
    initial: Snapshot,
    day: Option<depth::Day>,
    initial_extra: Option<depth::Extra>,
    events: Vec<Event>,
    geometry: Geometry,
    ranking: Vec<Comparison>,
}

impl Game<'_> {
    fn snapshot(&self) -> Snapshot {
        let s = &self.s;
        Snapshot {
            hour: s.hour,
            phase: s.phase as u8,
            orders: s.orders,
            fit: s.crew.iter().filter(|c| c.fit).count(),
            ranged: s.ranged,
            close: s.close,
            roots: s.roots.clone(),
            families: s
                .board
                .iter()
                .map(|c| match c {
                    Occupancy::Fire(root, _) => root + 1,
                    _ => 0,
                })
                .collect(),
            cells: s
                .board
                .iter()
                .map(|v| match v {
                    Occupancy::Clear => 0,
                    Occupancy::Fire(_, n) => *n,
                    Occupancy::Lost => 4,
                })
                .collect(),
            visibility: s.visibility,
            reduced: (0..s.damped.len()).filter(|&i| s.damped[i]).collect(),
            assets: Assets {
                crew: s.crew,
                units: s.units,
                barriers: s.barriers.clone(),
                watched: s.watched,
                post: s.post,
            },
            memory: Memory {
                seen: s.seen.clone(),
                handles: s.handles.clone(),
                cases: s
                    .cases
                    .iter()
                    .map(|case| CaseStatus {
                        handled: case.handled,
                        known: case.clue.is_some(),
                    })
                    .collect(),
            },
            score: self.result().map(|r| r.score),
        }
    }
    // Exercise Game::step itself, including exact public error precedence. Choose
    // probes before the order. The independently implemented Lean checker must
    // refuse each, with the same reason, without changing its prior state.
    fn probes(&self, index: usize) -> Result<Vec<Probe>, ReplayError> {
        let v = self.view();
        let mut candidates = vec![
            Ballot {
                present: false,
                calls: vec![None; v.cases.len() + 1],
            },
            Deploy(3, self.pack.geometry.center()),
            Observe(3),
            Move(3, self.pack.geometry.center()),
            Recall(3),
            Resupply(3),
            Patrol(ZONES),
            Investigate(v.cases.len()),
            Ranged(self.pack.geometry.size()),
            Prevent(self.pack.geometry.size()),
        ];
        for (id, t) in self.pack.tiles.iter().enumerate() {
            if let Some(Occupancy::Fire(..)) = v.current(id)
                && let Some(&stage) = t
                    .near
                    .iter()
                    .find(|&&to| self.pack.terrain(to).is_some_and(|g| g.traversable))
            {
                candidates.extend([Close(id, 4, stage), Close(id, 0, id)]);
                break;
            }
        }
        let unknown = v.seen.iter().position(Option::is_none);
        let stale = v
            .seen
            .iter()
            .position(|s| s.is_some_and(|s| s.hour < v.hour));
        for id in unknown.into_iter().chain(stale) {
            candidates.extend([Ranged(id), Prevent(id)]);
        }
        let away = v.units.iter().any(|u| u.position != Position::Base)
            || v.crew.iter().any(|c| c.committed);
        if away
            && let Some(id) = (0..self.pack.geometry.size()).find(|&id| {
                self.pack.geometry.distance(v.post, id) == 1
                    && v.current(id) == Some(Occupancy::Clear)
                    && self.pack.terrain(id).is_some_and(|g| g.traversable)
            })
        {
            candidates.push(MovePost(id));
        }
        let mut probes = vec![];
        for command in candidates {
            let reason = self.step(&command).err().ok_or(ReplayError::Step(index))?;
            if v.check(&command) != Err(reason) {
                return Err(ReplayError::Step(index));
            }
            probes.push(Probe { command, reason });
        }
        Ok(probes)
    }
    fn oracle_draws(&self, cmd: &Command) -> Draws {
        let s = &self.s;
        let mut i = Draws::default();
        if let Ballot { .. } = cmd {
            i.present = s.opponent.is_some();
        }
        if !matches!(cmd, EndHour) {
            if let Ranged(id) = *cmd {
                i.disruption = self.pack.data.disruption;
                i.roll = self
                    .dice
                    .roll(Domain::Response, s.hour, id, s.ranged as usize, 100);
            }
            return i;
        }
        let p = self.pack;
        [i.wind, i.strength] = p.data.wind[s.hour as usize - 1];
        [i.new_wind, i.new_strength] = p.data.wind[s.hour as usize];
        i.severity = p.data.severity;
        for (role, e) in s.exposures.iter().enumerate() {
            if let Some(e) = e {
                i.exposures.push(Contact {
                    role,
                    level: e.level,
                    direction: e.direction,
                    cover: e.cover,
                    contact: self.dice.roll(Domain::Contact, s.hour, role, 0, 100),
                    shift: self.dice.roll(Domain::Shift, s.hour, role, 0, 100),
                });
            }
        }
        // Supply raw rolls for both hazards, including competing successes and
        // ineligible times. Lean independently reserves cells and assigns origins.
        if s.setup.scenario != Scenario::Quiet {
            for (id, t) in p.tiles.iter().enumerate() {
                let g = &p.data.terrain[t.terrain];
                if s.board[id] == Occupancy::Clear {
                    i.weather.push(Weather {
                        cell: id,
                        access: g.access,
                        sensitivity: g.sensitivity,
                        barrier: s.barriers[id],
                        natural: self.dice.roll(Domain::Natural, s.hour, id, 0, 10000),
                        accident: self.dice.roll(Domain::Accident, s.hour, id, 0, 10000),
                    });
                }
            }
        }
        if let Some(home) = s.opponent {
            i.ready = !s.cooldown && self.dice.roll(Domain::Ready, s.hour, 0, 0, 4) == 0;
            // The Rust sampler needs the bound after the environment acts.
            // Export candidates from before it acts so Lean computes its own exclusions.
            let mut env = self.clone();
            env.s.setup.scenario = Scenario::Rescue;
            env.starts();
            let mut total = 0;
            for (id, t) in p.tiles.iter().enumerate() {
                let g = &p.data.terrain[t.terrain];
                if p.connected[home][t.zone] && g.access > 0 && s.board[id] == Occupancy::Clear {
                    i.candidates.push(Candidate {
                        cell: id,
                        zone: t.zone,
                        value: g.value,
                        access: g.access,
                    });
                    if env.s.board[id] == Occupancy::Clear {
                        total += u32::from(
                            (2 * g.value + g.access).saturating_sub(s.visibility[t.zone]),
                        );
                    }
                }
            }
            if self.rules.timed() {
                total = env
                    .opponent_view()
                    .weights
                    .iter()
                    .map(|&(_, w)| u32::from(w))
                    .sum();
                // Both cooldown and readiness are derived from raw inputs in the depth checker.
                i.ready = false;
            }
            i.sample = self.dice.roll(Domain::Attack, s.hour, 0, 0, total);
        }
        // Include blocked and occupied targets and visit sources in reverse.
        // Lean checks old occupancy, barriers, new starts and collision priority.
        for (a, o) in s.board.iter().enumerate() {
            if !matches!(o, Occupancy::Fire(..)) {
                continue;
            }
            let t = &p.tiles[a];
            for &b in t.near.iter().chain(&t.links) {
                i.edges.push(Edge {
                    source: a,
                    target: b,
                    sensitivity: p.data.terrain[p.tiles[b].terrain].sensitivity,
                    direction: p.geometry.direction(a, b).unwrap_or(6),
                    roll: self.dice.roll(Domain::Spread, s.hour, a, b, 100),
                });
            }
        }
        i.edges.reverse();
        i
    }
}

#[derive(Debug, thiserror::Error)]
pub enum TraceError {
    #[error("unsupported journal, scenario, carry or tuning for this formal model")]
    UnsupportedRules,
    #[error(transparent)]
    Replay(#[from] ReplayError),
}

pub fn trace(id: String, pack: &Pack, j: &Journal) -> Result<Trace, TraceError> {
    if j.version > 2
        || j.setup.scenario == Scenario::Trail
        || pack.rules().tuning != Tuning::default()
    {
        return Err(TraceError::UnsupportedRules);
    }
    export(id, pack, j)
}

/// Mechanics with timed surveys. Campaign carry and alternate tunings need
/// additional initial conditions and are deliberately outside this projection.
pub fn depth_trace(id: String, pack: &Pack, j: &Journal) -> Result<Trace, TraceError> {
    if !matches!(j.version, 3 | 4)
        || j.carried()
        || !pack.supports_surveys(j.setup.scenario)
        || pack.rules().tuning != Tuning::default()
    {
        return Err(TraceError::UnsupportedRules);
    }
    export(id, pack, j)
}

fn export(id: String, pack: &Pack, j: &Journal) -> Result<Trace, TraceError> {
    let mut game = replay(pack, j)?.fork(0)?.game().clone();
    let mut trace = Trace {
        opening: pack.opening,
        opening_origin: game.s.roots[0].origin,
        id,
        initial: game.snapshot(),
        day: game.rules.timed().then(|| game.depth_day(j.version)),
        initial_extra: game.rules.timed().then(|| game.depth_extra()),
        events: vec![],
        geometry: Geometry {
            tiles: pack
                .tiles
                .iter()
                .enumerate()
                .map(|(id, t)| {
                    let (q, r) = pack.geometry.coord(id).ok_or(ReplayError::Pack)?;
                    let terrain = &pack.data.terrain[t.terrain];
                    Ok(Ground {
                        q,
                        r,
                        zone: t.zone,
                        walk: terrain.traversable,
                        value: terrain.value,
                        near: t.near.clone(),
                    })
                })
                .collect::<Result<_, ReplayError>>()?,
            settlements: pack.settlements,
        },
        ranking: vec![],
    };
    for (index, e) in j.entries.iter().enumerate() {
        let draws = game.oracle_draws(&e.command);
        let rolls = game.rules.timed().then(|| game.depth_rolls());
        let choices = game.view().legal_actions();
        let probes = game.probes(index)?;
        game = game.step(&e.command).map_err(ReplayError::from)?;
        trace.events.push(Event {
            command: e.command.clone(),
            choices,
            probes,
            draws,
            after: game.snapshot(),
            rolls,
            extra: game.rules.timed().then(|| game.depth_extra()),
        });
    }
    if let Some(outcome) = game.result() {
        let score = outcome.score;
        let perfect = Score {
            casualties: score.casualties + 1,
            survived: true,
            settlements: 0,
            loss: 0,
            correct: outcome.observed.len(),
            presence_correct: true,
        };
        for other in [
            perfect,
            score,
            Score {
                survived: !score.survived,
                ..score
            },
            Score {
                settlements: score.settlements + 1,
                ..score
            },
            Score {
                loss: score.loss + 1,
                ..score
            },
            Score {
                correct: score.correct + 1,
                ..score
            },
            Score {
                presence_correct: !score.presence_correct,
                ..score
            },
        ] {
            trace.ranking.push(Comparison {
                other,
                better: score > other,
            });
        }
    }
    Ok(trace)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn refuses_unsupported_rules() -> Result<(), Box<dyn std::error::Error>> {
        let p = validate(serde_json::from_str(include_str!(
            "../../../packs/valley/rules.json"
        ))?)?;
        let setup = Setup {
            seed: 1,
            scenario: Scenario::Trail,
        };
        let day = Session::new(&p, setup)?;
        assert!(matches!(
            trace("trail".into(), &p, day.journal()),
            Err(TraceError::UnsupportedRules)
        ));
        depth_trace("v4".into(), &p, day.journal())?;
        let archived: Journal =
            serde_json::from_slice(include_bytes!("../../../fixtures/replay/v4.json"))?;
        let next = replay(&p, &archived)?.successor(&p)?;
        assert!(matches!(
            depth_trace("carry".into(), &p, next.journal()),
            Err(TraceError::UnsupportedRules)
        ));
        let mystery = Setup {
            scenario: Scenario::Mystery,
            ..setup
        };
        let balanced = Session::balanced(&p, mystery)?;
        depth_trace("v3".into(), &p, balanced.journal())?;
        assert!(matches!(
            trace("v3".into(), &p, balanced.journal()),
            Err(TraceError::UnsupportedRules)
        ));
        let classic = Session::classic(&p, mystery)?;
        trace("v2".into(), &p, classic.journal())?;
        assert!(matches!(
            depth_trace("classic".into(), &p, classic.journal()),
            Err(TraceError::UnsupportedRules)
        ));
        let mut raw = p.rules().clone();
        raw.tuning.spread = Spread::None;
        let alt = validate(raw)?;
        let day = Session::new(
            &alt,
            Setup {
                scenario: Scenario::Rescue,
                ..setup
            },
        )?;
        assert!(matches!(
            trace("alt".into(), &alt, day.journal()),
            Err(TraceError::UnsupportedRules)
        ));
        Ok(())
    }

    #[test]
    fn trace_includes_public_choices_rejections_and_consumed_resources()
    -> Result<(), Box<dyn std::error::Error>> {
        let p = validate(serde_json::from_str(include_str!(
            "../../../packs/valley/rules.json"
        ))?)?;
        let mut day = Session::new(
            &p,
            Setup {
                seed: 3,
                scenario: Scenario::Quiet,
            },
        )?;
        day.submit(Deploy(0, cell("G6").ok_or("missing G6")?))?;
        day.submit(EndHour)?;
        let projection = serde_json::to_value(trace("deploy".into(), &p, day.journal())?)?;
        let events = &projection["events"];
        assert_eq!(events[0]["command"], json!({"Deploy":[0,62]}));
        assert!(
            events[0]["choices"]
                .as_array()
                .is_some_and(|xs| xs.contains(&json!({"Ranged":p.opening})))
        );
        assert!(events[0]["probes"].as_array().is_some_and(|xs|
            xs.contains(&json!({"command":{"Ranged":127},"reason":"Target"}))));
        assert!(
            events[0]["probes"]
                .as_array()
                .is_some_and(|xs| xs.contains(&json!({"command":{"Observe":3},"reason":"Unit"})))
        );
        assert_eq!(events[0]["after"]["assets"]["crew"][0]["fatigue"], 5);
        assert_eq!(events[0]["after"]["assets"]["units"][0]["endurance"], 7);
        assert_eq!(events[1]["after"]["assets"]["units"][0]["endurance"], 6);
        assert_eq!(events[1]["after"]["memory"]["seen"][62]["hour"], 2);
        Ok(())
    }
}
