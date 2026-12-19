use std::{io::Read, path::Path};
use tell_sim::{Geometry, Outcome, Pack, PackError, SpotResult, validate};
use thiserror::Error;
#[derive(Debug, Error)]
pub enum LoadError {
    #[error("unknown built-in pack {0}")]
    Unknown(String),
    #[error("pack exceeds 64 KiB")]
    Size,
    #[error("pack I/O: {0}")]
    Io(#[from] std::io::Error),
    #[error("invalid pack data: {0}")]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Rule(#[from] PackError),
}
pub fn decode(data: &[u8]) -> Result<Pack, LoadError> {
    if data.len() > 65536 {
        return Err(LoadError::Size);
    }
    Ok(validate(serde_json::from_slice(data)?)?)
}
pub fn load_pack(path: &Path) -> Result<Pack, LoadError> {
    let mut data = Vec::new();
    std::fs::File::open(path)?
        .take(65537)
        .read_to_end(&mut data)?;
    decode(&data)
}
pub fn builtin(name: &str) -> Result<Pack, LoadError> {
    match name {
        "glen" => decode(include_bytes!("../../../packs/glen/rules.json")),
        "ridge" => decode(include_bytes!("../../../packs/ridge/rules.json")),
        "valley" => decode(include_bytes!("../../../packs/valley/rules.json")),
        "test-basin" => decode(include_bytes!("../../../packs/test-basin/rules.json")),
        "wildfire" => decode(include_bytes!("../../../packs/wildfire/rules.json")),
        "network" => decode(include_bytes!("../../../packs/network/rules.json")),
        "frontier" => decode(include_bytes!("../../../packs/frontier/rules.json")),
        "climate" => decode(include_bytes!("../../../packs/climate/rules.json")),
        _ => Err(LoadError::Unknown(name.into())),
    }
}
mod bots;
pub use bots::*;

pub fn scenario(s: &str) -> Result<tell_sim::Scenario, &'static str> {
    match s {
        "trail" => Ok(tell_sim::Scenario::Trail),
        "quiet" => Ok(tell_sim::Scenario::Quiet),
        "rescue" => Ok(tell_sim::Scenario::Rescue),
        "mystery" => Ok(tell_sim::Scenario::Mystery),
        _ => Err("scenario must be quiet, rescue, mystery or trail"),
    }
}
mod forecast;
pub use forecast::{Forecast, PatrolPreview, estimate, forecast, patrol_preview};

/// Keep the campaign result private through the final unlocked ballot.
/// `survived` is absent until the player has locked the ballot.
pub fn campaign_sealed(day: usize, survived: Option<bool>) -> bool {
    survived.is_none_or(|held| day < 3 && held)
}

/// Only call after the day or campaign has been unsealed.
pub fn flare_report(out: &Outcome, geometry: Geometry) -> impl Iterator<Item = String> + '_ {
    out.spots.iter().map(move |spot| {
        let case = out
            .observed
            .iter()
            .position(|&id| id == spot.root)
            .map_or_else(|| "Unseen incident".into(), |n| format!("Case {n}"));
        let effect = match spot.result {
            SpotResult::Cold => "no flare",
            SpotResult::Occupied => "flare found the site occupied",
            SpotResult::Blocked => "barrier stopped a flare",
            SpotResult::Flared => "a new front ignited",
        };
        format!(
            "{case} · hour {} at {} · {effect}.",
            spot.warning.due,
            geometry.label(spot.warning.cell)
        )
    })
}
