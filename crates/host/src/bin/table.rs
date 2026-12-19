//! One private request on stdin for the host or offline worker. Only the "public"
//! object may reach the UI. The room belongs to the storage adapter.
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::io::{self, Read};
use tell_host::*;
use tell_sim::*;
use thiserror::Error;

#[derive(Debug, Error)]
enum Failure {
    #[error("invalid request")]
    Invalid,
    #[error("that action is unavailable")]
    Phase,
    #[error("no quiet hours to advance")]
    Busy,
    #[error("invalid scenario pack")]
    Load(#[from] LoadError),
    #[error("invalid rules")]
    Rules(#[from] PackError),
    #[error("invalid or outdated session")]
    Replay(#[from] ReplayError),
    #[error("invalid message")]
    Json(#[from] serde_json::Error),
    #[error("message read failed")]
    Io(#[from] io::Error),
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    op: String,
    mode: Option<String>,
    pack: Option<String>,
    scenario: Option<String>,
    seed: Option<u64>,
    room: Option<Room>,
    command: Option<Command>,
    at: Option<usize>,
    policy: Option<String>,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Room {
    mode: String,
    pack: String,
    journal: Journal,
    previous: Vec<Journal>,
    scores: Vec<Score>,
}

fn map(name: &str, day: usize) -> Result<Pack, Failure> {
    let p = builtin(name)?;
    if day == 1 {
        return Ok(p);
    }
    let mut raw = p.rules().clone();
    // Days 2 and 3 use a stronger track, then a different prevailing direction.
    if day == 2 {
        raw.severity = (raw.severity + 1).min(3);
    }
    for wind in &mut raw.wind {
        wind[0] = (wind[0] + day as u8) % 6;
    }
    Ok(validate(raw)?)
}

fn begin(req: &Request) -> Result<Room, Failure> {
    let name = req.pack.as_deref().unwrap_or("valley");
    let mode = req.mode.as_deref().unwrap_or("solo");
    if !matches!(mode, "solo" | "coop" | "campaign") {
        return Err(Failure::Invalid);
    }
    let scenario = if mode == "campaign" {
        Scenario::Trail
    } else {
        scenario(req.scenario.as_deref().unwrap_or("trail")).map_err(|_| Failure::Invalid)?
    };
    let setup = Setup {
        seed: req.seed.ok_or(Failure::Invalid)?,
        scenario,
    };
    Ok(Room {
        mode: mode.into(),
        pack: name.into(),
        previous: vec![],
        scores: vec![],
        journal: Session::new(&builtin(name)?, setup)?.journal().clone(),
    })
}

fn quiet(v: &PlayerView<'_>) -> bool {
    v.phase == Phase::Playing
        && !v.listening()
        && !v.cases.iter().any(|c| {
            c.warning
                .is_some_and(|w| w.due >= v.hour && !v.barriers[w.cell])
        })
        && !v.reports.iter().any(|b| *b)
        && !(0..SIZE).any(|id| matches!(v.current(id), Some(Occupancy::Fire(..))))
        && !(0..v.cases.len()).any(|i| v.check(&Command::Investigate(i)).is_ok())
}
fn advance(s: &mut Session<'_>) -> Result<(), Failure> {
    if !quiet(&s.view()) {
        return Err(Failure::Busy);
    }
    loop {
        let v = s.view();
        s.submit(Command::EndHour)?;
        let next = s.view();
        if !quiet(&next)
            || next.crew.iter().zip(v.crew).any(|(a, b)| a.fit != b.fit)
            || next.orders < next.order_limit - next.crew.iter().filter(|c| !c.fit).count() as u8
            || next.cases != v.cases
            || next
                .units
                .iter()
                .zip(v.units)
                .any(|(a, b)| a.position != b.position)
            || (0..SIZE).any(|id| {
                next.current(id) == Some(Occupancy::Lost) && v.current(id) != Some(Occupancy::Lost)
            })
        {
            break;
        }
    }
    Ok(())
}

fn debrief(out: &Outcome, v: &PlayerView<'_>, s: &Session<'_>) -> Vec<String> {
    let mut notes: Vec<_> = flare_report(out).collect();
    for (i, c) in v.cases.iter().enumerate() {
        if let Some([a, b]) = c.lead {
            let cause = out.roots[out.observed[i]].origin;
            let finding = if cause == Origin::Hostile {
                "The pair included the attacker's home."
            } else {
                "Both zones were incidental."
            };
            notes.push(format!("Case {i} pointed to {a} or {b}. {finding}"));
        }
    }
    if out.home.is_some() {
        for e in s.patrol_effects().unwrap_or_default() {
            let alternative = match e.alternative {
                Intent::Strike(id) => {
                    format!("Without that patrol the same draw targeted {}.", label(id))
                }
                Intent::Deterred => "The opponent still had no target.".into(),
                _ => "No attack was attempted that hour.".into(),
            };
            notes.push(format!(
                "Hour {} · zone {} attack weight share was {}% without patrol and {}% with it. {alternative}",
                e.hour,
                e.zone,
                e.unguarded / 100,
                e.guarded / 100
            ));
        }
    }
    if out.home.is_none() {
        notes.push(
            "No opponent was active. Patrols could not prevent natural or accidental starts."
                .into(),
        )
    }
    if out.unresolved > 0 {
        notes.push(format!(
            "{} active cells remained outside the lost-value total.",
            out.unresolved
        ))
    }
    notes
}

/// Reconstruct each previous day and its successor from the first setup.
fn verify_history(room: &Room) -> Result<Vec<Outcome>, Failure> {
    if room.mode != "campaign" {
        if !room.previous.is_empty() {
            return Err(Failure::Invalid);
        }
        return Ok(vec![]);
    }
    let first = room.previous.first().unwrap_or(&room.journal);
    if first.setup.scenario != Scenario::Trail {
        return Err(Failure::Invalid);
    }
    let mut current = map(&room.pack, 1)?;
    let dawn = match first.version {
        2 => Session::classic(&current, first.setup)?,
        3 => Session::balanced(&current, first.setup)?,
        _ => Session::new(&current, first.setup)?,
    };
    dawn.check_dawn(first)?;
    let mut history = Vec::new();
    for (i, j) in room.previous.iter().enumerate() {
        let previous = replay(&current, j)?;
        let result = previous.game().result().ok_or(Failure::Invalid)?;
        if room.scores.get(i) != Some(&result.score) {
            return Err(Failure::Invalid);
        }
        let next = map(&room.pack, i + 2)?;
        previous
            .successor(&next)?
            .check_dawn(room.previous.get(i + 1).unwrap_or(&room.journal))?;
        history.push(result.clone());
        current = next;
    }
    Ok(history)
}

fn report(room: &Room, s: &Session<'_>, verified: Vec<Outcome>) -> Result<Value, Failure> {
    let v = s.view();
    let f = forecast(&v);
    let p = v.pack;
    let day = room.previous.len() + 1;
    let campaign = room.mode == "campaign";
    let sealed = campaign && campaign_sealed(day, s.game().result().map(|o| o.score.survived));
    let mut insights = vec![];
    let mut scores = room.scores.clone();
    let mut history = vec![];
    let outcome = if let Some(o) = s.game().result() {
        scores.push(o.score);
        if sealed {
            json!({"sealed":true,"score":safe_score(&o.score),"unresolved":o.unresolved})
        } else {
            insights = debrief(o, &v, s);
            history = verified;
            serde_json::to_value(o)?
        }
    } else {
        Value::Null
    };
    let summary = if sealed {
        serde_json::to_value(scores.iter().map(safe_score).collect::<Vec<_>>())?
    } else {
        serde_json::to_value(scores)?
    };
    let cells: Vec<_> = p
        .cells()
        .iter()
        .enumerate()
        .map(|(id, t)| {
            let (q, r) = coord(id).unwrap_or_default();
            let g = &p.rules().terrain[t.terrain];
            json!({
                "label": label(id), "q": q, "r": r, "zone": t.zone, "terrain": g.name,
                "terrainId": t.terrain, "value": g.value, "sensitivity": g.sensitivity,
                "access": g.access, "near": t.near, "links": t.links,
                "settlement": p.settlements().contains(&id)
            })
        })
        .collect();
    let actions: Vec<_> = v
        .legal_actions()
        .into_iter()
        .map(|c| {
            let mut preview = json!(v.preview(&c).ok());
            if let Command::Patrol(z) = c {
                preview["patrol"] = json!(patrol_preview(&v, z));
            }
            json!({"command":c,"preview":preview})
        })
        .collect();
    let events: Vec<_> = s
        .journal()
        .entries
        .iter()
        .enumerate()
        .filter_map(|(i, e)| {
            e.event.as_ref().map(|ev| {
                json!({
                    "revision": i+1, "command": e.command,
                    "hour": ev.hour, "text": ev.text, "delta": ev
                })
            })
        })
        .collect();
    let can_advance = quiet(&v) && room.mode != "coop";
    Ok(json!({
        "mode": room.mode, "pack": room.pack, "day": day, "days": if campaign {3} else {1},
        "history": history, "view": v, "forecast": f, "events": events,
        "severity": p.rules().effective_severity(v.hour, &v.barriers),
        "cells": cells, "actions": actions, "revision": room.journal.entries.len(),
        "rulesVersion": s.journal().version,
        "at": s.journal().entries.len(), "outcome": outcome, "insights": insights,
        "summary": summary, "canAdvance": can_advance, "listening": v.listening()
    }))
}
fn safe_score(s: &Score) -> Value {
    json!({"survived":s.survived,"loss":s.loss,"settlements":s.settlements,"casualties":s.casualties})
}

fn process(mut req: Request) -> Result<Value, Failure> {
    let mut room = if req.op == "start" {
        begin(&req)?
    } else {
        let mut saved = req.room.take().ok_or(Failure::Invalid)?;
        // Only stored rooms migrate. Fresh requests must use the current pack name.
        if saved.pack == "planet" {
            saved.pack = "climate".into();
        }
        saved
    };
    let day = room.previous.len() + 1;
    if day > 3 || room.scores.len() + 1 != day {
        return Err(Failure::Invalid);
    }
    let history = verify_history(&room)?;
    let p = map(&room.pack, day)?;
    let mut s = replay(&p, &room.journal)?;
    let next;
    match req.op.as_str() {
        "start" | "view" => (),
        "order" => s.submit(req.command.ok_or(Failure::Invalid)?)?,
        "auto" => {
            let policy = Policy::parse(req.policy.as_deref().unwrap_or("mixed"))
                .map_err(|_| Failure::Invalid)?;
            if s.game().result().is_some() {
                return Err(Failure::Phase);
            }
            s.submit(decide(&s.view(), policy))?;
        }
        "advance" if room.mode != "coop" => advance(&mut s)?,
        "seek" => {
            s = s.fork(req.at.ok_or(Failure::Invalid)?)?;
        }
        "branch" if room.mode == "solo" || (room.mode == "coop" && s.game().result().is_some()) => {
            room.mode = "solo".into();
            s = s.fork(req.at.ok_or(Failure::Invalid)?)?;
        }
        "next" if room.mode == "campaign" && day < 3 => {
            let o = s.game().result().ok_or(Failure::Phase)?;
            room.scores.push(o.score);
            room.previous.push(room.journal.clone());
            next = map(&room.pack, day + 1)?;
            s = s.successor(&next)?;
        }
        _ => return Err(Failure::Phase),
    }
    if req.op != "seek" {
        room.journal = s.journal().clone();
    }
    let public = report(&room, &s, history)?;
    Ok(json!({"public":public,"room":room}))
}
fn main() {
    let input = (|| -> Result<Value, Failure> {
        let mut body = Vec::new();
        io::stdin().take(2_097_153).read_to_end(&mut body)?;
        if body.len() > 2_097_152 {
            return Err(Failure::Invalid);
        }
        process(serde_json::from_slice(&body)?)
    })();
    match input {
        Ok(value) => println!("{value}"),
        Err(err) => println!("{}", json!({"error":err.to_string()})),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn climate_is_the_only_new_name_and_legacy_rooms_resume() {
        let start = |name| {
            serde_json::from_value(json!({
                "op":"start","pack":name,"seed":6,"scenario":"trail"
            }))
            .unwrap()
        };
        assert!(process(start("planet")).is_err());
        let game = process(start("climate")).unwrap();
        assert_eq!(game["public"]["pack"], "climate");
        let mut old = game["room"].clone();
        old["pack"] = json!("planet");
        let req = serde_json::from_value(json!({"op":"view","room":old})).unwrap();
        assert_eq!(process(req).unwrap(), game);
    }
}
