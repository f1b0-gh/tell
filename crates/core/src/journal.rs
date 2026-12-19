//! Shared private journal format. The caller chooses which state to fingerprint.
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Entry<C, E> {
    pub command: C,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub event: Option<E>,
    pub after: String,
}

/// Stop at the first rejection, changed event or divergent state. The caller
/// must supply a fresh session and discard it after any failure.
pub fn verify_entries<S, C: Clone, E: PartialEq, X>(
    session: &mut S,
    entries: &[Entry<C, E>],
    mut append: impl FnMut(&mut S, C) -> Result<&Entry<C, E>, X>,
) -> Result<(), usize> {
    for (i, entry) in entries.iter().enumerate() {
        let actual = append(session, entry.command.clone()).map_err(|_| i)?;
        if entry.after != actual.after || entry.event != actual.event {
            return Err(i);
        }
    }
    Ok(())
}

pub fn legacy_digest(value: &impl Serialize) -> Result<String, serde_json::Error> {
    Ok(blake3::hash(&serde_json::to_vec(value)?)
        .to_hex()
        .to_string())
}

pub fn digest(value: &impl Serialize) -> Result<String, serde_json::Error> {
    let mut tree = serde_json::to_value(value)?;
    tree.sort_all_objects();
    legacy_digest(&tree)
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
