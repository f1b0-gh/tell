# tell-mechanics architecture

Several scenarios need to reuse a rule without sharing a board or user interface. This library computes rule effects from explicit inputs.

## Operation and ownership

The caller chooses the rule and supplies its parameters. The rule computes the outcome and leaves applying that outcome to the simulation. A failed precondition prevents the requested effect. The surrounding scenario owns all durable state.

[Entry point](src/lib.rs) · [Related code and checks](../host/tests/day.rs) · [Package manifest](Cargo.toml)
