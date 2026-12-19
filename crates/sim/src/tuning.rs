use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub enum Spread {
    Wind,
    Links,
    None,
    Climate,
}

/// Pack-owned, bounded playtest parameters. The v1 pack reader uses the
/// historical defaults when handed a file predating the tuning section.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Tuning {
    pub version: u8,
    /// Experimental control. Keep the v3 targeting rule on strategic days.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub fixed_targets: bool,
    pub weak: [[u8; 3]; 3],
    pub natural: u8,
    pub accident: u8,
    pub decay: u8,
    pub patrol: u8,
    pub fatigue: u8,
    pub spread: Spread,
    pub readiness: [u8; 4],
    pub home: [u8; 4],
}
impl Default for Tuning {
    fn default() -> Self {
        Self {
            version: 2,
            fixed_targets: false,
            weak: [[46, 33, 21], [25, 50, 25], [20, 25, 55]],
            natural: 2,
            accident: 12,
            decay: 4,
            patrol: 8,
            fatigue: 5,
            spread: Spread::Wind,
            readiness: [4, 3, 4, 4],
            home: [3, 5, 5, 3],
        }
    }
}
impl Tuning {
    pub(crate) fn valid(&self) -> bool {
        self.version == 2
            && self
                .weak
                .iter()
                .all(|row| row.iter().copied().map(u16::from).sum::<u16>() == 100)
            && self.readiness.iter().all(|n| (1..=16).contains(n))
            && self.home.iter().all(|n| (1..=10).contains(n))
            && self.patrol <= 31
            && self.decay <= 31
            && self.fatigue <= 50
    }
    pub fn spread_chance(
        &self,
        sensitivity: u8,
        severity: u8,
        wind: [u8; 2],
        dir: Option<u8>,
    ) -> u8 {
        match self.spread {
            Spread::Wind | Spread::Climate => {
                crate::spread_chance(sensitivity, severity, wind, dir)
            }
            Spread::None => 0,
            Spread::Links => {
                if dir.is_none() {
                    75
                } else {
                    0
                }
            }
        }
    }
}

impl crate::RawPack {
    /// Climate warms once every four elapsed hours. Each four completed
    /// barriers offset one increment. Only public facts enter this rule.
    pub fn effective_severity(&self, hour: u8, barriers: &[bool]) -> u8 {
        if self.tuning.spread != Spread::Climate {
            return self.severity;
        }
        let warming = hour.saturating_sub(1) / 4;
        let mitigation = barriers.iter().filter(|&&b| b).count().min(8) as u8 / 4;
        self.severity
            .saturating_add(warming.saturating_sub(mitigation))
            .min(3)
    }
}
