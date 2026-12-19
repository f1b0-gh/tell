---
type: Guide
locale: en
rules_versions: [4]
title: How we check the rules
description: See which results come from a proof, a replay or a sample of games.
source_revision: b67e2012861fe4e7a4b557c2ef473377574222e6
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

A direct proof covers a stated function and its inputs. A replay checks a particular sequence of decisions. A balance study compares strategies on a sample of games. Check the rules version before applying a result to your watch.
