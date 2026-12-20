# Author a council scene

The Journal connects an allegation to the accounts that support or challenge it. It also links a new record to the order that made it public. A player can follow those links and then rewind to ask what they could have known before giving that order.

[The Second Arrow](../packs/glen/story.md) is the working example. Its source contains spoilers. The browser and the command-line table use the same Rust projection. No model or graph server is required.

## What goes where

| Change | Edit |
|---|---|
| Put a reviewed start on the opening map or under Experiments | [Start catalog](../web/src/game/starts.json) |
| Change a witness account, its location or which claim it challenges | [OKF scene](../packs/glen/story.md) |
| Change a name, ballot label or which node supplies the charge and outcome | [Public labels](../web/src/game/councils.json) |
| Change when the messenger arrives, who can be responsible or what checking the register costs | [Simulation](../crates/sim/src/council.rs) and [orders](../crates/sim/src/orders.rs) |
| Change the standard of evidence for a verdict | [Rust mechanics](../crates/mechanics/src/council.rs) and [direct verification](formal-v2.md#direct-rust-proofs) |

The start catalog lists featured openings and experiments separately. Its default points to a featured day without a fixed seed. For a midgame opening, keep the opening ID in its inputs and put the ordinary Rust commands in its `orders` list. The browser only accepts a matching map, scenario and seed. The [Glen specification](../web/tests/lesson/glen.md) independently reconstructs the handoff from place labels. Moving a shortcut keeps its ID and URL intact. Leave archived packs in the engine so that old games can still resume. The independent Val d’Arven practice link comes from the [executable lesson](../web/knowledge/practice.md).

## How an account becomes visible

The OKF document has a single `story-graph` fence containing JSON before the first level-two heading. The headings name the paragraphs. A rule uses its own ID as the paragraph key unless it supplies a different one. For example, the following rule renders one possible version of the gate record.

```json
{
  "id": "register",
  "when": {"finding": "Alibi"},
  "paragraph": "alibi",
  "kind": "evidence",
  "at": "gate",
  "links": [
    ["challenges", "charge"],
    ["challenges", "konrad"],
    ["corroborates", "elsi"]
  ]
}
```

| Trigger | Earliest public revision | Allowed kind |
|---|---|---|
| `"reported"` | The watch spots the incident associated with the case | Allegation or witness evidence |
| `{"finding": …}` | A register order was accepted and the matching finding is public | Evidence |
| `{"verdict": …}` | The vote is locked and the result has been disclosed | Disclosure |

Use `site`, `mill` or `gate` for the map location. Rust resolves these roles against the public case. A link may target the incident through `$case` or an earlier, unconditional account. The order of the links is the authored order. Only the engine adds `revealed_by` and `cites`, using the actual command revision and the sources the player submitted.

Keep the claim and decision node IDs in the [public labels](../web/src/game/councils.json) aligned with the graph. Use the same decision ID for every verdict. The ballot uses source IDs as citations. Place the available sources before each verdict in the graph. The projection rejects a citation without a visible evidence node. Don’t include unrevealed paragraphs in public labels.

The [scene reader](../crates/host/src/bin/table/scene.rs) checks the embedded graph on first use and caches it. It rejects dangling or premature links, duplicate active IDs, missing branches, incompatible kinds, reused paragraphs and text outside the observer’s length limit. A malformed scene returns an error. Rebuild the native and WebAssembly hosts after changing it.

## Where this approach stops

This is a small Tell-specific application of SSTorytime’s contextual relationships. Replay reconstructs the graph from the public prefix. Text and relationships can change without altering the underlying command journal. For an exact historical rendering, keep the corresponding build and authored scene.

The current host embeds one council scene. Its triggers, subject and permitted citations follow Tell’s typed command protocol. The simulation owns the deadline, evidence and consequences. The graph does not infer a verdict or grant permission to act. A second case with different mechanics would need new Rust bindings.

The [native and WebAssembly tests](../web/tests/wasm.test.mjs) compare the projected accounts, locations and links with the scene for each finding and verdict. They also check that inactive paragraphs are absent from the public response.

Before extracting a reusable library, try a second scene in a test fixture. It should need no change to the graph traversal code. Check that the same public prefix gives the same nodes, that a branch loses future links, and that changing an authored relationship leaves the command journal unchanged.
