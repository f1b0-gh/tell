use super::*;
use Command::*;

fn valley() -> Pack {
    validate(serde_json::from_str(include_str!("../../../packs/valley/rules.json")).unwrap())
        .unwrap()
}
fn day(p: &Pack) -> Game<'_> {
    Game::new(
        p,
        Setup {
            seed: 3,
            scenario: Scenario::Quiet,
        },
    )
}
#[test]
fn views() {
    let p = valley();
    let a = day(&p);
    let mut b = a.clone();
    b.s.ignite(0, Origin::Hostile);
    b.s.opponent = Some(0);
    assert_eq!(
        serde_json::to_vec(&a.view()).unwrap(),
        serde_json::to_vec(&b.view()).unwrap()
    );
    assert_eq!(a.view().legal_actions(), b.view().legal_actions());
    assert_eq!(a.view().check(&Prevent(0)), b.view().check(&Prevent(0)));
    assert!(a.view().check(&Prevent(0)).is_err());
    b.s.see(0);
    assert_ne!(a.view(), b.view());
}
#[test]
fn incidents() {
    let p = valley();
    let mut g = day(&p);
    g.s.board[CENTER] = Occupancy::Fire(0, 3);
    for &id in &p.tiles[CENTER].near {
        g.s.barriers[id] = true;
    }
    g = g.step(&EndHour).unwrap();
    assert_eq!(g.s.board[CENTER], Occupancy::Lost);
    for &id in &p.tiles[CENTER].near {
        assert_eq!(g.s.board[id], Occupancy::Clear);
    }
    g = g.step(&EndHour).unwrap();
    assert_eq!(g.s.board[CENTER], Occupancy::Lost);
    for (dir, chance) in [(Some(0), 60), (Some(3), 20), (None, 30), (Some(2), 30)] {
        assert_eq!(spread_chance(2, 1, [0, 2], dir), chance);
    }
    assert_eq!(spread_chance(3, 3, [0, 3], Some(0)), 100);
    assert_eq!(spread_chance(0, 0, [0, 3], Some(3)), 0);
}
#[test]
fn rescue() {
    assert_eq!(ranged_chance(true, 2, 1), 50);
    assert_eq!(ranged_chance(false, 2, 1), 35);
    assert_eq!(risk(1, [2, 0], 2, true), 0);
    assert_eq!(risk(3, [0, 3], 5, true), 40);
    let p = valley();
    let mut g = day(&p);
    g.s.ranged = 1;
    g.s.close = 0;
    for &id in &p.tiles[CENTER].near[..2] {
        g.s.ignite(id, Origin::Natural);
    }
    g = g.step(&EndHour).unwrap();
    assert_eq!(g.view().orders, 3);
    assert_eq!(g.view().ranged, 0);
    assert_eq!(g.view().crew.iter().filter(|c| !c.fit).count(), 1);
}
#[test]
fn ballot() {
    let safe = Score {
        casualties: 0,
        survived: false,
        settlements: 5,
        loss: 381,
        correct: 0,
        presence_correct: false,
    };
    let unsafe_win = Score {
        casualties: 1,
        survived: true,
        settlements: 0,
        loss: 0,
        correct: 127,
        presence_correct: true,
    };
    assert!(safe > unsafe_win);
    assert_eq!(brier(&[5000, 5000], 1), Some(50_000_000));
    assert_eq!(brier(&[0, 10000], 0), Some(200_000_000));
    assert_eq!(brier(&[1, 2], 0), None);
}
#[test]
fn opponent() {
    assert_eq!(choose(&[4, 2], 3), Some(0));
    assert_eq!(choose(&[4, 2], 4), Some(1));
    assert_eq!(choose(&[0, 0], 0), None);
    assert_eq!(choose(&[0, 2], 0), Some(1));
}
