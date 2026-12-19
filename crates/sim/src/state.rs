use crate::{
    rng::{Dice, Domain},
    *,
};
use serde::Serialize;

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Rules {
    Classic,
    Balanced,
    Strategic,
}

#[derive(Clone)]
pub struct Game<'a> {
    pub(crate) pack: &'a Pack,
    pub(crate) s: State,
    pub(crate) dice: Dice,
    pub(crate) spotting: bool,
}
#[derive(Clone, Debug, Serialize)]
pub(crate) struct State {
    pub setup: Setup,
    pub phase: Phase,
    pub hour: u8,
    pub orders: u8,
    pub post: Cell,
    pub ranged: u8,
    pub close: u8,
    pub units: [Unit; 3],
    pub crew: [Crew; 4],
    pub exposures: [Option<Exposure>; 4],
    pub visibility: [u8; ZONES],
    pub watched: [bool; ZONES],
    pub reports: [bool; ZONES],
    pub board: Vec<Occupancy>,
    pub barriers: Vec<bool>,
    #[serde(skip_serializing_if = "is_zero")]
    pub barriers_built: u8,
    pub damped: Vec<bool>,
    pub roots: Vec<Root>,
    pub handles: Vec<usize>,
    pub cases: Vec<CaseView>,
    pub seen: Vec<Option<Sighting>>,
    pub opponent: Option<usize>,
    pub cooldown: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trail: Option<Memory>,
    pub decisions: Vec<Decision>,
    pub outcome: Option<Outcome>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub spots: Vec<Spot>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub briefing: Option<Briefing>,
}

impl<'a> Game<'a> {
    pub fn new(pack: &'a Pack, setup: Setup) -> Self {
        Self::with_rules(
            pack,
            setup,
            if Self::spotting(pack, setup) {
                Rules::Strategic
            } else {
                Rules::Classic
            },
        )
    }
    pub(crate) fn with_rules(pack: &'a Pack, setup: Setup, rules: Rules) -> Self {
        let spotting = rules != Rules::Classic;
        let dice = Dice::new(setup.seed);
        let opponent = (matches!(setup.scenario, Scenario::Mystery | Scenario::Trail)
            && dice.roll(Domain::Presence, 0, 0, 0, 3) != 0)
            .then(|| dice.roll(Domain::Home, 0, 0, 0, ZONES as u32) as usize);
        let mut s = State {
            setup,
            phase: Phase::Playing,
            hour: 1,
            orders: if spotting { ORDER_LIMIT } else { 5 },
            post: CENTER,
            ranged: if spotting { RANGED_STOCK } else { 8 },
            close: 4,
            units: [Unit {
                position: Position::Base,
                endurance: 8,
            }; 3],
            crew: [Crew {
                fit: true,
                fatigue: 0,
                committed: false,
            }; 4],
            exposures: [None; 4],
            visibility: [0; ZONES],
            watched: [false; ZONES],
            reports: [false; ZONES],
            board: vec![Occupancy::Clear; SIZE],
            barriers: vec![false; SIZE],
            barriers_built: 0,
            damped: vec![false; SIZE],
            roots: vec![],
            handles: vec![],
            cases: vec![],
            seen: vec![None; SIZE],
            opponent,
            cooldown: false,
            trail: (setup.scenario == Scenario::Trail).then(|| Memory::new(&dice)),
            decisions: vec![],
            outcome: None,
            spots: Vec::new(),
            briefing: (rules == Rules::Strategic).then(|| Briefing::new(&dice)),
        };
        let origin = if dice.roll(Domain::Opening, 0, 0, 0, 2) == 0 {
            Origin::Natural
        } else {
            Origin::Accidental
        };
        s.ignite(pack.opening, origin);
        if let Some(b) = &s.briefing {
            s.board[pack.opening] = Occupancy::Fire(0, b.intensity);
        }
        s.see(pack.opening);
        s.observe_base(pack);
        Self {
            pack,
            s,
            dice,
            spotting,
        }
    }
    pub fn result(&self) -> Option<&Outcome> {
        self.s.outcome.as_ref()
    }
    pub fn step(&self, cmd: &Command) -> Result<Self, Rejection> {
        let view = self.view();
        view.check(cmd)?;
        let mut next = self.clone();
        match cmd {
            Command::EndHour => next.end_hour(),
            Command::Ballot { present, calls } => next.finish(*present, calls),
            _ => {
                let (order, preview) = view.order(cmd)?;
                next.apply(order, preview)?;
            }
        }
        Ok(next)
    }
}
impl State {
    pub fn ignite(&mut self, cell: Cell, origin: Origin) {
        let root = self.roots.len();
        self.roots.push(Root {
            cell,
            origin,
            hour: self.hour,
        });
        self.board[cell] = Occupancy::Fire(root, 1);
    }
    pub fn see(&mut self, id: Cell) {
        let state = match self.board[id] {
            Occupancy::Fire(root, level) => {
                let handle = self
                    .handles
                    .iter()
                    .position(|&i| i == root)
                    .unwrap_or_else(|| {
                        self.handles.push(root);
                        self.cases.push(CaseView {
                            first: id,
                            spotted: self.hour,
                            handled: false,
                            clue: None,
                            weak: None,
                            lead: None,
                            warning: None,
                        });
                        self.cases.len() - 1
                    });
                Occupancy::Fire(handle, level)
            }
            other => other,
        };
        self.seen[id] = Some(Sighting {
            hour: self.hour,
            state,
        });
    }
    pub fn observe(&mut self, at: Cell, radius: u8) {
        for id in 0..SIZE {
            if distance(at, id) <= radius {
                self.see(id)
            }
        }
    }
    pub fn observe_base(&mut self, p: &Pack) {
        self.observe(self.post, 1);
        if let Some(id) = self.units[2].active() {
            self.observe(id, 2);
        }
        for &id in &p.settlements {
            if self.board[id] != Occupancy::Clear {
                self.see(id)
            }
        }
    }
}

impl Game<'_> {
    /// Trace checks for harnesses. The error is private and is never part of a view.
    pub fn verify_next(&self, next: &Self, cmd: &Command) -> Result<(), &'static str> {
        let (a, b) = (&self.s, &next.s);
        if a.trail.as_ref().map(|t| t.profile) != b.trail.as_ref().map(|t| t.profile)
            || a.setup != b.setup
            || a.opponent != b.opponent
            || !b.roots.starts_with(&a.roots)
        {
            return Err("hidden cause changed");
        }
        if !(1..=12).contains(&b.hour)
            || b.hour < a.hour
            || b.hour > a.hour + 1
            || b.orders > if self.spotting { ORDER_LIMIT } else { 5 }
            || b.visibility.iter().any(|&v| v > 31)
        {
            return Err("clock or budget");
        }
        let built = match cmd {
            Command::EndHour if b.phase == Phase::Playing => 0,
            Command::Prevent(_) if self.spotting => a.barriers_built + 1,
            _ => a.barriers_built,
        };
        if b.barriers_built != built || built > BARRIER_LIMIT || !b.spots.starts_with(&a.spots) {
            return Err("barrier or flare history");
        }
        match (&a.briefing, &b.briefing) {
            (None, None) => {}
            (Some(old), Some(new)) => {
                let recording = matches!(cmd, Command::EndHour)
                    && a.hour < HOURS
                    && (a.units[2].active().is_some() || a.watched.contains(&true));
                if old.intensity != new.intensity
                    || old.opening_chance != new.opening_chance
                    || !new.watch.starts_with(&old.watch)
                    || new.watch.len() != old.watch.len() + usize::from(recording)
                    || (recording && new.watch.last().map(|r| r.hour) != Some(a.hour))
                {
                    return Err("invalid briefing");
                }
            }
            _ => return Err("invalid briefing"),
        }
        if b.ranged > a.ranged
            || b.close > a.close
            || a.crew.iter().zip(b.crew).any(|(x, y)| !x.fit && y.fit)
        {
            return Err("resources increased");
        }
        for (&x, &y) in a.board.iter().zip(&b.board) {
            if x == Occupancy::Lost && y != x {
                return Err("lost cell changed");
            }
            if let Occupancy::Fire(root, level) = y
                && (root >= b.roots.len() || !(1..=3).contains(&level))
            {
                return Err("invalid front");
            }
        }
        match cmd {
            Command::Ballot { .. } if b.phase != Phase::Revealed => Err("ballot not sealed"),
            Command::EndHour if b.phase == Phase::Playing && b.hour != a.hour + 1 => {
                Err("hour not advanced")
            }
            Command::EndHour | Command::Ballot { .. } => Ok(()),
            _ if a.orders != b.orders + 1 || a.hour != b.hour => Err("order accounting"),
            _ => Ok(()),
        }
    }
}

fn is_zero(x: &u8) -> bool {
    *x == 0
}
