use std::{
    error::Error,
    fs::File,
    io::{self, Read, Write},
};
use tell_host::*;
use tell_sim::{Command::*, *};

const HELP: &str = "Tell  ·  defend a valley for twelve hours
  tell play [--pack valley|glen|ridge|test-basin|wildfire|network|frontier|climate] [--scenario trail|mystery|rescue|quiet] [--seed 19]
            [--policy wait|response|mixed|blind|saved|always|skip-dawn] [--save PATH]
  tell inspect --cell I3
  tell replay FILE [--pack valley|glen|ridge|test-basin|wildfire|network|frontier|climate]
  tell resume FILE [--save NEW_PATH]
  tell debug FILE [--at REVISION] [--save BRANCH_PATH]
A journal contains private truth. Keep it local until play is over.";
const ORDERS: &str = "Use the map column letter and row number for CELL. Scouts 0, 1 and lookout 2. Roles 0..3. Zones 0..4.
  deploy UNIT CELL   move UNIT CELL    observe UNIT    recall UNIT    resupply UNIT
  ranged CELL        close CELL ROLE STAGING_CELL      prevent CELL   post CELL
  patrol ZONE        investigate CASE  end             auto           quit
  info CELL          preview ORDER     forecast     map             help
Respond to a current ! fire. Investigate a handled case once. Use end to advance time.";
fn order(words: &[&str], geometry: Geometry) -> Option<Command> {
    let cell = |name| geometry.cell(name);
    let n = |s: &str| s.parse::<usize>().ok();
    Some(match words {
        ["deploy", u, id] => Deploy(n(u)?, cell(id)?),
        ["move", u, id] => Move(n(u)?, cell(id)?),
        ["observe", u] => Observe(n(u)?),
        ["recall", u] => Recall(n(u)?),
        ["resupply", u] => Resupply(n(u)?),
        ["ranged", id] => Ranged(cell(id)?),
        ["close", id, r, stage] => Close(cell(id)?, n(r)?, cell(stage)?),
        ["prevent", id] => Prevent(cell(id)?),
        ["post", id] => MovePost(cell(id)?),
        ["patrol", z] => Patrol(n(z)?),
        ["investigate", h] => Investigate(n(h)?),
        ["end"] => EndHour,
        _ => return None,
    })
}
fn ballot(words: &[&str]) -> Option<Command> {
    let ["vote", present, calls @ ..] = words else {
        return None;
    };
    let present = match *present {
        "yes" => true,
        "no" => false,
        _ => return None,
    };
    let mut guesses = Vec::new();
    for c in calls {
        guesses.push(match *c {
            "n" => Some(Origin::Natural),
            "a" => Some(Origin::Accidental),
            "h" => Some(Origin::Hostile),
            "?" => None,
            _ => return None,
        });
    }
    Some(Ballot {
        present,
        calls: guesses,
    })
}
fn map(v: &PlayerView<'_>) {
    let geometry = v.pack.geometry();
    let diameter = 2 * geometry.radius() + 1;
    print!("    ");
    for col in b'A'..b'A' + diameter {
        print!("  {} ", char::from(col));
    }
    println!();
    for r in 1..=diameter {
        print!("{r:>2}  ");
        for col in b'A'..b'A' + diameter {
            let Some(id) = geometry.cell(&format!("{}{r}", char::from(col))) else {
                print!("    ");
                continue;
            };
            let marker = match v.current(id) {
                Some(Occupancy::Fire(_, level)) => format!("!{level}"),
                Some(Occupancy::Lost) => "xx".into(),
                _ if id == v.post => " P".into(),
                _ if v.barriers[id] => " #".into(),
                _ if v.units.iter().any(|u| u.active() == Some(id)) => " S".into(),
                Some(Occupancy::Clear) => " .".into(),
                None if v.seen[id].is_some() => " ~".into(),
                None => " ?".into(),
            };
            print!(" {marker} ");
        }
        println!();
    }
    println!(
        "P post   S scout   ! intensity   # barrier   xx lost   . clear   ~ stale   ? unknown"
    );
}
fn percent(bp: u16) -> String {
    format!("{}.{:02}%", bp / 100, bp % 100)
}
fn show_forecast(v: &PlayerView<'_>) {
    let f = forecast(v);
    println!(
        "Estimated presence {}  •  absent {}  •  present but idle {}",
        percent(f.present),
        percent(f.absent),
        percent(f.wait)
    );
    println!(
        "Next attack by zone (0–4)   {}",
        f.zone.map(percent).join("   ")
    );
    for (id, values) in f.origins.iter().enumerate() {
        let [n, a, h] = values.map(percent);
        println!("Case {id}   natural {n}   accident {a}   hostile {h}");
    }
    if !f.mismatches.is_empty() {
        println!(
            "Evidence outside the model. Prior retained for cases {:?}",
            f.mismatches
        );
    }
    println!(
        "Approximation from public rates and clues. Unknown cells are treated as clear. Cooldown is unknown."
    );
}
fn status(v: &PlayerView<'_>) {
    let dirs = ["E", "SE", "SW", "W", "NW", "NE"];
    let wind = |[d, s]: [u8; 2]| format!("{} {s}", dirs[usize::from(d)]);
    println!(
        "\n{}  |  hour {}/12  |  {} orders  |  ranged {}  close {}  |  wind {} → {}",
        v.pack.rules().name,
        v.hour,
        v.orders,
        v.ranged,
        v.close,
        wind(v.wind),
        wind(v.forecast)
    );
    if let Some(left) = v.barriers_left {
        println!(
            "Barriers left this hour {left}  |  Opening flare {}%  |  Later flares {}%. Investigate early, then prevent CELL to protect a clear site in sight.",
            v.flare_chance(0),
            v.spot_chance
        );
    }
    if let Some(b) = &v.briefing {
        let status = if v.listening() {
            "listening"
        } else if v.hour < HOURS && v.phase == Phase::Playing {
            "patrol or keep an active lookout to listen"
        } else {
            "closed"
        };
        println!("Watch ({status}) · 80% detection, 5% false alarms");
        for r in &b.watch {
            println!(
                "  Hour {} · {}",
                r.hour,
                if r.heard { "Signal" } else { "Quiet" }
            );
        }
    }
    print!("Post {}   ", v.pack.geometry().label(v.post));
    for (i, u) in v.units.iter().enumerate() {
        let pos = match u.position {
            Position::Base => "base".into(),
            Position::At(id) => v.pack.geometry().label(id),
            Position::Inbound(id) => format!("→{}", v.pack.geometry().label(id)),
            Position::Returning => "→base".into(),
        };
        print!("S{i} {pos} ({})  ", u.endurance);
    }
    println!(
        "\nVisibility by zone   {:?}   •   fatigue by role   {}",
        v.visibility,
        v.crew
            .map(|c| if !c.fit {
                "out".into()
            } else if c.committed {
                format!("{}*", c.fatigue)
            } else {
                c.fatigue.to_string()
            })
            .join("  ")
    );
    for (z, &reported) in v.reports.iter().enumerate() {
        if reported {
            println!("New disturbance reported near a settlement in zone {z}.")
        }
    }
    for id in 0..v.pack.cells().len() {
        if let Some(Occupancy::Fire(h, n)) = v.current(id) {
            println!(
                "!{n} {} zone {} case {h}",
                v.pack.geometry().label(id),
                v.pack.cells()[id].zone
            );
        }
    }
    for (h, c) in v.cases.iter().enumerate() {
        print!(
            "Case {h}  {} at hour {}  ",
            v.pack.geometry().label(c.first),
            c.spotted
        );
        if let Some(weak) = c.weak {
            print!("Initial sign {weak:?}  ");
        }
        if let Some([a, b]) = c.lead {
            print!("Possible home zones if hostile {a} and {b}  ");
        }
        if let Some(clue) = c.clue {
            println!("Clue {clue:?}");
            if let Some(w) = c.warning {
                let state = if v.hour > w.due || v.phase != Phase::Playing {
                    "window closed"
                } else if v.barriers[w.cell] {
                    "protected"
                } else if v.current(w.cell).is_none() {
                    "observe again to build"
                } else if v.current(w.cell) != Some(Occupancy::Clear) {
                    "site occupied"
                } else {
                    "unprotected"
                };
                println!(
                    "  Flare risk {}% at {} at the end of hour {} · {state}",
                    v.flare_chance(h),
                    v.pack.geometry().label(w.cell),
                    w.due
                );
            }
        } else if c.handled {
            println!("ready to investigate")
        } else {
            println!("unresolved")
        }
    }
}
fn interactive(s: &mut Session<'_>) -> Result<(), Box<dyn Error>> {
    println!("{ORDERS}");
    match s.view().scenario {
        Scenario::Mystery | Scenario::Trail => {
            println!(
                "One third of days have no opponent. The opening incident is natural or accidental. Later starts can be hostile."
            )
        }
        _ => println!("Training day without an opponent."),
    }
    map(&s.view());
    while s.game().result().is_none() {
        let v = s.view();
        status(&v);
        if v.phase == Phase::Ballot {
            println!(
                "Day over. vote yes|no (opponent present?) then {} guesses in case order: n natural, a accident, h hostile, ? unsure.",
                v.cases.len()
            );
        }
        print!("> ");
        io::stdout().flush()?;
        let mut line = String::new();
        if io::stdin().read_line(&mut line)? == 0 {
            break;
        }
        let line = line.to_ascii_lowercase();
        let w: Vec<_> = line.split_whitespace().collect();
        let cmd = match w.as_slice() {
            ["quit"] => break,
            ["forecast"] => {
                show_forecast(&v);
                continue;
            }
            ["map"] => {
                map(&v);
                continue;
            }
            ["help"] => {
                println!("{ORDERS}");
                continue;
            }
            ["info", c] => {
                if let Some(id) = v.pack.geometry().cell(c) {
                    let t = &v.pack.cells()[id];
                    let land = &v.pack.rules().terrain[t.terrain];
                    println!(
                        "{}  {}  zone {}  value {}  sensitivity {}  access {}",
                        v.pack.geometry().label(id),
                        land.name,
                        t.zone,
                        land.value,
                        land.sensitivity,
                        land.access
                    );
                    println!(
                        "Neighbours {}   Passes {}",
                        t.near
                            .iter()
                            .copied()
                            .map(label)
                            .collect::<Vec<_>>()
                            .join(" "),
                        t.links
                            .iter()
                            .copied()
                            .map(label)
                            .collect::<Vec<_>>()
                            .join(" ")
                    );
                    if let Some(obs) = v.seen[id] {
                        println!("Hour {}   {:?}", obs.hour, obs.state)
                    } else {
                        println!("Unobserved")
                    }
                } else {
                    println!("Invalid cell")
                }
                continue;
            }
            ["preview", rest @ ..] => {
                if let Some(c) = order(rest, v.pack.geometry()) {
                    match v.preview(&c) {
                        Err(err) => println!("Unavailable · {err}"),
                        Ok(p) => {
                            print!("1 order   zone {} +{} visibility", p.zone, p.signal);
                            if let Patrol(z) = c
                                && let Some(effect) = patrol_preview(&v, z)
                            {
                                print!(
                                    "   attack forecast {} → {}   damage per 10,000 hours {} → {}",
                                    percent(effect.before_bp),
                                    percent(effect.after_bp),
                                    effect.risk_before,
                                    effect.risk_after
                                );
                            }
                            if let Some(n) = p.success {
                                print!("   {n}% success")
                            }
                            if let Some(n) = p.injury {
                                print!("   {n}% injury")
                            }
                            if let Some(n) = p.shift {
                                print!("   {n}% second risk if still fit after wind shifts")
                            }
                            println!();
                        }
                    }
                } else {
                    println!("{ORDERS}")
                }
                continue;
            }
            ["auto"] => Some(decide(&v, Policy::Mixed)),
            _ if v.phase == Phase::Ballot => ballot(&w),
            _ => order(&w, v.pack.geometry()),
        };
        if let Some(c) = cmd {
            if let Err(err) = s.submit(c) {
                println!("Rejected: {err}")
            }
        } else {
            println!("Unrecognized command. Enter help.")
        }
    }
    Ok(())
}

fn debrief(r: &Outcome, geometry: Geometry) {
    let score = r.score;
    println!(
        "Debrief  |  {}  |  {} casualties, {} settlements lost, {} value lost",
        if score.survived { "Held" } else { "Defeat" },
        score.casualties,
        score.settlements,
        score.loss
    );
    println!(
        "Correct attributions {}/{}   Opponent call {}",
        score.correct,
        r.observed.len(),
        if score.presence_correct {
            "correct"
        } else {
            "incorrect"
        }
    );
    match r.home {
        Some(z) => println!(
            "{:?} based in zone {z}",
            r.profile.unwrap_or(Profile::Opportunist)
        ),
        None => println!("No opponent"),
    }
    for (id, root) in r.roots.iter().enumerate() {
        let handle = r.observed.iter().position(|&i| i == id);
        println!(
            "{}  {}  {:?}  {}",
            root.hour,
            geometry.label(root.cell),
            root.origin,
            handle
                .map(|i| format!("case {i}"))
                .unwrap_or_else(|| "unseen".into())
        );
    }
    for note in flare_report(r, geometry) {
        println!("{note}");
    }
    for d in &r.decisions {
        if d.action != Intent::Absent {
            let action = match d.action {
                Intent::Strike(i) => format!("struck {}", geometry.label(i)),
                other => format!("{other:?}"),
            };
            println!("Hour {}: {action}", d.hour)
        }
    }
    println!("{} active cells at dusk", r.unresolved);
}
/// Inspect a verified timeline without handing the controller a future view.
fn debug<'a>(source: &Session<'a>, mut at: usize) -> Result<Option<Session<'a>>, Box<dyn Error>> {
    let count = source.journal().entries.len();
    println!("back · next · goto N · map · forecast · branch · quit");
    loop {
        let snapshot = source.fork(at)?;
        println!("Revision {at}/{count}");
        if let Some(entry) = source
            .journal()
            .entries
            .get(..at)
            .and_then(|entries| entries.last())
        {
            if let Some(ev) = &entry.event {
                println!("Hour {} · {}", ev.hour, ev.text);
            } else {
                println!("{:?}", entry.command);
            }
        }
        let v = snapshot.view();
        status(&v);
        if let Some(out) = snapshot.game().result() {
            debrief(out, v.pack.geometry())
        }
        print!("debug> ");
        io::stdout().flush()?;
        let mut line = String::new();
        if io::stdin().read_line(&mut line)? == 0 {
            return Ok(None);
        }
        match line.split_whitespace().collect::<Vec<_>>().as_slice() {
            ["back"] => at = at.saturating_sub(1),
            ["next"] => at = (at + 1).min(count),
            ["goto", n] => match n.parse::<usize>() {
                Ok(n) if n <= count => at = n,
                _ => println!("Choose revision 0 through {count}"),
            },
            ["map"] => map(&v),
            ["forecast"] => show_forecast(&v),
            ["branch"] if at < count || v.phase != Phase::Revealed => return Ok(Some(snapshot)),
            ["branch"] => println!("Step back before the ballot to branch"),
            ["quit"] => return Ok(None),
            _ => println!("back · next · goto N · map · forecast · branch · quit"),
        }
    }
}
fn main() -> Result<(), Box<dyn Error>> {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    let val = |flag: &str| {
        args.windows(2)
            .find(|a| a[0] == flag)
            .map(|a| a[1].as_str())
    };
    let pack = builtin(val("--pack").unwrap_or("valley"))?;
    let Some(op) = args.first().map(String::as_str) else {
        println!("{HELP}");
        return Ok(());
    };
    let mut session = match op {
        "inspect" => {
            let geometry = pack.geometry();
            let id = match val("--cell") {
                Some(name) => geometry.cell(name).ok_or("invalid coordinate")?,
                None => geometry.center(),
            };
            println!(
                "{} {} {} zone {}",
                pack.rules().name,
                geometry.label(id),
                pack.terrain(id).ok_or("invalid tile")?.name,
                pack.cells()[id].zone
            );
            return Ok(());
        }
        "play" => {
            let setup = Setup {
                seed: val("--seed").unwrap_or("19").parse()?,
                scenario: scenario(val("--scenario").unwrap_or("mystery"))?,
            };
            if let Some(bot) = val("--policy") {
                play(&pack, setup, Policy::parse(bot)?)?
            } else {
                Session::new(&pack, setup)?
            }
        }
        "resume" | "replay" | "debug" => {
            let mut buf = Vec::new();
            File::open(args.get(1).ok_or("missing replay filename")?)?
                .take(1_048_577)
                .read_to_end(&mut buf)?;
            if buf.len() > 1_048_576 {
                return Err("replay too large".into());
            }
            let j: Journal = serde_json::from_slice(&buf)?;
            replay(&pack, &j)?
        }
        "help" | "--help" => {
            println!("{HELP}");
            return Ok(());
        }
        _ => return Err(HELP.into()),
    };
    if op == "debug" {
        let at = val("--at").unwrap_or("0").parse()?;
        let Some(branch) = debug(&session, at)? else {
            return Ok(());
        };
        session = branch;
    }
    if op != "replay" && session.game().result().is_none() {
        interactive(&mut session)?
    }
    let j = session.journal();
    replay(&pack, j)?;
    if let Some(path) = val("--save") {
        serde_json::to_writer_pretty(File::create_new(path)?, j)?
    }
    if let Some(outcome) = session.game().result() {
        debrief(outcome, pack.geometry());
        for effect in session.patrol_effects().unwrap_or_default() {
            println!(
                "Hour {} · zone {} attack weight share {} without patrol, {} with patrol. Without patrol {:?}",
                effect.hour,
                effect.zone,
                percent(effect.unguarded as u16),
                percent(effect.guarded as u16),
                effect.alternative
            );
        }
        println!("Replay verified. {}  {}", j.entries.len(), j.head)
    } else {
        println!("Partial replay verified. {} commands.", j.entries.len())
    }
    Ok(())
}
