use std::process::Command;
use tell_host::*;
use tell_sim::*;

#[test]
fn play_every_radius_through_the_ballot() -> Result<(), Box<dyn std::error::Error>> {
    let template = builtin("glen")?;
    for radius in 1..=6 {
        let board = Geometry::new(radius).ok_or("unsupported radius")?;
        let mut raw = template.rules().clone();
        raw.radius = radius;
        raw.map = (0..=2 * radius)
            .map(|column| "1".repeat(usize::from(2 * radius + 1 - column.abs_diff(radius))))
            .collect();
        raw.settlements = std::array::from_fn(|i| board.label(i * (board.size() - 1) / 4));
        raw.opening = board.label(board.center() + 1);
        let pack = validate(raw)?;
        if radius == 1 {
            assert!(pack.approaches(board.center() + 1).is_empty());
        }
        let day = play(
            &pack,
            Setup {
                seed: 1,
                scenario: Scenario::Trail,
            },
            Policy::Mixed,
        )?;
        assert!(day.game().result().is_some());
        assert_eq!(day.view().seen.len(), board.size());
        assert_eq!(day.view(), replay(&pack, day.journal())?.view());
    }
    Ok(())
}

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
fn normalize_weights() {
    assert_eq!(estimate([10, 20, 70]), Some([1000, 2000, 7000]));
    assert_eq!(estimate([1, 1, 1]), Some([3334, 3333, 3333]));
    assert_eq!(estimate([0, 0, 0]), None);
}
#[test]
fn public_forecast() {
    let p = builtin("valley").unwrap();
    let g = Game::new(
        &p,
        Setup {
            scenario: Scenario::Mystery,
            seed: 1,
        },
    );
    let mut v = g.view();
    v.cases[0].clue = Some(Clue::Trace);
    let f = forecast(&v);
    assert_eq!(f.origins[0], [3333, 6667, 0]);
    assert_eq!(f.present, 6667);
    assert_eq!(f.zone.iter().sum::<u16>() + f.wait + f.absent, 10000);
    let mut later = v.cases[0].clone();
    later.spotted = 5;
    v.cases.push(later);
    assert!(forecast(&v).present > 6667);
    v.visibility.fill(31);
    assert_eq!(forecast(&v).zone, [0; 5]);
    v.scenario = Scenario::Rescue;
    assert_eq!(forecast(&v).present, 0);
}

#[test]
fn readable_terminal_preview() {
    use std::io::Write;
    use std::process::Stdio;
    let mut child = Command::new(env!("CARGO_BIN_EXE_tell"))
        .args(["play", "--seed", "10"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(b"preview ranged I3\npreview close I3 0 I4\nforecast\nquit\n")
        .unwrap();
    let result = child.wait_with_output().unwrap();
    let text = String::from_utf8_lossy(&result.stdout);
    assert!(
        text.contains("75% success")
            && text.contains("0% injury")
            && text.contains("Estimated presence")
    );
    assert!(!text.contains("Some(") && !text.contains("Debrief"));
}
#[test]
fn prevention_after_a_clue_cannot_rewrite_prior_evidence() {
    let p = builtin("valley").unwrap();
    let mut v = Game::new(
        &p,
        Setup {
            scenario: Scenario::Mystery,
            seed: 3,
        },
    )
    .view();
    let mut c = v.cases[0].clone();
    c.spotted = 5;
    c.clue = Some(Clue::Trace);
    v.cases.push(c);
    let f = forecast(&v);
    v.barriers.fill(true);
    assert_eq!(forecast(&v).origins, f.origins);
    assert_eq!(forecast(&v).present, f.present);
}
#[test]
fn impossible_evidence_uses_normalized_prior() {
    let p = builtin("valley").unwrap();
    let mut raw = p.rules().clone();
    raw.clues = [[100, 0, 0], [0, 100, 0], [0, 0, 100]];
    let p = validate(raw).unwrap();
    let mut v = Game::new(
        &p,
        Setup {
            scenario: Scenario::Rescue,
            seed: 11,
        },
    )
    .view();
    let mut c = v.cases[0].clone();
    c.spotted = 12;
    c.clue = Some(Clue::Workshop);
    v.cases.push(c);
    assert_eq!(forecast(&v).origins[1].iter().sum::<u16>(), 10000);
}
#[test]
fn batch_reports_coverage() {
    let run = Command::new(env!("CARGO_BIN_EXE_dst"))
        .args(["--packs", "valley", "--policies", "wait", "--seeds", "0..3"])
        .output()
        .unwrap();
    let output = String::from_utf8_lossy(&run.stdout);
    assert!(
        run.status.success()
            && output.contains("paired=")
            && output.contains("spread=")
            && output.contains("starts=")
            && output.contains("unused=")
    );
}
