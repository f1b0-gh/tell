use std::error::Error;
use tell_host::*;
use tell_sim::{Audit, Command, Setup, replay};
fn main() -> Result<(), Box<dyn Error>> {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    let val = |flag: &str| {
        args.windows(2)
            .find(|a| a[0] == flag)
            .map(|a| a[1].as_str())
    };
    let (lo, hi) = val("--seeds")
        .unwrap_or("0..100")
        .split_once("..")
        .ok_or("expected start..end")?;
    let range = lo.parse::<u64>()?..hi.parse::<u64>()?;
    if range.is_empty() {
        return Err("empty seed range".into());
    }
    let scenario = scenario(val("--scenario").unwrap_or("mystery"))?;
    let mut runs = 0u64;
    for name in val("--packs").unwrap_or("valley,test-basin").split(',') {
        let pack = builtin(name)?;
        for bot in val("--policies")
            .unwrap_or("wait,response,mixed,blind")
            .split(',')
        {
            let policy = Policy::parse(bot)?;
            let (mut wins, mut casualties, mut clues, mut actions, mut hostile, mut losses) =
                (0u64, 0u64, 0u64, 0u64, 0u64, 0u64);
            let mut audit = Audit::default();
            let mut starts = [0u64; 3];
            for seed in range.clone() {
                let session = run_checked(&pack, Setup { seed, scenario }, policy, &mut audit)
                    .inspect_err(|_| eprintln!("failure {name} {bot} seed {seed}"))?;
                let j = session.journal();
                let outcome = session.game().result().ok_or("unfinished day")?;
                let verified = replay(&pack, j)
                    .inspect_err(|_| eprintln!("divergence {name} {bot} seed {seed}"))?;
                if verified.game().result() != Some(outcome) {
                    return Err("outcome mismatch".into());
                }
                for root in outcome.roots.iter().skip(1) {
                    starts[root.origin as usize] += 1;
                }
                wins += u64::from(outcome.score.survived);
                casualties += u64::from(outcome.score.casualties);
                losses += u64::from(outcome.score.loss);
                hostile += u64::from(outcome.home.is_some());
                clues += j
                    .entries
                    .iter()
                    .filter(|e| matches!(e.command, Command::Investigate(_)))
                    .count() as u64;
                actions += j.entries.len() as u64;
                runs += 1;
            }
            let Audit {
                paired,
                unused,
                quiet,
                spread,
            } = audit;
            println!(
                "{name} {bot} games={} survived={wins} casualties={casualties} loss={losses} clues={clues} commands={actions} present={hostile} starts={starts:?} spread={spread} unused={unused} quiet={quiet} paired={paired}",
                range.end - range.start
            );
        }
    }
    println!("Verified {runs} full replays and all transition checks.");
    Ok(())
}
