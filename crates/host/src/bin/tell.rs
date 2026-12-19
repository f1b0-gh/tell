use std::{
    error::Error,
    fs::File,
    io::{self, Read, Write},
};
use tell_host::*;
use tell_sim::{Command::*, *};

const HELP: &str = "Tell  ·  defend a valley for twelve hours
  tell play [--pack valley|test-basin] [--scenario mystery|rescue|quiet] [--seed 19]
            [--policy wait|response|mixed|blind] [--save PATH]
  tell inspect --cell I3
  tell replay FILE [--pack valley|test-basin]
  tell resume FILE [--save NEW_PATH]
A journal contains private truth. Keep it local until play is over.";
const ORDERS: &str = "Use cell names like I3. Scouts 0,1 and lookout 2. Roles 0..3. Zones 0..4.
  deploy UNIT CELL   move UNIT CELL    observe UNIT    recall UNIT    resupply UNIT
  ranged CELL        close CELL ROLE STAGING_CELL      prevent CELL   post CELL
  patrol ZONE        investigate CASE  end             auto           quit
  info CELL          preview ORDER     map             help
Respond to a current ! fire. Investigate a handled case once. Use end to advance time.";
fn order(words: &[&str]) -> Option<Command> {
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
    println!("        A   B   C   D   E   F   G   H   I   J   K   L   M");
    for r in 1..=13 {
        print!("{r:>2}  ");
        for col in b'A'..=b'M' {
            let Some(id) = cell(&format!("{}{r}", char::from(col))) else {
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
    print!("Post {}   ", label(v.post));
    for (i, u) in v.units.iter().enumerate() {
        let pos = match u.position {
            Position::Base => "base".into(),
            Position::At(id) => label(id),
            Position::Inbound(id) => format!("→{}", label(id)),
            Position::Returning => "→base".into(),
        };
        print!("S{i} {pos} ({})  ", u.endurance);
    }
    println!(
        "\nVisibility {:?}   Reports {:?}   Fit/fatigue {:?}",
        v.visibility,
        v.reports,
        v.crew.map(|c| if c.fit { Some(c.fatigue) } else { None })
    );
    for id in 0..SIZE {
        if let Some(Occupancy::Fire(h, n)) = v.current(id) {
            println!(
                "!{n} {} zone {} case {h}",
                label(id),
                v.pack.cells()[id].zone
            );
        }
    }
    for (h, c) in v.cases.iter().enumerate() {
        print!("Case {h}  {} at hour {}  ", label(c.first), c.spotted);
        if let Some(clue) = c.clue {
            println!(
                "{clue:?}   evidence weights N/A/H {:?} (equal prior)",
                estimate(evidence(v, clue))
            );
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
        Scenario::Mystery => {
            println!("One third of days have no opponent. A fire can be innocent on any day.")
        }
        _ => println!("Training day without an opponent."),
    }
    map(&s.view());
    while s.game().result().is_none() {
        let v = s.view();
        status(&v);
        if v.phase == Phase::Ballot {
            println!(
                "Dusk. vote yes|no (opponent present?) then {} guesses in case order: n natural, a accident, h hostile, ? unsure.",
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
            ["map"] => {
                map(&v);
                continue;
            }
            ["help"] => {
                println!("{ORDERS}");
                continue;
            }
            ["info", c] => {
                if let Some(id) = cell(c) {
                    let t = &v.pack.cells()[id];
                    println!(
                        "{} zone {}  {:?}  {:?}  neighbours {:?}  links {:?}",
                        label(id),
                        t.zone,
                        v.pack.terrain(id),
                        v.seen[id],
                        t.near.iter().copied().map(label).collect::<Vec<_>>(),
                        t.links.iter().copied().map(label).collect::<Vec<_>>()
                    );
                } else {
                    println!("Invalid cell")
                }
                continue;
            }
            ["preview", rest @ ..] => {
                if let Some(c) = order(rest) {
                    println!("{:?}", v.preview(&c))
                } else {
                    println!("{ORDERS}")
                }
                continue;
            }
            ["auto"] => Some(decide(&v, Policy::Mixed)),
            _ if v.phase == Phase::Ballot => ballot(&w),
            _ => order(&w),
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

fn debrief(r: &Outcome) {
    println!(
        "Debrief  |  {}  |  {:?}",
        if r.score.survived { "Held" } else { "Defeat" },
        r.score
    );
    match r.home {
        Some(z) => println!("Opportunist based in zone {z}"),
        None => println!("No opponent"),
    }
    for (id, root) in r.roots.iter().enumerate() {
        let handle = r.observed.iter().position(|&i| i == id);
        println!(
            "{}  {}  {:?}  {}",
            root.hour,
            label(root.cell),
            root.origin,
            handle
                .map(|i| format!("case {i}"))
                .unwrap_or_else(|| "unseen".into())
        );
    }
    for d in &r.decisions {
        if d.action != Intent::Absent {
            let action = match d.action {
                Intent::Strike(i) => format!("struck {}", label(i)),
                other => format!("{other:?}"),
            };
            println!("Hour {}: {action}", d.hour)
        }
    }
    println!("{} active cells at dusk", r.unresolved);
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
            let id = cell(val("--cell").unwrap_or("G7")).ok_or("invalid coordinate")?;
            println!(
                "{} {} {} zone {}",
                pack.rules().name,
                label(id),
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
        "resume" | "replay" => {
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
    if op != "replay" && session.game().result().is_none() {
        interactive(&mut session)?
    }
    let j = session.journal();
    replay(&pack, j)?;
    if let Some(path) = val("--save") {
        serde_json::to_writer_pretty(File::create_new(path)?, j)?
    }
    if let Some(outcome) = session.game().result() {
        debrief(outcome);
        println!("Replay verified. {}  {}", j.entries.len(), j.head)
    } else {
        println!("Partial replay verified. {} commands.", j.entries.len())
    }
    Ok(())
}
