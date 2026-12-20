//! One local decision per invocation. The host resolves the bearer and owns
//! the transaction. Only the authenticated grant's committed revisions enter.
use lo_pdp::{
    Decision,
    dogwood::{Event, Policy, PolicySchema, ReplayLimits, ServiceSchema, Value},
};
use serde::Deserialize;
use std::error::Error;
use std::io::{self, Read};

type Result<T> = std::result::Result<T, Box<dyn Error>>;
const LIMITS: ReplayLimits = ReplayLimits {
    max_events: 2,
    max_evaluation_steps: 100_000,
};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Snapshot {
    room: i64,
    grant: i64,
    hour: u8,
    playing: bool,
    revoked: bool,
    revision: u32,
    committed: Vec<u32>,
}

fn compile() -> Result<Policy> {
    let service = ServiceSchema::builder()
        .event_schema_str(include_str!("../events.dwschema"))
        .build()?;
    let schema = PolicySchema::from_cedarschema_str(include_str!("../tell.cedarschema"))?;
    Ok(Policy::compile(
        include_str!("../investigator.dw"),
        &service,
        &schema,
    )?)
}

fn request(s: &Snapshot, action: &str) -> Event {
    let mut event = Event::builder_for(&["Tell", "Action"], action, "request")
        // Two prior completions at most. Keep all events inside the Dogwood
        // window even for nonconsecutive revisions. Cedar checks the game hour.
        .timestamp(3)
        .principal_for("Tell::Delegate", &s.grant.to_string())
        .resource_for("Tell::Room", &s.room.to_string());
    for (name, value) in [
        ("hour", Value::Int(s.hour.into())),
        ("playing", Value::Bool(s.playing)),
        ("revoked", Value::Bool(s.revoked)),
    ] {
        event = event
            .field("input", name, value.clone())
            .request_context("input", name, value);
    }
    event.build()
}

fn decide(rules: &Policy, s: &Snapshot) -> Result<&'static str> {
    if s.room <= 0 || s.grant <= 0 || s.committed.len() > LIMITS.max_events {
        return Err("invalid grant".into());
    }
    let mut history = Vec::with_capacity(s.committed.len());
    let mut previous = 0;
    for (tick, &revision) in (1_i64..).zip(&s.committed) {
        if revision <= previous || revision > s.revision {
            return Err("invalid grant history".into());
        }
        let event = Event::builder_for(&["Tell", "Action"], "Investigate", "committed")
            .timestamp(tick)
            .logged_field("revision", Value::Int(revision.into()))
            .build();
        rules.validate_observation(&event)?;
        history.push(event);
        previous = revision;
    }
    // The host retains all committed revisions from this grant's creation.
    let allowed = |action: &str| rules.evaluate(&history, &request(s, action), 0, LIMITS);
    if allowed("Read")? != Decision::Allow {
        return Ok("deny");
    }
    if allowed("Investigate")? == Decision::Allow {
        Ok("investigate")
    } else {
        Ok("read")
    }
}

fn main() -> Result<()> {
    let mut data = Vec::new();
    io::stdin().take(1025).read_to_end(&mut data)?;
    if data.len() > 1024 {
        return Err("oversize decision request".into());
    }
    let snapshot = serde_json::from_slice(&data)?;
    let decision = decide(&compile()?, &snapshot)?;
    // Identify the exact policy and schemas compiled into this worker. The
    // digest describes content; it is never used to authorize the caller.
    if std::env::args().nth(1).as_deref() == Some("--evidence") {
        let document = serde_json::to_vec(&[
            include_str!("../investigator.dw"),
            include_str!("../events.dwschema"),
            include_str!("../tell.cedarschema"),
            include_str!("../Cargo.lock"),
            include_str!("main.rs"),
        ])?;
        println!(
            "{}",
            serde_json::json!({
                "decision": decision,
                "policy": lo_policy_journal::document_digest(&document),
                "remaining": LIMITS.max_events - snapshot.committed.len(),
            })
        );
    } else {
        println!("{decision}");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn incomplete_coverage_and_exhausted_evaluation_fail_closed() -> Result<()> {
        let rules = compile()?;
        let current = request(&grant(), "Investigate");
        assert_eq!(
            rules.evaluate(&[], &current, 1, LIMITS),
            Err(lo_pdp::Error::Unavailable)
        );
        let exhausted = ReplayLimits {
            max_evaluation_steps: 0,
            ..LIMITS
        };
        assert_eq!(
            rules.evaluate(&[], &current, 0, exhausted),
            Err(lo_pdp::Error::Capacity)
        );
        Ok(())
    }

    fn grant() -> Snapshot {
        Snapshot {
            room: 1,
            grant: 7,
            hour: 3,
            playing: true,
            revoked: false,
            revision: 12,
            committed: vec![],
        }
    }

    #[test]
    fn only_live_grants_and_committed_orders_count() -> Result<()> {
        let rules = compile()?;
        let mut s = grant();
        for committed in [vec![], vec![8], vec![8, 12]] {
            s.committed = committed;
            for (playing, revoked) in [(true, false), (true, true), (false, false), (false, true)] {
                s.playing = playing;
                s.revoked = revoked;
                for hour in 1..=12 {
                    s.hour = hour;
                    let expected = match (playing, revoked, hour, s.committed.len()) {
                        (true, false, 3..=5, 0..=1) => "investigate",
                        (true, false, 3..=5, 2) => "read",
                        _ => "deny",
                    };
                    assert_eq!(decide(&rules, &s)?, expected);
                }
            }
        }
        assert_eq!(decide(&rules, &s)?, "deny");
        for bad in [vec![0], vec![12, 12], vec![9, 8], vec![13], vec![3, 4, 5]] {
            s.committed = bad;
            assert!(decide(&rules, &s).is_err());
        }
        Ok(())
    }
}
