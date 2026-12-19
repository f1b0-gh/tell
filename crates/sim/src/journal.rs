//! Private practice journal. Only Event and PlayerView may be released mid-game.
use crate::*;
use serde::{Deserialize, Serialize};
use thiserror::Error;

const CLASSIC: u16 = 2;
const BALANCED: u16 = 3;
const VERSION: u16 = 4;
pub const COUNCIL_VERSION: u16 = 5;
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Journal {
    pub version: u16,
    pub pack: String,
    pub setup: Setup,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    carry: Option<Carry>,
    pub entries: Vec<Entry>,
    pub head: String,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Carry {
    previous: String,
    day: u8,
    memory: Memory,
    home: Option<usize>,
    fatigue: [u8; 4],
}
pub type Entry = tell_core::Entry<Command, Event>;
#[cfg(feature = "formal")]
impl Journal {
    pub(crate) fn carried(&self) -> bool {
        self.carry.is_some()
    }
}
pub struct Session<'a> {
    game: Game<'a>,
    journal: Journal,
    // Rebuilt on replay. One entry per public case, never persisted or hashed.
    case_times: Vec<CaseTimes>,
}

/// Revisions at which observations first became available to the player.
#[derive(Clone, Copy, Default)]
pub struct CaseTimes {
    pub seen: usize,
    pub handled: Option<usize>,
    pub investigated: Option<usize>,
}
#[derive(Debug, Error)]
pub enum ReplayError {
    #[error("unsupported replay rules version")]
    Version,
    #[error("scenario pack mismatch")]
    Pack,
    #[error("invalid season transition")]
    Season,
    #[error("replay diverged at command {0} (zero based)")]
    Step(usize),
    #[error("journal head mismatch")]
    Head,
    #[error("journal encoding: {0}")]
    Encode(#[from] serde_json::Error),
    #[error(transparent)]
    Rejected(#[from] Rejection),
}
fn fingerprint(
    game: &Game<'_>,
    journal: &Journal,
    cmd: Option<&Command>,
) -> Result<String, serde_json::Error> {
    let input = (journal.version, &journal.pack, &journal.head, cmd, &game.s);
    if journal.version == 1 {
        return tell_core::legacy_digest(&input);
    }
    codec::digest(&(input, &journal.carry))
}
impl<'a> Session<'a> {
    pub fn new(pack: &'a Pack, setup: Setup) -> Result<Self, ReplayError> {
        let version = match pack.new_rules(setup.scenario) {
            Rules::Classic => CLASSIC,
            Rules::Balanced => BALANCED,
            Rules::Strategic => VERSION,
        };
        Self::start(pack, setup, version, None)
    }
    pub fn second_arrow(pack: &'a Pack, setup: Setup) -> Result<Self, ReplayError> {
        Self::start(pack, setup, COUNCIL_VERSION, None)
    }
    /// Reconstruct the v3 dawn, including for campaigns started under those rules.
    pub fn balanced(pack: &'a Pack, setup: Setup) -> Result<Self, ReplayError> {
        Self::start(pack, setup, BALANCED, None)
    }
    pub fn classic(pack: &'a Pack, setup: Setup) -> Result<Self, ReplayError> {
        Self::start(pack, setup, CLASSIC, None)
    }
    fn start(
        pack: &'a Pack,
        setup: Setup,
        version: u16,
        carry: Option<Carry>,
    ) -> Result<Self, ReplayError> {
        let id = match version {
            1 if setup.scenario != Scenario::Trail && carry.is_none() => {
                pack.legacy.clone().ok_or(ReplayError::Pack)?
            }
            COUNCIL_VERSION
                if pack.rules().name == "Kessel Glen"
                    && pack.geometry().size() == 19
                    && setup.scenario == Scenario::Trail
                    && carry.is_none()
                    && pack.new_rules(setup.scenario) == Rules::Strategic =>
            {
                pack.digest().to_owned()
            }
            CLASSIC => pack.digest().to_owned(),
            BALANCED | VERSION if pack.supports_surveys(setup.scenario) => pack.digest().to_owned(),
            _ => return Err(ReplayError::Version),
        };
        let rules = match version {
            BALANCED => Rules::Balanced,
            VERSION | COUNCIL_VERSION => Rules::Strategic,
            _ => Rules::Classic,
        };
        let mut game = Game::with_rules(pack, setup, rules);
        game.council_enabled = version == COUNCIL_VERSION;
        if let Some(c) = &carry {
            if setup.scenario != Scenario::Trail
                || !(2..=3).contains(&c.day)
                || c.home.is_some_and(|h| h >= ZONES)
                || c.memory.attention.iter().any(|&a| a > 3)
                || c.fatigue.iter().any(|&n| n > 100)
                || c.previous.len() != 64
                || !c.previous.bytes().all(|b| b.is_ascii_hexdigit())
            {
                return Err(ReplayError::Season);
            }
            game.s.opponent = c.home;
            game.s.trail = Some(c.memory.clone());
            for (crew, f) in game.s.crew.iter_mut().zip(c.fatigue) {
                crew.fatigue = f;
            }
        }
        let mut journal = Journal {
            version,
            pack: id,
            setup,
            carry,
            entries: vec![],
            head: String::new(),
        };
        journal.head = fingerprint(&game, &journal, None)?;
        let case_times = vec![CaseTimes::default(); game.s.cases.len()];
        Ok(Self {
            game,
            journal,
            case_times,
        })
    }
    /// Begin the next day only after a locked, surviving Trail day.
    pub fn successor<'b>(&self, pack: &'b Pack) -> Result<Session<'b>, ReplayError> {
        let s = &self.game.s;
        let day = self.journal.carry.as_ref().map_or(2, |c| c.day + 1);
        if day > 3 || !self.game.result().is_some_and(|o| o.score.survived) {
            return Err(ReplayError::Season);
        }
        let memory = s.trail.clone().ok_or(ReplayError::Season)?;
        let fatigue = s.crew.map(|c| {
            if c.fit {
                c.fatigue.saturating_sub(40)
            } else {
                80
            }
        });
        let carry = Carry {
            previous: self.journal.head.clone(),
            day,
            memory,
            home: s.opponent,
            fatigue,
        };
        // The next weather and event streams do not depend on previous orders.
        let setup = Setup {
            seed: s.setup.seed.wrapping_add(0x9e3779b97f4a7c15),
            scenario: Scenario::Trail,
        };
        Session::start(pack, setup, self.journal.version, Some(carry))
    }
    /// Compare a stored day with the dawn derived from its verified predecessor.
    /// Replay still checks the commands, events and resulting head separately.
    pub fn check_dawn(&self, stored: &Journal) -> Result<(), ReplayError> {
        let expected = &self.journal;
        if !expected.entries.is_empty()
            || expected.version != stored.version
            || expected.pack != stored.pack
            || expected.setup != stored.setup
            || expected.carry != stored.carry
        {
            return Err(ReplayError::Season);
        }
        Ok(())
    }

    /// An independent playable prefix. The source session remains unchanged.
    pub fn fork(&self, revision: usize) -> Result<Self, ReplayError> {
        let j = &self.journal;
        let entries = j
            .entries
            .get(..revision)
            .ok_or(ReplayError::Step(revision))?;
        let mut fork = Self::start(self.game.pack, j.setup, j.version, j.carry.clone())?;
        for entry in entries {
            fork.submit(entry.command.clone())?;
        }
        Ok(fork)
    }
    pub fn view(&self) -> PlayerView<'a> {
        self.game.view()
    }
    pub fn game(&self) -> &Game<'a> {
        &self.game
    }
    pub fn journal(&self) -> &Journal {
        &self.journal
    }
    pub fn case_times(&self) -> &[CaseTimes] {
        &self.case_times
    }
    pub fn submit(&mut self, command: Command) -> Result<(), ReplayError> {
        self.append(command).map(|_| ())
    }
    fn append(&mut self, command: Command) -> Result<&Entry, ReplayError> {
        let next = self.game.step(&command)?;
        let after = fingerprint(&next, &self.journal, Some(&command))?;
        let event = (self.journal.version >= CLASSIC).then(|| {
            let public = next.view();
            let revision = self.journal.entries.len() + 1;
            self.case_times.resize(
                public.cases.len(),
                CaseTimes {
                    seen: revision,
                    ..CaseTimes::default()
                },
            );
            for (case, times) in public.cases.iter().zip(&mut self.case_times) {
                if case.handled {
                    times.handled.get_or_insert(revision);
                }
                if case.clue.is_some() {
                    times.investigated.get_or_insert(revision);
                }
            }
            Event::describe(&self.game.view(), &command, &public)
        });
        self.journal.entries.push(Entry {
            command,
            event,
            after: after.clone(),
        });
        self.journal.head = after;
        self.game = next;
        self.journal.entries.last().ok_or(ReplayError::Head)
    }
}
pub fn replay<'a>(pack: &'a Pack, j: &Journal) -> Result<Session<'a>, ReplayError> {
    if j.version >= CLASSIC && pack.legacy.as_ref() == Some(&j.pack) {
        return Err(ReplayError::Version);
    }
    let mut session = Session::start(pack, j.setup, j.version, j.carry.clone())?;
    if j.pack != session.journal.pack {
        return Err(ReplayError::Pack);
    }
    tell_core::verify_entries(&mut session, &j.entries, Session::append)
        .map_err(ReplayError::Step)?;
    if j.head != session.journal.head {
        return Err(ReplayError::Head);
    }
    Ok(session)
}

/// Share of total attack weight in this zone (basis points), conditional
/// on an attempted attack. Hold all other orders and environmental starts fixed.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct PatrolEffect {
    pub hour: u8,
    pub zone: usize,
    pub guarded: u32,
    pub unguarded: u32,
    pub ready: bool,
    pub alternative: Intent,
}
fn share(p: &Pack, d: &Decision, z: usize) -> u32 {
    let mut total = 0;
    let mut local = 0;
    for &(id, w) in &d.weights {
        total += u32::from(w);
        if p.cells()[id].zone == z {
            local += u32::from(w)
        }
    }
    (local * 10000).checked_div(total).unwrap_or(0)
}
impl Session<'_> {
    pub fn patrol_effects(&self) -> Option<Vec<PatrolEffect>> {
        let released = self.game.result()?;
        let mut sim = self.fork(0).ok()?.game;
        let mut results = vec![];
        // For each patrol track the signal in its absence. Other actions in
        // the zone can saturate visibility, so subtracting 8 would be wrong.
        let mut alternatives: [Option<u8>; ZONES] = [None; ZONES];
        for e in &self.journal.entries {
            match e.command {
                Command::EndHour => {
                    let hour = sim.s.hour;
                    if let Some(decision) = released.decisions.iter().find(|d| d.hour == hour) {
                        for (zone, entry) in alternatives.iter().enumerate() {
                            if let Some(signal) = *entry {
                                let mut unguarded = sim.clone();
                                unguarded.s.visibility[zone] = signal;
                                unguarded.starts();
                                let alt = unguarded.s.decisions.last()?;
                                results.push(PatrolEffect {
                                    hour,
                                    zone,
                                    guarded: share(sim.pack, decision, zone),
                                    unguarded: share(sim.pack, alt, zone),
                                    ready: matches!(
                                        decision.action,
                                        Intent::Deterred | Intent::Strike(_)
                                    ),
                                    alternative: alt.action,
                                });
                            }
                        }
                    }
                    alternatives.fill(None);
                }
                Command::Ballot { .. } | Command::Testify { .. } => break,
                Command::Patrol(z) => alternatives[z] = Some(sim.s.visibility[z]),
                _ => {
                    let p = sim.view().preview(&e.command).ok()?;
                    if let Some(n) = &mut alternatives[p.zone] {
                        *n = (*n + p.signal).min(31);
                    }
                }
            }
            sim = sim.step(&e.command).ok()?;
        }
        Some(results)
    }
}
