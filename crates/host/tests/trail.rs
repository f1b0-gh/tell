use tell_host::*;
use tell_sim::{Command::*, *};
#[test]
fn trail_opener_has_two_independent_observations() {
    let p = builtin("valley").unwrap();
    let mut s = Session::new(
        &p,
        Setup {
            scenario: Scenario::Trail,
            seed: 10,
        },
    )
    .unwrap();
    s.submit(Close(cell("I3").unwrap(), 0, cell("I4").unwrap()))
        .unwrap();
    assert!(s.view().cases[0].weak.is_some());
    assert!(s.view().cases[0].clue.is_none());
    s.submit(Investigate(0)).unwrap();
    let c = &s.view().cases[0];
    assert!(c.clue.is_some());
    let pair = c.lead.unwrap();
    assert!(pair[0] < pair[1] && pair[1] < 5);
    assert!(s.submit(Investigate(0)).is_err());
    assert_eq!(s.journal().version, 2);
    assert_eq!(s.view(), replay(&p, s.journal()).unwrap().view());
}
#[test]
fn new_terrain_and_bad_tuning() {
    for name in [
        "valley",
        "network",
        "wildfire",
        "planet",
        "frontier",
        "test-basin",
    ] {
        let p = builtin(name).unwrap();
        let mut raw = p.rules().clone();
        raw.tuning.weak[1] = [100, 100, 0];
        assert!(validate(raw).is_err());
    }
}
#[test]
fn old_journal_cannot_be_rebranded_or_rewritten() {
    let p = builtin("valley").unwrap();
    let old: Journal =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/v1.json")).unwrap();
    let s = replay(&p, &old).unwrap();
    assert_eq!(s.journal().head, old.head);
    let mut s = Session::new(
        &p,
        Setup {
            scenario: Scenario::Trail,
            seed: 3,
        },
    )
    .unwrap();
    s.submit(EndHour).unwrap();
    let mut fake = s.journal().clone();
    fake.entries[0].event.as_mut().unwrap().text = "leak".into();
    assert!(replay(&p, &fake).is_err());
    let mut fork = s.fork(0).unwrap();
    fork.submit(Patrol(0)).unwrap();
    assert_ne!(fork.journal().head, s.journal().head);
    assert!(s.fork(2).is_err());
    assert!(s.successor(&p).is_err());
}
#[test]
fn typed_targets_are_checked() {
    assert!(CellId::new(SIZE).is_none());
    assert!(UnitId::new(3).is_none());
    assert!(RoleId::new(4).is_none());
    assert!(ZoneId::new(ZONES).is_none());
    let p = builtin("valley").unwrap();
    let g = Game::new(
        &p,
        Setup {
            scenario: Scenario::Trail,
            seed: 1,
        },
    );
    assert!(g.view().case_id(1).is_none());
    assert_eq!(g.view().case_id(0).unwrap().index(), 0);
}
