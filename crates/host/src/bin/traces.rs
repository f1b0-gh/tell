//! Private harness for tools/oracle/compare.py. Includes a deliberate close-contact day.
use std::{
    error::Error,
    io::{self, Write},
};
use tell_host::*;
use tell_sim::{Command::*, formal::trace, *};
fn main() -> Result<(), Box<dyn Error>> {
    let count: u64 = std::env::args().nth(1).ok_or("seed count")?.parse()?;
    let mut out = io::BufWriter::new(io::stdout().lock());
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
                    play(&p, setup, policy)?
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
