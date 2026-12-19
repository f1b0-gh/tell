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
        Shift, Profile, Weak, Lead, Partner, Landing, Spark, Dawn, Watch,
    ];
    type Vector = (u64, u8, u8, usize, usize, u32, u32, u32);
    let mut vectors: Vec<Vector> =
        serde_json::from_slice(include_bytes!("../../../fixtures/replay/draws-v2.json")).unwrap();
    vectors.extend(
        serde_json::from_slice::<Vec<Vector>>(include_bytes!(
            "../../../fixtures/replay/draws-v3.json"
        ))
        .unwrap(),
    );
    vectors.extend(
        serde_json::from_slice::<Vec<Vector>>(include_bytes!(
            "../../../fixtures/replay/draws-v4.json"
        ))
        .unwrap(),
    );
    assert_eq!(vectors.len(), domains.len() * 8);
    assert!(vectors.iter().any(|r| r.6 > 1));
    for (seed, domain, hour, a, b, bound, _, expected) in vectors {
        let d = domains[usize::from(domain - 1)];
        assert_eq!(d as u8, domain);
        assert_eq!(rng::Dice::new(seed).roll(d, hour, a, b, bound), expected);
    }
}

#[test]
fn inquiry_locates_a_preexisting_hazard_and_a_barrier_stops_it() {
    let p = valley();
    let mut caught = 0;
    for seed in 0..40 {
        let game = Game::new(
            &p,
            Setup {
                seed,
                scenario: Scenario::Trail,
            },
        );
        let mut cleared = game
            .step(&Close(p.opening, 0, cell("I4").unwrap()))
            .unwrap();
        if !cleared.view().cases[0].handled {
            cleared = cleared
                .step(&Close(p.opening, 1, cell("I4").unwrap()))
                .unwrap();
        }
        assert!(cleared.view().cases[0].warning.is_none());
        let report = cleared.step(&Investigate(0)).unwrap();
        let warning = report.view().cases[0].warning.unwrap();
        assert_eq!(warning.due, 2);
        assert_eq!(distance(p.opening, warning.cell), 3);
        assert_eq!(report.view().current(warning.cell), Some(Occupancy::Clear));
        let defended = report.step(&Prevent(warning.cell)).unwrap();
        // Hold normal spread and independent starts fixed. Investigation is a read.
        let resolve = |mut g: Game<'_>, hour| {
            g.s.hour = hour;
            g.resolve_spots();
            g.s.board
        };
        let open = resolve(cleared.clone(), 2);
        assert_eq!(open, resolve(report.clone(), 2));
        assert_eq!(resolve(report.clone(), 1), cleared.s.board);
        assert_eq!(resolve(report.clone(), 3), cleared.s.board);
        assert_eq!(resolve(defended, 2), cleared.s.board);
        if open[warning.cell] == Occupancy::Fire(0, 1) {
            caught += 1;
        }
    }
    assert!(caught > 0 && caught < 40);
}

#[test]
fn flare_never_chains_or_overwrites_a_reserved_front() {
    let p = valley();
    let mut fired = false;
    for seed in 0..100 {
        let mut game = Game::new(
            &p,
            Setup {
                seed,
                scenario: Scenario::Mystery,
            },
        );
        let (sites, warning) = game.survey(0).unwrap();
        assert_ne!(sites[0], sites[1]);
        assert_ne!(sites[1], sites[2]);
        assert_ne!(sites[0], sites[2]);
        game.s.board.fill(Occupancy::Clear);
        game.s.hour = warning.due;
        let mut occupied = game.clone();
        let before = game.s.board.clone();
        game.resolve_spots();
        if game.s.board == before {
            continue;
        }
        game.spread(&before);
        assert_eq!(
            game.s
                .board
                .iter()
                .filter(|&&c| c != Occupancy::Clear)
                .count(),
            1
        );
        assert_eq!(game.s.board[warning.cell], Occupancy::Fire(0, 1));
        occupied.s.ignite(warning.cell, Origin::Natural);
        occupied.resolve_spots();
        assert_eq!(occupied.s.board[warning.cell], Occupancy::Fire(1, 1));
        assert_eq!(occupied.s.spots[0].result, SpotResult::Occupied);
        fired = true;
        break;
    }
    assert!(fired);
}

#[test]
fn late_inquiry_only_releases_historical_evidence() {
    let p = valley();
    let mut g = Game::new(
        &p,
        Setup {
            seed: 10,
            scenario: Scenario::Trail,
        },
    )
    .step(&Close(p.opening, 0, cell("I4").unwrap()))
    .unwrap();
    g.s.hour = 3;
    let before = g.view().seen;
    let late = g.step(&Investigate(0)).unwrap();
    assert_eq!(before, late.view().seen);
    assert!(late.view().cases[0].clue.is_some());
    assert!(late.view().cases[0].warning.is_none());
    g.s.hour = 10;
    g.s.ignite(CENTER, Origin::Accidental);
    assert!(g.survey(1).is_none());
}

#[test]
fn audit_rejects_impossible_barrier_counts_budgets_and_rewritten_flare_history() {
    let p = valley();
    let game = Game::new(
        &p,
        Setup {
            seed: 10,
            scenario: Scenario::Trail,
        },
    );
    let next = game.step(&EndHour).unwrap();
    let mut broken = next.clone();
    broken.s.barriers_built = 1;
    assert_eq!(
        game.verify_next(&broken, &EndHour),
        Err("barrier or flare history")
    );
    broken.s.barriers_built = 0;
    broken.s.orders = 5;
    assert_eq!(game.verify_next(&broken, &EndHour), Err("clock or budget"));
    let after_due = next.step(&EndHour).unwrap();
    assert_eq!(after_due.s.spots.len(), 1);
    let mut later = after_due.step(&EndHour).unwrap();
    after_due.verify_next(&later, &EndHour).unwrap();
    later.s.spots.remove(0);
    assert_eq!(
        after_due.verify_next(&later, &EndHour),
        Err("barrier or flare history")
    );
}

#[test]
fn adversary_retargets_when_the_post_moves_without_reading_private_clues() {
    let p = valley();
    let mut g = Game::new(
        &p,
        Setup {
            seed: 3,
            scenario: Scenario::Trail,
        },
    );
    g.s.opponent = Some(p.tiles[CENTER].zone);
    g.s.trail.as_mut().unwrap().profile = Profile::Opportunist;
    let weights = |g: &Game<'_>| g.opponent_view().weights;
    let before = weights(&g);
    g.s.roots[0].origin = Origin::Accidental;
    g.s.cases[0].clue = Some(Clue::Trace);
    assert_eq!(before, weights(&g));
    g.s.post = cell("A7").unwrap();
    assert_ne!(before, weights(&g));
}

#[test]
fn watch_history_is_immutable_and_requires_monitoring() {
    let p = valley();
    let g = Game::new(
        &p,
        Setup {
            seed: 3,
            scenario: Scenario::Trail,
        },
    );
    let mut broken = g.step(&EndHour).unwrap();
    broken.s.briefing.as_mut().unwrap().watch.push(Reading {
        hour: 1,
        heard: false,
    });
    assert_eq!(g.verify_next(&broken, &EndHour), Err("invalid briefing"));
    let patrol = g.step(&Patrol(0)).unwrap();
    let after = patrol.step(&EndHour).unwrap();
    patrol.verify_next(&after, &EndHour).unwrap();
    assert_eq!(after.s.briefing.as_ref().unwrap().watch.len(), 1);
    let mut forged = after.step(&EndHour).unwrap();
    forged.s.briefing.as_mut().unwrap().watch[0].heard ^= true;
    assert_eq!(
        after.verify_next(&forged, &EndHour),
        Err("invalid briefing")
    );
    let mut forged = after.step(&EndHour).unwrap();
    forged.s.briefing.as_mut().unwrap().opening_chance = 99;
    assert_eq!(
        after.verify_next(&forged, &EndHour),
        Err("invalid briefing")
    );
}

#[test]
fn response_boundaries() {
    use tell_mechanics::response::shift_risk;
    assert!(percent_hit(44, 45));
    assert!(!percent_hit(45, 45));
    assert_eq!(ranged_chance(false, 3, 3), 0);
    assert_eq!(ranged_chance(true, 1, 0), 75);
    assert_eq!(risk(3, [5, 3], 0, true), 40);
    assert_eq!(shift_risk(1, [0, 1], [5, 1], 0, true), Some(0));
    assert_eq!(shift_risk(2, [0, 1], [0, 2], 0, false), None);
    assert_eq!(shift_risk(2, [0, 1], [5, 0], 0, false), None);
}

#[test]
fn response_rolls_use_preview_and_committed_cover() {
    let p = valley();
    let mut g = day(&p);
    let id = p.opening;
    g.s.board[id] = Occupancy::Fire(0, 2);
    g.s.see(id);
    g.s.crew[2].fatigue = 80;
    assert_eq!(g.view().preview(&Ranged(id)).unwrap().success, Some(45));
    for (seed, roll, expected) in [(9, 44, Occupancy::Clear), (10, 45, Occupancy::Fire(0, 2))] {
        g.dice = rng::Dice::new(seed);
        assert_eq!(
            g.dice
                .roll(rng::Domain::Response, 1, id, g.s.ranged as usize, 100),
            roll
        );
        let n = g.step(&Ranged(id)).unwrap();
        assert_eq!(n.s.ranged, 7);
        assert_eq!(n.s.board[id], expected);
    }
    g.s.hour = 2;
    g.s.see(id);
    let cmd = Close(id, 1, cell("J3").unwrap());
    g.s.units[0].position = Position::At(id);
    for (endurance, injury, shift) in [(0, 20, 30), (8, 10, 20)] {
        g.s.units[0].endurance = endurance;
        let v = g.view().preview(&cmd).unwrap();
        assert_eq!((v.injury, v.shift), (Some(injury), Some(shift)));
    }
    g.dice = rng::Dice::new(196);
    assert_eq!(g.dice.roll(rng::Domain::Contact, 2, 1, 0, 100), 43);
    assert_eq!(g.dice.roll(rng::Domain::Shift, 2, 1, 0, 100), 20);
    let (ids::Order::Close(_, _, exposure), preview) = g.view().order(&cmd).unwrap() else {
        panic!("expected a checked Close order")
    };
    assert_eq!(
        p.rules().tuning.exposure.chances(exposure, [5, 1], [0, 2]),
        (preview.injury.unwrap(), preview.shift)
    );
    let n = g.step(&cmd).unwrap().step(&Recall(0)).unwrap();
    assert_eq!(n.s.exposures[1], Some(exposure));
    assert!(exposure.cover);
    let n = n.step(&EndHour).unwrap();
    assert!(n.s.crew[1].fit);
    assert_eq!(n.s.board[id], Occupancy::Fire(0, 1));
}

#[test]
fn mechanics_can_vary_independently_of_pack_name_and_spread() {
    let mut raw = valley().rules().clone();
    raw.name = "Unrelated test pack".into();
    raw.tuning.spread = Spread::Links;
    let setup = Setup {
        seed: 3,
        scenario: Scenario::Trail,
    };
    let classic = validate(raw.clone()).unwrap();
    assert_eq!(Session::new(&classic, setup).unwrap().journal().version, 2);
    raw.tuning.timed_surveys = Some(true);
    let timed = validate(raw.clone()).unwrap();
    let session = Session::new(&timed, setup).unwrap();
    assert_eq!(session.journal().version, 4);
    assert_eq!(session.view(), Game::new(&timed, setup).view());
    assert_eq!(
        Session::classic(&timed, setup).unwrap().view().order_limit,
        5
    );
    assert_eq!(timed.rules().tuning.spread_chance(3, 3, [5, 1], None), 75);
    assert_eq!(timed.rules().tuning.spread_chance(3, 3, [5, 1], Some(0)), 0);
    raw.tuning.exposure = ExposureRule::Contact;
    let contact = validate(raw.clone()).unwrap();
    assert!(matches!(
        replay(&contact, session.journal()),
        Err(ReplayError::Pack)
    ));
    raw.tuning.exposure = ExposureRule::None;
    let safe = validate(raw).unwrap();
    for (pack, chances, fit) in [
        (&timed, (20, Some(30)), false),
        (&contact, (10, None), true),
        (&safe, (0, None), true),
    ] {
        let mut g = day(pack);
        let id = pack.opening;
        g.s.hour = 2;
        g.s.board[id] = Occupancy::Fire(0, 2);
        g.s.see(id);
        g.dice = rng::Dice::new(196);
        let command = Close(id, 1, cell("J3").unwrap());
        let preview = g.view().preview(&command).unwrap();
        assert_eq!((preview.injury.unwrap(), preview.shift), chances);
        let done = g.step(&command).unwrap().step(&EndHour).unwrap();
        assert_eq!(done.s.crew[1].fit, fit);
    }
}

fn little_valley() -> RawPack {
    serde_json::from_str(include_str!("../../../packs/glen/rules.json")).unwrap()
}

#[test]
fn radii_and_addresses_are_checked_against_the_pack() {
    for radius in [0, 7, u8::MAX] {
        assert!(Geometry::new(radius).is_none());
        assert!(
            validate(RawPack {
                radius,
                ..little_valley()
            })
            .is_err()
        );
    }
    for radius in 1..=6 {
        let g = Geometry::new(radius).unwrap();
        assert_eq!(g.size(), usize::from(1 + 3 * radius * (radius + 1)));
        assert_eq!(g.coord(g.center()), Some((0, 0)));
        assert_eq!(g.coord(g.size()), None);
        for id in 0..g.size() {
            assert_eq!(g.cell(&g.label(id)), Some(id));
            assert!(g.distance(id, g.center()) <= radius);
            for other in 0..g.size() {
                assert_eq!(g.direction(id, other).is_some(), g.distance(id, other) == 1);
            }
        }
    }
    for label in ["A1", "C0", "C03", "C6", "E4", "G7"] {
        assert!(
            validate(RawPack {
                opening: label.into(),
                ..little_valley()
            })
            .is_err()
        );
    }
    let mut broken = little_valley();
    broken.map[0].push('0');
    assert!(validate(broken).is_err());
    let mut broken = little_valley();
    broken.settlements[1] = "G7".into();
    assert!(validate(broken).is_err());
    assert!(
        validate(RawPack {
            links: vec![["C3".into(), "G7".into()]],
            ..little_valley()
        })
        .is_err()
    );
    assert!(
        serde_json::to_value(valley().rules())
            .unwrap()
            .get("radius")
            .is_none()
    );
}

#[test]
fn small_valley_uses_the_real_board_for_actions_and_replay() {
    let p = validate(little_valley()).unwrap();
    let mut session = Session::new(
        &p,
        Setup {
            seed: 4,
            scenario: Scenario::Trail,
        },
    )
    .unwrap();
    let v = session.view();
    assert_eq!(p.cells().len(), 19);
    assert_eq!(v.post, 9);
    assert_eq!(v.seen.len(), 19);
    assert_eq!(v.barriers.len(), 19);
    assert_eq!(p.cells()[9].near, [4, 5, 8, 10, 13, 14]);
    assert_eq!(v.cases[0].first, 14);
    for cmd in [
        Deploy(0, 19),
        Ranged(19),
        Close(14, 0, 19),
        Prevent(19),
        MovePost(19),
    ] {
        assert!(session.submit(cmd).is_err());
    }
    assert!(session.journal().entries.is_empty());
    assert!(v.preview(&Close(14, 0, 9)).is_ok());
    session.submit(Close(14, 0, 9)).unwrap();
    let event = session.journal().entries[0].event.as_ref().unwrap();
    assert!(event.text.contains("D3"));
    for _ in 0..12 {
        if session.view().phase != Phase::Playing {
            break;
        }
        session.submit(EndHour).unwrap();
    }
    assert_eq!(session.view().phase, Phase::Ballot);
    assert_eq!(
        replay(&p, session.journal()).unwrap().view(),
        session.view()
    );
    assert!(replay(&valley(), session.journal()).is_err());
}

#[test]
fn council_is_a_public_prefix_until_an_order_or_the_locked_vote_discloses_more() {
    let glen =
        validate(serde_json::from_str(include_str!("../../../packs/glen/rules.json")).unwrap())
            .unwrap();
    let mut findings = [false; 3];
    for seed in 0..1024 {
        let setup = Setup {
            seed,
            scenario: Scenario::Trail,
        };
        let mut day = Session::second_arrow(&glen, setup).unwrap();
        let mut old = Session::new(&glen, setup).unwrap();
        assert_eq!(day.view(), old.view());
        for cmd in [EndHour, EndHour] {
            old.submit(cmd.clone()).unwrap();
            day.submit(cmd).unwrap();
            let mut view = day.view();
            view.council = None;
            assert_eq!(view, old.view());
            assert!(old.view().check(&CheckRegister(13)).is_err());
        }
        let Some(case) = day.view().council else {
            assert!(day.view().check(&CheckRegister(13)).is_err());
            continue;
        };
        let mut twin = day.game().clone();
        twin.dice = crate::rng::Dice::new(seed + 1);
        let root = twin.s.handles[case.case];
        twin.s.roots[root].origin = Origin::Natural;
        assert_eq!(day.view(), twin.view());
        assert_eq!(day.view().legal_actions(), twin.view().legal_actions());
        let cmd = CheckRegister(case.gate);
        assert_eq!(day.view().preview(&cmd), twin.view().preview(&cmd));
        let next = day.game().step(&cmd).unwrap();
        Audit::default().check(day.game(), &next, &cmd).unwrap();
        assert_eq!(next.view().orders + 1, day.view().orders);
        let found = next.view().council.unwrap().finding.unwrap();
        let (index, verdict, citations) = match found {
            Finding::Alibi => (0, Verdict::Clear, vec![Citation::Elsi, Citation::Register]),
            Finding::Identification => (
                1,
                Verdict::Charge,
                vec![Citation::Konrad, Citation::Register],
            ),
            Finding::Passage => (2, Verdict::Inquire, vec![]),
        };
        let vote = Testimony {
            subject: case.subject,
            verdict,
            citations,
        };
        let result = next.judgment(&vote).unwrap();
        assert!(result.warranted);
        assert_ne!(result.accurate, Some(false));
        if result.responsible {
            assert_eq!(next.s.roots[root].origin, Origin::Hostile);
            assert_eq!(next.s.roots[root].cell, glen.geometry().center());
        }
        assert!(
            !twin
                .step(&cmd)
                .unwrap()
                .judgment(&vote)
                .unwrap()
                .responsible
        );
        assert!(!case.supports(&Testimony {
            subject: case.subject,
            verdict: Verdict::Charge,
            citations: vec![Citation::Konrad],
        }));
        findings[index] = true;
        if findings == [true; 3] {
            break;
        }
    }
    assert_eq!(findings, [true; 3]);
}
