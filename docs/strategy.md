# Strategic depth in Tell

## Evaluation plan

The [v3 study](archive/balance.md) found that Mixed bought the opening investigation every time. On Valley Trail, it called an opponent present on 534 of 664 absent days. The v4 questions are whether the opening depends on public circumstances, whether monitoring improves calibration and whether informed play retains a tactical advantage under adaptive targeting.

Use small development samples below seed 2000, then freeze rules and policies. Reserve seeds 60000 through 61999 for Valley and Test Basin in both Mystery and Trail. No tuning on evaluation results. Report each comparison separately.

- Compare Mixed against Blind and Saved with the existing paired ranking through lost value. Retain the primary criterion of a positive lower 95% paired bootstrap limit against Blind and no increase in mean casualties. Blind sees watch reports but ignores case signs, leads and warnings.
- Compare a forced opening survey and a policy skipping the opening survey under otherwise identical decisions. Report purchase frequency, response type, opportunities for later investigations, damage and survival by opening conditions. Check whether each response and each survey choice occurs on at least 10% of days. Record ties and avoid claiming superiority from action variety.
- Evaluate the presence estimate against the previous clue-only calculation on the very same public histories. Measure paired Brier differences, false accusations on absent days, missed opponents on active and silent days, and conditional calibration. The goal is lower Brier and fewer false accusations. A lower accusation rate alone is insufficient.
- Isolate target selection with the same weather, detector and player policy, switching only the adaptive targeting rule. Compare opponent activity and impact. Keep this comparison separate from evidence masking.

## First response follow-up

The main comparison counts opening responses but does not force one. To check whether the difference matters, reserve seeds 62000 through 62999 on the two Trail maps for an additional comparison. Force exactly one Close order using the lowest immediate injury and then lowest shift risk, breaking ties in menu order, or one Ranged order. Continue both with Mixed and verify both replays. Compare Close against Ranged separately by initial intensity with the same tactical ranking and bootstrap. Keep this exploratory comparison separate from the main study.

## Playing the new rules

On Valley, Test Basin, Wildfire and Climate, a new Mystery or Trail day uses v4. Journals through v3 retain their original rules, including after a fork or a new campaign day. Rescue, Quiet, Network and Frontier retain the earlier rules.

- Dawn independently samples a level-2 fire one day in four and a flare chance of 5%, 35% or 65% with equal probability. Both are public. A Close order reduces intensity by one. One successful Ranged order clears either level.
- The opening flare resolves at the end of hour 2. Surveying case 0 costs one order after containment. It gives a clue, checks three sites and marks one possible landing. A barrier there costs a second order. On Valley Trail try seed 3 for a low risk, 10 for high risk, or 4 for a level-2 fire. Later eligible cases use 35% and flare two hours after ignition, through hour 11.
- A patrol listens now. A deployed lookout listens from the following hour while active. Any combination gives one reading at the end of each monitored hour through hour 11. The chance of a signal is 80% on an attempted attack, including a deterred one, and 5% otherwise. A quiet reading is evidence. Missing observations contribute no likelihood.
- The opponent now prefers exposed approaches. Cells within one step of the post get 12 times their normal weight, or three times if protected. Elsewhere an unguarded settlement gets six times its normal weight. An unguarded cell adjacent to an unguarded settlement gets twice its normal weight. The first matching rule applies after visibility and profile effects, with the result capped at 255. A zero weight stays zero. Independent attacks can still hit a barrier.

[Mixed](../crates/host/src/bots.rs) addresses immediate hazards before considering a survey. It needs at least two orders. For the opening, the uniform rotation gives each of the five public approaches the same marginal landing probability. Mixed uses libara to value avoidable harm, discounting blocked or visibly occupied sites, and buys the survey when the expected gain exceeds twice the value of the best alternative order. The estimate ignores possible later changes in occupancy. Later timely investigations keep the earlier rule. The policy also values a lookout and a first useful patrol when no one is listening.

[The forecast](../crates/host/src/forecast.rs) tracks one absent state and ready and resting states for each of four profiles. It uses public readiness rates, advances through unmonitored hours, applies the detector likelihood at watched hours and normalizes to 10,000 basis points with the pinned libara package. Signs and signals can describe the same incident. To limit double counting, the weight on the signs-only estimate is reduced by 1/16 per monitored hour in favor of the original prior. This is a heuristic. A deterred attempt is treated like a strike in the forecast’s cooldown model, while only a strike actually forces a rest.

## Main results

[The machine-readable evidence](evidence/depth-v4.jsonl) covers **48,000 verified games** with 2,481,698 commands including ballots. Each row below has 2,000 seed pairs per comparison. The four settings share seeds. They should be interpreted separately. The ranking compares casualties first, then survival, settlement losses and lost terrain value. Ballot points are excluded. Net wins are wins minus losses divided by all pairs, including ties. Brackets give 95% percentile intervals from 2,000 bootstrap resamples of whole pairs with seed 43817. These are individual intervals without adjustment for multiple comparisons.

| Map and mode | Mixed vs Blind wins / ties / losses | Net vs Blind, points | Net vs Saved, points | Mean casualty change vs Blind | Mixed survived |
|---|---:|---:|---:|---:|---:|
| Valley Mystery | 924 / 640 / 436 | +24.40 [20.95, 27.70] | +11.95 [8.00, 15.90] | −0.139 | 1,865 |
| Test Basin Mystery | 903 / 704 / 393 | +25.50 [22.20, 28.90] | +16.45 [12.80, 20.20] | −0.130 | 1,959 |
| Valley Trail | 871 / 703 / 426 | +22.25 [19.00, 25.75] | +10.20 [6.40, 14.10] | −0.105 | 1,871 |
| Test Basin Trail | 851 / 755 / 394 | +22.85 [19.55, 26.15] | +14.75 [11.15, 18.45] | −0.090 | 1,946 |

All four comparisons meet the primary criterion. Blind uses the same purchase rule and discards case evidence and warnings. It retains public survey sightings and watch readings. Saved uses free signs and monitors but skips paid investigations. The policies can diverge after a different order. These comparisons measure play over a full day.

### When does investigation help?

Mixed opened with Close on 1,488 days and Ranged on 512 in each setting. It purchased 1,312 or 1,313 opening surveys, exceeding the 10% threshold for each choice. It skipped all 675 low-risk surveys. At 35% it purchased 641 of 646, and at 65% it purchased 671 or 672 of 679. The choices are strongly predicted by intensity and risk. The counts alone say little about alternative strategies under identical conditions.

The table compares taking the first eligible opening survey against skipping it. Both policies still respond to urgent threats first. The survey policy actually bought it on 1,981–1,983 of 2,000 days. Later investigations follow the same rule for both policies.

| Map and mode | 5% net points | 35% net points | 65% net points | Later cases handled / surveyed / timely warnings for Mixed |
|---|---:|---:|---:|---:|
| Valley Mystery | −5.93 | +15.17 | +29.31 | 5,976 / 4,061 / 2,601 |
| Test Basin Mystery | −2.22 | +13.31 | +33.43 | 6,386 / 4,534 / 2,715 |
| Valley Trail | −2.07 | +10.84 | +27.25 | 5,920 / 4,033 / 2,608 |
| Test Basin Trail | −3.70 | +13.47 | +25.18 | 6,353 / 4,522 / 2,763 |

At 35% and 65%, all four intervals favor surveying. Every 5% interval includes zero. Skipping at low risk saves orders, but the tactical improvement over taking every eligible survey remains uncertain. Mixed beat skipping the survey entirely by 12.75–15.65 net points. Its advantage over always surveying was 0.70–2.00 points with all four intervals crossing zero.

The aggregate file includes survival counts and lost value by risk. Each entry below gives days survived and total lost terrain value. The three columns contain 675, 646 and 679 days respectively. These are descriptive totals for Mixed. The paired comparisons above isolate the policy change within each group.

| Map and mode | 5% survived / lost value | 35% survived / lost value | 65% survived / lost value |
|---|---:|---:|---:|
| Valley Mystery | 642 / 24,185 | 600 / 23,275 | 623 / 23,306 |
| Test Basin Mystery | 666 / 19,417 | 628 / 18,998 | 665 / 18,743 |
| Valley Trail | 641 / 24,138 | 606 / 23,063 | 624 / 22,744 |
| Test Basin Trail | 661 / 19,080 | 624 / 18,651 | 661 / 18,332 |

### Reading the opponent

Both forecasts below use identical Mixed histories. Brier is the sum of squared errors across absent and present, from zero to two. Lower is better. A presence estimate strictly above 50% is an accusation. Active means at least one hostile start. Silent includes a present opponent who waited or was deterred every time. Each pair of counts shows signs alone followed by signs and monitoring.

| Map and mode | Brier before → after | Paired change [95% interval] | False calls / 644 absent | Missed active | Missed silent |
|---|---:|---:|---:|---:|---:|
| Valley Mystery | .385 → .257 | −.128 [−.147, −.109] | 601 → 253 | 61 → 89 of 1,294 | 4 → 43 of 62 |
| Test Basin Mystery | .387 → .254 | −.133 [−.152, −.115] | 593 → 260 | 74 → 77 of 1,295 | 3 → 42 of 61 |
| Valley Trail | .381 → .250 | −.131 [−.150, −.111] | 527 → 245 | 128 → 99 of 1,210 | 24 → 42 of 146 |
| Test Basin Trail | .378 → .250 | −.128 [−.147, −.108] | 524 → 249 | 101 → 88 of 1,221 | 24 → 43 of 135 |

Monitoring improved the aggregate scores and reduced false accusations in every setting. It missed more silent opponents everywhere and more active opponents in Mystery. The evidence includes deciles as observation count, sum of predicted basis points and actual present count, plus positive calls and group sizes. In all four settings, forecasts between 50% and 60% averaged 55.7–56.1% while actual presence was only 46.4–48.6%. Forecasts in the highest decile averaged 96.0–96.4%, with observed presence of 96.4–96.9%. Improving the uncertain middle and the model of deterrence remains open.

### Adaptive pressure

The fixed-target control uses v3 targeting within a v4 game. Both opponents retain their original profiles and visibility effects. The public planning model knows which targeting rule applies. A different target can change later decisions and available cells.

| Map and mode | Active days fixed → adaptive | Survival fixed → adaptive | Mean casualty change [95% interval] | Net wins of Mixed against adaptive vs fixed, points |
|---|---:|---:|---:|---:|
| Valley Mystery | 1,295 → 1,294 | 1,912 → 1,865 | +.092 [.059, .124] | −2.25 |
| Test Basin Mystery | 1,297 → 1,295 | 1,974 → 1,959 | +.019 [−.003, .040] | +4.10 |
| Valley Trail | 1,232 → 1,210 | 1,900 → 1,871 | +.057 [.024, .090] | +.75 |
| Test Basin Trail | 1,226 → 1,221 | 1,962 → 1,946 | +.028 [.007, .053] | +2.20 |

Adaptive targeting increased mean casualties and reduced survival in all four settings. Its effect on net tactical wins was mixed. A small number of costly defeats can coexist with more pairwise wins. Even with this pressure, Mixed survived 93.25–97.95% of days. This is still a strong policy against scripted opponents. Human difficulty and learnability remain unmeasured.

## First response results

The [4,000 additional games](evidence/opening-v4.jsonl) show why response diversity alone is an incomplete balance test. On both maps Mixed chose Close at level 1 and Ranged at level 2 on every sampled day. Forcing the opposite order measures the consequence of that first decision with the rest of the policy held fixed.

| Trail map and intensity | Close wins / ties / losses against Ranged | Close net points [95% interval] | Mean casualty change |
|---|---:|---:|---:|
| Valley 1 | 171 / 352 / 215 | −5.96 [−10.98, −0.54] | +.020 |
| Test Basin 1 | 171 / 394 / 173 | −.27 [−5.42, 4.47] | −.024 |
| Valley 2 | 79 / 63 / 120 | −15.65 [−25.95, −4.96] | +.168 |
| Test Basin 2 | 71 / 79 / 112 | −15.65 [−25.57, −5.73] | +.156 |

At level 2, using Ranged first reduced casualties and won more often on both maps. At level 1, Close often cleared the cell safely but won less frequently than Ranged on Valley. Test Basin had no clear advantage either way. These results do not establish an opening condition where Close is superior. A future study should measure the value of retaining a close kit, a ranged shot and a crew commitment across later turns. Reserve new seeds before changing the policy.

## Reproduction

The study code and production rules are in revision `7d87f3c2bfd9`. Run from the root with Bash, uv and the pinned Rust compiler. The analyzer rejects duplicate, incomplete or unverified groups. The evidence files contain aggregates. No SQLite rooms or private play histories are needed.

```sh
set -eo pipefail
uv run --locked python -B tools/experiment/test_depth.py
tools/experiment/depth.sh 60000..62000 | cmp - docs/evidence/depth-v4.jsonl
for pack in valley test-basin; do
    cargo run --quiet --locked --release --bin experiment -- "$pack" trail 62000..63000 --opening |
        uv run --locked python -B tools/experiment/opening.py 62000..63000
done | cmp - docs/evidence/opening-v4.jsonl
```

The six-arm evaluation ran on the frozen rules before the pure Rust functions for the Aeneas proofs were extracted. The later change separated evaluation of the same public flags and addressed rolls from the code that gathers them. An independent check compared all six result rows byte for byte before and after the refactor for seeds 0 through 95 in each of the four settings. All 2,304 rows matched. The first-response study used the extracted functions.

## Planned experiments for milestone D

These are proposed comparisons under the [v4 roadmap](roadmap.md#decision-on-d).
The results above come from earlier samples. Prepare the analysis on development data.
Run the fresh comparisons once the [response and replay checks](roadmap.md#1-prove-the-response-calculations)
pass. Keep v4 rules, pack digests and addressed draws fixed across policies.

### When to open with Close

**Primary question.** At level 1, does guaranteed containment at high flare risk leave
enough time to investigate and protect the site to justify the cost of Close?

| Trail opening policy | 5% flare risk | 35% | 65% |
|---|---|---|---|
| Current Mixed | Close | Close | Close |
| Conditional | Ranged | Ranged | Close |
| Ranged control | Ranged | Ranged | Ranged |

- Reserve seeds `70000..72000` (end exclusive) for all three policies on Valley and Test Basin.
  Compare level-1 openings by map, with Valley primary. Reuse Mixed's exact Close role and
  approach. Resume Mixed after one order. Keep the level-2 choice fixed.
- Extend [the experiment](../crates/host/src/bin/experiment.rs) and [paired analysis](../tools/experiment/opening.py).
  Record containment hour, survey opportunity, injury source and final tactical outcome.
  Restore one kit, shot or responder at a time in a copy of the public view. Use
  `PlayerView::check` to find the first later order that becomes legal. Include days with
  no lost option. A lost option alone cannot explain a loss.
- In a separate sample, fork the first later decision with one shot left and both responses
  legal for the same fire. Try each, then resume Mixed. Report eligible days and separate
  covered and uncovered fires. Treat small subgroups as exploratory.

**Policy decision.** Use the [tactical criterion](roadmap.md#evidence-and-release-rules). Recommend
the conditional opening only if it beats both controls. Otherwise recommend Ranged if it
beats Mixed. In all other cases retain Mixed. Require replication before generalizing across
maps. If Close only helps later, explain when to reserve it. If no tested condition favors
it, propose one isolated change to its cost or effect for a new rules experiment.

### The value of signs

In [48,000 games](#main-results), Mixed beat Blind by 22.25–25.50 net tactical
points with fewer casualties. Blind discards both case evidence and warnings. To isolate
the effect of signs, add a control to [the study](../tools/experiment/depth.py) that uses
Mixed's survey purchase rule and retains purchases, sightings, warnings and watch readings.
Withhold weak signs, paid signs and zone leads from its forecast and orders.

Count changed legal orders on identical public histories separately from full-day wins.
Claim a tactical benefit from signs only if Mixed beats this control under the paired
criterion. Otherwise revisit later patrol choices before adding clue types.

### Calibration after a quiet watch

The [v4 forecast](#reading-the-opponent) estimated about 56% presence in the
50–60% band. Actual presence was 46–49%. Compare [the current forecast](../crates/host/src/forecast.rs)
with a candidate that allows a deterred attempt to remain ready. Only a strike forces
cooldown. Distinguish missing and quiet hours. Compare identical public histories before
testing changed orders in complete games.

Require the upper 95% paired bootstrap limit for the change in Brier score to be below
zero. Report calibration by band, group sizes and errors on absent, active and silent days.
If fewer false calls come with more missed silent opponents, keep the default pending a
documented trade-off.
