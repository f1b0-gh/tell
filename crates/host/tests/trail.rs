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
#[test]
fn patrol_analysis_unlocks_only_after_ballot() {
    let p = builtin("valley").unwrap();
    let mut session = Session::new(
        &p,
        Setup {
            scenario: Scenario::Trail,
            seed: 10,
        },
    )
    .unwrap();
    session.submit(Patrol(0)).unwrap();
    assert!(session.patrol_effects().is_none());
    while session.view().phase == Phase::Playing {
        session.submit(EndHour).unwrap();
    }
    assert!(session.patrol_effects().is_none());
    session
        .submit(Ballot {
            present: false,
            calls: vec![None; session.view().cases.len()],
        })
        .unwrap();
    let before = session.journal().head.clone();
    let effects = session.patrol_effects().unwrap();
    assert_eq!(effects.len(), 1);
    assert_eq!(effects[0].zone, 0);
    assert!(effects[0].guarded <= effects[0].unguarded);
    assert_eq!(session.journal().head, before);
}
#[test]
fn terminal_debugger_stops_before_history_and_branches() {
    use std::io::Write;
    use std::process::{Command as Process, Stdio};
    let mut p = Process::new(env!("CARGO_BIN_EXE_tell"))
        .args(["debug", "../../fixtures/replay/v1.json", "--at", "1"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    p.stdin
        .take()
        .unwrap()
        .write_all(b"back\nnext\ngoto 0\nbranch\nclose I3 0 I4\nquit\n")
        .unwrap();
    let out = p.wait_with_output().unwrap();
    let txt = String::from_utf8_lossy(&out.stdout);
    assert!(
        out.status.success()
            && txt.contains("Revision 1/52")
            && txt.contains("Revision 0/52")
            && txt.contains("Partial replay verified. 1 commands.")
            && !txt.contains("Debrief")
    );
}

#[test]
fn archived_trail_day_replays_and_forks_at_every_revision() {
    let source: Journal =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/v2.json")).unwrap();
    let pack = builtin("valley").unwrap();
    let session = replay(&pack, &source).unwrap();
    assert_eq!(source.version, 2);
    assert_eq!(session.view().phase, Phase::Revealed);
    assert_eq!(source.entries.len(), 68);
    assert_eq!(
        source.head,
        "a520a6744616067c3c7c5bc039ca967afefdb13a8cd1a14142d7b60d32b5b8f7"
    );
    for (i, entry) in source.entries.iter().enumerate() {
        let mut branch = session.fork(i).unwrap();
        branch.submit(entry.command.clone()).unwrap();
        assert_eq!(branch.journal().head, entry.after);
    }
    let mut changed = pack.rules().clone();
    changed.tuning.patrol -= 1;
    assert!(matches!(
        replay(&validate(changed).unwrap(), &source),
        Err(ReplayError::Pack)
    ));
}

#[test]
fn only_climate_responds_to_elapsed_hours_and_mitigation() {
    let mut barriers = [false; SIZE];
    for name in ["valley", "planet", "network", "frontier", "wildfire"] {
        let p = builtin(name).unwrap();
        let base = p.rules().severity;
        assert_eq!(p.rules().effective_severity(1, &barriers), base);
        let hot = p.rules().effective_severity(9, &barriers);
        assert_eq!(hot, if name == "planet" { 3 } else { base });
    }
    let p = builtin("planet").unwrap();
    barriers[..4].fill(true);
    assert_eq!(p.rules().effective_severity(9, &barriers), 2);
    barriers[..8].fill(true);
    assert_eq!(p.rules().effective_severity(9, &barriers), 1);
    assert_eq!(p.rules().effective_severity(4, &barriers), 1);
}
