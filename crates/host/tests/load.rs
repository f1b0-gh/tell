use tell_host::*;
use tell_sim::*;

#[test]
fn topology_and_pack_identity() -> Result<(), LoadError> {
    let p = builtin("valley")?;
    let b = builtin("test-basin")?;
    assert_ne!(p.digest(), b.digest());
    assert_eq!(p.cells().len(), 127);
    let g = cell("G7").unwrap();
    assert_eq!(coord(g), Some((0, 0)));
    assert_eq!(coord(cell("I3").unwrap()), Some((2, -4)));
    assert_eq!(p.cells()[g].near.len(), 6);
    assert_eq!(p.cells()[0].near.len(), 3);
    assert_eq!(p.cells().iter().map(|t| t.near.len()).sum::<usize>(), 684);
    assert!(cell("Z99").is_none() && cell("A1").is_none());
    for id in 0..127 {
        assert_eq!(cell(&label(id)), Some(id));
    }
    let (a, b) = (cell("A9").unwrap(), cell("K1").unwrap());
    assert!(p.cells()[a].links.contains(&b));
    assert!(!p.cells()[a].near.contains(&b));
    Ok(())
}
#[test]
fn malformed() {
    let data = include_str!("../../../packs/valley/rules.json");
    let original: serde_json::Value = serde_json::from_str(data).unwrap();
    for (key, value) in [
        ("links", serde_json::json!([["A9", "K1"], ["K1", "A9"]])),
        ("links", serde_json::json!([["G7", "G7"]])),
        ("links", serde_json::json!([["G7", "Z9"]])),
        ("severity", 4.into()),
        ("map", "x".into()),
        (
            "clues",
            serde_json::json!([[0, 1, 1], [0, 2, 1], [3, 4, 0]]),
        ),
    ] {
        let mut bad = original.clone();
        bad[key] = value;
        assert!(decode(bad.to_string().as_bytes()).is_err(), "{key}");
    }
    assert!(decode(data.replacen('{', "{\"severity\":1,", 1).as_bytes()).is_err());
    assert!(decode(&vec![0; 65537]).is_err());
}
#[test]
fn no_inaccessible_home() {
    let p = builtin("valley").unwrap();
    let mut raw = p.rules().clone();
    // Remove access in just the centre zone, retaining a traversable settlement.
    raw.terrain.push(Terrain {
        name: "closed".into(),
        access: 0,
        value: 1,
        sensitivity: 1,
        traversable: true,
    });
    let mut labels = raw.map.join("").into_bytes();
    for (i, t) in p.cells().iter().enumerate() {
        if t.zone == 0 {
            labels[i] = b'7'
        }
    }
    let mut offset = 0;
    for row in &mut raw.map {
        let end = offset + row.len();
        *row = String::from_utf8(labels[offset..end].to_vec()).unwrap();
        offset = end
    }
    assert!(validate(raw).is_err());
}
