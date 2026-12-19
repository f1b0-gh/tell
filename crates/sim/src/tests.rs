use super::*;
use Command::*;

fn valley() -> Pack {
    validate(serde_json::from_str(include_str!("../../../packs/valley/rules.json")).unwrap())
        .unwrap()
}
fn day(p: &Pack) -> Game<'_> {
    Game::new(
        p,
        Setup {
            seed: 3,
            scenario: Scenario::Quiet,
        },
    )
}
#[test]
fn views() {
    let p = valley();
    let a = day(&p);
    let mut b = a.clone();
    b.s.ignite(0, Origin::Hostile);
    b.s.opponent = Some(0);
    assert_eq!(
        serde_json::to_vec(&a.view()).unwrap(),
        serde_json::to_vec(&b.view()).unwrap()
    );
    assert_eq!(a.view().legal_actions(), b.view().legal_actions());
    assert_eq!(a.view().check(&Prevent(0)), b.view().check(&Prevent(0)));
    assert!(a.view().check(&Prevent(0)).is_err());
    b.s.see(0);
    assert_ne!(a.view(), b.view());
}
#[test]
fn incidents() {
    let p = valley();
    let mut g = day(&p);
    g.s.board[CENTER] = Occupancy::Fire(0, 3);
    for &id in &p.tiles[CENTER].near {
        g.s.barriers[id] = true;
    }
    g = g.step(&EndHour).unwrap();
    assert_eq!(g.s.board[CENTER], Occupancy::Lost);
    for &id in &p.tiles[CENTER].near {
        assert_eq!(g.s.board[id], Occupancy::Clear);
    }
    g = g.step(&EndHour).unwrap();
    assert_eq!(g.s.board[CENTER], Occupancy::Lost);
    for (dir, chance) in [(Some(0), 60), (Some(3), 20), (None, 30), (Some(2), 30)] {
        assert_eq!(spread_chance(2, 1, [0, 2], dir), chance);
    }
    assert_eq!(spread_chance(3, 3, [0, 3], Some(0)), 100);
    assert_eq!(spread_chance(0, 0, [0, 3], Some(3)), 0);
}
#[test]
fn rescue() {
    assert_eq!(ranged_chance(true, 2, 1), 50);
    assert_eq!(ranged_chance(false, 2, 1), 35);
    assert_eq!(risk(1, [2, 0], 2, true), 0);
    assert_eq!(risk(3, [0, 3], 5, true), 40);
    let p = valley();
    let mut g = day(&p);
    g.s.ranged = 1;
    g.s.close = 0;
    for &id in &p.tiles[CENTER].near[..2] {
        g.s.ignite(id, Origin::Natural);
    }
    g = g.step(&EndHour).unwrap();
    assert_eq!(g.view().orders, 3);
    assert_eq!(g.view().ranged, 0);
    assert_eq!(g.view().crew.iter().filter(|c| !c.fit).count(), 1);
}
#[test]
fn ballot() {
    let safe = Score {
        casualties: 0,
        survived: false,
        settlements: 5,
        loss: 381,
        correct: 0,
        presence_correct: false,
    };
    let unsafe_win = Score {
        casualties: 1,
        survived: true,
        settlements: 0,
        loss: 0,
        correct: 127,
        presence_correct: true,
    };
    assert!(safe > unsafe_win);
    assert_eq!(brier(&[5000, 5000], 1), Some(50_000_000));
    assert_eq!(brier(&[0, 10000], 0), Some(200_000_000));
    assert_eq!(brier(&[1, 2], 0), None);
}
#[test]
fn opponent() {
    assert_eq!(choose(&[4, 2], 3), Some(0));
    assert_eq!(choose(&[4, 2], 4), Some(1));
    assert_eq!(choose(&[0, 0], 0), None);
    assert_eq!(choose(&[0, 2], 0), Some(1));
}

#[test]
fn collision_chooses_lowest_source_and_new_cells_wait() {
    let p = valley();
    let target = cell("I3").unwrap();
    let a = p.tiles[target].near[0];
    let b = p.tiles[target].near[1];
    let mut g = day(&p);
    g.s.board.fill(Occupancy::Clear);
    g.s.ignite(b, Origin::Accidental);
    g.s.ignite(a, Origin::Hostile);
    // Find a deterministic witness with simultaneous successful attempts.
    let chance = |id| u32::from(spread_chance(2, 1, [5, 2], direction(id, target)));
    let d = (0..1000)
        .map(rng::Dice::new)
        .find(|d| {
            [a, b]
                .iter()
                .all(|&id| d.roll(rng::Domain::Spread, 1, id, target, 100) < chance(id))
        })
        .unwrap();
    g.dice = d;
    let n = g.step(&EndHour).unwrap();
    assert_eq!(n.s.board[target], Occupancy::Fire(2, 1));
    for (id, o) in n.s.board.iter().enumerate() {
        if matches!(o, Occupancy::Fire(_, 1)) {
            assert!(distance(id, a) == 1 || distance(id, b) == 1)
        }
    }
}
#[test]
fn long_link_has_neutral_wind_and_barrier_blocks_it() {
    let p = valley();
    let a = cell("A9").unwrap();
    let b = cell("K1").unwrap();
    let chance = 10 * (p.terrain(b).unwrap().sensitivity + 1);
    let mut g = day(&p);
    g.s.board.fill(Occupancy::Clear);
    g.s.board[a] = Occupancy::Fire(0, 3);
    g.dice = (0..1000)
        .map(rng::Dice::new)
        .find(|d| d.roll(rng::Domain::Spread, 1, a, b, 100) < u32::from(chance))
        .unwrap();
    let n = g.step(&EndHour).unwrap();
    assert_eq!(n.s.board[a], Occupancy::Lost);
    assert_eq!(n.s.board[b], Occupancy::Fire(0, 1));
    g.s.barriers[b] = true;
    assert_eq!(g.step(&EndHour).unwrap().s.board[b], Occupancy::Clear);
}
#[test]
fn recovery_does_not_destroy_identity_or_change_randomness() {
    let p = valley();
    let at = p.opening;
    let mut g = day(&p).step(&Close(at, 0, cell("I4").unwrap())).unwrap();
    g.s.ignite(at, Origin::Accidental);
    g.s.see(at);
    assert_eq!(g.s.handles, vec![0, 1]);
    assert_eq!(g.view().current(at), Some(Occupancy::Fire(1, 1)));
    g.s.setup.scenario = Scenario::Rescue;
    let clue = g.step(&Investigate(0)).unwrap();
    assert!(clue.step(&Investigate(1)).is_err());
    assert_eq!(
        clue.step(&EndHour).unwrap().s.board,
        g.step(&EndHour).unwrap().s.board
    );
}
#[test]
fn exact_fatigue_cover_and_shift() {
    let p = valley();
    let mut g = day(&p);
    let id = p.opening;
    g.s.board[id] = Occupancy::Fire(0, 2);
    g.s.see(id);
    g.s.crew[2].fatigue = 79;
    assert_eq!(g.view().preview(&Ranged(id)).unwrap().success, Some(60));
    g.s.crew[2].fatigue = 80;
    assert_eq!(g.view().preview(&Ranged(id)).unwrap().success, Some(45));
    g.s.hour = 2;
    g.s.see(id);
    let stage = cell("J3").unwrap();
    let cmd = Close(id, 1, stage);
    g.s.units[0].position = Position::At(stage);
    let before = g.view().preview(&cmd).unwrap();
    assert_eq!((before.injury, before.shift), (Some(20), Some(30)));
    g.s.units[0].position = Position::At(id);
    let after = g.view().preview(&cmd).unwrap();
    assert_eq!((after.injury, after.shift), (Some(10), Some(20)));
    g.dice = (0..1000)
        .map(rng::Dice::new)
        .find(|d| {
            d.roll(rng::Domain::Contact, 2, 1, 0, 100) >= 10
                && d.roll(rng::Domain::Shift, 2, 1, 0, 100) < 20
        })
        .unwrap();
    let n = g.step(&cmd).unwrap();
    assert!(n.step(&cmd).is_err());
    let n = n.step(&EndHour).unwrap();
    assert!(!n.s.crew[1].fit);
    assert_eq!(n.s.board[id], Occupancy::Fire(0, 1));
}
#[test]
fn last_hour_never_creates_roots_and_three_settlements_defeat() {
    let p = valley();
    let mut g = day(&p);
    g.s.hour = 12;
    g.s.setup.scenario = Scenario::Mystery;
    g.s.opponent = Some(0);
    for &v in &p.settlements[..3] {
        g.s.board[v] = Occupancy::Fire(0, 3);
    }
    let n = g.step(&EndHour).unwrap();
    assert_eq!(n.s.roots.len(), 1);
    assert!(n.s.decisions.is_empty());
    assert_eq!(n.s.phase, Phase::Ballot);
    let result = n
        .step(&Ballot {
            present: true,
            calls: vec![None],
        })
        .unwrap();
    assert!(!result.result().unwrap().score.survived);
}
#[test]
fn exhaustion_and_delayed_movement() {
    let p = valley();
    let mut g = day(&p);
    g.s.units[0].endurance = 1;
    let n = g.step(&Deploy(0, cell("G6").unwrap())).unwrap();
    assert!(n.step(&Observe(0)).is_err());
    assert_eq!(
        n.step(&EndHour).unwrap().s.units[0].position,
        Position::Base
    );
}
#[test]
fn paired_views_stay_sealed_until_release() {
    let p = valley();
    let mut a = day(&p);
    let mut b = day(&p);
    b.s.opponent = Some(3);
    b.s.roots[0].origin = Origin::Hostile;
    let clear = Close(p.opening, 0, cell("I4").unwrap());
    for cmd in std::iter::once(clear).chain(std::iter::repeat_n(EndHour, 12)) {
        assert_eq!(a.view(), b.view());
        assert_eq!(a.view().legal_actions(), b.view().legal_actions());
        a = a.step(&cmd).unwrap();
        b = b.step(&cmd).unwrap();
    }
    let submit = Ballot {
        present: false,
        calls: vec![Some(Origin::Hostile)],
    };
    assert_eq!(a.view(), b.view());
    assert_ne!(
        a.step(&submit).unwrap().result(),
        b.step(&submit).unwrap().result()
    );
}
#[test]
fn patrol_changes_only_zone_weights() {
    let p = valley();
    let mut g = day(&p);
    g.s.opponent = Some(0);
    let original = g.opponent_view();
    let patrol = g.step(&Patrol(0)).unwrap();
    let watched = patrol.opponent_view();
    assert_eq!(original.weights.len(), watched.weights.len());
    let mut reduced = 0;
    for (&(i, w), &(j, v)) in original.weights.iter().zip(&watched.weights) {
        assert_eq!(i, j);
        if p.tiles[i].zone == 0 {
            assert_eq!(v, w.saturating_sub(8));
            reduced += 1;
        } else {
            assert_eq!(v, w)
        }
    }
    assert!(reduced > 0);
    let mut blocked = g.clone();
    blocked.s.cooldown = true;
    blocked.attack();
    assert_eq!(blocked.s.decisions[0].action, Intent::Cooldown);
}

#[test]
fn v1_draw_vector() {
    let d = rng::Dice::new(19);
    let draws = [
        rng::Domain::Response,
        rng::Domain::Natural,
        rng::Domain::Accident,
        rng::Domain::Spread,
        rng::Domain::Shift,
    ]
    .map(|domain| d.roll(domain, 3, 17, 23, 10000));
    assert_eq!(draws, [9891, 2424, 1970, 7419, 456]);
}
#[test]
fn dawn_and_recurrence_have_distinct_clue_addresses() {
    let p = valley();
    // First-hour environmental recurrence at the dawn location has the same hour stamp.
    let id = p.opening;
    let seed = (0..1000)
        .find(|&seed| {
            let d = rng::Dice::new(seed);
            d.roll(rng::Domain::Clue, 1, id, 0, 100) < 60
                && d.roll(rng::Domain::Clue, 1, id, 1, 100) >= 60
        })
        .unwrap();
    let mut g = Game::new(
        &p,
        Setup {
            seed,
            scenario: Scenario::Quiet,
        },
    );
    g.s.roots[0].origin = Origin::Natural;
    let clear = Close(id, 0, cell("I4").unwrap());
    g = g.step(&clear).unwrap();
    g.s.ignite(id, Origin::Natural);
    g.s.hour = 2;
    g.s.see(id);
    g = g
        .step(&Close(id, 1, cell("I4").unwrap()))
        .unwrap()
        .step(&Investigate(0))
        .unwrap()
        .step(&Investigate(1))
        .unwrap();
    assert_eq!(g.s.cases[0].clue, Some(Clue::Weather));
    assert_ne!(g.s.cases[1].clue, Some(Clue::Weather));
}

#[test]
fn audit_rejects_an_incorrect_safety_score() {
    let p = valley();
    let mut at_ballot = day(&p);
    at_ballot.s.phase = Phase::Ballot;
    at_ballot.s.crew[0].fit = false;
    let vote = Ballot {
        present: false,
        calls: vec![None],
    };
    let mut end = at_ballot.step(&vote).unwrap();
    let mut audit = Audit::default();
    audit.check(&at_ballot, &end, &vote).unwrap();
    end.s.outcome.as_mut().unwrap().score.casualties = 0;
    assert!(audit.check(&at_ballot, &end, &vote).is_err());
}

#[test]
fn independent_draw_vectors() {
    use rng::Domain::*;
    let domains = [
        Presence, Home, Opening, Response, Clue, Natural, Accident, Ready, Attack, Spread, Contact,
        Shift, Profile, Weak, Lead, Partner,
    ];
    let vectors: Vec<(u64, u8, u8, usize, usize, u32, u32, u32)> =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/draws-v2.json")).unwrap();
    assert_eq!(vectors.len(), domains.len() * 8);
    assert!(vectors.iter().any(|r| r.6 > 1));
    for (seed, domain, hour, a, b, bound, _, expected) in vectors {
        let d = domains[usize::from(domain - 1)];
        assert_eq!(d as u8, domain);
        assert_eq!(rng::Dice::new(seed).roll(d, hour, a, b, bound), expected);
    }
}
