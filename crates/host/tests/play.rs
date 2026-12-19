use std::process::Command;
use tell_host::*;
use tell_sim::*;
#[test]
fn bots_and_replay() -> Result<(), Box<dyn std::error::Error>> {
    for name in ["valley", "test-basin"] {
        let p = builtin(name)?;
        for policy in [Policy::Wait, Policy::Response, Policy::Mixed, Policy::Blind] {
            for seed in 0..10 {
                let run = play(
                    &p,
                    Setup {
                        seed,
                        scenario: Scenario::Mystery,
                    },
                    policy,
                )?;
                assert!(run.game().result().is_some());
                assert_eq!(
                    replay(&p, run.journal())?.game().result(),
                    run.game().result()
                );
            }
        }
    }
    Ok(())
}
#[test]
fn terminal() {
    let output = Command::new(env!("CARGO_BIN_EXE_tell"))
        .args(["play", "--policy", "mixed", "--seed", "10"])
        .output()
        .unwrap();
    assert!(output.status.success());
    let text = String::from_utf8_lossy(&output.stdout);
    assert!(text.contains("Debrief") && text.contains("Replay verified"));
}
#[test]
fn forecast() {
    assert_eq!(estimate([10, 20, 70]), Some([1000, 2000, 7000]));
    assert_eq!(estimate([1, 1, 1]), Some([3334, 3333, 3333]));
    assert_eq!(estimate([0, 0, 0]), None);
}
