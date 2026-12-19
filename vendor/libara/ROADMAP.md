# libara roadmap

**The first question is whether an observation changes the preferred action.** The second is whether it is worth paying for that observation while there is still time to act.

This checkout retains version 0.1.0 and adds a bounded implementation of L1–L6 to the original L0 API. The [library guide](README.md#games-uncertainty-and-limits) covers the limits. The [decision tests](tests/decisions.rs) run without either application.

| Stage | Implemented | Further evaluation |
|---|---|---|
| L1–L2 | Exact conditioning, actionable deadlines, missing reports, information price and ties | Validate likelihoods against the consuming application's data. |
| L3 | Per-signal beliefs, subjective responses, owner losses and consequence distributions | Review each host's treatment of absence and type frequencies. |
| L4–L5 | Bounded binary trees, perfect recall checks, contingent responses, scenario weights and regret | Compare forecasts with held-out decisions before using them to change a deployed policy. |
| L6 | Optional seeded paired simulation, checked arithmetic and finite reference tests | Measure peak stack on each target before enlarging the state space. |

The examples below define the acceptance criteria. The current CyARA comparison uses controlled layouts. Tell keeps its reviewed vendor pin. No change to either game's policy follows automatically from a library result.

## What belongs in the library

| Owner | Responsibility |
|---|---|
| libara | Probability mass, conditioning, expected loss, uncertainty, candidate policies and their values under stated assumptions |
| libara graph calculations | [Effective resistance](README.md#effective-resistance-on-a-small-graph) between two vertices of a supplied bounded graph |
| CyARA | Grants, receipts, campaign clocks, legal operations, role-specific evidence, verified effects and incident costs |
| Tell | Player visibility, legal orders, patrol effects, game state, damage rules and scoring priorities |

Applications supply the population, outcome order, observation model, time horizon and cost units. They decide whether an observation is available and which actions are legal. Keep I/O, credentials, wall clocks, storage, learned models and game rules in the host. A library result gives no authority to execute an action.

## L0 Current arithmetic

The [one-step comparison](src/lib.rs) uses unconditional forecasts totaling 10,000 basis points. The [weight functions](src/weights.rs) support stable largest-remainder normalization and an unrounded weighted loss ratio.

| Regression | Required result |
|---|---|
| [Withdrawal](tests/forecast.rs) | Expected loss falls from 22 to 14.2 per withdrawal. Fixed costs apply even when there is no attempt. |
| [Displacement](tests/forecast.rs) | Moving 2,000 basis points from a target costing 1 to one costing 6, with an additional fixed cost of 1, increases loss by 20,000 per 10,000 events. |
| [127 equal weights](tests/weights.rs) | The first 94 entries receive 79 basis points each and the other 33 receive 78. The total is exactly 10,000. |
| Rare event | A weight of 1 in 100,000 with a loss of 120,000 contributes 1.2 units even though the displayed probability can round to zero. |

Use the same loss schedule for both forecasts in `compare`. When the loss distribution within a category changes, compute each expectation from its own original weights and losses. A displayed probability shift alone cannot price that change.

## L1 Update beliefs from observations

**Deliverable.** A pure conditioning operation over a finite set of hypotheses. Start with fixed-size arrays. Accept nonnegative prior weights and a likelihood of the observed result under each hypothesis, expressed on a common scale. Return posterior weights, their total and the probability of the observation on the supplied scale. Permit a separate conversion to display probabilities.

1. Multiply corresponding prior weights and likelihoods using checked arithmetic. Preserve the unrounded posterior for the next update. Reduce by a common factor when exact. Return a typed error if a result still exceeds the supported range.
2. Distinguish invalid prior mass from a valid prior with no support for the observation. Never silently replace the latter with a uniform distribution. Validate the observation scale and reject likelihoods outside it.
3. Preserve a caller-provided observation ID in a replayable result or let the caller bind it to the result. The host tracks source, event time, receipt time and previous use. Apply each observation once. An earlier decision retains its original information set.
4. An unavailable observation leaves the prior unchanged. A negative reading supplies its own likelihood. If silence is informative, require an explicit likelihood of no report by the cutoff. Applying two correlated observations requires the conditional likelihood of the second given the first.

### Reference calculation

Use prior weights `[1, 4]` for an exposed and an unexposed state. A positive result has likelihoods `[8, 1]` on a scale of 10. The negative result has likelihoods `[2, 9]`.

| Result | Unnormalized posterior | Probability of result | Posterior exposure |
|---|---|---:|---:|
| Positive | [8, 4] | 12/50 | 2/3 |
| Negative | [2, 36] | 38/50 | 1/19 |
| No observation, independent of state | [1, 4] | Determined by the host | 1/5 |
| Report impossible in both states | [0, 0] | 0 | Undefined, return a typed error |

**Acceptance.** Averaging the two delivered posteriors weighted by their probabilities restores the prior. Common rescaling preserves the answer. Reordering hypotheses and their likelihoods together only reorders the result. Test an all-zero prior, impossible evidence, one certain state, overflow and repeated updates where intermediate display rounding would change the winner.

## L2 Value a decision and the option to observe

**Deliverable.** Evaluate feasible actions under one belief, then evaluate an observation with a contingent action for every possible result. Return each action's expected loss, all minimizers, the expected loss of the observation policy, net savings and break-even observation price. Allow the host to exclude an action after a deadline. An empty feasible set returns a distinct error.

For each observation, condition the prior and choose the least costly feasible action. Weight that minimum by the observation probability, sum across possible results and charge the observation cost once. Compare with the best feasible action without observation. Include an explicit fallback for a missing reading. If time passes while waiting, use the actions and consequences still available on that branch.

### Two checks by hand

Use a harmful outcome costing 100, prevention costing 8, a probe costing 1 and exposure probability 1/5. Prevention always works when available. Immediate inaction costs 20 in expectation.

- **Perfect information.** Prevent only in the exposed state. Total loss is `1 + 8/5 = 2.6`. The best uninformed action costs 8, so the net gain is 5.4 and the break-even probe price is 6.4.
- **Imperfect information.** Use the L1 likelihoods. Prevent after a positive result and wait after a negative result. Total loss is `1 + 0.24 × 8 + 0.04 × 100 = 6.92`. The break-even probe price is 2.08. If delivery by the last review has probability `d` and prevention remains possible without a report, the probe policy costs `9 − 2.08d`. It ties immediate prevention at `d = 25/52`.

### Independent example with two sites

Exactly one site will need attention. Site A has probability 0.6 and costs 10 if unprotected. Site B has probability 0.4 and costs 30. One team can protect either site at no extra cost. A perfect inspection costs 2. Assume the inspection does not move the risk.

| Choice | Expected loss |
|---|---:|
| Protect neither site | 18 |
| Protect A | 12 |
| Protect B | 6 |
| Inspect, then protect the indicated site | 2 |
| Inspect when travel time makes B unreachable after the inspection | 14 |

With enough time, inspection saves 4. If travel prevents a visit to B after inspection, protecting B immediately wins. The observation remains perfectly accurate in both cases.

**Acceptance.** Match the two-site calculation and the [CyARA sensor input](https://github.com/f1b0-gh/cyara/blob/main/crates/decision/examples/sensor.json). Test an uninformative free reading, a costly late reading, a response that has expired and an intervention that moves risk to a more expensive target.

## L3 Finite strategic choices

**Question.** How does an opponent respond when the decision is visible, concealed or made simultaneously?

- Represent an owner choice, a finite set of opponent types and a legal action set that includes abstention. Keep the opponent's subjective success estimates and utilities separate from the owner's outcome probabilities and losses.
- Start with a visible commitment and a best response by each type. Then group choices that produce the same signal. For simultaneous play, require the caller's prior over the other side's choice. Expose ties and the assumed tie rule explicitly.
- Return the probability of absence, abstention, each attempted action and each consequence. Preserve conditional and unconditional quantities. A probability of trying given presence cannot substitute for the unconditional probability of harm.

**Acceptance.** Match a hand-worked two-action example and the [CyARA withdrawal tests](https://github.com/f1b0-gh/cyara/blob/main/crates/decision/tests/withdrawal.rs). Reproduce the visible threshold `12/66` and the preference reversal at 19% presence under hidden policy. Permuting equivalent choices must preserve the tied set. Ineligible choices cannot win.

## L4 Bounded sequential decisions

**Question.** How should a decision change when another observation arrives?

1. With an explicitly fixed opponent policy, enumerate a small finite tree. Group hidden worlds by the complete observable history of the acting player. Start with wait, observe and intervene.
2. Compute continuation values backward. Return a policy indexed by observations and a trace of reachable branches, their mass, immediate cost and remaining loss. Histories that look identical to a player must lead to the same decision distribution.
3. Bound horizon, states, branches and working memory. Keep the default core usable without allocation. Evaluate caller-provided storage or a separate optional solver feature for larger trees. An exhausted bound must return an explicit incomplete result.

**Acceptance.** Check against independent exhaustive policy enumeration. Collapse the tree to one decision and recover L2. Move a report beyond a deadline and verify that earlier choices remain unchanged. Reject histories with impossible observations, inconsistent legal actions inside an information set or missing probability mass.

## L5 Adaptive opponents

**Question.** Is the preferred policy robust to uncertainty about the other player?

Begin with fixed behavior. Compute one best response and then a response to that updated policy. Allow a weighted mixture of opponent models and update model weights only from visible observations. State the assumed reasoning depth and stop condition. Reserve equilibrium claims for methods that can establish them.

Report expected loss, the preferred set, sensitivity to model weights and worst-case regret over the declared scenarios. Keep minimax regret an explicit alternative objective. Check a two-route case where closing a route changes the opponent's next action. Check a second case where identical visible histories prevent that change. Validate predictions on held-out episodes and compare with a fixed-policy baseline.

## L6 Simulation and assurance

Use exact small examples as references throughout L1–L5. Add optional sampling only when exact evaluation is too expensive. Reuse a sampled world across alternatives, including correlations among beliefs, costs and abilities. Record the generator, seed, draw count, policy revision and stopping criterion. Report paired sampling error separately from uncertainty in the supplied prior.

- Compare sampled estimates with exact answers across a fixed seed set using a tolerance justified by the reference variance. Preserve a failed seed for replay.
- Check mass conservation, loss bounds, ties, stable ordering, duplicate observations and overflow with exhaustive small arrays. Include the 127-cell case in resource measurements.
- Verify that optional sampling and serialization leave the default dependency-free `no_std` build and deterministic results unchanged. Document stack and workspace bounds for the tested sizes.

## Adoption and release checks

| Stage | CyARA | Tell or a standalone second example |
|---|---|---|
| L1 | Replay sensor readings through the new calculation alongside the current solver. | Update a public two-site forecast. Hidden game state cannot enter the input. |
| L2 | Match both sensor examples and compare direct-only and complete repair under stated costs. | Price an intervention with displacement and compare against enumeration of original target weights. |
| L3–L4 | Preserve the existing solver as a reference. Explain any changed recommendation before switching. | Reproduce an independent sequential game. Tell can keep its existing policy. |
| L5–L6 | Compare calibration and decisions on held-out layouts. | Evaluate public forecasts on held-out episodes before proposing any gameplay change. |

Ship changes additively. Run the [library checks](README.md#verify-the-library), test the packaged crate in isolation and record its digest. Verify each affected host resolves a single copy. CyARA uses an adjacent checkout. Tell pins a reviewed package and can compare it with the standalone sources. Change each consumer pin independently after reviewing the diff. Keep the previous pin and examples available for rollback.
