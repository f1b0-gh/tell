"""Freeze a public Tell position as selected inputs for a model-free Ladyness session."""

import json
import shutil
import subprocess

from adviser import compare, explain, review
from observer import validate


def accusation_finding(chain):
    """Keep the order that exposed each clue and its bearing on the allegation."""
    labels = {
        "challenges": "Challenges the allegation",
        "qualifies": "Limits what can be inferred",
        "corroborates": "Corroborates the account",
    }
    lines = []
    for node in chain["nodes"]:
        if node["kind"] == "decision":
            lines.append(f"### Decision {node['revision']} · {node['text']}")
            continue
        if node["id"] == "case-0":
            continue
        title = node["kind"].capitalize()
        for link in node["links"]:
            if link["target"] == chain["claim"] and link["relation"] in labels:
                title += " · " + labels[link["relation"]]
        lines.append(f"**{title}**\n\n{node['text']}")
    return "\n\n".join(lines)


def routes(day):
    """First pair with different exposure, holding target and responder fixed."""
    first = {}
    for action in day["actions"]:
        cmd = action["command"]
        if isinstance(cmd, dict) and "Close" in cmd:
            target, responder, _ = cmd["Close"]
            prior = first.setdefault((target, responder), action)
            if action["preview"]["injury"] != prior["preview"]["injury"]:
                return compare(day, day["revision"], [prior["command"], cmd])


def changed_evidence(previous, day):
    """Compare prefixes forward. Only compare diverging watches after both votes."""
    before, after = validate(previous), validate(day)
    if any(before[k] != after[k] for k in ("pack", "rulesVersion", "cells")):
        raise ValueError("Different maps or rules")
    a, b = before["events"], after["events"]
    both_locked = bool(before["outcome"] and after["outcome"])
    if both_locked:
        if not a or not b or a[0] != b[0]:
            raise ValueError("Different openings")
    elif (
        before["revision"] > after["revision"]
        or a != b[: len(a)]
        or before["story"]
        != [n for n in after["story"] if n["revision"] <= before["revision"]]
    ):
        raise ValueError("The first snapshot must precede the selected position")

    def only(source, other):
        return [
            n
            for n in source["story"]
            if n["kind"] == "evidence" and n not in other["story"]
        ]

    return {
        "from": before["revision"],
        "to": after["revision"],
        "added": only(after, before),
        "withdrawn": only(before, after),
    }


def change_finding(changes):
    lines = [f"### Evidence from decision {changes['from']} to {changes['to']}"]
    for change in ("added", "withdrawn"):
        for node in changes[change]:
            label = (
                f"{change.capitalize()} · {node['id']} · decision {node['revision']}"
            )
            links = ", ".join(
                f"{link['relation']} {link['target']}"
                for link in node["links"]
                if link["relation"] != "revealed_by"
            )
            lines.append(
                f"**{label}**\n\n{node['text']}" + (f"\n\n{links}" if links else "")
            )
    if len(lines) == 1:
        lines.append("The disclosed evidence is unchanged.")
    return "\n\n".join(lines)


def create(root, day, previous=None):
    binary = shutil.which("ladyness")
    if not binary:
        raise ValueError("Put the Ladyness CLI on PATH first")
    root = root.absolute()
    day = validate(day)
    inputs = {"position.json": day}
    if previous is not None:
        inputs["changes.json"] = changed_evidence(previous, day)
    claims = {n["id"] for n in day["story"] if n["kind"] == "allegation"}
    if claims:
        claim = next(n["id"] for n in reversed(day["story"]) if n["id"] in claims)
        inputs["accusation.json"] = explain(day, claim=claim)
    sample = routes(day)
    if sample:
        inputs["comparison.json"] = sample
    if day["outcome"]:
        inputs["review.json"] = review(day)
    article = explain(day, "actions/close" if sample else "guide")
    profile = {
        "schema_version": 2,
        "max_turns": 1,
        "data": list(inputs),
        "knowledge": ["rules.md"],
    }
    root.mkdir(mode=0o700, exist_ok=False)

    def write(name, data):
        path = root / name
        path.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
        return path

    def workspace(*args):
        reply = subprocess.run(
            [binary, "workspace", "--root", root, *args],
            check=True,
            text=True,
            capture_output=True,
            timeout=30,
        )
        return json.loads(reply.stdout)

    for name, value in inputs.items():
        write(name, value)
    (root / "rules.md").write_text(
        f"---\ntype: {article['type']}\nid: {article['id']}\nrules_versions: [{article['rulesVersion']}]\n---\n"
        + article["markdown"]
        + "\n",
        encoding="utf-8",
    )
    write("profile.json", profile)
    workspace("init", "--config", "profile.json")
    question = "What does the evidence say about Gessler’s accusation?"
    prompt = (
        question
        if "accusation.json" in inputs
        else "Review this public Tell practice position."
    )
    session = workspace("new", "--prompt", prompt)["id"]
    body = []
    evidence = []
    for path in [*inputs, "rules.md"]:
        tool = "read_knowledge" if path == "rules.md" else "read_data"
        arguments = write("read-" + path.split(".")[0] + ".json", {"path": path})
        result = workspace(
            "call", session, "--call-id", path, "--tool", tool, "--arguments", arguments
        )
        if result["evidence"]["outcome"] != "success":
            raise ValueError("Ladyness could not read " + path)
        if path in ("changes.json", "accusation.json"):
            # Cite only the public data actually retained by the local reader.
            record = json.loads(result["evidence"]["result"]["text"])
            render = change_finding if path == "changes.json" else accusation_finding
            body.append(render(record))
            evidence.append(result["evidence_index"])
    if evidence:
        draft = {"title": prompt, "body": "\n\n".join(body), "evidence": evidence}
        result = workspace(
            "call",
            session,
            "--call-id",
            "accusation-review",
            "--tool",
            "propose_finding",
            "--arguments",
            write("finding.json", draft),
        )
        if result["evidence"]["outcome"] != "success":
            raise ValueError("Ladyness could not retain the draft")
        (root / "finding.md").write_text(
            result["evidence"]["result"]["document"], encoding="utf-8"
        )
    return {
        "workspace": str(root),
        "session": session,
        "revision": day["revision"],
        "inputs": [*inputs, "rules.md"],
    }
