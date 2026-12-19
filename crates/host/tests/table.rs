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
fn public_results_and_time_travel() {
    let first = new("solo");
    let public = first["public"].to_string();
    for word in ["seed", "head", "weights", "opponent", "roots", "entries"] {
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
            assert_eq!(v["outcome"]["sealed"], true);
            assert!(v["outcome"]["roots"].is_null());
            assert!(v["summary"][0]["presence_correct"].is_null());
            assert!(send(&json!({"op":"branch","room":p["room"],"at":0}))["error"].is_string());
            p = send(&json!({"op":"next","room":p["room"]}));
        } else {
            assert_eq!(v["summary"].as_array().unwrap().len(), 3);
            assert!(v["outcome"]["roots"].is_array());
        }
    }
}
