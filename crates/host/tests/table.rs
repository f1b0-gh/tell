use serde_json::{Value, json};
use std::io::Write;
use std::process::{Command, Stdio};
fn send(input: &Value) -> Value {
    let mut p = Command::new(env!("CARGO_BIN_EXE_table"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    p.stdin
        .take()
        .unwrap()
        .write_all(input.to_string().as_bytes())
        .unwrap();
    let out = p.wait_with_output().unwrap();
    serde_json::from_slice(&out.stdout).unwrap()
}
fn new(mode: &str) -> Value {
    send(&json!({"op":"start","pack":"valley","mode":mode,"scenario":"trail","seed":10}))
}
#[test]
fn relief_replays_the_response_policy_but_never_votes() {
    let opening: Value =
        serde_json::from_str(include_str!("../../../fixtures/replay/v5.json")).unwrap();
    let mut watch = send(
        &json!({"op":"start","pack":"glen","scenario":"trail","seed":opening["setup"]["seed"]}),
    );
    let order = |state: &Value, command: &Value| {
        send(&json!({"op":"order","room":state["room"],"command":command}))
    };
    let handoff = |state: &Value| send(&json!({"op":"relief","room":state["room"]}));
    for entry in &opening["entries"].as_array().unwrap()[..6] {
        watch = order(&watch, &entry["command"]);
    }
    watch = order(&watch, &json!({"Deploy":[0,14]}));
    watch = order(&watch, &json!({"Observe":0}));
    assert_eq!(watch["public"]["view"]["orders"], 1);
    assert!(handoff(&watch)["error"].is_string());
    for last in [json!({"CheckRegister":13}), json!({"Prevent":17})] {
        let spent = order(&watch, &last);
        let result = handoff(&spent);
        assert!(result["public"]["outcome"].is_null());
        assert_eq!(result["public"]["view"]["phase"], "Ballot");
        assert_eq!(
            result["public"]["view"]["council"],
            spent["public"]["view"]["council"]
        );
        assert!(handoff(&result)["error"].is_string());
        assert!(
            send(&json!({"op":"relief","room":spent["room"],"policy":"wait"}))["error"].is_string()
        );
        let mut single = spent.clone();
        while single["public"]["view"]["phase"] == "Playing" {
            single = send(&json!({"op":"auto","policy":"response","room":single["room"]}));
        }
        assert_eq!(single, result);
        let at = &spent["public"]["at"];
        assert_eq!(
            send(&json!({"op":"branch","at":at,"room":result["room"]})),
            spent
        );
    }
}

#[test]
fn story_links_only_disclosed_clues_and_rewinds_them() {
    let dawn = send(&json!({"op":"start","pack":"glen","scenario":"trail","seed":1}));
    let seen = |p: &Value, id: &str| {
        p["public"]["story"]
            .as_array()
            .is_some_and(|nodes| nodes.iter().any(|n| n["id"] == id))
    };
    assert!(seen(&dawn, "accusation"));
    assert!(!seen(&dawn, "trace-0"));
    let contained = send(&json!({"op":"order","room":dawn["room"],"command":{"Close":[14,0,9]}}));
    assert!(seen(&contained, "trace-0"));
    assert!(!seen(&contained, "clue-0"));
    let report = send(&json!({"op":"order","room":contained["room"],"command":{"Investigate":0}}));
    assert_eq!(
        report["public"]["forecast"]["without_investigation"][0],
        contained["public"]["forecast"]["origins"][0]
    );
    assert_eq!(
        report["public"]["forecast"]["origins"][0],
        json!([7159, 2841, 0])
    );
    let story = report["public"]["story"].as_array().unwrap();
    let node = |id: &str| story.iter().find(|n| n["id"] == id).unwrap();
    assert_eq!(node("accusation")["kind"], "allegation");
    assert_eq!(node("trace-0")["revision"], 1);
    assert_eq!(node("trace-0")["cell"], 14);
    assert_eq!(node("clue-0")["revision"], 2);
    assert_eq!(node("cause-0")["kind"], "hypothesis");
    assert!(
        node("cause-0")["links"]
            .as_array()
            .unwrap()
            .contains(&json!({"relation":"challenges","target":"accusation"}))
    );
    assert!(story.iter().all(|n| n["kind"] != "disclosure"));
    for (i, n) in story.iter().enumerate() {
        for link in n["links"].as_array().unwrap() {
            assert!(
                story[..i]
                    .iter()
                    .any(|earlier| earlier["id"] == link["target"])
            );
        }
    }
    for op in ["seek", "branch"] {
        let earlier = send(&json!({"op":op,"room":report["room"],"at":1}));
        assert_eq!(
            earlier["public"]["forecast"]["without_investigation"],
            json!([null])
        );
        assert_eq!(earlier["public"]["story"], contained["public"]["story"]);
    }
    let other = send(&json!({"op":"start","pack":"network","scenario":"trail","seed":1}));
    assert!(!seen(&other, "accusation"));
}
#[test]
fn public_results_and_time_travel() {
    let first = new("solo");
    assert_eq!(first["public"]["rulesVersion"], 4);
    let public = first["public"].to_string();
    for word in [
        "seed", "head", "weights", "opponent", "roots", "entries", "spots",
    ] {
        assert!(!public.contains(word), "{word}");
    }
    assert_eq!(first["public"]["cells"].as_array().unwrap().len(), 127);
    let after = send(&json!({"op":"order","room":first["room"],"command":{"Close":[84,0,85]}}));
    assert_eq!(after["public"]["revision"], 1);
    let before = send(&json!({"op":"seek","room":after["room"],"at":0}));
    assert_eq!(before["public"]["view"], first["public"]["view"]);
    assert_eq!(before["room"], after["room"]);
    let branch = send(&json!({"op":"branch","room":after["room"],"at":0}));
    assert_eq!(branch["public"]["revision"], 0);
    let bad = send(&json!({"op":"order","room":branch["room"],"command":{"Investigate":0}}));
    assert!(bad["error"].is_string());
}
#[test]
fn private_campaign_day() {
    let mut p = new("campaign");
    for day in 1..=3 {
        if day > 1 {
            assert!(p["public"]["summary"][0]["presence_correct"].is_null());
        }
        for _ in 0..73 {
            if p["public"]["outcome"].is_object() {
                break;
            }
            p = send(&json!({"op":"auto","room":p["room"],"policy":"mixed"}));
        }
        let v = &p["public"];
        assert_eq!(v["day"], day);
        assert_eq!(v["outcome"]["score"]["survived"], true);
        if day < 3 {
            assert!(
                v["story"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .all(|n| n["kind"] != "disclosure")
            );
            assert_eq!(v["outcome"]["sealed"], true);
            assert!(v["outcome"]["roots"].is_null());
            assert!(v["outcome"]["spots"].is_null());
            assert_eq!(v["insights"], json!([]));
            assert!(v["summary"][0]["presence_correct"].is_null());
            assert!(send(&json!({"op":"branch","room":p["room"],"at":0}))["error"].is_string());
            p = send(&json!({"op":"next","room":p["room"]}));
        } else {
            assert!(
                v["story"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|n| n["kind"] == "disclosure")
            );
            assert_eq!(v["summary"].as_array().unwrap().len(), 3);
            assert!(v["outcome"]["roots"].is_array());
            assert!(v["outcome"]["spots"].is_array());
            assert!(v["history"][0]["spots"].is_array());
        }
    }
}

#[test]
fn reject_substituted_campaign_history_and_scores() {
    let mut current = new("campaign");
    current["room"]["journal"] =
        serde_json::from_slice::<Value>(include_bytes!("../../../fixtures/replay/v2.json"))
            .unwrap();
    let second = send(&json!({"op":"next", "room":current["room"]}));
    assert_eq!(second["public"]["day"], 2);
    assert_eq!(second["room"]["journal"]["version"], 2);
    assert_eq!(second["public"]["rulesVersion"], 2);
    assert_eq!(second["public"]["view"]["spot_chance"], 0);
    let mut altered = second["room"].clone();
    altered["scores"][0]["loss"] = json!(999);
    assert!(send(&json!({"op":"view","room":altered}))["error"].is_string());
    let mut splice = second["room"].clone();
    splice["previous"][0]["head"] = json!("c".repeat(64));
    assert!(send(&json!({"op":"view","room":splice}))["error"].is_string());
    let mut standalone = second["room"].clone();
    standalone["previous"] = json!([]);
    standalone["scores"] = json!([]);
    assert!(send(&json!({"op":"view","room":standalone}))["error"].is_string());
}
