use libara::{Forecast, InvalidMass, WeightError, weighted_loss};

#[test]
fn normalization_rejects_zero_and_conserves_mass() -> Result<(), InvalidMass> {
    assert_eq!(Forecast::from_weights([]), Err(InvalidMass { total: 0 }));
    assert_eq!(
        Forecast::from_weights([0; 127]),
        Err(InvalidMass { total: 0 })
    );
    assert_eq!(
        Forecast::from_weights([0, 1, 1, 1])?.probabilities_bp(),
        &[0, 3334, 3333, 3333]
    );
    // The highest remainder belongs to the last outcome.
    assert_eq!(
        Forecast::from_weights([2, 3, 1])?.probabilities_bp(),
        &[3333, 5000, 1667]
    );
    assert_eq!(
        Forecast::from_weights([1, 1, 4, 1])?.probabilities_bp(),
        &[1429, 1429, 5714, 1428]
    );
    assert_eq!(
        Forecast::from_weights([1, 2, 3])?.probabilities_bp(),
        &[1667, 3333, 5000]
    );
    assert_eq!(
        Forecast::from_weights([u64::MAX, u64::MAX, 0])?.probabilities_bp(),
        &[5000, 5000, 0]
    );
    Ok(())
}

#[test]
fn ties_follow_cell_order_across_127_cells() -> Result<(), InvalidMass> {
    // 10,000 = 127 * 78 + 94.
    let forecast = Forecast::from_weights([u64::MAX; 127])?;
    for (i, &probability) in forecast.probabilities_bp().iter().enumerate() {
        assert_eq!(probability, if i < 94 { 79 } else { 78 });
    }
    assert_eq!(forecast, Forecast::from_weights([1; 127])?);
    Ok(())
}

#[test]
fn tiny_event_retains_its_loss_before_display_rounding() -> Result<(), Box<dyn std::error::Error>> {
    let weights = [1, 99999];
    assert_eq!(
        Forecast::from_weights(weights)?.probabilities_bp(),
        &[0, 10000]
    );
    let risk = weighted_loss(&weights, &[120000, 0])?;
    assert_eq!(risk.numerator(), 120000);
    assert_eq!(risk.denominator(), 100000);
    assert_eq!(risk.floor(), 1);
    assert_eq!(risk.floor_scaled(10000)?, 12000);
    assert_eq!(risk.floor_scaled(0)?, 0);
    Ok(())
}

#[test]
fn weighted_integer_arithmetic_handles_limits() -> Result<(), WeightError> {
    let m = u64::MAX;
    assert_eq!(weighted_loss(&[], &[]), Err(WeightError::ZeroMass));
    assert_eq!(
        weighted_loss(&[0; 127], &[m; 127]),
        Err(WeightError::ZeroMass)
    );
    assert_eq!(weighted_loss(&[m, m], &[m, m]), Err(WeightError::Overflow));
    let large = weighted_loss(&[m], &[m])?;
    assert_eq!(large.floor_scaled(m)?, u128::from(m) * u128::from(m));
    let partial = weighted_loss(&[m, m, m], &[1, 1, 0])?;
    assert_eq!(partial.floor_scaled(m)?, 2 * u128::from(m) / 3);
    Ok(())
}

#[test]
fn scaled_floor_agrees_with_reduced_ratio_for_large_common_factors() -> Result<(), WeightError> {
    let m = u64::MAX;
    for a in 0..=127 {
        let weights = [m; 127];
        let losses = core::array::from_fn(|i| u64::from(i < a));
        let risk = weighted_loss(&weights, &losses)?;
        for scale in [1, 10000, m / 2, m - 1, m] {
            assert_eq!(
                risk.floor_scaled(scale)?,
                (a as u128 * u128::from(scale)) / 127
            );
        }
    }
    Ok(())
}
