//! Judgment about a named individual. Neither culpability nor fire odds are inputs.
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum Finding {
    Alibi,
    Identification,
    Passage,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Verdict {
    Clear,
    Inquire,
    Charge,
}

/// A conclusive recommendation needs both the matching account and the
/// independent entry. Withholding a discovered entry cannot reopen a settled case.
pub fn warranted(
    finding: Option<Finding>,
    verdict: Verdict,
    eyewitness: bool,
    alibi: bool,
    register: bool,
) -> bool {
    match verdict {
        Verdict::Clear => matches!(finding, Some(Finding::Alibi)) && alibi && register,
        Verdict::Charge => {
            matches!(finding, Some(Finding::Identification)) && eyewitness && register
        }
        Verdict::Inquire => matches!(finding, None | Some(Finding::Passage)),
    }
}
