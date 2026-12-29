# Tell roadmap after v4

**Milestone D is open. Can a first-time player use a clue to make a better decision?**

The [local game](running.md#play-in-the-browser) is playable through the final ballot.
[52,000 simulated games](strategy.md) show how automated players perform.
**The eight-player pilot has yet to start.** Keep the v4 rules fixed while we test
what people understand and whether investigation changes their defence.

## One playable setting

Focus the browser on **Kessel Glen**. First visits to solo open **One order left**. The Tell menu offers Learn, Investigate and Play. **Investigate** always opens [The Second Arrow](small-boards.md#the-second-arrow). Other maps, alternate rules and the shared modes stay under **Experiments**. Keep the existing Val d’Arven pilot reproducible through the practice seed controls there.

The [executable specification](executable-lessons.md) covers the three menu starts and both endings of One order left. Keep a reproducible path for every start and each council finding. When a new path is added, check the cost of the decision, the information available before committing and the result after rewinding.

Before featuring another setting, check whether a new player can start unaided, describe what an order would displace and explain the ending from the Journal. For The Second Arrow, record whether the player separates evidence of arson from evidence against Marta. Keep those observations separate from the v4 Valley study.

The [current story graph](story-scenes.md) reads authored accounts and relationships. A [second dispute](story-scenes.md#reuse-review) now exercises the same interpreter. Run the [courier observation sheet](demonstrator.md#first-time-player-observation-sheet) before offering the optional Inspector to new players. Check whether comparing the same verdict twice helps them explain independent support. With a separate group, try [One order left](demonstrator.md#one-order-left). Record whether players notice both jobs, discover the replay and explain how their choice affected Pine End and Marta’s case. Keep gameplay authority in Rust and require new scenes to replay without exposing future evidence.

## What to do next

| When | Action | Result to record |
|---|---|---|
| Now | [Run the first unaided session](playtests/pilot.md) before showing the worked example. | The player's intended order, the clue they noticed and what they actually did. |
| In parallel | [Prove the odds](#1-prove-the-response-calculations), beginning with `ranged_chance`. | The proof passes for the production formula and fails for a deliberately wrong one. |
| After replay checks | [Compare Close and Ranged](#2-find-out-what-a-close-order-costs) on fresh, matched days. | Keep or change the opening strategy for each map. |
| Then | [Isolate the value of signs](#do-signs-change-defence-beyond-locating-a-flare) while both policies retain warnings. | Which orders changed and whether those changes helped. |
| Review | [Decide whether D is complete](#decision-on-d). | Qualify the campaign, revise the pilot or collect missing evidence. |

## What each part of the interface should earn

A control should help the player make a decision, understand a consequence, or recover from a mistake. Review each new one against [the existing controls](play.md#where-to-look). Before adding a view, name the player’s question and what they can do with the answer.

For example, the footprints mark **where** someone walked. The Journal explains **what that supports** and which order revealed it. Orders shows **what investigating will cost**. A copy of the whole case in Orders would make the next move harder to find.

Use the [pilot](playtests/pilot.md#record-and-review) to check where players look first. If two panels answer the same question, keep the answer in one and link directly to it from the other. Keep costs and relevant risks beside any action that spends an order.

## Where we stand

| Milestone | Available today | What remains |
|---|---|---|
| A–C · Foundations | Deterministic rescue and deduction, hidden observations, replay and paired experiments. | Preserve v1–v5 journals. [Legacy parity](archive/baseline.md) remains unclaimed. |
| **D · Playable Valley** | Solo play, an offline game, a searchable guide, previews and branching from the Journal. | Establish response safety and observe people using evidence in play. |
| E · Complete Valley | A local three-day campaign with four opponent profiles. | Qualify recovery, disclosure and unaided completion before extending the season. |
| F · Further products | Local co-op, agent seats and experimental packs. | Decide separately on public multiplayer, rankings and standalone variants after solo qualification. |

See [current behavior](current.md) for what you can play. This roadmap updates the
[original delivery order](archive/2026-12-19-tell.md#delivery-order).
[Host and frontend work](#parallel-work) can continue while we evaluate D.

## Evidence for D

### 1. Prove the response calculations

The [direct proofs](formal-v2.md#direct-rust-proofs) cover 16 theorems about 12 production
functions, including council support, spending and the strict `roll < chance` comparison. The [practice lesson](executable-lessons.md)
checks two Close previews for one opening. The [176-day comparison](evidence/oracle-v4.txt)
uses exposures supplied by Rust. Neither establishes the general injury formula.

Resume [Task 2 of the response plan](superpowers/plans/2026-12-19-response-safety.md#task-2--prove-the-remaining-response-functions).
Translate `ranged_chance`, `downwind`, `risk` and `shift_risk` through Charon and Aeneas.
Prove successful return and agreement with Lean on legal inputs, including contact followed
by a possible wind shift. Keep caller tests for recall, exhaustion, changing wind and threshold equality.

Require a one-point error in Ranged odds to break the proof after regeneration. On clean
sources, record passing proofs, trace comparisons and v1–v5 replays. Document assumptions
about exposure, draws and update order. Investigate any changed historical outcome before
running the balance study.

### 2. Find out what a Close order costs

In [4,000 games](strategy.md#first-response-results), Ranged did better on level-2 fires
on both maps. At level 1, [Mixed](../crates/host/src/bots.rs) always opened Close, yet
Ranged did better on Valley. Test Basin was inconclusive.

[Compare three level-1 strategies](strategy.md#when-to-open-with-close) on fresh Trail days.
Compare Mixed (always Close) with always Ranged and a third policy that chooses Close
only at 65% flare risk. Track injuries, time to investigate and which later orders
become unavailable. Change the opening policy only if it meets the
[tactical criterion](#evidence-and-release-rules). Evaluate later uses of Close separately.

### 3. Observe eight first-time players

Follow the [pilot script](playtests/pilot.md) on one recorded build. Run two sessions per
player. Keep the first unaided. Capture intended and actual next orders, the clue cited,
feasible alternatives and every rescue or abandonment.

| Question | Target |
|---|---|
| Who finishes the first day unaided? | At least 6 of 8 |
| Who explains a plausible clue-driven change in either session? | At least 5 of 8 |
| Who understands that an innocent incident can occur on a day with an opponent? | At least 6 of 8 |

Count separately who saw a clue with a real follow-up choice and who changed a defensive
order. A changed ballot alone cannot establish tactical use. The fixed order of aids leaves
practice effects unresolved. Keep identifying material private. Publish aggregate counts
and anonymized examples only with permission.

### Do signs change defence beyond locating a flare?

In [48,000 games](strategy.md#main-results), informed play beat clue-blind play by
22.25–25.50 net tactical points with fewer casualties. The blind policy lost both signs
and flare warnings. [Repeat with warnings retained](strategy.md#the-value-of-signs)
to find out whether signs themselves improve defence.

### Decision on D

Record the build, pilot counts, observed decisions, paired results and unresolved risks.
**Advance to E** when the response calculations pass, the pilot meets all three targets
and observed defensive choices demonstrate a use of investigation supported by the experiments.
Keep unproven policy and forecast changes out of the candidate.

| If the evidence shows… | Next action |
|---|---|
| Too few players had a meaningful choice | Mark the result inconclusive. Review clue timing and available orders before repeating the pilot. |
| Players had options but misunderstood them | Revise the briefing or previews and retest. |
| Only flare warnings improved defence | Limit the claim to warning value. Revisit how signs could inform a later defensive order. |
| A proof or historical replay fails | Resolve the discrepancy and repeat the affected checks before using the results. |

## Parallel work

These improvements have their own acceptance tests. The Valley pilot can run on the
existing local game.

| Area | Working today | Next check |
|---|---|---|
| [Astrok game and guide](layers.md#browser-and-field-guide) | Live and offline solo, mobile controls, search and an executable lesson. | Confirm a full touch session on real phones. Extend the lesson to the decision between investigating and saving an order. |
| [Authorization](agent.md#delegate-investigations) | Optional Cedar/Dogwood worker through lo-pdp for a limited Solo investigator. | Check revocation, retries and the final permitted spend under contention before broadening roles. |
| [Room storage](../tools/serve.py) | SQLite commits the accepted command, grant spend and retry receipt together. | Extract the storage interface. Compare SQLite and Turso through `pyturso` at 1, 10, 100 and 1,000 concurrent rooms. Require identical per-room replay, authorization and receipts through crashes and retries. |
| [Release checks](../.github/workflows/check.yml) | [Verification](https://github.com/f1b0-gh/tell/actions/runs/50705403846) and [Pages](https://github.com/f1b0-gh/tell/actions/runs/50705403930) passed on 21 December 2026 for `f512d90`. [Stress and mutations](https://github.com/f1b0-gh/tell/actions/runs/52495758209) passed on 29 December for the same revision. | Check all three workflows on the release candidate. |

The [quiet-watch forecast](strategy.md#calibration-after-a-quiet-watch) also needs work.
In the 50–60% prediction band, actual opponent presence was 46–49%. Test calibration on
identical histories and report missed silent opponents before changing the default.

## After D · Qualify solo play before expanding E

1. **Three-day campaign.** On Valley and Test Basin, compare uninterrupted play with restart
   after each ballot and a retry during day rotation. Check defeat, final reveal, stale saves
   and rollback. Preserve hidden home and attention, crew fatigue and the exact replay head.
   Check responses, summaries and history for private attribution before the final ballot.
   Observe a new player completing the campaign without developer commands.
2. **Direct proofs.** Prioritize [attack selection](../crates/mechanics/src/opponent.rs)
   at zero and cumulative weight boundaries, then start and flare precedence over spread,
   then campaign disclosure. Retain a failing mutation for each proof. Test callers and
   storage independently. The longer-term target is one translated end-of-hour transition
   that agrees with Lean given the same state and addressed draws.
3. **Season design.** Use observed decisions to choose the first addition from
   [T13](archive/2026-12-19-tell.md#t13--deliver-in-four-playable-increments).
   Trial a consequential daily accusation, delayed liaison and additional incident types
   separately. Extend beyond three days only after carry, recovery and disclosure pass
   and extra days create new decisions. The long season, full role system and manual remain open.

## Evidence and release rules

- **Experiments.** Keep published samples for regression. Before a run, record the revision,
  pack digests, policies, subgroup definitions, primary comparison, stopping rule and disjoint
  seed ranges. Use at least 1,000 whole pairs per primary comparison and size smaller subgroups
  separately. Reject duplicate, missing or unreplayed pairs. Report wins, ties and losses by
  map and mode. Never tune on the evaluation set.
- **Tactical criterion.** Compare casualties, survival, settlement losses and lost terrain
  value in that order. Exclude ballots. Require the lower 95% paired bootstrap limit of
  (wins − losses) / all pairs to exceed zero with no increase in mean casualties. Rerun the
  Mixed, Blind and Saved comparisons before promoting a rules change.
- **Compatibility.** Follow the [gameplay layers](layers.md). Prove shared mechanics on
  explicit inputs and test scenario assembly, disclosure and replay across all six packs.
  Preserve v1–v5 fixtures and deterministic draw addresses. Give simulation rule changes a
  new version. Record policy and forecast changes separately. Keep [libara](../vendor/README.md)
  pinned until a deliberate upgrade passes the paired checks. Tell needs no Cyara dependency.
