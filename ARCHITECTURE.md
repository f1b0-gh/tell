# From a player’s order to the next day

Tell gives players limited information and a limited number of orders. To make consequences reproducible, it separates the order a player submits from the simulation that determines what happens.

## One operation

The [host](crates/host) receives the order and passes it into the game model. [Mechanics](crates/mechanics) define the available effects. The [simulation](crates/sim) advances the state and produces the observations that the host can present to the player.

```mermaid
flowchart TD
    P[Player] -->|Order| H[Host]
    H -->|Apply rules| S[Simulation]
    S -->|Consequences| H
    H -->|Visible observations| P
    H -->|Optional delegation| D[Policy worker]
```

## State and failure handling

The [core model](crates/core) owns the shared vocabulary for the game. The host manages the session and the player-facing view. The optional [policy worker](tools/pdp) evaluates delegated access when the local server enables that feature.

A refused delegation cannot authorize an investigator. The [host tests and implementation](crates/host/src) and [agent guide](docs/agent.md) describe the boundary between the live game and an investigator’s saved study.
