# tell-host architecture

The game needs a boundary between player requests, content packs and simulation rules. The host loads a pack and runs the requested scenario through the game model.

## Operation and ownership

The host decodes the pack, creates a session and passes accepted orders to the simulation. It owns session management and chooses the player view. If pack validation fails, the host reports the load error before starting the game.

[Entry point](src/lib.rs) · [Checks](tests/load.rs) · [Package manifest](Cargo.toml)
