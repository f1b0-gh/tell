use std::error::Error;
use tell_host::*;
use tell_sim::{Command::*, *};

#[test]
fn rejection_and_replay() -> Result<(), Box<dyn Error>> {
    let pack = builtin("valley")?;
    let mut s = Session::new(
        &pack,
        Setup {
            seed: 19,
            scenario: Scenario::Rescue,
        },
    )?;
    let before = serde_json::to_vec(s.journal())?;
    for cmd in [
        Investigate(1),
        Patrol(usize::MAX),
        Deploy(4, 4),
        Ranged(usize::MAX),
        Ballot {
            present: false,
            calls: vec![],
        },
    ] {
        assert!(s.submit(cmd).is_err());
        assert_eq!(before, serde_json::to_vec(s.journal())?);
    }
    for i in 0..5 {
        s.submit(Patrol(i))?;
    }
    assert_eq!(s.view().orders, 0);
    assert!(s.submit(Deploy(0, 40)).is_err());
    s.submit(EndHour)?;
    let j: Journal = serde_json::from_slice(&serde_json::to_vec(s.journal())?)?;
    assert_eq!(s.view(), replay(&pack, &j)?.view());
    assert!(matches!(
        replay(&builtin("test-basin")?, &j),
        Err(ReplayError::Pack)
    ));
    let mut bad = j.clone();
    bad.entries[1].command = EndHour;
    assert!(matches!(replay(&pack, &bad), Err(ReplayError::Step(1))));
    let mut bad = j;
    bad.entries.pop();
    assert!(replay(&pack, &bad).is_err());
    Ok(())
}

#[test]
fn quiet_day_ballot_and_clue() -> Result<(), Box<dyn Error>> {
    let p = builtin("valley")?;
    let mut g = Game::new(
        &p,
        Setup {
            seed: 7,
            scenario: Scenario::Quiet,
        },
    );
    let i = cell("I3").unwrap();
    g = g.step(&Close(i, 0, cell("I4").unwrap()))?;
    assert_eq!(g.view().close, 3);
    g = g.step(&Investigate(0))?;
    assert!(g.step(&Investigate(0)).is_err());
    assert!(g.view().cases[0].clue.is_some());
    for h in 1..=12 {
        assert_eq!(g.view().hour, h);
        assert_eq!(g.view().phase, Phase::Playing);
        assert!(g.result().is_none());
        g = g.step(&EndHour)?;
    }
    assert_eq!(g.view().phase, Phase::Ballot);
    assert!(g.step(&EndHour).is_err());
    assert!(
        g.step(&Ballot {
            present: false,
            calls: vec![]
        })
        .is_err()
    );
    let vote = Ballot {
        present: false,
        calls: vec![None],
    };
    g = g.step(&vote)?;
    assert!(g.step(&vote).is_err());
    let r = g.result().unwrap();
    assert!(r.score.survived && r.score.presence_correct);
    assert_eq!(r.roots.len(), 1);
    Ok(())
}

#[test]
fn scout_return_and_post() -> Result<(), Box<dyn Error>> {
    let p = builtin("test-basin")?;
    let mut g = Game::new(
        &p,
        Setup {
            seed: 2,
            scenario: Scenario::Quiet,
        },
    );
    let a = cell("G6").unwrap();
    let b = cell("G5").unwrap();
    g = g.step(&Deploy(2, b))?;
    assert!(g.step(&Observe(2)).is_err());
    g = g.step(&EndHour)?;
    g = g.step(&Observe(2))?;
    assert!(g.step(&MovePost(a)).is_err());
    g = g.step(&Recall(2))?;
    assert!(g.step(&MovePost(a)).is_err());
    g = g.step(&EndHour)?.step(&Resupply(2))?.step(&MovePost(a))?;
    assert_eq!(g.view().units[2].endurance, 8);
    assert_eq!(g.view().post, a);
    assert!(g.view().crew.iter().all(|c| c.fatigue >= 15));
    Ok(())
}
#[test]
fn frozen_v1_journal() -> Result<(), Box<dyn Error>> {
    let p = builtin("valley")?;
    let j: Journal = serde_json::from_slice(include_bytes!("../../../fixtures/replay/v1.json"))?;
    assert!(replay(&p, &j)?.game().result().is_some());
    let mut raw = p.rules().clone();
    raw.severity = 0;
    assert!(matches!(
        replay(&validate(raw)?, &j),
        Err(ReplayError::Pack)
    ));
    let mut version = j;
    version.version += 1;
    assert!(matches!(replay(&p, &version), Err(ReplayError::Version)));
    Ok(())
}
