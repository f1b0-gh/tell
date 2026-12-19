# Tell pilot rules and acceptance cases

This is a candidate ruleset for [the implementation plan](superpowers/plans/2026-12-19-tell.md). It resolves open choices in the [design](../Tell%20%E2%80%94%20design%20document.md) so two implementations can be compared. The original document remains unchanged. Numbers introduced here are playtest inputs. Keep them versioned and replace them when evidence warrants it.

## Play this decision on paper first

**The last order at Kessel.** You have put out the I3 fire. An investigator has reported a clue. One order remains. You can guard the pass or build a barrier at an observed, healthy farm. Tomorrow’s weather is irrelevant. The next hour is what matters.

This teaching fixture deliberately fixes readiness, alternative actions, downstream costs and observations. Compare expected additional loss with all crew and inhabited-zone outcomes tied. In a normal game, a start need not cost the full cell value.

* The farm has a 50% chance of receiving spread that would cost 2. Prevention removes this risk. Its zone is outside the opponent’s candidate area.
* If present, a ready opportunist chooses the pass (weight 4, loss 3) or the trail (weight 2, loss 1). Patrol drops the pass weight to zero and leaves the trail unchanged. The patrol benefit **conditional on presence** is (4/6 × 3 + 2/6 × 1) − 1 = 4/3.
* Without a clue the chance of presence is 2/3. Prevention saves 1 in expectation, patrol saves 8/9. After a credible trace, patrol can become the better order. A determined novice should be able to describe this without calculating fractions.

### Public evidence card

Use the following joint prior for **this opening only**. Six equally likely tickets encode the possibilities. The player knows the mix. The opening looks identical on all six tickets.

| Hidden opponent | Natural start | Accidental start | Adversarial start |
|---|---:|---:|---:|
| Absent | 1 | 1 | 0 |
| Opportunist | 1 | 1 | 2 |

Draw one clue per case from its origin row. Each row totals 100. The clue is the evidence, so avoid a second independent update for its narrative restatement.

| Origin | Weather signs | Workshop activity | Physical trace |
|---|---:|---:|---:|
| Natural | 60 | 30 | 10 |
| Accidental | 20 | 60 | 20 |
| Adversarial | 10 | 20 | 70 |

| Evidence | Origin weights after observing the clue, N / A / hostile | Chance someone is present | Expected patrol saving | Better order |
|---|---|---:|---:|---|
| None yet | 1 / 1 / 1 | 2/3 | 8/9 | Prevent |
| Weather signs | 60 / 20 / 10 | 5/9 | 20/27 | Prevent |
| Workshop activity | 30 / 60 / 20 | 13/22 | 26/33 | Prevent |
| Physical trace | 10 / 20 / 70 | 17/20 | 17/15 | Patrol |

For the trace, 70% is the probability that **this start** was hostile. The chance someone is present is 85% because the opponent may be present during an innocent fire. This is the distinction the interface must teach.

Ask for an order and a reason before revealing the clue, then again afterwards. Swap clue order between players. Never label the pass “correct” because the random draw hit it. On these assumptions, the trace occurs with probability 1/3 and is the only signal that reverses the order. The expected benefit of having the clue is just (1/3) × (17/15 − 1) = **2/45** loss units before paying for investigation. This example tests inference. It also exposes a weak incentive to spend a scarce order. In the full day, measure whether the clue informs several decisions, arrives during a lull or needs to come with containment.

**Now rewind one order.** Both defences are available and their effects are additive. With two orders, doing both saves 1 + 8/9 = **17/9**. Investigating and then making the best one-order choice saves 1 + 2/45 = **47/45**. The second policy gives up **38/45** in immediate expected protection. This comparison excludes attribution rewards and any use of the evidence in later hours. Try giving one weak clue on containment, reserving the paid action for a follow-up that changes a later deployment.

## One day in the valley

### Public map and setup

* Use axial coordinates in radius 6, ordered by increasing `(q,r)`. The centre is G7. The mockup’s I3 is `(2,-4)`. Neighbour directions in clockwise order on the screen are E, SE, SW, W, NW, NE with offsets `(1,0) (0,1) (-1,1) (-1,0) (0,-1) (1,-1)`. Direction means **toward**. A long link is an additional undirected edge for spread and adversary reach only. No wind adjustment across a link.
* Every cell belongs to exactly one named zone. Mark inhabited zones explicitly with one settlement cell each. A zone is lost when that cell is lost. Count each once. Start with the five village positions from the mockup, assigning other cells to the nearest settlement by hex distance with ties broken by settlement ID. A patrol covers one named zone. Show its boundary before confirming.
* Pilot terrain values, day severity, strength and disruption are integers 0–3. Start with severity 1, wind NE 2 and disruption 0. Take the next direction and strength from a validated scenario track, each changing by at most one step including direction wraparound. Show the next step as a forecast. Scripts provide tests. A later weather generator writes the same type of track to the private setup and releases only the permitted forecast.
* Four fit roles begin with zero fatigue and five orders. Two range-1 scouts and one range-2 lookout start at the post, endurance 8 each. Start with eight ranged and four close-contact uses, instant liaison, no barriers and one reported intensity-1 fire. In the introductory no-opponent scenario the fire is natural or accidental. For the teaching fixture use the six tickets above. Keep the introductory, teaching and randomized scenarios distinct.
* For the first stochastic workload, use natural probability `(2 × sensitivity + 2 × strength) / 10,000` per healthy cell. Accidental probability is 12 per 10,000 on healthy access cells in hours 3–9, halved by prevention, zero elsewhere. Draw these rates against 0–9,999. Count and report starts by source. Scale the rates after measuring quiet days. In paired tests keep weather and start rolls fixed.

Freeze this candidate terrain table for the first comparison. Cells with access ≥ 1 count as access points. All terrain is traversable except glaciers. Keep the pass link from the artboard between `(-6,2)` and `(4,-6)` open for spread even if a scout cannot stand on one end.

| Terrain | Sensitivity | Access | Value |
|---|---:|---:|---:|
| Forest | 2 | 1 | 1 |
| Pasture | 1 | 1 | 1 |
| Fields | 2 | 2 | 2 |
| Track | 1 | 3 | 1 |
| Village | 1 | 3 | 3 |
| Rock | 0 | 1 | 0 |
| Glacier | 0 | 0 | 0 |

### Actions and observations

Every listed order costs one. Ending the hour is free. Rejection changes no simulation byte, including random state, budget and journal position. Evaluate orders immediately in solo. Process a resulting defeat before accepting more orders.

| Order | Pilot behaviour | Visibility added |
|---|---|---:|
| Deploy, move | Deploy from base to a traversable cell within physical distance 3. Move one physical edge. A lookout relocation finishes next hour. | 3 in destination zone |
| Recall, resupply | Recall returns a unit to base at the next opening. Resupply at base resets endurance to 8. | 3 in departure zone for recall, base for resupply |
| Observe | Reveal the acting unit’s physical footprint for this hour. At hour opening a deployed linked lookout also reports new starts in range. | 2 at unit |
| Respond | Spend a matching use on a currently spotted active cell. Ranged rolls for clearance. Close contact reduces intensity by one, clears at zero and exposes one fit, uncommitted responder. | 4 ranged, 5 close |
| Prevent | One day-long barrier on a currently confirmed healthy cell without one. Blocks incoming spread. Natural and adversarial starts can still occur there. | 3 at cell |
| Patrol | Watch a named zone through this hour’s adversary decision. Repeating in the same zone this hour is invalid. | 8 in zone |
| Investigate | On first observed clearance of any cell of a case, allow one clue for that case, even after the map marker disappears. Requires a fit investigator. | 0 |
| Move post | One physical edge to a confirmed healthy traversable site with all units at base, none inbound or committed. Move base and docked units together. Add 15 fatigue to each fit member. | 0 |

Unit actions spend one endurance, plus one per hour away. Deduct to a floor of zero. Exhaustion forces free return on the next opening. Any unit can be recalled, including one at zero. An unavailable unit provides no cover. In the pilot, a working role gains 5 fatigue per order it performs, capped at 100. Assign unit movement to scouting, Observe and Patrol to observation, Respond and Prevent to logistics, Investigate to investigation. A close responder takes the role cost in place of logistics. A fit substitute can act without the specialist bonus except for investigation. Fatigue 80 removes the rested bonus, injury removes fitness. Reserve additional role bonuses for the complete valley.

At dawn and each opening, show the post and its physical neighbours, the current lookout footprint when linked, active settlements, and a coarse zone report of a new disturbance near a settlement (distance ≤ 2). A report alone gives no cell target. Keep other observations with timestamps and mark them stale after advancing. Give a case a player-local number only when first spotted. For the pilot, joining two observed cells into the same case is an explicit observation. Never show a hidden root coordinate, internal index or global count. At dusk solicit answers for observed cases only and report missed cases separately after reveal.

### Resolution and replay order

| Stage | Exact order for the pilot |
|---|---|
| Setup | Validate pack and rules version, select opponent and zone if any, create the opening case, publish the first observation. |
| Action window | Validate against the current view, then apply one command atomically. Use a separate deterministic draw for each ranged response or investigation. Save the pre-contact intensity, direction from the staging cell, cover and responder until safety resolves. Count the responder as committed for the hour. |
| Starts | On EndHour through hour 11, freeze the post-action board. Natural starts in cell order, then accidental starts on remaining eligible cells, then at most one adversary start. New starts reserve their cells. No fresh starts at dusk. |
| Spread | Only cases active after actions and before starts emit, including reduced cells still active. Test healthy unreserved targets without a barrier. Visit sources then targets in ascending ID. Collect successes before writing. Lowest source ID wins collisions. One hop at most. |
| Age | Age only that original active set. Each untreated resolution advances 1 → 2 → 3 → lost. Successful partial reduction skips that resolution’s ageing. A failed roll does not. Lost cells never reactivate. New starts and new spread cells enter at 1 for the next window. |
| Safety | In role order roll each close exposure under the old wind. Apply the forecast shift, then reroll each still-fit committed member downwind after a direction change. Use stored pre-contact intensity and cover. Remove injured crew immediately, once each. |
| Post and finish | Test surviving active cells and fresh starts. Distance ≤ 2 imposes a single next-hour alert. Distance ≤ 1, including the post itself, additionally removes the first fit role in stable role order for the day and one reserve use, ranged first, if available. Apply at most once per hour. Check defeat, then dusk. Otherwise expire watches, decay visibility, resolve returns and open the next hour. |

At hour 12 a final spread still represents damage. Count newly active cells as unresolved in the debrief. They cannot trigger an extra attribution question about a new root. Test whether a player can exploit dusk by ignoring remaining high-value cells. If that dominates, add a published unresolved-damage cost and version the scoring rule.

* Use signed intermediate arithmetic, then clamp percentages to 0–100. Roll in 0–99, success when strictly less. Spread is `10 × target sensitivity + 10 × severity + 15 × strength × downwind − 10 × upwind`. Use the exact wind edge and its opposite. With zero wind both direction modifiers vanish.
* Ranged success is `60 + 15 × rested − 10 × disruption − 15 × (intensity − 1)`. Close risk is `10 × (intensity − 1) + 10 × strength × downwind − 10 × covered`. Choose an adjacent traversable staging cell on close response. For crew exposure use a three-edge cone centred on the positive wind direction from the incident. This allows continued exposure after a one-step shift. Cover requires a linked scout directly over the incident. Preview both rolls separately.
* Track visibility per zone in 0–31, saturating on addition. At the end of the hour subtract 4 to a floor of zero. The watch flag expires before the next window. Budget is `1 + fit − alert` on opening. Zero fit or a third lost settlement immediately ends play in defeat. Count a role removed by post damage as unavailable for that day and as a casualty for safety ranking.

### Opponent and forecasts

The pilot picks no opponent with probability 1/3 and one opportunist otherwise. In the randomized scenario select its home zone uniformly among accessible zones. Eligible cells are healthy, accessible and in the home zone or a neighbouring zone by physical or open long edge. Restrict its inputs to an explicit opponent view. Whether a cell can be targeted is a deliberate piece of opponent information. No defender beliefs, future weather or unreleased orders are included.

1. Through hour 11, readiness is 1 in 4 unless the opponent acted in the previous hour, when it must wait. A forced-ready fixture bypasses this draw.
2. Score each candidate with `2 × value + access − visibility − memory`. Memory starts at zero. Threshold is zero. Weight equals positive surplus above threshold. No positive weight means wait. Use a single bounded draw over the integer sum in cell order. On weights 4 and 2, draws 0–3 select the first and 4–5 the second.
3. Record reasons, candidates and selected interval privately. Publish a decided attack only through normal observations. Give the player a human-only prediction that averages possible opponents and zones using **public** evidence, with explicit wait/absence mass. If a candidate depends on unknown occupancy, state the approximation. Never run the predictor against the private candidate list.
4. For fixed fixtures use exact joint weights from the card. For stochastic play start with an explicitly labelled heuristic based on published start rates and clue likelihoods. Normalize after each new clue using integer basis points, largest remainders then stable ID for ties. Reject packs with impossible clue tables. If every maintained hypothesis assigns zero probability to a received clue, report model mismatch and retain the prior. Test calibration before calling the forecast a posterior for the entire game.

### Scoring

At defeat or dusk freeze the visible case list. Lock a single ballot including an optional “unsure” per case and one day hypothesis (none or present in the pilot). Then release the solo explanation. Report safety, survival, losses, correct attributions and the presence call individually. Use a lexicographic comparison for the pilot, best first.

1. Fewer casualties, counting each role once for the day.
2. Survived, then fewer inhabited zones lost, then lower sum of lost-cell values.
3. More correct case calls, then correct day hypothesis. An abstention earns zero. Compare decision quality on matched scenarios and report detection coverage to expose selective avoidance.

Keep agent forecast error separate. A report names a checkpoint, subject and ordered class vector of non-negative integer basis points summing to 10,000. For each subject sum `(forecast − truth)²` over classes, with truth 10,000 in the true class and zero elsewhere. Retain the integer numerator over 100,000,000. Lower is better. A certain wrong answer scores 2, a 50/50 binary answer scores 0.5. Use checked wide sums. Average by subject type, then by game. Mark zero eligible cases as unavailable. Require the same checkpoints from all evaluated agents and record omissions.

## Minimum regression examples

| Test input | Observation to assert |
|---|---|
| Empty board after hour 1, legal start scripted for hour 4 | Hour 2 opens, start becomes actionable at hour 5. A quiet control reaches the hour-12 ballot. |
| Natural and accidental success on cell A, then two fronts compete for B | Natural owns A. Only the lower source ID owns B. Neither emits again this hour. Swapping the input vector order leaves the result unchanged. |
| Source intensity 3 beside a barrier and linked to an unprotected cell | The source gets its last spread attempt, the barrier holds, the link uses neutral wind, then the source is lost. |
| Cleared case returns to the same location via a new independent start | Preserve both histories with different IDs. Investigating the old one neither reveals the new one nor permits a second clue. |
| Rested role at fatigue 79 then 80, intensity 2, disruption 1 | Success thresholds 50 and 35. A roll of 50 fails the first. Each attempt spends one use. Base success uses fatigue before charging the action. |
| Two downwind contacts, one uninjured after first roll, direction changes | Re-evaluate positions under the new direction. Only still-fit members now downwind reroll. A linked adjacent scout grants no cover. |
| Two fires beside post with one reserve left, four fit crew and no other injury | Lose one reserve and one role. Next opening has three orders. Losing a third settlement on the same step takes precedence over dusk. |
| Hidden fire versus healthy cell outside sight | Same public identifiers, disabled prevention, error, budget and serialized view. A later authorized observation distinguishes the boards. |
| Perfectly quiet opponent versus none | Same outputs through the ballot if observation histories match. After solo lock show different answers and explain the wait. |
| More casualties but every other score field improved | The safer result still ranks higher. Report separately how often this ranks defeat over survival. |
