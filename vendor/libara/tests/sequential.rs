use libara::{
    Belief, Error, Ratio,
    sequential::{Next, Test, plan},
};

#[test]
fn stops_early_on_a_decisive_read() -> Result<(), Error> {
    let b = Belief::new([1, 1, 1])?;
    let a = [Some([0, 99, 99]), Some([99, 0, 99]), Some([99, 99, 0])];
    let tests = [[1, 0, 0], [0, 1, 0]].map(|positive| Test {
        positive,
        scale: 1,
        price: 1,
    });
    let once = plan(b, a, &tests, 1, 16)?;
    let twice = plan(b, a, &tests, 2, 16)?;
    assert_eq!(once.best, Ratio::whole(34));
    assert_eq!(twice.immediate, Ratio::whole(66));
    assert_eq!(twice.best, Ratio::new(5, 3)?);
    assert_eq!(twice.next, Next::Measure(0));
    assert_eq!(plan(b, a, &tests, 2, twice.visited - 1), Err(Error::Limit));
    assert_eq!(plan(b, a, &tests, 0, 1)?.next, Next::Act(0));
    Ok(())
}

#[test]
fn validates_inputs_and_excludes_impossible_paths() -> Result<(), Error> {
    let b = Belief::new([1, 0])?;
    let a = [None, Some([2, 4])];
    let t = Test {
        positive: [1, 0],
        scale: 1,
        price: 0,
    };
    let p = plan(b, a, &[t], 1, 2)?;
    assert_eq!(p.visited, 2);
    assert_eq!(p.next, Next::Act(1));
    assert_eq!(plan(b, a, &[t; 9], 0, 1), Err(Error::Limit));
    assert_eq!(
        plan(b, a, &[Test { scale: 0, ..t }], 1, 4),
        Err(Error::InvalidScale)
    );
    assert_eq!(
        plan(
            b,
            a,
            &[Test {
                positive: [1, 2],
                ..t
            }],
            1,
            4
        ),
        Err(Error::InvalidScale)
    );
    assert_eq!(plan(b, [None], &[t], 1, 3), Err(Error::NoAction));
    Ok(())
}

#[test]
fn exhaustive_binary_one_step_reference() -> Result<(), Error> {
    for mass in 0..=10 {
        for p in 0..=10 {
            for q in 0..=10 {
                let b = Belief::new([mass, 10 - mass])?;
                let t = Test {
                    positive: [p, q],
                    scale: 10,
                    price: 2,
                };
                let out = plan(b, [Some([0, 100]), Some([100, 0])], &[t], 1, 3)?;
                let direct = 10 * mass.min(10 - mass);
                let inspect = 2
                    + (mass * p).min((10 - mass) * q)
                    + (mass * (10 - p)).min((10 - mass) * (10 - q));
                assert_eq!(out.best, Ratio::whole(direct.min(inspect)));
                assert_eq!(matches!(out.next, Next::Measure(0)), inspect < direct);
            }
        }
    }
    Ok(())
}
