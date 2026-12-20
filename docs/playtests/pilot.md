# Tell first-player pilot

This is a facilitator script. Human sessions have yet to run. The deterministic checks below exercise the engine and do not count as player observations.

## What to learn

Can a new player contain a fire, learn from a clue and explain the difference between an incident’s origin and an opponent’s presence? Does the clue change a later defence or only an answer at dusk?

Invite eight first-time players for two short sessions each. Allow 15–20 minutes per session. Explain that participation is optional, ask before taking notes and let people stop at any point. Record a participant code instead of a name. Keep the answer key, session tokens and practice seeds out of sight during play.

## Setup

[Build the browser game](../../README.md#play-in-the-browser) and start it from the repository root with `npm --prefix web start`. Use a fresh browser session per participant. Under **Tell → Experiments**, select **Val d’Arven**, **Solo**, **Trail**, then expand **Practice seed**. Under **Field guide**, turn off tips and estimates for the first session. Turn them on for the second session. Keep the device and input method constant within a pair. Ask participants to play without using Agent.

| Participant codes | Session one | Session two |
| --- | --- | --- |
| 01–02 | 0 | 2 |
| 03–04 | 2 | 0 |
| 05–06 | 4 | 2 |
| 07–08 | 2 | 4 |

### Facilitator check before recruitment

In a separate session, use **Close** at I3 with role 0 approaching from I4. On seed 4 use a second **Close** with role 1 approaching from I4. Then **Investigate** case 0. Spend no further orders. End each hour, lock a ballot and check the debrief. The following controls were checked with those exact commands on the Valley Trail v4 rules. Repeat this check if the pack, rules or random streams change.

| Seed | Opening and paid clue | Hour 2 with no barrier | Opponent in this control |
| --- | --- | --- | --- |
| 0 | Level 1, 65%, natural, weather signs | H6 ignited | Absent |
| 2 | Level 1, 35%, accidental, weather signs | No flare at G6 | Targeted, hostile start in hour 3 |
| 4 | Level 2, 35%, accidental, physical trace | No flare at J5 | Infiltrated, no hostile starts |

Record the first response and the stated reason for spending or saving the survey order. If the player watches an hour, ask after the game what a signal or a quiet reading meant to them. Record whether it changed a later defence or the final ballot.

A participant can change later events. Use their actual debrief to classify the run. The opening is always innocent. Its clue can inform the case vote but does not update the presence estimate. Probe a later case when possible. A day without an eligible later decision is a finding worth recording.

## Read aloud

> You run a watch for twelve hours. Protect your crew and the five settlements. At the end you’ll be asked what caused each incident you saw and whether an opponent was present. Play as you normally would. Please tell me what you’re considering as you go.

1. Let the player find the current incident and compare responses. Note whether they notice supplies, injury risk, a possible second roll and the order cost. Record the first point of confusion and any request for help.
2. Before a containment or investigation that can yield a clue, ask “Which order would you take next, where, and why?” Record the exact plan. Ask again once the clue is visible, before any new action. Ask “What, if anything, changed your mind?” Let the player decline to investigate.
3. Record an actual follow-up order separately from the stated intention. If a warning appears, note whether the player finds the site, understands its deadline and chooses to spend another order on a barrier. Note time pressure, lack of orders, inability to see the target and any change in the board that could explain the choice.
4. At dusk, leave time for the participant to vote and explore the result. Note spontaneous use of the Journal, replay or branching before prompting. Ask “What do you think happened here?” and “Could the first incident have been an accident even if someone was acting against you later?”
5. If stuck, ask what they are trying to do. After a second request or a clear impasse, offer one concrete hint and record it as a facilitator rescue. Record where a player chose to stop, even if they did not reach a ballot.

## Record and review

For the first attempt at a task, note what the player wanted to learn or do, where they looked first and whether they found it. When someone switches between views, record what they gained from the switch. Distinguish a purposeful return to the map to confirm an order from searching several panels for the same clue. Ask about an unexpected choice after the session so the question does not teach the controls.

Keep one row per session with participant code, session number, build, seed, device, input method, aids, final hour, completion, rescues, abandonment reason, casualties, settlements lost, lost value, observed and missed cases, presence call, actual presence, actual hostile activity, explanation in the player’s words and unprompted debrief use.

Keep one row per decision with participant code, session, hour, case, clue type, orders remaining, intended action and reason before and after the clue, actual next action, competing explanations and whether another defence was feasible. Count each opportunity once. Separate changes to a tactical order from changes only to a ballot. Record missing opportunities explicitly.

Predeclare three diagnostic targets. At least six of eight should complete the first session without facilitator rescue, five of eight should explain a plausible evidence-driven change in either session, and six of eight should distinguish an innocent incident from an absent opponent. Report the counts and the number who saw an eligible clue with a later decision. Review every abandonment. A lucky result alone does not establish a good decision. Since aids always come second, practice and assistance cannot be separated by this study.

Record the [milestone decision](../roadmap.md#decision-on-d) alongside the [v4 paired results](../strategy.md#main-results). Keep player observations separate from measured policy outcomes.
