# Tell design review

19 December 2026 · [Original design](../Tell%20%E2%80%94%20design%20document.md) · [Screen archive](../Tell%20%E2%80%94%20%C3%A9cran%20de%20jeu%20par%20th%C3%A8me-project.zip) · [Implementation plan](superpowers/plans/2026-12-19-tell.md)

## Recommendation

**Build a playable investigation in Val d’Arven first.** The most promising moment is having one order left, a fire under control and two exposed villages. Do you investigate the fire, guard the pass, or keep a scout with the bucket chain? Next hour, you should be able to explain what the evidence changed about your choice. At dusk, the game should show what that choice actually did.

The design is ready for that experiment. It is too early to promise a reusable five-theme engine or a benchmark of agent reasoning. The biggest risk is that a competent player can ignore the culprit and win by extinguishing every visible fire as fast as possible. Make that strategy the opponent to beat in testing.

The [Kessel exercise](tell-rules-v0.md#play-this-decision-on-paper-first) gives a concrete counterexample. With one order, a physical trace makes guarding the pass preferable to protecting the farm. With **two** orders, protecting both saves about **1.89** expected loss units. Spending the first order on a clue and the second on the better response saves only **1.04**. This constructed example isolates immediate damage. It shows why demonstrating a useful clue also requires testing whether it was worth buying.

Preserve three commitments through every cut in scope. Innocent explanations must be plausible, deploying a defence must change what an adversary can profitably do, and a replay must reconstruct both what happened and what each player could know at the time.

### Evidence and limits

I reviewed the supplied 529-line design, inspected the ZIP and ran all five artboards in Chrome. The GitHub repository had no branch, issues or pull requests when checked. The local ZIP contains five HTML files, a canvas description, a README and a browser runtime. It contains no Rust simulation, Lean project, journal fixtures or DST results. The design refers to a separate Drone Commander archive. Reuse and parity remain unverified. The calculations below are direct consequences of the stated rules under explicit assumptions. No gameplay or balance results are claimed.

## Decisions that change whether the game works

### 1. Give evidence a use before the day ends

**Blocker for playtesting** · Design lines 47–53, 114–153, 192–206

Investigation costs an order and only works after an incident is handled. The player has already made the urgent decision. If the next start has little relation to this one, a clue merely earns end-screen points. A gauge saying “55% Someone” can make this worse by finishing the reasoning for the player.

Use two opening situations with the same public facts. In one, a forge accident and a wind-driven fire coincide. In the other, someone is testing the Kessel pass. Give the player time to act again. A clue should alter the relative value of **two named, affordable orders**. Show the observed fact, its time, its plausible explanations and how the risk estimate changed. Hide the advice by default during the first unaided playtest. Compare decisions when that clue is present, absent and shuffled.

Separate the questions the player is answering.

| Question | Unit of judgement | Failure if merged |
|---|---|---|
| What started this fire? | One observed incident family | A fire spreading across seven cells buys seven guesses and seven clues. |
| Is anyone acting against us? | One day in solo, one persistent threat in a season | A natural fire falsely clears a rival who waited. |
| Who is it and where are they operating? | One profile and one defined zone | The player can accuse an opportunist who has no defined home or target. |

Make “none” an explicit hypothesis. An adversary who waits and an absent adversary can generate identical days. A player should be able to report uncertainty. Use forecast quality across games to judge reasoning. Reveal the truth only after answers are locked. In a season, even a daily correctness bonus can disclose the continuing adversary.

### 2. Fix the day boundary and the unit of spread

**Blocker for a reproducible engine** · Lines 59–85, 190–194, 285–295

A quiet board can terminate the game while future starts are still possible. Conversely, an incident born at the end of hour 12 gives the player no chance to act. A hidden lone fire could even be detected by checking whether the game continues. Give the day twelve action windows, schedule new starts through the end of hour 11, and resolve outstanding effects at dusk. Keep the two immediate defeat conditions. Play the quiet hours as opportunities to reposition, rest or investigate.

The design equates an incident with a cell. It also asks for immutable origin, clues after clearance and attribution for every incident. Give each independent start a persistent case record and each active cell its own intensity and age. Spread copies the case reference. Keep a record after clearance. Specify who wins when two fronts reach a cell, when a newly lit cell first spreads, and whether a pass carries a wind bonus. Otherwise equally plausible implementations disagree from turn one.

### 3. Check how much time is left for deduction

**Blocker for balance** · Lines 29–43, 73–85, 163–185

The following are small, reproducible stress cases. They are deliberately local. A whole map has boundaries, overlap, barriers, scouting gaps and different terrain.

| Case | Calculation | Consequence |
|---|---|---|
| Perfectly deployed scouts | Two radius-1 footprints and one radius-2 footprint cover at most 7 + 7 + 19 = 33 of 127 cells, about 26%, before overlap. | Provide coarse reports from inhabited zones. Without a cue, players may spend orders searching blank terrain. |
| One independent 1% start source on 127 eligible cells | Mean 1.27 starts per roll. Probability of no starts is 0.99¹²⁷ ≈ 27.9%. | A seemingly modest per-cell number can flood the board or end a day early. Specify target starts per day before tuning rates. |
| One interior fire, six healthy neighbours, sensitivity 2, severity 1, wind 2 | Downwind 60%, upwind 20%, four at 30%. Mean 2 new cells. With independent rolls the chance of any spread is 1 − 0.4 × 0.8 × 0.7⁴ ≈ 92.3%. | One missed containment can occupy most of the next five orders. Measure orders remaining after scouting and response. |
| Extreme inputs | If severity ranges from 0 to 3, spread ranges from −10% to 105%. Cover can also drive injury risk below zero. | Bound severity, use signed intermediate values and clamp once before rolling. |

Run the published spread rule unchanged apart from bounds first. Compare it with a lower-rate configuration on the same starts and weather. If most players never get a meaningful investigation, change the workload before adding clues or increasing the score bonus.

### 4. Repair the crew dilemma and the meaning of safety

**Blocker for scoring** · Lines 159–185, 196–206, 295

The text says waiting protects the crew. With a rested responder, no disruption, constant downwind strength 2 and no cover, going from intensity 1 to 3 moves ranged success from 75% to 45% and close-contact injury risk from 20% to 40%. Time alone makes both outcomes worse. **Waiting for cover** is meaningful if you can see a scout arriving or an expected wind change. Show the risk now, the effect of cover, the guaranteed reduction versus the consumable roll, and the separate exposure to a wind shift. Do not silently use the neighbouring scout in the mockup as overhead cover.

“Heaviest penalty” does not guarantee safety. A large enough collection of other rewards can outweigh it. A strict safety-first ranking has the opposite problem. Losing the valley with zero injuries can outrank saving it with one injury. And ordering completed results cannot prove that a risky choice was irrational before the die was rolled.

For the first experiment, keep a separate win/loss outcome and rank by injuries first even across outcomes, then survival, village losses, weighted losses and attribution. Show the ordering openly. Test an always-retreat policy. If abandoning the valley wins the leaderboard, revisit the absolute rule with playtest evidence before ranking anyone. The alternative of ranking survival first explicitly weakens the guarantee. The [proposed rules](tell-rules-v0.md) make this trade-off testable.

### 5. Show a player what a patrol changed

**High priority for the first adversary** · Lines 89–121, 141–148

The proposed utility rule explains how the opponent picks a cell. It leaves out the defender’s prediction under uncertain opponent motives. A defender needs a distribution over actions, including waiting, conditional on what the deployment reveals. That distinction is central to the [sequential model in Ríos Insua, Rios and Banks, section 5.2](https://gwern.net/doc/statistics/decision/2009-insua.pdf#page=8). Describe the initial weighted policy as ARA-inspired. Give the stronger claim a test by comparing predicted action frequencies with held-out observed ones under interventions.

There are three traps in the proposed model.

* A threshold applied to the best cell still permits sampling a weak positive cell. A high-utility target can be overwhelmed by 100 poor alternatives. Define eligibility and the distribution separately.
* Lowering one cell’s weight transfers probability to **all** other positive cells. Local displacement requires local candidates, travel costs or a zone choice. Prove it in a small map before claiming it in the manual.
* A “rare” opportunist with a perpetually attractive cell strikes every hour. Give it a readiness rule. Track absent, waiting, deterred and acted separately in the private trace. Only expose permitted consequences.

At dusk, replay one decision with the actual patrol and its removal, holding the other inputs fixed. Show the change in probabilities and any remaining uncertainty. A weighted sample cannot establish that the patrol caused a particular fire. The local `../ara/crates/decision/README.md` offers a useful example of separating presence, willingness and success. Its one-shot solver and floating-point examples need no runtime dependency in Tell.

### 6. Define exactly what constitutes a leak

**Blocker for any agent or network test** · Lines 228–262, 285–302, 314–330, 381–390

Literal equality between different hidden worlds fails as soon as a visible fire appears in just one. Compare players with the **same permitted observation history**. Hold visible effects and public randomness fixed, vary private causes and compare complete outputs. Then run a positive test in which a permitted observation really does differ. A blank response would otherwise pass.

Offering “Build palisade” only on secretly healthy cells maps the fog without spending an order. The same disclosure can occur through a rejection reason, skipped incident numbers, a full-state fingerprint, a map tooltip, an accessibility label or response length. Require a current observation for a health-dependent order. Give stale observations an explicit time. Generate legal choices, previews and errors from the same public model. Treat traffic timing as a separate threat with a measured scope.

Public training seeds let a client reproduce hidden state. That is fine for practice. Ranked play requires a server that owns the seed, a restricted audit trail and delayed release. Reproducing a fingerprint checks consistency. It cannot certify what a player was sent, authenticate a submitter, rule out collusion or show that a model acted because of a message.

### 7. Make replay cover decisions and their order

**High priority for engine design** · Lines 228, 237–246, 283–302, 357–389

The five listed random phases omit setup, response, clues, condition shifts, interception and post damage. One extra draw for an investigation could move the next lightning strike. Version both the draw schedule and the encoding. Test that an extra information-only action leaves unrelated random inputs unchanged. Replaying a different theme, rule version or policy snapshot should produce a specific mismatch.

Simultaneous submissions conflict with a scripted opponent who sees this hour’s orders. Use simultaneous defender planning followed by an explicit adversary window. Document which deployment is visible at that boundary. For simultaneous competitive play, evaluate a lagged opponent model separately.

Preserve three records with different readers. The simulation history contains accepted commands and replay inputs. The restricted authorization history contains requests, denials, identities, grants, approvals and policy versions. The player journal contains only released events. A denial can be audited without modifying the simulation. A season reveal should never open private credentials or every team message.

### 8. Keep the verification claims narrow

**Before public claims** · Lines 241–262, 289–310, 318–390

| Technique | Useful evidence | What remains to test |
|---|---|---|
| Rust deterministic simulation testing (DST) | Many concrete sequences, replay regressions, paired seed comparisons | Human comprehension, untested traces and assumptions behind the generator |
| Lean | Theorems about specified transitions and state bounds | Whether Rust, pack loading, serialization and the host implement those transitions. Differential runs provide sampled evidence. |
| [Cedar SymCC](https://github.com/cedar-policy/cedar/blob/main/cedar-policy-symcc/README.md) | Typed request environments, denial, implication, equivalence and counterexamples | Whether the host binds a real seat to the correct principal and supplies truthful context on every endpoint |
| [Dogwood reference interpreter](https://github.com/dogwood-policy/dogwood/blob/main/README.md) | A trace oracle for named temporal policies | Order of concurrent actions, durability and recovery. Evaluate the [separate local engine](https://aws.amazon.com/blogs/opensource/introducing-the-dogwood-local-engine-temporal-governance-for-agent-actions/) only if needed. |
| Agent reports | Accuracy of forecasts made at fixed, comparable times | Selective reporting, priors, feedback leakage and operator behaviour. Keep conduct counts separate from forecast accuracy. |

The proposed HTTP 422 convention needs a transport adapter. Under the [MCP tools specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), a well-formed tool call rejected by game logic should give a sanitized tool execution error. Malformed protocol requests are a separate case. Untrusted messages must carry no authority. The game cannot guarantee what an external agent does with other tools.

## What the five screens reveal

The medieval screen establishes place, weather, the remaining budget and a specific location well. The first interaction should be selecting a threat and comparing responses. The current composition puts theory and history between the threat and its controls.

I loaded the exported pages in headless Chrome with the bundled runtime and external requests blocked. With fallback fonts, the first tactical button in `Main.dc.html` began around **y = 875** at both 1280 × 720 and 1440 × 900. At 390 × 844 it began around **y = 1457**. Only “End the hour” was fully visible initially at those sizes. Its click left the body text unchanged. There were no SVG descendants with a tab index. These are measurements of a static design export. Remeasure the implementation with final fonts.

| Artboard | Keep | Change before implementation |
|---|---|---|
| Medieval, `Main.dc.html` lines 33–80, 107–124 | The selected I3 fire, nearby S1, time-stamped clues and patrol hatching | Put remaining assets, response odds, exposure, cost, visibility change and legal orders beside selection. Surface Recall and Resupply. Distinguish forecast, observed incident, patrol and last-known information. Replace the fixed map description with a keyboard-accessible incident list. |
| Wildfire | The explicit 40% with cover versus 50% without | Explain the second roll separately. Two independent 40% exposures would mean 64% risk of at least one injury if both occur. |
| IT | The conflict between prevention and rollback | Four root-cause bars split the three-family model. Map subtypes to families and define the change-freeze interaction explicitly. |
| Military | Returning unit with an ambiguous failure | Its 30-turn clock, medic, battery and detection model require a compatibility ruleset before anyone can promise parity. |
| Planet | Time horizon, uncertainty and political motives | The 27 × 14 sampling grid, 20 turns, national objectives and negotiations need a separate prototype. The canvas claim that only the skin changes does not hold. |

Design the missing screens now on paper. The player needs dawn briefing with priors, consequence preview, hourly changes, an attribution ballot, a loss explanation and a debrief that can switch between “what I saw” and “what happened”. Use a symbol and text for incident type, with intensity separately readable. The risk map needs a legend and a time horizon. A recommended action should never disclose a hidden cause through asset selection.

## Scope decisions

| Design question | Recommended starting decision | Evidence that would change it |
|---|---|---|
| Twelve hours? | Keep twelve for the first day. Measure first useful clue and subsequent decisions. | If clues arrive too late, move reports earlier before testing a longer day. |
| How often is nobody responsible? | Publish one-third absence in the pilot. Test one-fifth separately. | Compare false accusations and missed threats against simple prior-only guesses, split by active and silent adversaries. |
| Military release? | Keep compatibility work private pending source, permission and parity evidence. Use a second minimal fixture pack from day one. | Review audience and release rights independently of engine neutrality. |
| Timer? | Ready-up for unranked co-op with a recorded host resolution for abandoned seats. | Set a ranked deadline from measured human completion times and test slow clients. |
| Name? | Keep Tell as a working title. | Check store, domain and trademark availability for intended markets before publication. No clearance assessment here. |

**Start with the small solo test.** Expand when first-time players can describe why a clue changed an order, can defend a “nobody” answer, and can trace a consequence in the debrief. If a clue-blind strategy does just as well, revise the relationship between evidence and future incidents before adding profiles, agent infrastructure or themes.
