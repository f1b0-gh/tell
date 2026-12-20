//! Optional probes. No dependency from the game, WASM or its build.
use lo_parser_json::{JsonLimits, parse_json_with_limits};
use lo_sharedlog::zset::ZSet;
use lo_sim::{Coverage, TraceSpec};
use serde::Deserialize;
use serde_json::{Value, json};
use std::io::{self, Read};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

const TRACE: TraceSpec = TraceSpec {
    scenario: "investigator",
    version: 1,
    max_steps: 8,
};
const PLAN: [&str; 7] = [
    "grant",
    "deny-register",
    "deny-testimony",
    "lose-after-commit",
    "restart",
    "retry",
    "revoke",
];

fn trace(operations: &[String]) -> Result<Value> {
    let events = TRACE
        .validate(TRACE.scenario, TRACE.version, operations)
        .map_err(|e| format!("{e:?}"))?;
    let mut coverage = Coverage::default();
    let mut seen = Vec::new();
    for step in events.steps(None) {
        coverage.record(step.operation.as_str());
        seen.push(step.operation.as_str());
    }
    for event in PLAN {
        coverage.require(&event, 1).map_err(|e| format!("{e:?}"))?;
    }
    if seen != PLAN {
        return Err("unexpected grant trace order".into());
    }
    Ok(json!(seen))
}

#[derive(Deserialize)]
struct Prefix {
    at: usize,
    story: Vec<Value>,
}

fn incremental(prefixes: Vec<Prefix>) -> Result<Value> {
    let mut current = ZSet::new();
    for (revision, prefix) in prefixes.iter().enumerate() {
        if prefix.at != revision {
            return Err("missing revision".into());
        }
        let rows = |all: bool| {
            ZSet::from_tuples(
                prefix
                    .story
                    .iter()
                    .filter(|node| all || node["revision"] == revision)
                    .map(|node| (node.to_string(), 1)),
            )
        };
        current.apply(&rows(false)?)?;
        if current != rows(true)? {
            return Err(format!("incremental projection diverged at {revision}").into());
        }
    }
    Ok(json!({"prefixes":prefixes.len(),"nodes":current.len()}))
}

fn main() -> Result<()> {
    let mode = std::env::args().nth(1).ok_or("missing operation")?;
    let mut data = Vec::new();
    io::stdin().take(2_097_153).read_to_end(&mut data)?;
    let result = match mode.as_str() {
        "plan" => trace(&PLAN.map(str::to_owned))?,
        "observed" => trace(&serde_json::from_slice::<Vec<String>>(&data)?)?,
        "prefixes" => incremental(serde_json::from_slice(&data)?)?,
        "scene" => {
            let limits = JsonLimits {
                max_bytes: 32768,
                max_values: 4096,
                max_string_bytes: 128,
                max_depth: 8,
                allow_null: false,
            };
            let graph = parse_json_with_limits(&data, limits)?;
            json!({"rules":graph.as_array().ok_or("expected an array")?.len()})
        }
        _ => return Err("unknown operation".into()),
    };
    println!("{result}");
    Ok(())
}
