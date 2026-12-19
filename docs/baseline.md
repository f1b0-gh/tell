# Solo rules v1 baseline

The local Jujutsu parent `6b794c00` contains the design, artboards, review, pilot rules and implementation plan. The Drone Commander source archive referenced by the design was unavailable. This implementation starts a fresh seed and journal format. Compatibility with earlier software is unverified.

## Private source files

The supplied copies are preserved under the ignored `local/` directory. They are unnecessary for building or playing. Earlier local revisions contain both files.

| Supplied source | SHA-256 |
|---|---|
| `local/Tell — design document.md` | `72b98a6e3f45780bff1fe21589b43db504834a440458d8b79f58a8aa1bdb7365` |
| `local/Tell — écran de jeu par thème-project.zip` | `fc50fd3ca15bc40c12c51123c448f007c71423dfb342170273bc2078d996c4d7` |

## Decisions used for the pilot

- The [valley](../packs/valley/rules.json) and [test basin](../packs/test-basin/rules.json) use the same engine, 127 cells and five settlements. Map IDs run in increasing axial `(q,r)` order. Each map string holds the cells at one fixed q. Ties between settlements use the earlier settlement in the pack.
- The [pilot rules](tell-rules-v0.md) supply the initial probabilities, wind tracks, order costs, fatigue, safety and spread rules. Wind tracks are public pack data. The terminal shows the current and next winds. There is instant liaison and a single possible opponent profile. Memory and threshold terms start and stay at zero.
- Dawn shows one independent incident at I3 in both maps. The opening cause is a fair draw between natural and accidental, independent of opponent presence. The [Kessel exercise](../fixtures/kessel/decision.json) uses its own six-ticket prior and is evaluated separately.
- A cleared board still gets its remaining action windows. Hour 12 allows spread, ageing and safety resolution. No new independent incidents appear at dusk. The debrief counts unresolved active cells separately from lost-cell value.
- A case groups all observed descendants of the same incident. Investigating any handled case reveals one clue. A new start at the same place creates a new case. Only observed cases require calls. A single ballot locks the calls and day hypothesis before revealing truth, including on defeat.
- Scores compare fewer casualties first, then survival, fewer settlements lost, lower lost-cell value, more correct attributions and finally the correct opponent call. This intentionally allows a safer defeat to rank above a more costly survival.
- The local terminal writes a private journal on explicit save at exit. Compact JSON for ordered Rust records defines the v1 fingerprint input. Future changes to those encodings or to gameplay semantics need their own version or a compatibility path.

The [assurance report](assurance.md) records measured results and the exact boundary of the proofs. Balance and whether people can interpret the evidence remain open.
