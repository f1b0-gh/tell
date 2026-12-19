//! Offline paired experiment. The policy sees PlayerView only. Derive rows
//! after replay verification, never from a game still awaiting its ballot.
use serde::Serialize;
use std::io::{self, Write};
use tell_host::*;
use tell_sim::{Command::*, *};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

#[derive(Serialize)]
struct Key<'a> {
    version: u16,
    pack: &'a str,
    scenario: Scenario,
    seed: u64,
    policy: &'a str,
}

#[derive(Serialize)]
struct Choice<'a> {
    kind: &'static str,
    #[serde(flatten)]
    key: &'a Key<'a>,
    step: usize,
    hour: u8,
    orders: u8,
    command: &'a Command,
    zone: Option<usize>,
    observed: usize,
    paid: usize,
    weak: usize,
    present_bp: u16,
    // At this exact public state, would masking the clues change the order?
    #[serde(skip_serializing_if = "Option::is_none")]
    alternative: Option<Command>,
    #[serde(skip_serializing_if = "Option::is_none")]
    alternative_zone: Option<usize>,
}

#[derive(Serialize)]
struct Day<'a> {
    kind: &'static str,
    #[serde(flatten)]
    key: &'a Key<'a>,
    digest: &'a str,
    commands: usize,
    replayed: bool,
    score: Score,
    cases: &'a [CaseView],
    exposed: usize,
    first_settlement_loss: Option<u8>,
    present: bool,
    active: bool,
    hypothesis: bool,
    presence_brier: u64,
    origin_brier: Vec<u64>,
    first_clue: Option<u8>,
    later_orders: usize,
    later_windows: usize,
    spread: u64,
    unused: u64,
    unresolved: usize,
    blocked: usize,
    flared: usize,
    warnings: usize,
}

fn emit(out: &mut impl Write, row: impl Serialize) -> Result<()> {
    serde_json::to_writer(&mut *out, &row)?;
    out.write_all(b"\n")?;
    Ok(())
}

fn record(out: &mut impl Write, name: &str, pack: &Pack, setup: Setup, bot: &str) -> Result<()> {
    let policy = Policy::parse(bot)?;
    let mut audit = Audit::default();
    let session = run_verified(pack, setup, policy, &mut audit)?;
    let j = session.journal();
    let outcome = session.game().result().ok_or("unfinished day")?;
    let key = Key {
        version: j.version,
        pack: name,
        scenario: setup.scenario,
        seed: setup.seed,
        policy: bot,
    };
    let settlements = pack.rules().settlements.each_ref().map(|name| cell(name));
    let mut game = Game::new(pack, setup);
    let mut exposed = 0;
    let mut first_settlement_loss = None;
    let mut first_clue = None;
    let mut later_orders = 0;
    let mut windows = [false; HOURS as usize];
    for (step, entry) in j.entries.iter().enumerate() {
        let v = game.view();
        let cmd = &entry.command;
        let f = forecast_for(&v, policy);
        let zone = |c: &Command| v.preview(c).ok().map(|p| p.zone);
        let paid = v.cases.iter().skip(1).filter(|c| c.clue.is_some()).count();
        let weak = v.cases.iter().skip(1).filter(|c| c.weak.is_some()).count();
        let mut alternative = None;
        if v.orders > 0 && (paid + weak > 0 || v.cases.iter().any(|c| c.warning.is_some())) {
            first_clue.get_or_insert(v.hour);
            windows[usize::from(v.hour - 1)] = true;
            later_orders += usize::from(*cmd != EndHour);
            if policy == Policy::Mixed {
                let blinded = decide(&v, Policy::Blind);
                if blinded != *cmd {
                    alternative = Some(blinded);
                }
            }
        }
        emit(
            out,
            Choice {
                kind: "decision",
                key: &key,
                step,
                hour: v.hour,
                orders: v.orders,
                command: cmd,
                zone: zone(cmd),
                observed: v.cases.len(),
                weak,
                paid,
                present_bp: f.present,
                alternative_zone: alternative.as_ref().and_then(zone),
                alternative,
            },
        )?;
        if let Ballot {
            present: hypothesis,
            ..
        } = cmd
        {
            let present = outcome.home.is_some();
            let presence_brier = brier(&[f.absent, f.present], usize::from(present))
                .ok_or("invalid presence forecast")?;
            let origin_brier = outcome
                .observed
                .iter()
                .zip(&f.origins)
                .map(|(&id, weights)| {
                    let root = outcome.roots.get(id).ok_or("missing root")?;
                    brier(weights, root.origin as usize).ok_or("invalid case forecast")
                })
                .collect::<std::result::Result<Vec<_>, _>>()?;
            if origin_brier.len() != v.cases.len() {
                return Err("missing case forecast".into());
            }
            if outcome.score.settlements > 0 {
                first_settlement_loss.get_or_insert(v.hour);
            }
            emit(
                out,
                Day {
                    kind: "game",
                    key: &key,
                    digest: &j.pack,
                    commands: j.entries.len(),
                    replayed: true,
                    score: outcome.score,
                    cases: &v.cases,
                    exposed,
                    first_settlement_loss,
                    present,
                    active: outcome.roots.iter().any(|r| r.origin == Origin::Hostile),
                    hypothesis: *hypothesis,
                    presence_brier,
                    origin_brier,
                    first_clue,
                    later_orders,
                    later_windows: windows.iter().filter(|&&w| w).count(),
                    spread: audit.spread,
                    unused: audit.unused,
                    unresolved: outcome.unresolved,
                    blocked: outcome
                        .spots
                        .iter()
                        .filter(|s| s.result == SpotResult::Blocked)
                        .count(),
                    flared: outcome
                        .spots
                        .iter()
                        .filter(|s| s.result == SpotResult::Flared)
                        .count(),
                    warnings: v.cases.iter().filter(|c| c.warning.is_some()).count(),
                },
            )?;
        }
        if matches!(cmd, Close(..)) {
            let p = v.preview(cmd)?;
            exposed += usize::from(p.injury.unwrap_or(0) > 0 || p.shift.unwrap_or(0) > 0);
        }
        game = game.step(cmd)?;
        if *cmd == EndHour && first_settlement_loss.is_none() {
            let next = game.view();
            if settlements
                .iter()
                .flatten()
                .any(|&i| next.current(i) == Some(Occupancy::Lost))
            {
                first_settlement_loss = Some(v.hour);
            }
        }
    }
    Ok(())
}

fn main() -> Result<()> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    let [name, mode, range] = args.as_slice() else {
        return Err("usage: experiment PACK SCENARIO START..END".into());
    };
    let pack = builtin(name)?;
    let scenario = scenario(mode)?;
    let (a, b) = range.split_once("..").ok_or("expected start..end")?;
    let range = a.parse::<u64>()?..b.parse::<u64>()?;
    if range.is_empty() {
        return Err("empty seed range".into());
    }
    let mut out = io::BufWriter::new(io::stdout().lock());
    for seed in range {
        for policy in ["mixed", "blind", "saved"] {
            record(&mut out, name, &pack, Setup { seed, scenario }, policy)
                .inspect_err(|_| eprintln!("failure {name} {mode} {policy} seed {seed}"))?;
        }
    }
    out.flush()?;
    Ok(())
}
