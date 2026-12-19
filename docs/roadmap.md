# Tell roadmap after v4

**Next milestone · Make the first response trustworthy.** Prove the odds that players see, measure when Close is worth committing a crew member, and watch first-time players decide. Keep the v4 rules fixed for this work. The next decision is whether to change the policy, the interface, or the rules.

The [implementation status](current.md) and [gameplay layers](layers.md) describe what is in place. This roadmap updates the delivery order in the [original plan](superpowers/plans/2026-12-19-tell.md#delivery-order).

## Where a change belongs

- **Core.** Keep state changes, spending, observations, addressed draws and replay independent of maps and modes. Prove a primitive against its input and output contract once.
- **Mechanics.** Share response, detection, targeting and propagation rules. Verify each rule on its explicit inputs, including the boundary cases. Exercise combinations independently of the setting.
- **Scenarios.** Each pack selects rules and supplies data. Verify the construction of inputs, disclosures, resolution order and replay at this layer. Keep Valley as the human pilot. Regress all six packs, including Climate, before a release.

## Where we stand

| Original milestone | Evidence and remaining decision |
|---|---|
| A–C · Feasibility, rescue and deduction | A fresh engine, repeatable rescue days, sealed observations and paired controls are in place. [Legacy parity](baseline.md) remains unclaimed. |
| D · Playable valley | **Open.** In [48,000 games](strategy.md#main-results), informed play beat clue-blind play by 22.25–25.50 net tactical points with fewer casualties. No unassisted human sessions have been recorded. |
| E · Complete valley | Four profiles and a three-day campaign work locally. Save recovery, disclosure across days, seasonal decisions and first-player completion need release evidence. |
| F · Further products | Keep the local agent, co-op and other packs working. Public multiplayer, ranked play and standalone variants remain separate decisions after solo qualification. |

## Now · Finish the evidence for D

Start with the [response safety implementation plan](superpowers/plans/2026-12-19-response-safety.md). Prepare the experiment in parallel and run it once the replay checks pass. The human pilot can use the existing build immediately.

### 1. Prove the response calculations

The [direct Rust checks](formal-v2.md#direct-rust-proofs) include spending and the shared percent comparison. Changing strict comparison to include equality failed the proof after regeneration. The current [176-day comparison](evidence/oracle-v4.txt) also checks injuries, but Rust supplies the exposures. An error shared by exposure creation and trace export could survive that comparison.

- Translate the production Ranged chance, wind exposure, Close injury risk, and shift eligibility with Charon and Aeneas. Prove successful return and agreement with the Lean model on legal inputs.
- Keep the preview, commitment and resolution regressions for scout recall, exhaustion, changing wind and threshold equality. Extend the direct proof to the composition of contact and shift. Track the caller assumptions separately.
- Finish when regeneration, proofs, the trace comparison and v1–v4 replays all pass. Repeat the negative control on the Ranged formula. Publish the exact scope and assumptions. Any changed historical result requires investigation before a balance experiment.

### 2. Find out what a Close order costs

[Mixed](../crates/host/src/bots.rs), the informed policy, chose Close on all 738 level-1 days per map in the [4,000-game follow-up](strategy.md#first-response-results). Against Ranged, Close lost 5.96 net points on Valley and 0.27 on Test Basin. Only the Valley interval excluded zero. At level 2, both maps favored Ranged.

1. Extend [the opening experiment](../crates/host/src/bin/experiment.rs) and [paired analysis](../tools/experiment/opening.py). Record containment hour, survey opportunity, injury source and final tactical outcome. For each kit, shot or responder shortage, find the first later order that becomes legal when restoring that resource alone in a copy of the public view. Use `PlayerView::check`. Count days with no lost option. A lost option alone cannot explain a loss.
2. **Primary comparison.** On level-1 Valley Trail days, compare Mixed with a policy that opens Close only at 65% flare risk and otherwise opens Ranged. The hypothesis is that guaranteed containment preserves time to survey and protect a high-risk site. Include always opening Ranged as a control. Reuse Mixed’s exact Close order, including role and approach. Resume Mixed after one order. Reserve seeds `70000..72000` (end exclusive) for all three policies and repeat on Test Basin. Report each map separately. Keep the existing level-2 choice fixed.
3. **Later responses.** In a separate sample, fork the first post-opening decision with both responses legal for the same fire and only one shot left. Try each response, then resume Mixed. Count eligible days and report covered and uncovered fires separately. Treat small subgroups as exploratory.
4. **Decision.** Recommend the conditional opening only if it meets the tactical criterion below against both controls. Otherwise recommend Ranged if it meets that criterion against Mixed. In all other cases retain Mixed. Require replication before generalizing across maps. If Close only helps later, explain its reserve role. If no tested condition favors it, propose one isolated change to its cost or effect for a new rules experiment.

### 3. Observe eight first-time players

Run the [pilot](playtests/pilot.md) on one recorded build, two sessions each. Keep the first session unaided. Capture intended and actual next orders, the clue cited, feasible alternatives and every rescue or abandonment. Store identifying material outside version control. Publish aggregate counts and anonymized examples only with permission.

Use the existing diagnostic targets. **6/8** finish the first day unaided, **5/8** explain a plausible evidence-driven change in either session, and **6/8** distinguish an innocent incident from an absent opponent. Report how many saw a clue with a real follow-up choice and how many actually changed a defensive order. A ballot change alone cannot establish tactical use.

If players lack opportunities, revisit clue timing and available orders. If they have options but misunderstand them, revise the briefing or previews and retest. Record an inconclusive result if too few players encounter a useful choice. The fixed order of aids leaves practice effects unresolved.

## Next · Separate deduction from flare detection

### Do signs change defence beyond locating a flare?

The Blind control discards both case evidence and warnings. Add a control to [the six-arm study](../tools/experiment/depth.py) that follows the same survey purchase rule as Mixed and keeps sightings, warnings and watch readings. Withhold weak signs, paid signs and zone leads from the forecast and order selection. Preserve the fact that the survey was purchased.

Count changed legal orders on identical public histories separately from full-day wins. Claim a tactical benefit from signs only if Mixed beats this control under the paired criterion below. Otherwise revisit later patrol choices before adding clue types.

### Can players trust a quiet watch?

The [v4 forecast](strategy.md#reading-the-opponent) estimated about 56% presence in the 50–60% band. Actual presence was 46–49%. Compare [the current forecast](../crates/host/src/forecast.rs) with a candidate that allows a deterred attempt to remain ready. Only a strike forces actual cooldown. Keep missing and quiet hours distinct. Use the same public histories, since changed orders can change whether an opponent ever strikes.

Require the upper 95% paired bootstrap limit for the change in Brier score to be below zero. Report calibration by band, group sizes and errors on absent, active and silent days. If fewer false calls come with more missed silent opponents, keep the default pending a documented trade-off. Then test changed orders in complete games.

### Decision on D

Record the human results, evidence for each tactical claim, unresolved risks and the decision to continue or revise. Advance to solo qualification when the response calculations pass, the pilot meets all three targets and observed defensive choices demonstrate a supported use of investigation. If only flare detection helps, narrow the claim and revisit how signs inform defence. Keep unproven policy and forecast changes out of the candidate. The three-day campaign remains available for local practice throughout.

## Then · Qualify solo play before expanding E

1. **Three-day release candidate.** Compare uninterrupted play with restart after each ballot and a retry during day rotation. Check defeat, final reveal, stale saves and rollback. Preserve hidden home and attention, crew fatigue and the exact replay head. Verify that responses, summaries and history reveal no private attribution before the final ballot. Include Valley and Test Basin. Observe a new player completing the campaign without developer commands.
2. **Next direct proofs.** Prioritize [attack selection](../crates/mechanics/src/opponent.rs) at zero and cumulative weight boundaries, then start and flare precedence over spread, then campaign disclosure. For each, connect the actual Rust function to Lean and retain a failing mutation. Test callers and storage independently. The longer-term target is one translated end-of-hour transition that agrees with Lean given the same state and addressed draws. Track outstanding assumptions in [proof coverage](formal-v2.md).
3. **Full season decision.** Use observed campaign decisions to choose the first addition from [T13](superpowers/plans/2026-12-19-tell.md#t13--deliver-in-four-playable-increments). Trial a consequential daily accusation, delayed liaison and additional incident types separately. Extend beyond three days only after carry, recovery and disclosure pass and extra days create new decisions. The long season, full role system and player manual remain open.

## Evidence and release rules

- **Experiments.** Keep published samples for regression. Before a new run, record the revision, pack digests, policies, subgroup definitions, primary comparison, stopping rule and disjoint seed ranges. Use at least 1,000 whole pairs per primary comparison and size smaller subgroups separately. Reject duplicate, missing or unreplayed pairs. Report wins, ties and losses by map and mode. Never tune on the evaluation set.
- **Tactical criterion.** Compare casualties, survival, settlement losses and lost terrain value in that order. Exclude ballots. Require the lower 95% paired bootstrap limit of (wins − losses) / all pairs to exceed zero with no increase in mean casualties. Rerun the Mixed, Blind and Saved comparisons before promoting a rules change.
- **Compatibility.** Keep v1–v4 replay fixtures and the deterministic draw addresses. Give simulation rule changes a new version. Identify policy and forecast changes separately in experiment records. Keep [libara](../vendor/README.md) pinned until a deliberate upgrade passes the paired checks. Tell needs no Cyara dependency.
- **Release infrastructure.** The [v4 GitHub run](https://github.com/f1b0-gh/tell/actions/runs/50485613549) stopped before any job started because of account billing or spending limits. Local work can continue. For release evidence, restore runner access and record passing native, browser, Rust proof and [stress](../.github/workflows/nightly.yml) runs for the candidate. Keep the local pilot unranked.
