use libara::{Forecast, InvalidMass, compare};

#[test]
fn rejects_empty_or_incomplete_forecasts() {
    assert_eq!(Forecast::new([]), Err(InvalidMass { total: 0 }));
    assert_eq!(
        Forecast::new([4000, 5999]),
        Err(InvalidMass { total: 9999 })
    );
    assert_eq!(
        Forecast::new([65535, 65535]),
        Err(InvalidMass { total: 131070 })
    );
}

#[test]
fn withdrawal_matches_the_visible_policy_example() -> Result<(), InvalidMass> {
    // Absent, abstained, failed, succeeded. Fixed costs include expected delay.
    let slow = Forecast::new([7000, 0, 900, 2100])?;
    let fast = Forecast::new([7000, 1800, 1080, 120])?;
    let result = compare(&slow, &fast, [0, 0, 0, 100], 1, 13);
    assert_eq!(result.before_per_10k, 220_000);
    assert_eq!(result.after_per_10k, 142_000);
    assert_eq!(result.saved_per_10k(), 78_000);
    assert_eq!(result.change_bp, [0, 1800, 180, -1980]);
    Ok(())
}

#[test]
fn moving_probability_to_a_costlier_target_can_make_things_worse() -> Result<(), InvalidMass> {
    let before = Forecast::new([3000, 3500, 2500, 1000])?;
    let after = Forecast::new([3000, 3500, 500, 3000])?;
    let loss = [0, 0, 1, 6];
    let result = compare(&before, &after, loss, 0, 1);
    assert_eq!(result.change_bp, [0, 0, -2000, 2000]);
    assert_eq!(result.saved_per_10k(), -20_000);
    assert_eq!(
        result.saved_per_10k(),
        -compare(&after, &before, loss, 1, 0).saved_per_10k()
    );
    Ok(())
}

#[test]
fn identical_forecasts_tie_even_at_the_maximum_cost() -> Result<(), InvalidMass> {
    let same = Forecast::new([0, 10000])?;
    let result = compare(&same, &same, [0, u32::MAX], u32::MAX, u32::MAX);
    assert_eq!(result.after_per_10k, 2 * u64::from(u32::MAX) * 10000);
    assert_eq!(result.saved_per_10k(), 0);
    Ok(())
}
