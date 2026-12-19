use libara::{Belief, Error, Ratio, Reading, game::*};

#[test]
fn negative_is_evidence_but_an_unavailable_feed_is_not() -> Result<(), Error> {
    let prior = Belief::new([1, 4])?;
    assert_eq!(prior.condition(None, 10)?.posterior, prior);
    let pos = prior.condition(Some([8, 1]), 10)?;
    let neg = prior.condition(Some([2, 9]), 10)?;
    assert_eq!(pos.posterior.weights(), &[2, 1]);
    assert_eq!(neg.posterior.weights(), &[1, 18]);
    assert_eq!(pos.probability, Ratio::new(12, 50)?);
    let initial = pos
        .probability
        .checked_mul(Ratio::new(2, 3)?)?
        .checked_add(neg.probability.checked_mul(Ratio::new(1, 19)?)?)?;
    assert_eq!(initial, Ratio::new(1, 5)?);
    assert_eq!(prior.condition(Some([0, 0]), 10), Err(Error::Impossible));
    assert_eq!(prior.condition(Some([0, 11]), 10), Err(Error::InvalidScale));
    assert_eq!(Belief::new([0; 2]), Err(Error::EmptyPrior));
    let rare = Belief::new([1, 99999])?
        .condition(Some([1, 1]), 1)?
        .posterior;
    assert_eq!(
        rare.condition(Some([99999, 1]), 99999)?.posterior.weights(),
        &[1, 1]
    );
    let huge = Belief::new([u64::MAX, 1])?
        .condition(Some([u64::MAX, 1]), u64::MAX)?
        .posterior;
    assert_eq!(huge.condition(Some([2, 1]), 2), Err(Error::Overflow));
    Ok(())
}
#[test]
fn probe_has_a_deadline_and_a_fallback() -> Result<(), Error> {
    let belief = Belief::new([1, 4])?;
    let actions = [Some([100, 0]), Some([8, 8])];
    let row = |likelihood| Reading {
        likelihood,
        actions,
    };
    let perfect = belief.inspect(actions, [row([1, 0]), row([0, 1])], 1, 1)?;
    assert_eq!(perfect.cost, Ratio::new(26, 10)?);
    assert_eq!(perfect.saved.magnitude, Ratio::new(54, 10)?);
    for d in 0..=52 {
        let r = belief.inspect(
            actions,
            [row([8 * d, d]), row([2 * d, 9 * d]), row([520 - 10 * d; 2])],
            520,
            1,
        )?;
        assert_eq!(r.cost, Ratio::new(900 - 4 * u128::from(d), 100)?);
        assert_eq!(r.saved.negative, d < 25);
        assert_eq!(r.saved.magnitude == Ratio::whole(0), d == 25);
    }
    assert_eq!(belief.choose([None]), Err(Error::NoAction));
    assert_eq!(
        belief.inspect(actions, [row([1, 2])], 2, 0),
        Err(Error::InvalidScale)
    );
    let unavailable = Reading {
        likelihood: [0, 0],
        actions: [None, None],
    };
    let r = belief.inspect(actions, [row([1, 1]), unavailable], 1, 0)?;
    assert!(r.branches[1].is_none());
    Ok(())
}
#[test]
fn protecting_two_sites_and_displacement() -> Result<(), Error> {
    let b = Belief::new([3, 2])?;
    let actions = [Some([10, 30]), Some([0, 30]), Some([10, 0])];
    let mut reports = [
        Reading {
            likelihood: [1, 0],
            actions,
        },
        Reading {
            likelihood: [0, 1],
            actions,
        },
    ];
    let first = b.inspect(actions, reports, 1, 2)?;
    assert_eq!(first.baseline.best, Ratio::whole(6));
    assert_eq!(first.cost, Ratio::whole(2));
    reports[1].actions[2] = None;
    assert_eq!(b.inspect(actions, reports, 1, 2)?.cost, Ratio::whole(14));
    let risk = robust(Belief::new([9, 1])?, [Some([0, 100]), Some([20, 20]), None])?;
    assert_eq!(risk.expected.minimizers, [true, false, false]);
    assert_eq!(risk.minimax, [false, true, false]);
    Ok(())
}
#[test]
fn withdrawal_visibility_and_ties() -> Result<(), Error> {
    let l = Belief::new([1, 0])?;
    let r = Belief::new([0, 1])?;
    let mut game = Strategic {
        types: Belief::new([70, 12, 18])?,
        perceptions: [[l; 3], [r; 3]],
        opponent_loss: [
            [Some([0, 0]), None],
            [Some([10, 10]), Some([4, 9])],
            [Some([10, 10]), Some([8, 13])],
        ],
        owner_loss: [[[1, 1], [1, 71], [1, 71]], [[13, 13], [13, 23], [13, 23]]],
        eligible: [true, true],
    };
    let report = game.solve(Tie::LowestIndex)?;
    let abstain = Belief::new([1, 0, 0])?;
    let attempt = Belief::new([0, 9, 1])?;
    let outcomes = report.consequences(1, &[[abstain, attempt]; 3])?;
    assert_eq!(
        outcomes,
        [
            Ratio::new(88, 100)?,
            Ratio::new(108, 1000)?,
            Ratio::new(12, 1000)?
        ]
    );
    assert_eq!(
        report.consequences(2, &[[abstain, attempt]; 3]),
        Err(Error::NoAction)
    );
    assert_eq!(
        report.owner.losses,
        [Some(Ratio::whole(22)), Some(Ratio::new(142, 10)?)]
    );
    game.types = Belief::new([45, 4, 6])?;
    assert_eq!(game.solve(Tie::LowestIndex)?.owner.minimizers, [true, true]);
    game.types = Belief::new([810, 76, 114])?;
    assert_eq!(
        game.solve(Tie::LowestIndex)?.owner.minimizers,
        [false, true]
    );
    for signal in [l, Belief::new([1, 1])?] {
        game.perceptions = [[signal; 3]; 2];
        let report = game.solve(Tie::LowestIndex)?;
        assert_eq!(report.replies[0], report.replies[1]);
        if signal == l {
            assert_eq!(report.owner.minimizers, [true, false]);
        }
    }
    Ok(())
}
#[test]
fn information_sets_are_blind_to_hidden_worlds() -> Result<(), Error> {
    use Node::*;
    let mut nodes = [
        Chance {
            left: Ratio::new(1, 5)?,
            next: [1, 2],
        },
        Act {
            player: Player::First,
            info: 0,
            next: [3, 4],
        },
        Act {
            player: Player::First,
            info: 0,
            next: [5, 6],
        },
        End([100, 0]),
        End([8, 0]),
        End([0, 0]),
        End([8, 0]),
    ];
    let blind = Tree::new(&nodes, Limits::default())?.respond(Player::First, 0, |_, _| {})?;
    assert_eq!(blind.loss, Ratio::whole(8));
    nodes[2] = Act {
        player: Player::First,
        info: 1,
        next: [5, 6],
    };
    let tree = Tree::new(&nodes, Limits::default())?;
    let informed = tree.respond(Player::First, 0, |_, _| {})?;
    assert_eq!(
        tree.continuation(1, [informed.example, 0])?[0],
        Ratio::whole(8)
    );
    assert_eq!(tree.continuation(7, [0, 0]), Err(Error::InvalidTree));
    assert_eq!(informed.loss, Ratio::new(8, 5)?);
    assert_eq!(informed.examined, 4);
    let mut mass = Ok(Ratio::whole(0));
    tree.trace([informed.example, 0], |i, p| {
        if i >= 3 {
            mass = mass.and_then(|m| m.checked_add(p))
        }
    })?;
    assert_eq!(mass?, Ratio::whole(1));
    let limited = Limits {
        policies: 2,
        ..Default::default()
    };
    assert_eq!(
        Tree::new(&nodes, limited)?.respond(Player::First, 0, |_, _| {}),
        Err(Error::Limit)
    );
    nodes[0] = Act {
        player: Player::First,
        info: 0,
        next: [1, 2],
    };
    assert!(matches!(
        Tree::new(&nodes, Limits::default()),
        Err(Error::InvalidTree)
    ));
    nodes[0] = Act {
        player: Player::First,
        info: 0,
        next: [1, 0],
    };
    assert!(Tree::new(&nodes, Limits::default()).is_err());
    Ok(())
}
#[test]
fn adaptive_response_changes_after_an_observed_move() -> Result<(), Error> {
    use Node::*;
    let nodes = [
        Act {
            player: Player::First,
            info: 0,
            next: [1, 2],
        },
        Act {
            player: Player::Second,
            info: 0,
            next: [3, 4],
        },
        Act {
            player: Player::Second,
            info: 1,
            next: [5, 6],
        },
        End([10, 2]),
        End([0, 0]),
        End([3, 0]),
        End([3, 1]),
    ];
    let tree = Tree::new(&nodes, Limits::default())?;
    let first = tree.respond(Player::First, 0, |_, _| {})?;
    assert_eq!(first.example, 1);
    let second = tree.respond(Player::Second, 0, |_, _| {})?;
    assert_eq!(second.example, 1);
    assert_eq!(
        tree.respond(Player::First, second.example, |_, _| {})?
            .example,
        0
    );
    Ok(())
}
#[test]
fn small_exhaustive_comparisons_and_checked_extremes() -> Result<(), Error> {
    for a in 0..8 {
        for b in 1..8 {
            for c in 0..8 {
                for d in 1..8 {
                    assert_eq!(
                        Ratio::new(a, b)?.cmp(&Ratio::new(c, d)?),
                        (a * d).cmp(&(c * b))
                    );
                }
            }
        }
    }
    assert!(Ratio::new(u128::MAX, 2)? > Ratio::new(u128::MAX, 3)?);
    Ok(())
}
#[cfg(feature = "simulation")]
#[test]
fn paired_sampling_matches_enumeration() -> Result<(), Error> {
    use libara::simulation::paired;
    for seed in [1, 11, 101, 1234567] {
        let sample = paired([3, 2], [0, 30], [10, 0], seed, 50000)?;
        assert_eq!(sample, paired([3, 2], [0, 30], [10, 0], seed, 50000)?);
        assert!((sample.mean_saved - 6.).powi(2) < 25. * sample.variance_of_mean);
    }
    assert_eq!(
        paired([1], [u64::MAX], [u64::MAX - 1], 0, 2)?.mean_saved,
        1.
    );
    Ok(())
}
#[test]
fn scaled_reordered_evidence_and_policy_ties() -> Result<(), Error> {
    let a = Belief::new([2, 8])?.condition(Some([16, 2]), 20)?;
    let b = Belief::new([4, 1])?.condition(Some([1, 8]), 10)?;
    assert_eq!(a.probability, b.probability);
    let [x, y] = *a.posterior.weights();
    assert_eq!(b.posterior.weights(), &[y, x]);
    let owner = Strategic {
        types: Belief::new([1])?,
        perceptions: [[Belief::new([1, 1])?]; 2],
        opponent_loss: [[Some([4, 4]), Some([8, 0])]],
        owner_loss: [[[0, 9]], [[5, 1]]],
        eligible: [true, true],
    };
    for (tie, index) in [
        (Tie::LowestIndex, 0),
        (Tie::AgainstOwner, 1),
        (Tie::FavorOwner, 0),
    ] {
        let r = owner.solve(tie)?;
        assert_eq!(r.replies, [[index]; 2]);
        assert_eq!(r.tied, [[[true, true]]; 2]);
    }
    let b = Belief::new([1; 127])?;
    assert_eq!(b.loss([9; 127])?, Ratio::whole(9));
    assert_eq!(
        core::mem::size_of_val(&b),
        128 * core::mem::size_of::<u128>()
    );
    Ok(())
}
