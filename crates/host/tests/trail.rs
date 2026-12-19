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
    assert_eq!(s.journal().version, 4);
    assert_eq!(s.view(), replay(&p, s.journal()).unwrap().view());
}
#[test]
fn new_terrain_and_bad_tuning() {
    for name in [
        "valley",
        "network",
        "wildfire",
        "climate",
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
    for name in ["valley", "climate", "network", "frontier", "wildfire"] {
        let p = builtin(name).unwrap();
        let base = p.rules().severity;
        assert_eq!(p.rules().effective_severity(1, &barriers), base);
        let hot = p.rules().effective_severity(9, &barriers);
        assert_eq!(hot, if name == "climate" { 3 } else { base });
    }
    let p = builtin("climate").unwrap();
    barriers[..4].fill(true);
    assert_eq!(p.rules().effective_severity(9, &barriers), 2);
    barriers[..8].fill(true);
    assert_eq!(p.rules().effective_severity(9, &barriers), 1);
    assert_eq!(p.rules().effective_severity(4, &barriers), 1);
}

#[test]
fn survey_is_a_timed_choice_not_a_free_barrier() {
    let p = builtin("valley").unwrap();
    let setup = Setup {
        seed: 10,
        scenario: Scenario::Trail,
    };
    let mut s = Session::new(&p, setup).unwrap();
    assert_eq!(s.journal().version, 4);
    assert_eq!(
        (s.view().orders, s.view().ranged, s.view().barriers_left),
        (4, 4, Some(2))
    );
    s.submit(Close(cell("I3").unwrap(), 0, cell("I4").unwrap()))
        .unwrap();
    assert_eq!(decide(&s.view(), Policy::Mixed), Investigate(0));
    assert_eq!(decide(&s.view(), Policy::Blind), Investigate(0));
    assert!(!matches!(decide(&s.view(), Policy::Saved), Investigate(_)));
    s.submit(Investigate(0)).unwrap();
    let mut view = s.view();
    let w = view.cases[0].warning.unwrap();
    assert_eq!(view.orders, 2);
    assert_eq!(view.spot_chance, 35);
    assert_eq!(decide(&view, Policy::Mixed), Prevent(w.cell));
    let blind = decide(&view, Policy::Blind);
    view.cases[0].warning = None;
    assert_eq!(blind, decide(&view, Policy::Blind));
    assert!(
        s.journal().entries[1]
            .event
            .as_ref()
            .unwrap()
            .text
            .contains(&label(w.cell))
    );
    assert!(!s.view().barriers[w.cell]);
    s.submit(Prevent(w.cell)).unwrap();
    assert_eq!(s.view().barriers_left, Some(1));
    let b = s.fork(1).unwrap();
    assert_eq!(b.view().cases[0].warning, None);
    assert_eq!(s.view(), replay(&p, s.journal()).unwrap().view());

    let classic = Session::classic(&p, setup).unwrap();
    assert_eq!(classic.journal().version, 2);
    assert_eq!(classic.view().spot_chance, 0);
    assert_eq!(classic.view().ranged, 8);
    let mut forged = s.journal().clone();
    forged.version = 2;
    assert!(replay(&p, &forged).is_err());
}

#[test]
fn barrier_capacity_resets_without_removing_protection() {
    let p = builtin("test-basin").unwrap();
    let setup = Setup {
        seed: 12,
        scenario: Scenario::Mystery,
    };
    let mut s = Session::new(&p, setup).unwrap();
    let targets: Vec<_> = s
        .view()
        .legal_actions()
        .into_iter()
        .filter_map(|c| if let Prevent(id) = c { Some(id) } else { None })
        .collect();
    for &id in &targets[..2] {
        s.submit(Prevent(id)).unwrap();
    }
    assert_eq!(s.view().orders, 2);
    assert_eq!(s.view().barriers_left, Some(0));
    assert!(
        !s.view()
            .legal_actions()
            .iter()
            .any(|c| matches!(c, Prevent(_)))
    );
    let before = s.journal().head.clone();
    assert!(matches!(
        s.submit(Prevent(targets[2])),
        Err(ReplayError::Rejected(Rejection::Resource))
    ));
    assert_eq!(s.journal().head, before);
    s.submit(EndHour).unwrap();
    assert_eq!(s.view().barriers_left, Some(2));
    assert!(targets[..2].iter().all(|&id| s.view().barriers[id]));
    for name in ["network", "frontier"] {
        let map = builtin(name).unwrap();
        let other = Session::new(&map, setup).unwrap();
        assert_eq!(other.journal().version, 2);
        assert_eq!(other.view().spot_chance, 0);
        assert_eq!(other.view().barriers_left, None);
    }
}

#[test]
fn archived_balanced_day_matches_live_play_and_every_fork() {
    let source: Journal =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/v3.json")).unwrap();
    let pack = builtin("valley").unwrap();
    let session = replay(&pack, &source).unwrap();
    assert_eq!(source.version, 3);
    assert_eq!(session.view().phase, Phase::Revealed);
    assert!(!session.game().result().unwrap().spots.is_empty());
    let mut original = Session::balanced(&pack, source.setup).unwrap();
    while original.game().result().is_none() {
        original
            .submit(decide(&original.view(), Policy::Mixed))
            .unwrap();
    }
    assert_eq!(original.journal().head, source.head);
    assert!(session.view().briefing.is_none());
    assert_eq!(session.successor(&pack).unwrap().journal().version, 3);
    for (i, entry) in source.entries.iter().enumerate() {
        let mut branch = session.fork(i).unwrap();
        branch.submit(entry.command.clone()).unwrap();
        assert_eq!(branch.journal().head, entry.after);
    }
}

#[test]
fn archived_strategic_day_matches_live_play_and_every_fork() {
    let source: Journal =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/v4.json")).unwrap();
    let pack = builtin("valley").unwrap();
    let session = replay(&pack, &source).unwrap();
    assert_eq!(source.version, 4);
    assert_eq!(session.view().phase, Phase::Revealed);
    assert!(!session.view().briefing.unwrap().watch.is_empty());
    let mut original = Session::new(&pack, source.setup).unwrap();
    while original.game().result().is_none() {
        original
            .submit(decide(&original.view(), Policy::Mixed))
            .unwrap();
    }
    assert_eq!(original.journal().head, source.head);
    for (i, entry) in source.entries.iter().enumerate() {
        let mut branch = session.fork(i).unwrap();
        branch.submit(entry.command.clone()).unwrap();
        assert_eq!(branch.journal().head, entry.after);
    }
    let mut forged = source;
    forged.version = 3;
    assert!(replay(&pack, &forged).is_err());
}

#[test]
fn archived_council_day_replays_each_prefix_including_the_courier_and_vote() {
    let source: Journal =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/v5.json")).unwrap();
    let pack = builtin("glen").unwrap();
    let session = replay(&pack, &source).unwrap();
    assert_eq!(source.version, 5);
    assert_eq!(session.view().phase, Phase::Revealed);
    let finding = |at| session.fork(at).unwrap().view().council.unwrap().finding;
    assert_eq!(finding(6), None);
    assert_eq!(finding(7), Some(Finding::Alibi));
    for (i, entry) in source.entries.iter().enumerate() {
        let mut branch = session.fork(i).unwrap();
        branch.submit(entry.command.clone()).unwrap();
        assert_eq!(branch.journal().head, entry.after);
    }
    let mut forged = source;
    forged.version = 4;
    assert!(replay(&pack, &forged).is_err());
}
