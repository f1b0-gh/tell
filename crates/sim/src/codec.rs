//! Rules v2 hashes compact JSON, recursively sorted by object key. Array order
//! remains semantically significant. V1 uses the original ordered structs.
use crate::*;
use serde::Serialize;

pub(crate) use tell_core::digest;

#[derive(Serialize)]
struct LegacyPack<'a> {
    schema: u8,
    name: &'a str,
    severity: u8,
    disruption: u8,
    terrain: &'a [Terrain],
    map: &'a [String],
    settlements: &'a [String; ZONES],
    links: &'a [[String; 2]],
    opening: &'a str,
    wind: &'a [[u8; 2]; 13],
    clues: &'a [[u8; 3]; 3],
}
pub(crate) fn old_pack(raw: &RawPack) -> Result<Option<String>, serde_json::Error> {
    if raw.radius != 6 || raw.tuning != Tuning::default() {
        return Ok(None);
    }
    let old = LegacyPack {
        schema: raw.schema,
        name: &raw.name,
        severity: raw.severity,
        disruption: raw.disruption,
        terrain: &raw.terrain,
        map: &raw.map,
        settlements: &raw.settlements,
        links: &raw.links,
        opening: &raw.opening,
        wind: &raw.wind,
        clues: &raw.clues,
    };
    tell_core::legacy_digest(&old).map(Some)
}
