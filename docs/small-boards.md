# Learning on smaller boards

Follow the [browser setup](running.md#play-in-the-browser) once. Run `npm --prefix web start -- --port 8860` from the workspace root. Each link opens a separate solo game on this device. A first visit to solo opens **One order left**. **Investigate** opens The Second Arrow.

| Start | Board | What to try |
| --- | --- | --- |
| [One order left](http://127.0.0.1:8860/solo/#example=last-order) | Kessel Glen, 19 hexes, Trail seed 3477692 | Protect Pine End or check the gate register. Compare both endings. |
| [Learn](http://127.0.0.1:8860/solo/#example=glen) | Kessel Glen, 19 hexes, Trail seed 1 | Spend four orders and try another allocation. |
| [Investigate](http://127.0.0.1:8860/solo/#example=investigate) | Kessel Glen, 19 hexes, Trail seed 6 | Take over the watch in hour two. Compare the signal with the clues from the Watchtower. |
| [Play](http://127.0.0.1:8860/solo/#example=play) | Kessel Glen, 19 hexes, fresh Trail seed | Play a different day. An opponent might wait, strike or be absent. |

### Experiments

Open **Tell → Experiments** to choose a different map, scenario or practice seed. The live watch also offers campaign and co-op there. Saved games stay in the Tell menu. The [start catalog](../web/src/game/starts.json) controls the default, the featured openings and the optional shortcuts.

| Start | Board | What to try |
| --- | --- | --- |
| [Ridge Pass](http://127.0.0.1:8860/solo/#example=ridge) | 37 hexes, radius 3, Trail seed 4 | Explore an intensity-two fire. What is the value of a spare order? |
| [Val d’Arven](http://127.0.0.1:8860/solo/#example=valley-opening) | 127 hexes, radius 6, Trail seed 4 | Try the [verified preview lesson](http://127.0.0.1:8860/practice/). |

Disable field aids in the guide to hide the estimates.

## Take over the watch

**Investigate** starts with three commands already in the Journal. Your predecessor contained Pine Wood from C3, patrolled Pine End and ended the hour. The Rust host replays those commands before the browser saves the game. A signal suggests an attempt, but false alarms are possible. A separate fire at C3 cost the watch one crew member. You have two orders.

Try **Preview · Ranged C3**, then **Send ranged**. The first impression points toward lightning. Should you spend your last order investigating the Watchtower or protect another site? Compare the estimates in the Journal. At dusk, give a separate answer for each fire and for the presence of an opponent. The council cannot infer a culprit’s identity from a fire’s cause.

To compare the patrol with another choice, rewind to decision one and branch. All three openings preserve the seed on reload and on a branch. Choose **Play** again to draw a new day.

## The Second Arrow

This fictional dispute centres on Millford. The other settlements still need protection. In fresh solo Glen Trail games the messenger arrives only when the watch first reports a separate fire at the Watchtower in hour two. **Investigate** guarantees that opening. Ordinary days can have no dispute at all.

- **Hour two.** Konrad says he saw Marta set the fire. Elsi says Marta was with her in Millford. Compare their accounts in the Journal. Checking the fire for a clue and verifying someone’s account are separate orders.
- **Hour three.** Tap North Gate (D2) to preview the register. A runner costs one order. The courier leaves when you end the hour. You can let the register go. The game will never skip this choice with **Skip quiet hours**.
- **At dusk.** Mark the sources you want to cite. Clearing Marta releases her. Keeping the inquiry open leaves her under suspicion and holds an officer for a hearing. Supporting the charge sends her to a tribunal. These are one-day endings. They do not change the safety ranking or carry over into campaigns.
- **Afterwards.** Compare accuracy against justification, then use **Revisit the courier’s hour** to branch. Citations are an unsubmitted draft in the current tab. The locked ballot, its sources and its outcome survive a reload.

For two more cases, open **Tell → Experiments** and choose Solo, Kessel Glen, Trail and seed **11** or **87**. End the first two hours without giving orders, then check North Gate. Compare the records before deciding what you can support. Waiting exposes the valley, so try a branch that protects it too.

The [OKF scene](../packs/glen/story.md) contains spoilers. Its [graph](story-scenes.md) describes the accounts and which sources challenge or corroborate each other. Rust selects the public paragraphs and attaches actual decisions and citations. The [case](../crates/sim/src/council.rs) uses a separate draw domain. Only a hostile ignition at the tower can implicate Marta. On some days the record shows only passage through the gate. That leaves the accounts in conflict.

The table host starts these solo days with journal version 5. Earlier journals, other scenarios, co-op and campaigns retain their existing formats. A valid vote includes one cause per case and, only when the charge was made, the named subject and unique disclosed sources. Fabricated citations fail validation. An unsupported verdict is a playable choice. [Lean checks](formal-v2.md#direct-rust-proofs) the three justification rules against the translated Rust function.

## Try a decision twice

You lead the valley watch in the 14th-century Alps. In this fictional episode, Guillaume Tell has survived the apple shot. Gessler’s men accuse Tell’s friends of arson. The bell at Pine End rings at dawn. The village roofs are downwind of a fire in Pine Wood. Keep five villages safe until dusk. The council will ask what caused each fire and whether an arsonist was in the valley. Even if nobody set a fire deliberately, an arsonist could have been waiting.

1. Compare approaches from the watchtower (C3) and Pine End (E2). You can switch between the two without spending an order. Choose **Send crew** when ready.
2. Tap the amber footprints at Pine Wood (D3) to open the case in the Journal. They mark a trace of human activity. A passerby could have left it. Select **Investigate the fire** and compare the two estimates. Which clue changed your mind? The first fire can only be natural or accidental.
3. You now have two orders for three jobs. Protect the mill at Millford (A4), patrol North Gate (D2) to deter attacks, or send a scout to High Fold (B5) to observe later. Each costs one order.
4. When the orders run out, the map highlights the place you left uncovered. **Try another plan** returns to the warning in a separate game. **Start hour 2** refreshes your budget and opens the full controls. Revisit **Journal** for the evidence before reporting to the council.

## Hour two and beyond

The watch opens the usual controls in the same room. A green label on the map follows what you did at dawn. Tap it to preview an order and see its cost. Confirm it to spend the order, or choose another move. Tap the footprints at Pine Wood to review the case. On a phone, the map returns after each guided order. Select **Hide guide** to continue independently. During the opening, select **Skip guide**. The guide uses the engine’s public reports and legal previews.

| What you left uncovered | What to try in hour two | What to notice |
| --- | --- | --- |
| Millford | Deploy Scout 1 to A4, observe, then build if clear. | The clock marks old information. Restoring sight costs two orders before you can spend the third on a barrier. The scout at B5 is too far away. |
| High Fold | Deploy a scout to B5, then observe. | Deployment changes where a scout stands. Observation refreshes the map. The mill’s barrier lasts all day. |
| North Gate | Observe from B5, then patrol the zone around D2. | A patrol only lasts one hour. It deters attacks nearby and listens for attempts across the valley. |

Try **End hour** with the mill exposed, then inspect the case number if you see flames. A flare can carry the original fire to another site. You can go back in **Journal** and branch before the hour ends to compare the two outcomes.

After a patrol, compare **Origin estimate** with **Opponent estimate** under **Journal**. The first is about one fire. The second asks whether an arsonist was anywhere in the valley. A quiet reading gives evidence. An unwatched hour gives none. At dusk, the ballot hides the estimates. Make your own judgment from the clues. After you lock the vote, the debrief reveals what happened and shows the estimates if field aids are on.

<details>
<summary>Check the result for this seed</summary>

The post at C3 shows 0% immediate injury risk and the village at E2 shows 20%. Both previews leave all four orders. The trace slightly favors an accident. The weather signs then make a natural fire more likely, moving its estimate from 46% to 72%. See [how to read those signs](../web/knowledge/actions/investigate.md).

The investigation also warns of a possible flare at A4 at the end of hour 2. With no other interventions the flare starts there. A barrier at A4 blocks it. The original game stays available in the map menu.

</details>

## What changes with size

The engine still uses five distinct settlements, twelve hours, the same response rules and the same ballot. Compact maps change travel distances and visibility. Some cells have fewer than three sites at distance three. Such a case cannot generate a flare warning. The seven-cell board exercises that boundary. These maps need human playtesting before drawing conclusions about difficulty or learning.

Pack data accepts an optional integer `radius` from 1 through 6. For radius *r*, supply 2 × *r* + 1 columns, with letters starting at A. Each column has 2 × *r* + 1 minus its distance from the middle column in terrain codes. Rows start at 1 on the top edge of the bounding square. Coordinates outside the hexagon are invalid. The post starts in the center. The [Glen](../packs/glen/rules.json) and [Ridge](../packs/ridge/rules.json) packs are examples.

Cell IDs run from zero in column order. A replay uses its own pack digest. Radius 6 is omitted from the digest input, preserving existing IDs, random draw addresses and replay fixtures. Some internal arrays still reserve capacity for 127 cells.

## How much does strategy matter?

The [scripted trial](evidence/small-boards.txt) replayed 100 Trail seeds for each combination of map and policy. Each number below counts days survived out of 100.

| Board | Wait | Response | Mixed |
| --- | ---: | ---: | ---: |
| Kessel Glen | 1 | 62 | 99 |
| Ridge Pass | 0 | 40 | 100 |

Response struggled more on Ridge Pass. Mixed survived nearly every run on both boards. Treat the size progression as a way to introduce more choices. A larger map alone does not establish a higher difficulty. The policies differ in several ways, so this test cannot isolate the effect of investigation.

```sh
cargo run --locked --release --bin dst -- --packs glen,ridge --seeds 0..100 --scenario trail --policies wait,response,mixed
```

## Verification

Run `tools/verify.sh` from the workspace root. For a focused comparison run `uv run --locked python tools/oracle/compare.py`. After building the browser, run `npm --prefix web test` and `npm --prefix web run test:e2e`.

- [Lean geometry](../lean/Tell/Geometry.lean) proves membership, distinct cells, address round trips, distance properties, symmetric adjacency and absence of self-neighbors. The kernel checks the size formula and center for all six supported radii.
- [Board invariants](../lean/Tell/BoardInvariant.lean) connect the board size to the classic and timed transition models. A lost hex stays lost. The invariant also bounds the clock, phase, resources, cell states, visibility, endurance and fatigue.
- [The order budget](../lean/Tell/Budget.lean) connects the lesson to the timed model. Each legal order spends one. From two orders, any two accepted actions in the same hour leave the third rejected for lack of budget. That rejection preserves the whole modeled state, including hidden information.
- [Rust and Lean comparisons](../tools/oracle/compare.py) cover all 342 cells and 29,910 ordered pairs across the six sizes. The small-board suite compares 64 complete games across both new packs, four scenarios, two policies and seeds 0, 1, 4 and 10. It also checks that the oracle rejects malformed geometry and an incorrect starting post.
- [Native and WebAssembly tests](../web/tests/wasm.test.mjs) check all six ordered pairs of tasks, rejection of the third task, restoration of the budget on each branch and both fire outcomes through reveal. [Browser tests](../web/tests/play.cjs) exercise both menu links, map sizes, previews, investigation, branching, reload and the switch to full play.

The geometry theorems concern the Lean model. Rust agreement is tested on the finite layout domain and on sampled game traces. The [Aeneas proofs](formal-v2.md) cover selected existing Rust functions. They do not prove the new Rust pack loader or the complete game equivalent to Lean.
