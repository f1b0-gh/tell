use crate::{Command::*, Rejection as R, *};
use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct PlayerView<'p> {
    #[serde(skip)]
    pub pack: &'p Pack,
    pub scenario: Scenario,
    pub phase: Phase,
    pub hour: u8,
    pub spot_chance: u8,
    pub briefing: Option<Briefing>,
    pub order_limit: u8,
    pub barriers_left: Option<u8>,
    pub orders: u8,
    pub post: Cell,
    pub wind: [u8; 2],
    pub forecast: [u8; 2],
    pub units: [Unit; 3],
    pub crew: [Crew; 4],
    pub ranged: u8,
    pub close: u8,
    pub visibility: [u8; ZONES],
    pub watched: [bool; ZONES],
    pub reports: [bool; ZONES],
    pub barriers: Vec<bool>,
    pub seen: Vec<Option<Sighting>>,
    pub cases: Vec<CaseView>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub council: Option<CouncilCase>,
}
impl PartialEq for Pack {
    fn eq(&self, other: &Self) -> bool {
        self.digest() == other.digest()
    }
}
impl Eq for Pack {}
impl<'p> Game<'p> {
    pub fn view(&self) -> PlayerView<'p> {
        let s = &self.s;
        PlayerView {
            pack: self.pack,
            scenario: s.setup.scenario,
            briefing: s.briefing.clone(),
            phase: s.phase,
            hour: s.hour,
            order_limit: self.rules.order_limit(),
            barriers_left: self
                .rules
                .timed()
                .then_some(BARRIER_LIMIT.saturating_sub(s.barriers_built)),
            spot_chance: self.rules.spot_chance(),
            orders: s.orders,
            post: s.post,
            wind: self.pack.data.wind[s.hour as usize - 1],
            forecast: self.pack.data.wind[s.hour as usize],
            units: s.units,
            crew: s.crew,
            ranged: s.ranged,
            close: s.close,
            visibility: s.visibility,
            watched: s.watched,
            reports: s.reports,
            barriers: s.barriers.clone(),
            seen: s.seen.clone(),
            cases: s.cases.clone(),
            council: s.council,
        }
    }
}
impl PlayerView<'_> {
    pub fn current(&self, id: Cell) -> Option<Occupancy> {
        self.seen.get(id)?.and_then(|s| s.at(self.hour))
    }
    pub fn check(&self, cmd: &Command) -> Result<(), R> {
        match (self.phase, cmd) {
            (Phase::Ballot, Ballot { calls, .. }) => {
                if self.council.is_none() && calls.len() == self.cases.len() {
                    Ok(())
                } else {
                    Err(R::Ballot)
                }
            }
            (
                Phase::Ballot,
                Testify {
                    calls, testimony, ..
                },
            ) => {
                if calls.len() == self.cases.len()
                    && self.council.is_some_and(|c| c.accepts(testimony))
                {
                    Ok(())
                } else {
                    Err(R::Ballot)
                }
            }
            (Phase::Playing, EndHour) => Ok(()),
            (Phase::Playing, Ballot { .. } | Testify { .. }) => Err(R::Phase),
            (Phase::Playing, _) => self.preview(cmd).map(|_| ()),
            _ => Err(R::Phase),
        }
    }
    pub fn preview(&self, cmd: &Command) -> Result<Preview, R> {
        self.evaluate(cmd).map(|(preview, _)| preview)
    }

    /// The checked order carries the same exposure used for the public odds.
    pub(crate) fn evaluate(&self, cmd: &Command) -> Result<(Preview, Option<Exposure>), R> {
        let mut commitment = None;
        if self.phase != Phase::Playing {
            return Err(R::Phase);
        }
        if self.orders == 0 {
            return Err(R::Budget);
        }
        let mut out = Preview {
            signal: 0,
            zone: 0,
            success: None,
            injury: None,
            shift: None,
        };
        let traversable = |id| self.pack.terrain(id).is_some_and(|t| t.traversable);
        let unit = |u: usize| self.units.get(u).ok_or(R::Unit);
        let active = |u: usize| unit(u)?.active().ok_or(R::Unit);
        let current_clear = |id| self.current(id) == Some(Occupancy::Clear);
        let at = match *cmd {
            Deploy(u, id) => {
                let scout = unit(u)?;
                if scout.position != Position::Base
                    || scout.endurance == 0
                    || !traversable(id)
                    || !(1..=3).contains(&self.pack.geometry.distance(self.post, id))
                {
                    return Err(R::Unit);
                }
                out.signal = 3;
                id
            }
            Move(u, id) => {
                if self.pack.geometry.distance(active(u)?, id) != 1 || !traversable(id) {
                    return Err(R::Unit);
                }
                out.signal = 3;
                id
            }
            Recall(u) => {
                out.signal = 3;
                match unit(u)?.position {
                    Position::At(id) => id,
                    _ => return Err(R::Unit),
                }
            }
            Resupply(u) => {
                let scout = unit(u)?;
                if scout.position != Position::Base || scout.endurance == 8 {
                    return Err(R::Unit);
                }
                out.signal = 3;
                self.post
            }
            Observe(u) => {
                out.signal = 2;
                active(u)?
            }
            Ranged(id) | Close(id, ..) => {
                let Some(Occupancy::Fire(_, level)) = self.current(id) else {
                    return Err(R::Target);
                };
                if let Close(_, role, stage) = *cmd {
                    let dir = self
                        .pack
                        .geometry
                        .direction(id, stage)
                        .filter(|_| traversable(stage))
                        .ok_or(R::Target)?;
                    if self.close == 0
                        || !self.crew.get(role).is_some_and(|c| c.fit && !c.committed)
                    {
                        return Err(R::Resource);
                    }
                    let cover = self.units.iter().any(|u| u.active() == Some(id));
                    let exposure = Exposure {
                        level,
                        direction: dir,
                        cover,
                    };
                    let (contact, shift) =
                        self.pack
                            .data
                            .tuning
                            .exposure
                            .chances(exposure, self.wind, self.forecast);
                    commitment = Some(exposure);
                    out.injury = Some(contact);
                    out.shift = shift;
                    out.signal = 5;
                } else {
                    if self.ranged == 0 {
                        return Err(R::Resource);
                    }
                    out.success = Some(ranged_chance(
                        self.crew[2].fit && self.crew[2].fatigue < 80,
                        level,
                        self.pack.data.disruption,
                    ));
                    out.signal = 4;
                }
                id
            }
            Prevent(id) => {
                if self.barriers_left == Some(0) {
                    return Err(R::Resource);
                }
                if !current_clear(id) || self.barriers.get(id) != Some(&false) {
                    return Err(R::Target);
                }
                out.signal = 3;
                id
            }
            Patrol(z) => {
                if self.watched.get(z) != Some(&false) {
                    return Err(R::Target);
                }
                out.signal = self.pack.data.tuning.patrol;
                out.zone = z;
                return Ok((out, None));
            }
            CheckRegister(id) => {
                if !self
                    .council
                    .is_some_and(|c| c.gate == id && c.register_open(self.hour))
                {
                    return Err(R::Target);
                }
                id
            }
            Investigate(handle) => {
                if !self.crew[3].fit {
                    return Err(R::Resource);
                }
                if !self
                    .cases
                    .get(handle)
                    .is_some_and(|c| c.handled && c.clue.is_none())
                {
                    return Err(R::Target);
                }
                self.post
            }
            MovePost(id) => {
                if !traversable(id)
                    || !current_clear(id)
                    || self.pack.geometry.distance(id, self.post) != 1
                {
                    return Err(R::Target);
                }
                if self.units.iter().any(|u| u.position != Position::Base)
                    || self.crew.iter().any(|c| c.committed)
                {
                    return Err(R::Away);
                }
                id
            }
            _ => return Err(R::Phase),
        };
        out.zone = self.pack.tiles.get(at).ok_or(R::Target)?.zone;
        Ok((out, commitment))
    }
    /// The ballot is parameterized by the observed case list and is submitted separately.
    pub fn legal_actions(&self) -> Vec<Command> {
        let mut cmds = Vec::new();
        if self.phase != Phase::Playing {
            return cmds;
        }
        let mut add = |c| {
            if self.check(&c).is_ok() {
                cmds.push(c)
            }
        };
        for u in 0..3 {
            match self.units[u].position {
                Position::Base => {
                    for i in 0..self.pack.geometry.size() {
                        if self.pack.geometry.distance(i, self.post) <= 3 {
                            add(Deploy(u, i))
                        }
                    }
                    add(Resupply(u));
                }
                Position::At(id) => {
                    if let Some(tile) = self.pack.tiles.get(id) {
                        for &to in &tile.near {
                            add(Move(u, to))
                        }
                    }
                    add(Observe(u));
                    add(Recall(u));
                }
                _ => {}
            }
        }
        for (id, t) in self.pack.tiles.iter().enumerate() {
            match self.current(id) {
                Some(Occupancy::Fire(..)) => {
                    add(Ranged(id));
                    for r in 0..4 {
                        for &stage in &t.near {
                            add(Close(id, r, stage))
                        }
                    }
                }
                Some(Occupancy::Clear) => {
                    add(Prevent(id));
                    add(MovePost(id));
                }
                _ => {}
            }
        }
        for z in 0..ZONES {
            add(Patrol(z))
        }
        for h in 0..self.cases.len() {
            add(Investigate(h))
        }
        if let Some(case) = self.council {
            add(CheckRegister(case.gate));
        }
        add(EndHour);
        cmds
    }
}
