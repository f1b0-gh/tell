//! Rules v2 hashes compact JSON, recursively sorted by object key. Array order
//! remains semantically significant. V1 uses the original ordered structs.
use crate::*;
use serde::Serialize;

pub(crate) fn digest(value: &impl Serialize) -> Result<String, serde_json::Error> {
    let mut tree = serde_json::to_value(value)?;
    tree.sort_all_objects();
    Ok(blake3::hash(&serde_json::to_vec(&tree)?)
        .to_hex()
        .to_string())
}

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
    if raw.tuning != Tuning::default() {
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
    Ok(Some(
        blake3::hash(&serde_json::to_vec(&old)?)
            .to_hex()
            .to_string(),
    ))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nested_field_order_is_irrelevant() {
        #[derive(Serialize)]
        struct A {
            z: u8,
            a: u8,
        }
        #[derive(Serialize)]
        struct B {
            a: u8,
            z: u8,
        }
        assert_eq!(
            digest(&[A { z: 1, a: 2 }]).unwrap(),
            digest(&[B { a: 2, z: 1 }]).unwrap()
        );
        assert_ne!(digest(&[1, 2]).unwrap(), digest(&[2, 1]).unwrap());
    }
}
