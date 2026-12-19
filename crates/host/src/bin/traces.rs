//! Private harness for tools/oracle/compare.py. Includes a deliberate close-contact day.
use std::{
    error::Error,
    io::{self, Write},
};
use tell_host::*;
use tell_sim::{Command::*, formal::trace, *};
fn main() -> Result<(), Box<dyn Error>> {
    let argument = std::env::args().nth(1).ok_or("seed count")?;
    let mut out = io::BufWriter::new(io::stdout().lock());
    if argument == "--trail-vectors" {
        let pairs = formal::lead_vectors();
        let gates: Vec<_> = (1..=3)
            .flat_map(|day| [None, Some(false), Some(true)].map(|held| campaign_sealed(day, held)))
            .collect();
        let mut climate = builtin("climate")?.rules().clone();
        let mut heat = Vec::new();
        for base in 0..=3 {
            climate.severity = base;
            for hour in 1..=HOURS {
                for count in 0..=SIZE {
                    let mut barriers = [false; SIZE];
                    barriers[..count].fill(true);
                    heat.push(climate.effective_severity(hour, &barriers));
                }
            }
        }
        let (landings, windows, budgets) = formal::spot_vectors();
        serde_json::to_writer(
            &mut out,
            &serde_json::json!({
                "pairs": pairs, "gates": gates, "heat": heat,
                "landings": landings, "windows": windows, "budgets": budgets,
            }),
        )?;
        out.flush()?;
        return Ok(());
    }
    if argument == "--depth" {
        for name in ["valley", "test-basin"] {
            let p = builtin(name)?;
            for seed in [0, 1, 2, 3, 4, 5, 11] {
                for scenario in [Scenario::Trail, Scenario::Mystery] {
                    let setup = Setup { seed, scenario };
                    for policy in [Policy::Mixed, Policy::Wait] {
                        for mut s in [Session::balanced(&p, setup)?, Session::new(&p, setup)?] {
                            while s.game().result().is_none() {
                                s.submit(decide(&s.view(), policy))?;
                            }
                            let trace = formal::depth_trace(
                                format!(
                                    "v{}/{name}/{scenario:?}/{policy:?}/{seed}",
                                    s.journal().version
                                ),
                                &p,
                                s.journal(),
                            )?;
                            serde_json::to_writer(&mut out, &trace)?;
                            writeln!(out)?;
                        }
                    }
                }
            }
        }
        out.flush()?;
        return Ok(());
    }
    let count: u64 = argument.parse()?;
    for name in ["valley", "test-basin"] {
        let p = builtin(name)?;
        for seed in 0..count {
            for (scenario, policy) in [
                (Scenario::Mystery, Policy::Wait),
                (Scenario::Mystery, Policy::Legacy),
                (Scenario::Rescue, Policy::Response),
                (Scenario::Quiet, Policy::Blind),
            ] {
                let setup = Setup { seed, scenario };
                let game = if scenario == Scenario::Quiet {
                    let mut s = Session::new(&p, setup)?;
                    let id = |name: &str| cell(name).ok_or("fixture cell");
                    for cmd in [
                        MovePost(id("G6")?),
                        Deploy(0, id("G5")?),
                        Move(0, id("G4")?),
                        Observe(0),
                        Recall(0),
                        EndHour,
                        Resupply(0),
                        Patrol(0),
                        Prevent(id("G6")?),
                        Deploy(2, id("G4")?),
                        EndHour,
                        Close(id("I3")?, 1, id("J3")?),
                        EndHour,
                    ] {
                        s.submit(cmd)?;
                    }
                    while s.game().result().is_none() {
                        let v = s.view();
                        let action =
                            if v.phase == Phase::Playing && v.check(&Investigate(0)).is_ok() {
                                Investigate(0)
                            } else {
                                decide(&v, Policy::Wait)
                            };
                        s.submit(action)?;
                    }
                    s
                } else {
                    let mut day = Session::classic(&p, setup)?;
                    while day.game().result().is_none() {
                        day.submit(decide(&day.view(), policy))?;
                    }
                    day
                };
                let trace = trace(
                    format!("{name}/{scenario:?}/{policy:?}/{seed}"),
                    &p,
                    game.journal(),
                )?;
                serde_json::to_writer(&mut out, &trace)?;
                writeln!(out)?;
            }
        }
    }
    out.flush()?;
    Ok(())
}
