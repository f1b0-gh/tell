use tell_host::*;
use tell_sim::*;
#[test]
fn patrol_previews_track_the_actual_public_forecast() {
    for name in [
        "valley",
        "wildfire",
        "test-basin",
        "network",
        "climate",
        "frontier",
    ] {
        let p = builtin(name).unwrap();
        for scenario in [Scenario::Trail, Scenario::Mystery, Scenario::Quiet] {
            let g = Game::new(&p, Setup { scenario, seed: 10 });
            for z in 0..ZONES {
                let effect = patrol_preview(&g.view(), z).unwrap();
                let guarded = g.step(&Command::Patrol(z)).unwrap();
                let after = forecast(&guarded.view());
                assert_eq!(effect.before_bp, forecast(&g.view()).zone[z]);
                assert_eq!(effect.after_bp, after.zone[z]);
                assert_eq!(
                    effect.change_bp[z],
                    i32::from(effect.after_bp) - i32::from(effect.before_bp)
                );
                assert!(patrol_preview(&guarded.view(), z).is_none());
                if scenario == Scenario::Quiet {
                    assert_eq!(effect.risk_before + effect.risk_after, 0);
                }
            }
        }
    }
}
