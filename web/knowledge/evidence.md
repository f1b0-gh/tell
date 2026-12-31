---
type: Guide
locale: en
rules_versions: [4, 5]
title: How we check the rules
description: What can the council justify about Marta? Follow the verdict rule from Rust to three Lean proofs.
source_revision: b092fcb6fd003ecf76e851b1adee77f524c2df13
evidence:
  - claim: A response succeeds exactly when its roll is below the chance.
    kind: proof
    trace: percent_hit
    version: 4
    sourceId: lean/rust/Refinement.lean
    tool: Lean
    toolVersion: 4.36.0
    scope: The translated percent_hit function for all 32-bit rolls and 8-bit chances. The caller supplies both inputs.
  - claim: The recorded Trail day reproduces the same events.
    kind: replay
    version: 4
    sourceId: fixtures/replay/v4.json
    tool: Tell journal verifier
    toolVersion: "4"
    scope: One recorded day with 57 commands and the corresponding pack.
  - claim: Paying for an early clue improved containment in a paired study.
    kind: empirical
    version: 3
    sourceId: docs/balance.md
    tool: Tell policy experiment
    toolVersion: da080f97
    scope: The archived 24,000-game study on Valley and Test Basin. Current opening rules differ.
---
# How we check the rules

## What can the council justify? · v5

You can be right about Marta and still have a weak case. Suppose you believe Elsi saw her at the mill. Citing Elsi alone leaves the council with two conflicting accounts. If the register confirms the alibi and you cite both sources, the council can defend clearing Marta.

The [Rust rule](https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/crates/mechanics/src/council.rs#L20-L34) takes the register finding, your verdict and which sources you cited. Three Lean theorems cover every combination of those inputs in the [Aeneas translation](https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/lean/rust/TellMechanics.lean#L108-L152).

- [Clear Marta](https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/lean/rust/Refinement.lean#L125-L130) requires an alibi in the register and citations to Elsi and the register.
- [Support the charge](https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/lean/rust/Refinement.lean#L118-L123) requires an identification in the register and citations to Konrad and the register.
- [Keep the inquiry open](https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/lean/rust/Refinement.lean#L132-L137) has support exactly when the watch has no entry or the entry records passage alone. Leaving a conclusive entry out of your citations cannot reopen the case.

These proofs establish when the evidence supports a verdict. They cannot establish who set the fire, whether the interface showed the right sources or whether a barrier would save Pine End. See the [recorded axiom report](https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/docs/evidence/rust-council-v5.txt#L14-L16) for this revision.

## What else can we check?

The checks below use the v4 rules as their reference. A proof covers a function and its inputs. A replay checks one sequence of decisions. A balance study compares strategies on a sample of games.
