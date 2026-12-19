//! The Second Arrow, a one-day case on Kessel Glen. The allegation and
//! accounts depend exclusively on a public report. Never draw a new story on seek.
use crate::{rng::Domain, *};
use serde::{Deserialize, Serialize};
pub use tell_mechanics::council::{Finding, Verdict, warranted};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub enum Subject {
    #[serde(rename = "marta-millford")]
    Marta,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Citation {
    Konrad,
    Elsi,
    Register,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct CouncilCase {
    pub subject: Subject,
    pub case: usize,
    pub gate: Cell,
    pub mill: Cell,
    pub deadline: u8,
    pub finding: Option<Finding>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Testimony {
    pub subject: Subject,
    pub verdict: Verdict,
    pub citations: Vec<Citation>,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub enum Consequence {
    Released,
    Hearing,
    Tribunal,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct CouncilResult {
    pub testimony: Testimony,
    pub consequence: Consequence,
    pub warranted: bool,
    pub responsible: bool,
    pub accurate: Option<bool>,
}

impl CouncilCase {
    pub fn register_open(self, hour: u8) -> bool {
        hour == self.deadline && self.finding.is_none()
    }

    pub(crate) fn accepts(self, t: &Testimony) -> bool {
        t.subject == self.subject
            && t.citations.len() <= 3
            && t.citations.iter().enumerate().all(|(i, c)| {
                !t.citations[..i].contains(c)
                    && (*c != Citation::Register || self.finding.is_some())
            })
    }

    pub fn supports(self, t: &Testimony) -> bool {
        self.accepts(t)
            && warranted(
                self.finding,
                t.verdict,
                t.citations.contains(&Citation::Konrad),
                t.citations.contains(&Citation::Elsi),
                t.citations.contains(&Citation::Register),
            )
    }
}

impl Game<'_> {
    pub(crate) fn open_council_case(&mut self) {
        if !self.council_enabled || self.s.hour != 2 || self.s.phase != Phase::Playing {
            return;
        }
        let map = self.pack.geometry();
        let (Some(gate), Some(mill)) = (map.cell("D2"), map.cell("A4")) else {
            return;
        };
        if let Some((case, _)) = self
            .s
            .cases
            .iter()
            .enumerate()
            .skip(1)
            .find(|(_, c)| c.spotted == 2 && c.first == map.center())
        {
            self.s.council = Some(CouncilCase {
                subject: Subject::Marta,
                case,
                gate,
                mill,
                deadline: 3,
                finding: None,
            });
        }
    }

    // One address for the actor, another for the completeness of the register.
    // The hour of the check and subsequent play cannot change either.
    fn responsible(&self, case: &CouncilCase) -> bool {
        let root = self.s.roots[self.s.handles[case.case]];
        root.origin == Origin::Hostile
            && root.cell == self.pack.geometry().center()
            && self.dice.roll(Domain::Council, 1, root.cell, 0, 2) == 0
    }

    pub(crate) fn check_register(&mut self) -> Result<(), Rejection> {
        let mut case = self.s.council.ok_or(Rejection::Target)?;
        case.finding = Some(
            if self.dice.roll(Domain::Council, 1, case.gate, 1, 3) == 0 {
                Finding::Passage
            } else if self.responsible(&case) {
                Finding::Identification
            } else {
                Finding::Alibi
            },
        );
        self.s.council = Some(case);
        Ok(())
    }

    pub(crate) fn judgment(&self, testimony: &Testimony) -> Result<CouncilResult, Rejection> {
        let case = self.s.council.ok_or(Rejection::Ballot)?;
        let responsible = self.responsible(&case);
        let (consequence, accurate) = match testimony.verdict {
            Verdict::Charge => (Consequence::Tribunal, Some(responsible)),
            Verdict::Clear => (Consequence::Released, Some(!responsible)),
            Verdict::Inquire => (Consequence::Hearing, None),
        };
        Ok(CouncilResult {
            testimony: testimony.clone(),
            consequence,
            warranted: case.supports(testimony),
            responsible,
            accurate,
        })
    }
}
