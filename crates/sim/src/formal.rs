//! Test-only export of private preconditions and external draws for the Lean oracle.
//! Construct all oracle inputs before applying the corresponding Rust transition.
use crate::{Command::*, rng::Domain, *};
use serde::Serialize;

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
struct Input {
    kind: &'static str,
    cell: Cell,
    zone: usize,
    specialist: bool,
    fatigue: u8,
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
    adjacent: Vec<Cell>,
    alert: Vec<Cell>,
    settlements: Vec<Cell>,
}
#[derive(Serialize)]
struct Event {
    input: Input,
    after: Snapshot,
}
#[derive(Serialize)]
pub struct Trace {
    opening: Cell,
    #[serde(rename = "openingOrigin")]
    opening_origin: Origin,
    id: String,
    initial: Snapshot,
    events: Vec<Event>,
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
            reduced: (0..SIZE).filter(|&i| s.damped[i]).collect(),
        }
    }
    fn oracle_input(&self, cmd: &Command) -> Result<Input, Rejection> {
        let s = &self.s;
        let mut i = Input {
            kind: match cmd {
                Deploy(..) => "Deploy",
                Move(..) => "Move",
                Recall(..) => "Recall",
                Resupply(..) => "Resupply",
                Observe(..) => "Observe",
                Prevent(..) => "Prevent",
                Ranged(..) => "Ranged",
                Close(..) => "Close",
                Patrol(..) => "Patrol",
                Investigate(..) => "Investigate",
                MovePost(..) => "MovePost",
                Ballot { .. } => "Ballot",
                EndHour => "EndHour",
            },
            ..Input::default()
        };
        if matches!(cmd, Ballot { .. }) {
            return Ok(i);
        }
        if !matches!(cmd, EndHour) {
            i.zone = self.view().preview(cmd)?.zone;
            if let Ranged(id) | Close(id, ..) = *cmd {
                i.cell = id;
                i.specialist = s.crew[2].fit;
                i.fatigue = s.crew[2].fatigue;
                i.disruption = self.pack.data.disruption;
                i.roll = self
                    .dice
                    .roll(Domain::Response, s.hour, id, s.ranged as usize, 100);
            }
            return Ok(i);
        }
        let p = self.pack;
        [i.wind, i.strength] = p.data.wind[s.hour as usize - 1];
        [i.new_wind, i.new_strength] = p.data.wind[s.hour as usize];
        i.severity = p.data.severity;
        i.adjacent = (0..SIZE).filter(|&id| distance(s.post, id) <= 1).collect();
        i.alert = (0..SIZE).filter(|&id| distance(s.post, id) <= 2).collect();
        i.settlements = p.settlements.to_vec();
        for (role, e) in s.exposures.iter().enumerate() {
            if let Some(e) = e {
                i.exposures.push(Contact {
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
            i.sample = self.dice.roll(Domain::Attack, s.hour, 0, 0, total);
        }
        // Edges may also point at reserved starts. OR'ing those hits preserves intensity.
        for (a, o) in s.board.iter().enumerate() {
            if !matches!(o, Occupancy::Fire(..)) {
                continue;
            }
            let t = &p.tiles[a];
            for &b in t.near.iter().chain(&t.links) {
                if s.board[b] == Occupancy::Clear && !s.barriers[b] {
                    i.edges.push(Edge {
                        source: a,
                        target: b,
                        sensitivity: p.data.terrain[p.tiles[b].terrain].sensitivity,
                        direction: direction(a, b).unwrap_or(6),
                        roll: self.dice.roll(Domain::Spread, s.hour, a, b, 100),
                    });
                }
            }
        }
        Ok(i)
    }
}
pub fn trace(id: String, pack: &Pack, j: &Journal) -> Result<Trace, ReplayError> {
    replay(pack, j)?;
    let mut game = Game::new(pack, j.setup);
    let mut trace = Trace {
        opening: pack.opening,
        opening_origin: game.s.roots[0].origin,
        id,
        initial: game.snapshot(),
        events: vec![],
    };
    for e in &j.entries {
        let input = game.oracle_input(&e.command)?;
        game = game.step(&e.command)?;
        trace.events.push(Event {
            input,
            after: game.snapshot(),
        });
    }
    Ok(trace)
}
