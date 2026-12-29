# Private replay protocol v1

A replay starts with a validated map, a scenario and a 64-bit seed. Each command addresses the current state. The accepted command count is the revision. The engine has no wall clock. Rejected orders, guesses, previews and hints leave the game and journal unchanged.

## State transitions

1. [Game::new](../../crates/sim/src/state.rs) creates the first incident and observations. [PlayerView](../../crates/sim/src/view.rs) contains sighting history and local case numbers. Checks, previews and bots all read this view.
2. `Game::step` validates the command and returns the successor or a typed rejection. [Session::submit](../../crates/sim/src/journal.rs) computes the fingerprint before replacing the game and appending the entry.
3. [EndHour](../../crates/sim/src/incidents.rs) freezes the board after orders, reserves natural starts, then accidental starts, then at most one attack. Through hour 11, successful starts take precedence over spread. Only previously active cells emit. Incoming spreads are simultaneous and the lowest successful source ID wins. Ageing follows spread, then contact safety, wind-shift safety, post damage and the defeat or dusk check. A continuing day opens the next window and refreshes observations.
4. A single ballot reveals the final outcome. It covers player-local case handles in order, even after early defeat. The private root list includes unobserved incidents.

## Random draws

[The generator](../../crates/sim/src/rng.rs) derives a 32-byte key with BLAKE3 context `Tell solo rules v1` and the seed's eight little-endian bytes. The message to keyed BLAKE3 is exactly 22 bytes. It concatenates a domain byte, an hour byte, two little-endian unsigned 64-bit indices and a little-endian unsigned 32-bit retry count starting at zero.

For a bound `b > 1`, read the first four output bytes as an unsigned little-endian integer `n`. Retry if `n < 2^32 mod b`. Otherwise return `n mod b`. For bounds 0 or 1 the helper returns 0. No target is selected from an empty weighted set. Probability tests use strict less-than.

| ID | Purpose | Hour | Index A | Index B | Bound |
|---:|---|---|---|---|---:|
| 1 | Opponent presence | 0 | 0 | 0 | 3 |
| 2 | Home zone | 0 | 0 | 0 | 5 |
| 3 | Opening cause | 0 | 0 | 0 | 2 |
| 4 | Ranged response | current | cell | ranged uses before spend | 100 |
| 5 | Clue | incident hour | root cell | recurrence flag | 100 |
| 6 | Natural | current | cell | 0 | 10,000 |
| 7 | Accident | current | cell | 0 | 10,000 |
| 8 | Readiness | current | 0 | 0 | 4 |
| 9 | Attack | current | 0 | 0 | total weight |
| 10 | Spread | current | source | target | 100 |
| 11 | Contact | current | role | 0 | 100 |
| 12 | Shift | current | role | 0 | 100 |

The recurrence flag is 1 only for a new independent incident at the opening cell during resolution of hour 1. This distinguishes it from dawn, which also carries hour 1. Other cells can receive at most one start per resolution. Changing when a clue is read never advances another stream.

The [draw regression](../../crates/sim/src/tests.rs) uses seed 19, hour 3, indices 17 and 23 and test bound 10,000. Domains 4, 6, 7, 10 and 12 return 9891, 2424, 1970, 7419 and 456 respectively.

## Fingerprints and recovery

The [fixed journal](../../fixtures/replay/v1.json) records a valley mystery day with seed 10. Verify it from the workspace root.

```sh
cargo run --locked --bin tell -- replay fixtures/replay/v1.json
```

The expected result is 52 commands and head `459621517ce1b82d366f3eeced3ed8283850b6368afe6fd38105c34a05ce7375`.

- The map digest is lowercase BLAKE3 hex over the compact JSON serialization of the validated [RawPack](../../crates/sim/src/map.rs). Link endpoints and the link list are sorted before hashing.
- The initial fingerprint hashes the compact JSON tuple `[1, pack_digest, "", null, initial_state]`. Each accepted command hashes `[1, pack_digest, previous_hex, command, resulting_state]`. The private [State](../../crates/sim/src/state.rs) includes setup, case mapping, decisions and released outcome, when present.
- The v1 encoding uses the field order in the Rust records, serde enum names, integer numbers and the locked serde_json implementation. The journal on disk may be pretty printed. Its whitespace does not affect the reconstructed fingerprints.
- Replay checks the version and pack, rebuilds from setup, verifies each `after` value, then checks `head`. The first invalid entry is reported by zero-based index. Resume continues from that same verified state and writes only to a new path when requested.

Anyone with the journal can reconstruct hidden information and generate a new chain. The fingerprints detect divergence and accidental changes. They provide no authentication, secrecy or ranked-play guarantee.
