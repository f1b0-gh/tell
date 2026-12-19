use crate::*;
use serde::Serialize;
use std::cmp::{Ordering, Reverse};

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Root {
    pub cell: Cell,
    pub origin: Origin,
    pub hour: u8,
}
#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct Decision {
    pub hour: u8,
    pub action: Intent,
    pub weights: Vec<(Cell, u8)>,
    pub draw: Option<u32>,
}
pub type Intent = tell_mechanics::opponent::Intent<Cell>;
#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct Outcome {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub council: Option<CouncilResult>,
    pub score: Score,
    pub home: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub profile: Option<Profile>,
    pub roots: Vec<Root>,
    pub decisions: Vec<Decision>,
    pub observed: Vec<usize>,
    pub unresolved: usize,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub spots: Vec<Spot>,
}
#[derive(Clone, Copy, Debug, Serialize, serde::Deserialize, PartialEq, Eq)]
pub struct Score {
    pub casualties: u8,
    pub survived: bool,
    pub settlements: u8,
    pub loss: u16,
    pub correct: usize,
    pub presence_correct: bool,
}
impl Ord for Score {
    fn cmp(&self, other: &Self) -> Ordering {
        let key = |s: &Self| {
            (
                Reverse(s.casualties),
                s.survived,
                Reverse(s.settlements),
                Reverse(s.loss),
                s.correct,
                s.presence_correct,
            )
        };
        key(self).cmp(&key(other))
    }
}
impl PartialOrd for Score {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Game<'_> {
    pub(crate) fn lost_zones(&self) -> u8 {
        self.pack
            .settlements
            .iter()
            .filter(|&&id| self.s.board[id] == Occupancy::Lost)
            .count() as u8
    }
    pub(crate) fn finish(
        &mut self,
        present: bool,
        calls: &[Option<Origin>],
        council: Option<CouncilResult>,
    ) {
        let settlements = self.lost_zones();
        let s = &mut self.s;
        let casualties = s.crew.iter().filter(|c| !c.fit).count() as u8;
        let loss = s
            .board
            .iter()
            .enumerate()
            .filter(|(_, t)| **t == Occupancy::Lost)
            .map(|(i, _)| u16::from(self.pack.data.terrain[self.pack.tiles[i].terrain].value))
            .sum();
        let correct = calls
            .iter()
            .zip(&s.handles)
            .filter(|(guess, id)| **guess == Some(s.roots[**id].origin))
            .count();
        let score = Score {
            casualties,
            survived: casualties < 4 && settlements < 3,
            settlements,
            loss,
            correct,
            presence_correct: present == s.opponent.is_some(),
        };
        s.phase = Phase::Revealed;
        s.outcome = Some(Outcome {
            council,
            score,
            home: s.opponent,
            profile: s.opponent.and(s.trail.as_ref().map(|t| t.profile)),
            roots: s.roots.clone(),
            decisions: s.decisions.clone(),
            observed: s.handles.clone(),
            spots: s.spots.clone(),
            unresolved: s
                .board
                .iter()
                .filter(|v| matches!(v, Occupancy::Fire(..)))
                .count(),
        });
    }
}
pub fn brier(weights: &[u16], truth: usize) -> Option<u64> {
    if truth >= weights.len() || weights.iter().map(|&w| u64::from(w)).sum::<u64>() != 10000 {
        return None;
    }
    Some(
        weights
            .iter()
            .enumerate()
            .map(|(i, &w)| u64::from(w.abs_diff(if i == truth { 10000 } else { 0 })).pow(2))
            .sum(),
    )
}
