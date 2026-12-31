# tell-sim architecture

Players should see only the part of the simulated world available to them. This library advances the game deterministically and produces a player-specific view.

## Operation and ownership

The host supplies the current state and an order. The simulation applies the rules and derives the player view. State remains inside the game session. Refused orders cannot grant access to hidden information or commit the requested action.

[Entry point](src/lib.rs) · [Related code and checks](../host/tests/day.rs) · [Package manifest](Cargo.toml)
