# tell-core architecture

A player needs a stable outcome when the same orders are replayed. This library defines the deterministic state and replay primitives shared by the game.

## Operation and ownership

The caller supplies the current state and ordered inputs. Core operations compute the transition and return the updated state. The caller owns storage and timing. Invalid input cannot establish a successful transition and the host decides how to present the error.

[Entry point](src/lib.rs) · [Related code and checks](../host/tests/day.rs) · [Package manifest](Cargo.toml)
