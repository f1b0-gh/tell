# tell-pdp architecture

An investigator may request delegated access to a Tell session. The worker evaluates one request against the selected policy and event history.

## Operation and ownership

The host resolves the caller’s authority and sends the decision inputs to the worker. The worker evaluates them and returns its decision. The host enforces that decision. A failed evaluation cannot grant the requested delegation.

[Entry point](src/main.rs) · [Related code and checks](../../docs/agent.md) · [Package manifest](Cargo.toml)
