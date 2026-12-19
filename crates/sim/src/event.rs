//! A delta between observations, safe to show while the day is still open.
use crate::{Command::*, *};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Event {
    pub hour: u8,
    pub text: String,
    pub orders_left: u8,
    pub ranged_spent: u8,
    pub close_spent: u8,
    pub casualties: u8,
    pub cases_found: usize,
    pub visibility: [u8; ZONES],
}
impl Event {
    pub(crate) fn describe(old: &PlayerView<'_>, cmd: &Command, new: &PlayerView<'_>) -> Self {
        let cases_found = new.cases.len().saturating_sub(old.cases.len());
        let casualties = old
            .crew
            .iter()
            .zip(new.crew)
            .filter(|(a, b)| a.fit && !b.fit)
            .count() as u8;
        let mut text = match *cmd {
            Deploy(u, id) => format!("Unit {u} deployed to {}", old.pack.geometry.label(id)),
            Move(u, id) => format!("Unit {u} moved to {}", old.pack.geometry.label(id)),
            Recall(u) => format!("Unit {u} returning"),
            Resupply(u) => format!("Unit {u} resupplied"),
            Observe(u) => format!("Unit {u} surveyed its surroundings"),
            MovePost(id) => format!("Post moved to {}", old.pack.geometry.label(id)),
            Ranged(id) | Close(id, ..) => {
                let method = if matches!(cmd, Ranged(_)) {
                    "Ranged"
                } else {
                    "Close"
                };
                let effect = if new.current(id) == Some(Occupancy::Clear) {
                    "contained"
                } else if matches!(cmd, Ranged(_)) {
                    "missed"
                } else {
                    "reduced"
                };
                format!(
                    "{method} response at {} · {effect}",
                    old.pack.geometry.label(id)
                )
            }
            Prevent(id) => format!("Barrier at {}", old.pack.geometry.label(id)),
            Patrol(z) => format!("Zone {z} patrolled · visibility {}", new.visibility[z]),
            Investigate(h) => new.cases.get(h).and_then(|c| c.warning).map_or_else(
                || format!("Case {h} investigated"),
                |w| {
                    format!(
                        "Case {h} investigated · flare risk at {} in hour {}",
                        old.pack.geometry.label(w.cell),
                        w.due
                    )
                },
            ),
            EndHour if new.phase == Phase::Ballot => "Day ended · attribution open".into(),
            EndHour => format!("Hour {} opened · {} orders", new.hour, new.orders),
            CheckRegister(_) => "North Gate register checked".into(),
            Testify { .. } => "Attribution and council testimony locked".into(),
            Ballot { .. } => "Attribution locked".into(),
        };
        if cases_found > 0 {
            text += &format!(" · new cases {cases_found}");
        }
        if casualties > 0 {
            text += &format!(" · crew lost {casualties}");
        }
        Self {
            hour: old.hour,
            text,
            orders_left: new.orders,
            ranged_spent: old.ranged.saturating_sub(new.ranged),
            close_spent: old.close.saturating_sub(new.close),
            casualties,
            cases_found,
            visibility: new.visibility,
        }
    }
}
