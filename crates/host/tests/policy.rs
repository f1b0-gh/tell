use std::error::Error;
use tell_host::*;
use tell_sim::{Command::*, *};

fn after_trace(pack: &Pack) -> PlayerView<'_> {
    let mut v = Game::new(
        pack,
        Setup {
            seed: 1,
            scenario: Scenario::Mystery,
        },
    )
    .view();
    let mut c = v.cases[0].clone();
    c.spotted = 4;
    c.handled = true;
    c.clue = Some(Clue::Trace);
    v.cases.push(c);
    v.hour = 5;
    v
}

#[test]
fn mixed_never_watches_dusk_or_zero_surplus() -> Result<(), Box<dyn Error>> {
    let pack = builtin("valley")?;
    let mut v = after_trace(&pack);
    v.visibility.fill(31);
    assert!(!matches!(decide(&v, Policy::Mixed), Patrol(_)));
    v.visibility.fill(0);
    v.hour = HOURS;
    assert!(!matches!(decide(&v, Policy::Mixed), Patrol(_)));
    Ok(())
}

#[test]
fn prefer_preventing_spread_into_post_when_responses_exhausted() -> Result<(), Box<dyn Error>> {
    let pack = builtin("valley")?;
    let mut v = after_trace(&pack);
    v.ranged = 0;
    v.close = 0;
    v.orders = 1;
    v.seen[CENTER] = Some(Sighting {
        hour: v.hour,
        state: Occupancy::Clear,
    });
    v.seen[CENTER + 1] = Some(Sighting {
        hour: v.hour,
        state: Occupancy::Fire(1, 2),
    });
    assert_eq!(decide(&v, Policy::Mixed), Prevent(CENTER));
    Ok(())
}

#[test]
fn prefer_safe_guaranteed_clear_to_uncertain_shot() -> Result<(), Box<dyn Error>> {
    let p = builtin("valley")?;
    let v = Game::new(
        &p,
        Setup {
            seed: 1,
            scenario: Scenario::Mystery,
        },
    )
    .view();
    let cmd = decide(&v, Policy::Mixed);
    assert!(matches!(cmd, Close(..)));
    let odds = v.preview(&cmd)?;
    assert_eq!(odds.injury, Some(0));
    assert_eq!(odds.shift.unwrap_or(0), 0);
    Ok(())
}

#[test]
fn matched_purchase_and_blinding_survive_weak_paid_and_location_clues() -> Result<(), Box<dyn Error>>
{
    let p = builtin("valley")?;
    let mut v = after_trace(&p);
    v.scenario = Scenario::Trail;
    v.cases[1].clue = None;
    let blind = forecast_for(&v, Policy::Blind);
    v.cases[1].weak = Some(Clue::Trace);
    let weak = forecast(&v);
    assert!(weak.present > blind.present);
    for policy in [Policy::Mixed, Policy::Blind] {
        assert_eq!(decide(&v, policy), Investigate(1));
    }
    assert_ne!(decide(&v, Policy::Saved), Investigate(1));
    v.cases[1].clue = Some(Clue::Trace);
    v.cases[1].lead = Some([1, 4]);
    let paid = forecast(&v);
    assert!(paid.present > weak.present);
    assert!(paid.home[1] > paid.home[0] && paid.home[4] > paid.home[3]);
    assert_eq!(paid.home.iter().sum::<u16>(), 10000);
    assert_eq!(
        paid.zone.iter().sum::<u16>() + paid.wait + paid.absent,
        10000
    );
    assert_eq!(
        serde_json::to_value(forecast_for(&v, Policy::Blind))?,
        serde_json::to_value(blind)?
    );
    let choice = decide(&v, Policy::Blind);
    v.cases[1].clue = Some(Clue::Weather);
    v.cases[1].weak = Some(Clue::Weather);
    v.cases[1].lead = Some([2, 3]);
    assert_eq!(choice, decide(&v, Policy::Blind));
    assert!(forecast(&v).present < paid.present);
    Ok(())
}

#[test]
fn stress_replays_cover_pathological_policies() -> Result<(), Box<dyn Error>> {
    let output = std::process::Command::new(env!("CARGO_BIN_EXE_dst"))
        .args([
            "--packs",
            "valley",
            "--seeds",
            "10..12",
            "--scenario",
            "trail",
            "--stress",
        ])
        .output()?;
    assert!(output.status.success());
    let text = std::str::from_utf8(&output.stdout)?;
    for policy in ["random", "reckless", "patrol", "prevent", "retreat"] {
        assert!(text.contains(&format!("valley {policy} games=2")));
    }
    Ok(())
}

#[test]
fn paired_rows_are_deterministic_complete_and_replayed() -> Result<(), Box<dyn Error>> {
    let run = || {
        std::process::Command::new(env!("CARGO_BIN_EXE_experiment"))
            .args(["valley", "trail", "19..20"])
            .output()
    };
    let output = run()?;
    assert!(output.status.success());
    assert_eq!(output.stdout, run()?.stdout);
    let mut decisions = 0;
    let mut policies = Vec::new();
    for line in std::str::from_utf8(&output.stdout)?.lines() {
        let row: serde_json::Value = serde_json::from_str(line)?;
        assert_eq!(row["seed"], 19);
        if row["kind"] == "decision" {
            assert_eq!(row["step"], decisions);
            decisions += 1;
            assert!(row["command"].is_object() || row["command"] == "EndHour");
        } else {
            assert_eq!(row["kind"], "game");
            assert!(decisions >= 2);
            assert_eq!(row["commands"], decisions);
            assert_eq!(row["replayed"], true);
            assert_eq!(row["version"], 4);
            assert!(row["blocked"].is_u64() && row["flared"].is_u64());
            let surveyed = row["cases"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|c| c.get("warning").is_some())
                .count();
            assert_eq!(row["warnings"], surveyed);
            if row["policy"] == "saved" {
                assert_eq!(surveyed, 0);
            }
            assert!(row["presence_brier"].is_number());
            assert!(row["cases"].as_array().is_some_and(|a| !a.is_empty()));
            policies.push(row["policy"].as_str().ok_or("missing policy")?.to_owned());
            decisions = 0;
        }
    }
    assert_eq!(policies, ["mixed", "blind", "saved"]);
    assert_eq!(decisions, 0);
    Ok(())
}

#[test]
fn second_clue_can_reverse_patrol_even_with_an_earlier_trace() -> Result<(), Box<dyn Error>> {
    let p = builtin("valley")?;
    // This historical trade-off predates the lookout's listening ability.
    let mut v = Session::balanced(
        &p,
        Setup {
            seed: 1,
            scenario: Scenario::Mystery,
        },
    )?
    .view();
    let mut case = v.cases[0].clone();
    case.spotted = 4;
    case.handled = true;
    case.clue = Some(Clue::Trace);
    v.cases.push(case);
    v.hour = 5;
    v.orders = 1;
    v.visibility = [6, 9, 6, 6, 0];
    let mut later = v.cases[1].clone();
    later.first = CENTER;
    v.cases.push(later);
    let initial = decide(&v, Policy::Mixed);
    let control = decide(&v, Policy::Blind);
    let legacy = decide(&v, Policy::Legacy);
    assert_eq!(initial, Patrol(0));
    v.cases[2].clue = Some(Clue::Weather);
    assert!(matches!(decide(&v, Policy::Mixed), Deploy(2, _)));
    assert_eq!(control, decide(&v, Policy::Blind));
    assert_eq!(legacy, decide(&v, Policy::Legacy));
    Ok(())
}

#[test]
fn impossible_clue_does_not_redirect_patrol_risk() -> Result<(), Box<dyn Error>> {
    let mut raw = builtin("valley")?.rules().clone();
    raw.clues = [[100, 0, 0], [0, 100, 0], [0, 0, 100]];
    let p = validate(raw)?;
    let mut v = after_trace(&p);
    v.scenario = Scenario::Trail;
    v.hour = 11;
    v.cases[1].spotted = 11; // The estimated ignition is outside accident hours.
    v.cases[1].clue = None;
    let prior = forecast(&v);
    v.cases[1].clue = Some(Clue::Workshop);
    v.cases[1].lead = Some([1, 4]);
    let updated = forecast(&v);
    assert_eq!(updated.mismatches, [1]);
    assert_eq!(updated.present, prior.present);
    assert_eq!(updated.home, prior.home);
    assert_eq!(updated.zone, prior.zone);
    Ok(())
}
