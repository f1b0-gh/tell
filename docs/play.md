# Play Tell

[Open Tell](https://f1b0-gh.github.io/tell/) to play solo. The links below open the hosted game. For shared rooms and campaigns, [run Tell locally](running.md).

## Start in Kessel Glen

Guillaume Tell has just shot the apple from his son’s head. A bell rings at Pine End. The woods are burning, and Bailiff Gessler’s men blame Tell’s friends. You lead the valley watch. Protect five villages until dusk, then tell the council what the evidence supports.

A new browser session starts a day on the 19 hexes of Kessel Glen. Open **Tell** to resume a saved watch or choose one of these solo starts in a separate tab. Choose **Investigate** to play **The Second Arrow**.

| Start | Your first decision |
| --- | --- |
| [Learn](https://f1b0-gh.github.io/tell/solo/#example=glen) | Replay a guided first hour. Which route keeps the crew safe, and what can wait? |
| [Investigate](https://f1b0-gh.github.io/tell/solo/#example=investigate) | Take over in hour two. Protect Millford and decide whether the evidence supports Gessler’s charge against Marta. |
| [Play](https://f1b0-gh.github.io/tell/solo/#example=play) | Start a fresh day with the full controls. An opponent may strike, wait or be absent. |

Learn and Investigate repeat the same opening each time. Play draws a new seed once per game. Reloading resumes the saved game. A Journal branch keeps its seed so you can test another strategy against the same circumstances.

### The Second Arrow in Investigate

Contain the Watchtower fire at C3. In **Journal**, compare Konrad’s account with Elsi’s. The two witnesses place Marta an hour’s walk apart at the same bell. Boot prints can change the odds of arson without identifying her.

In hour three, tap **North Gate · D2** and preview the gate register. Confirm **Check register** to spend one order before the courier leaves, or use that order to protect the valley. Tick the sources you want to cite in the Journal. At dusk, answer the fire and opponent questions and decide whether to clear Marta, request a hearing or support the charge. The debrief separates what happened from what your sources supported. Select **Revisit the courier’s hour** and branch to compare decisions. Once both councils have voted, open **Journal → Inspect this decision** to see which accounts changed, what they said and which witnesses they backed or challenged.

For a short decision, try [One order left](https://f1b0-gh.github.io/tell/solo/#example=last-order). Protect Pine End or check Marta’s alibi before the courier leaves. Hand the remaining hours to the watch, vote, then try the other order and compare the endings.

For a five-minute comparison, [jump to the courier’s hour](https://f1b0-gh.github.io/tell/solo/#example=courier). Try the decision first. Then open **Journal → Inspect this decision** to see how much an independent source might be worth. The [walkthrough](demonstrator.md) shows how to compare the same recommendation with different evidence, reproduce the checks and run a first-time playtest.

### How Tell works

Choose **Tell → How Tell works** or [open the practice game](https://f1b0-gh.github.io/tell/solo/#how-it-works). You have one order left. Would you protect the village or check Marta’s alibi?

Use **Map** to play, **Journal** to review what the watch knows and **How Tell works** to explore the reasoning. Both reading pages share a decision slider. Rewind in one and switch to the other to examine the same moment.

- **Your game** lets you compare the orders, follow the evidence and replay your choices.
- **Test room** lets you explore an investigator’s permissions and see what happens when the server’s reply is lost. The recording works offline. For a fresh run, [set up the local server](running.md), start `npm --prefix web start -- --demo` and select **Run locally**. This optional flag builds the policy worker and the lo-sim probe. Each run uses its own temporary database.

See the [walkthrough](demonstrator.md#how-tell-works).

### Your first hour in Learn

You have four orders this hour. Select **Watchtower · C3** or **Pine End · E2** to preview a route for free. Press **Send crew** to spend your first order, then **Investigate the fire** to spend your second. That leaves two orders for three jobs. Will you protect the mill, patrol the pass or send a scout to the shepherds? Choose **Try another plan** to compare outcomes. **Skip guide** opens the full controls in the same game.

Hour two opens the full controls with a guide that follows your decisions. Tap the green village label for a free preview. Tap the amber footprints at Pine Wood (D3) to review the trace and the weather signs. If you left Millford exposed, try saving it now. Even an hour-old sighting needs checking before you can build. Confirm an order, choose another move or select **Hide guide**. The [field guide](../web/knowledge/guide.md) explains how to read the watch through dusk.

Open **Tell → Experiments** for the other maps, alternate rules and practice seeds. The live watch also offers campaigns and local co-op there. These setups are still in development. Existing games, replay files and direct lesson links continue to work. See the [small-board guide](small-boards.md) for launch links, results and Lean checks.

## Try the practice lesson

Open [An approach to I3](https://f1b0-gh.github.io/tell/practice/) and choose **Practice offline**. Select I3, then **Close**. Keep the head scout selected and compare H3 with I2. The previews leave all four orders available. Return to the guide and expand **Compare injury risks** to check your answer against the native Rust engine and the browser. The practice game is separate from your current room.

## Play a full day

Open [the game](https://f1b0-gh.github.io/tell/). A fresh watch uses **Trail** in Kessel Glen. Select the fire at Pine Wood (D3), compare **Ranged** with **Close**, and check the crew risk before committing. Containment gives a weak clue. **Investigate** costs another order. Investigating early marks a possible flare-up and its deadline. Choose **Preview barrier** to protect that site for one more order, or save the order for another threat.

At dawn, open **Journal** to check the fire intensity and the opening flare chance of **5%, 35% or 65%**. The first flare is due at the end of hour 2, even if you skip the survey. A fire at intensity 2 takes two successful Close orders or one successful Ranged order to clear. Later cases have a 35% flare chance. A flare needs a clear, unprotected site. You start with four orders, four ranged shots and four close kits. You can build two barriers per hour.

A **Patrol** listens for attacks this hour. An active **lookout** listens each hour after arrival. Check the **Journal** for signals and quiet readings. A signal is possible even on a day without an opponent. Watching the same hour twice gives one reading.

- **Solo** lets you review the Journal, replay an earlier decision and branch into an independent game.

The [local server](running.md#rooms-and-access) adds campaigns and co-op under **Experiments**.

## Where to look

| I want to… | Use |
| --- | --- |
| Find a fire or check the wind | **Map**. Select the fire count for sightings. The wind arrow separates this hour’s wind from the next. |
| Spend an order | **Orders**. Select a site, compare previews and confirm the cost. Expand **Site details** for terrain and zone data. |
| Find a scout who can help | **Crew**. Check locations, endurance and fatigue. |
| Understand a clue or revisit a decision | **Journal**. Choose **Follow evidence** on a case or use the slider to rewind. |
| Compare an automated strategy | **Agent**. Read the selected policy and run one step. The local server also supports [MCP clients](agent.md). |
| Check a rule or turn off tips and estimates | **Field guide**. Open the book in the header. |

## Follow the evidence

Open [Kessel Glen](https://f1b0-gh.github.io/tell/solo/#example=glen). Choose **Watchtower · C3** and send the crew. **Map** and **Journal** stay at the top throughout the watch. Switching views costs no orders.

1. Open **Journal**. The prints at Pine Wood show someone passed through. Read what you can tell the council about Gessler’s accusation.
2. Select **Preview investigation**. Confirm on the map to spend one order. Reopen the Journal. With estimates on, the weather signs raise the estimated chance of a natural cause from 45.65% to 71.59%. The prints still identify nobody.
3. Choose **Follow evidence** to see the orders and discoveries behind that change. Follow **Supporting clue** back to the weather signs or **Challenges the claim** back to Gessler’s accusation. Select **Pine Wood · D3** to locate the site.
4. Spend your last two orders. The Journal explains which job went undone and why it matters in hour two. Tap the footprints on either map to return to the same case.

Following an evidence link leaves the game at the same decision. Use the Journal’s slider or **Previous decision** to review earlier knowledge. In solo play choose **Branch from here** to try a different plan in a separate game.

For an optional external adviser, use **Share** in the guided opening or **Agent** in a solo game. [Configure read-only MCP or create a Ladyness study](agent.md#read-only-adviser). The browser can download a public snapshot offline. No model or conversation is required.

Open the [field guide](https://f1b0-gh.github.io/tell/guide/) to search the rules. The same [Markdown sources](../web/knowledge) supply the in-game help and the [OKF manifest](https://f1b0-gh.github.io/tell/okf/manifest.json). Select **Why this risk?** under a Close order to read the explanation without leaving the board. Follow [An approach to I3](https://f1b0-gh.github.io/tell/practice/) and select **Try this opening** to practice in a separate tab. Your original order stays selected. [How we check the rules](https://f1b0-gh.github.io/tell/evidence/) identifies the rules version behind each proof, replay and balance result.

On a phone, tap a hex to see a magnified selection. Tap the strip below the map to open **Orders**. Drag or pinch inside the map, or use the zoom and fit buttons. The coordinate picker also reaches every cell. In landscape the orders sit beside the map. Selecting a cell or comparing approaches spends nothing. **Send crew** confirms a Close order.

Try [An approach to I3](https://f1b0-gh.github.io/tell/practice/) for a reproducible opening in a separate tab. For a first practice day, choose **Quiet** to learn containment or **Rescue** to handle new incidents without an opponent.

## Play offline

For offline play, open the [field guide](https://f1b0-gh.github.io/tell/guide/) on the device while connected. Select **Save guide and solo offline** at the bottom of an article and wait for confirmation. Choose **Play solo offline** to start or resume [a game on this device](https://f1b0-gh.github.io/tell/solo/). The guide, search, **Practice offline** example, solo orders, built-in policies, Journal and branching work without a connection. You can also use your browser's install or Add to Home Screen command. Close all Tell tabs to apply a waiting update.

Offline solo uses the Rust engine compiled to WebAssembly. Saves stay in this browser's IndexedDB for the same origin and path prefix. Clearing site data or browser storage eviction can erase them. Reconnecting never uploads a save or sends orders to the host. For shared rooms, campaigns and investigator access, [run the room server](running.md).
