use tell_host::*;
use tell_sim::{Command::*, *};

fn trail(seed: u64) -> Setup {
    Setup {
        seed,
        scenario: Scenario::Trail,
    }
}

#[test]
fn dawn_requires_different_responses_and_different_survey_decisions() {
    let p = builtin("valley").unwrap();
    let mut close = 0;
    let mut ranged = 0;
    let mut bought = 0;
    let mut skipped = 0;
    for seed in 0..96 {
        let mut s = Session::new(&p, trail(seed)).unwrap();
        let cmd = decide(&s.view(), Policy::Mixed);
        match cmd {
            Close(..) => close += 1,
            Ranged(_) => ranged += 1,
            _ => continue,
        }
        s.submit(cmd).unwrap();
        if !s.view().cases[0].handled {
            continue;
        }
        let v = s.view();
        let buy = decide(&v, Policy::Mixed) == Investigate(0);
        assert_eq!(buy, decide(&v, Policy::Blind) == Investigate(0));
        if buy { bought += 1 } else { skipped += 1 }
    }
    assert!(close > 10 && ranged > 10, "close={close} ranged={ranged}");
    assert!(
        bought > 10 && skipped > 10,
        "bought={bought} skipped={skipped}"
    );
}

#[test]
fn monitoring_distinguishes_unwatched_hours_from_evidence_of_silence() {
    let p = builtin("valley").unwrap();
    let mut up = false;
    let mut down = false;
    for seed in 0..96 {
        let g = Game::new(&p, trail(seed));
        let unobserved = g.step(&EndHour).unwrap();
        assert_eq!(forecast(&unobserved.view()).present, 6667);
        let monitored = g
            .step(&Patrol(0))
            .unwrap()
            .step(&Patrol(1))
            .unwrap()
            .step(&EndHour)
            .unwrap();
        let v = monitored.view();
        let f = forecast(&v);
        let json = serde_json::to_value(&v).unwrap();
        let records = json["briefing"]["watch"]
            .as_array()
            .expect("public watch readings");
        assert_eq!(records.len(), 1);
        assert_eq!(records[0]["hour"], 1);
        assert_eq!(records[0]["heard"], f.present > 6667);
        assert_eq!(f.present + f.absent, 10000);
        assert_eq!(f.present, forecast_for(&v, Policy::Blind).present);
        assert_eq!(f.origins[0][2], 0);
        up |= f.present > 6667;
        down |= f.present < 6667;
    }
    assert!(up && down);
}

#[test]
fn lookout_listens_only_on_station_and_history_replays() {
    let p = builtin("valley").unwrap();
    let mut s = Session::new(&p, trail(10)).unwrap();
    s.submit(Deploy(2, cell("G6").unwrap())).unwrap();
    s.submit(EndHour).unwrap();
    let before = serde_json::to_value(s.view()).unwrap();
    assert_eq!(before["briefing"]["watch"], serde_json::json!([]));
    s.submit(EndHour).unwrap();
    let after = serde_json::to_value(s.view()).unwrap();
    assert_eq!(after["briefing"]["watch"][0]["hour"], 2);
    let r = replay(&p, s.journal()).unwrap();
    assert_eq!(r.view(), s.view());
    assert_eq!(
        serde_json::to_value(r.fork(2).unwrap().view()).unwrap(),
        before
    );
}

#[test]
fn study_pairs_every_control_on_one_public_dawn() {
    let output = std::process::Command::new(env!("CARGO_BIN_EXE_experiment"))
        .args(["valley", "trail", "3..4", "--depth"])
        .output()
        .unwrap();
    assert!(output.status.success());
    let rows: Vec<serde_json::Value> = std::str::from_utf8(&output.stdout)
        .unwrap()
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert_eq!(rows.len(), 6);
    for row in &rows {
        assert_eq!(row["version"], 4);
        assert_eq!(row["replayed"], true);
        assert_eq!(row["risk"], 5);
        assert_eq!(row["present"], rows[0]["present"]);
        assert_eq!(row["first"], rows[0]["first"]);
    }
    assert_eq!(rows[3]["policy"], "always");
    assert_eq!(rows[3]["survey"], true);
    assert_eq!(rows[4]["policy"], "skip-dawn");
    assert_eq!(rows[4]["survey"], false);
    assert_eq!(rows[5]["policy"], "fixed");
    assert_ne!(rows[5]["digest"], rows[0]["digest"]);
}

#[test]
fn post_remains_a_target_under_a_barrier_but_an_unprotected_route_is_worse() {
    let p = builtin("valley").unwrap();
    let mut barriers = [false; SIZE];
    let direct = p.target_factor(CENTER, CENTER, &barriers);
    let village = p
        .settlements()
        .iter()
        .copied()
        .find(|&v| distance(v, CENTER) > 2)
        .unwrap();
    let indirect = p.target_factor(village, CENTER, &barriers);
    assert!(direct > indirect && indirect > 1);
    barriers[CENTER] = true;
    let guarded = p.target_factor(CENTER, CENTER, &barriers);
    assert!(guarded > 1 && guarded < direct);
}

#[test]
fn response_study_forces_only_the_first_response_and_replays_both() {
    let output = std::process::Command::new(env!("CARGO_BIN_EXE_experiment"))
        .args(["valley", "trail", "3..5", "--opening"])
        .output()
        .unwrap();
    assert!(output.status.success());
    let rows: Vec<serde_json::Value> = std::str::from_utf8(&output.stdout)
        .unwrap()
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect();
    assert_eq!(rows.len(), 2);
    for (i, row) in rows.iter().enumerate() {
        assert_eq!(row["seed"], i + 3);
        assert_eq!(row["intensity"], i + 1);
        assert_eq!(row["replayed"], true);
        assert_eq!(row["mixed"], if i == 0 { "close" } else { "ranged" });
        assert!(row["close"]["score"]["casualties"].is_u64());
        assert!(row["ranged"]["score"]["casualties"].is_u64());
    }
}
