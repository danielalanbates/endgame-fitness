# Showing the working: ideas for a transparent program builder

Question from Daniel: can the app be open about how it builds a program without burying the player in detail?

Short answer: yes. The generator already makes every decision for a stated reason (a time limit, an injury, a ranking, an age rule). Today most of those reasons are dropped once the week is built. Keep them, and show one line by default with more a tap away.

Built so far (8.3.0): the In-depth coaching switch in Settings shows a reason above each movement and each planned food (`why.mjs`), following Daniel's direction of 2026-12-22. It reads the finished program, not a decision trail, so it explains what a movement is for and which rule shaped it, not what it was traded against. The rest of this list is not built, except the first part of the decision trail (8.5.0): each lift keeps what it was picked over and why (`it.over`, `passedOver` in `smart-planner.mjs`), each day keeps the lifts left out for time (`day.cut`), and In-depth coaching says both. Sets trimmed from a lift, what `fitVolume` moved and the "what would change this" tap are still open.

## The principle: three layers, never more than one on screen

| Layer | What the player sees | When |
|---|---|---|
| 1. Headline | One sentence. "Built around 4 days of 45 minutes, muscle first, easy on your knee." | Always |
| 2. Why this | Three reasons at most, each one sentence, biggest effect first | One tap |
| 3. The working | The numbers: sets per muscle against minimum and maximum, what was traded for what | A second tap, for the curious |

Rules that keep it from overwhelming:
- One line by default. Never more than three reasons in layer 2.
- Every reason names the player's own answer that caused it ("because you have 45 minutes"), not the rule's internal name.
- A number always comes with its unit and its comparison ("5 of 8 sets").
- Screen text stays plain (`tests/plain-words.test.mjs` already enforces this).

## What already exists to build on

| Piece | Where | What it gives |
|---|---|---|
| Day and exercise notes with "Why else" | `coach-notes.mjs` `dayCoach` | Layer 1 and 2 for a single day |
| Program audit with a score and gaps | `program-generator.mjs` `auditProgram` | The gaps, but not their cause |
| Overrides and limits banners | `generateProgram` `overrides`, `goalLimits` | "Training days: 3 → 4" style lines |
| Weekly targets per muscle | `program.targets` (`lo`, `want`, `hi`, `mrv`, `timeLimited`) | Everything layer 3 needs |
| Day-of trims | `checkins.mjs` `combineTrims` | Which of sleep, layoff, feedback won |

## Ideas, ranked by value for the effort

| # | Idea | What the player gets | Effort |
|---|---|---|---|
| 1 | **Decision trail.** The generator records each choice that changed the week: `{ rule, effect, cause, cost }`. | The honest source for every other idea here | Medium: one array, pushed at about ten places |
| 2 | **"Three things shaped this week"** on the Program page, from the trail, biggest effect first. | The whole plan explained in three sentences | Small once 1 exists |
| 3 | **Trade-off cards instead of warnings.** Where the audit says "Calves: 5 sets, aim for 8", say what was traded and offer the fix: "45 minutes holds 5 of 8 calf sets. Ten more minutes holds all 8." | A gap becomes a choice | Small once 1 exists |
| 4 | **What-if, live.** The generator is fast and repeatable, so the app can build the week again with one answer changed (+15 minutes, +1 day, finisher off) and show only what differs. | "What would a fifth day buy me?" answered on the spot | Medium |
| 5 | **Your answers, mapped.** Each answer is a chip (4 days, 45 min, knee, muscle first). Tap one to see what it changed. | Cause and effect, one answer at a time | Medium |
| 6 | **One chart for the week.** A bar per muscle: sets this week against its minimum, target and recovery limit. Tap a bar for the lifts that feed it. | Layer 3 at a glance | Medium |
| 7 | **Today's adjustment receipt.** "Today is 15% lighter. Back from 9 days away (15%) and a short night (10%): the more careful one applies." | No silent changes on the day | Small: the numbers are already combined in one place |
| 8 | **"What changed" between weeks.** "Since last week: one more set of rows (you rated them easy). Squats held (knee 6 of 10 on Tuesday)." Same for a rebuild after an app update. | The plan never changes without saying so | Medium |
| 9 | **Where a number comes from.** A small label on each rule: well supported, sensible default, or from your own log. | Honest about certainty without a wall of citations | Small |
| 10 | **What the app does not know.** "No bodyweight saved, so loads start from an estimate." One tap to fix. | Honest about gaps in its own picture | Small |
| 11 | **Ask why.** A "Why?" on any exercise answers from the trail first. The AI coach only elaborates, and is given the trail so it cannot invent a reason. | Depth on demand | Medium |
| 12 | **Explain more or less.** One setting: Quiet, Standard, Show the working. | The player picks the depth once | Small |
| 13 | **Food and training in one sentence.** "Eating under maintenance: training volume held steady, lighter week comes sooner." | The two plans read as one | Needs the coupling built first |

Every "Why this" sheet can close with the same short line: built by rules from your answers, not by a coach, doctor or dietitian.

## The decision trail, sketched

```js
program.trail = [
  { rule: "time",     effect: "Calves 5 of 8 sets",            cause: "dailyMinutes: 45", cost: "3 sets", fix: { dailyMinutes: 55 } },
  { rule: "injury",   effect: "Back squats held out",          cause: "injuries: Knee",   standIn: "Box squats" },
  { rule: "minimums", effect: "Conditioning finisher dropped on Wednesday", cause: "conditioning ranked 5th", gain: "2 sets of calf raises" },
  { rule: "age",      effect: "Stops 2 reps short of failure", cause: "age: 62" },
];
```

Where entries would be pushed in `program-generator.mjs`:

| Place | Entry |
|---|---|
| `timeScaled` | targets lowered because the week is short on time |
| `fitTime` | sets or items trimmed to fit the session |
| `fitVolume` (`findRoom` levels 1 and 2) | which lift gave a set, which add-on stepped aside, for what |
| `reclaim` | unused minutes handed back to lifting |
| `clearHeld`, `injuryFlags` | lifts held out and what stands in |
| `withSecondSessions` / `fitExtras` | extra sessions shortened or dropped |
| `ageTier`, `sexFactors`, calibration | volume and effort scaled, and by how much |
| `generateProgram` overrides | already recorded; fold them in |

Tests that would keep it honest:
- Every gap the audit reports has a trail entry that names a cause.
- Every trail entry's `cause` is one of the player's own answers.
- A `fix` on an entry, applied and rebuilt, really removes that entry.

## A sensible first slice

Ideas 1, 2, 3 and 7. That is one new array in the generator, one short block on the Program page, the audit's gap lines rewritten as trade-offs, and one line on the workout screen. It needs no new screens and no new questions.

## Open questions for Daniel

- Should "Show the working" be on for everyone, or opt-in?
- Is the what-if (idea 4) wanted inside Build Your Program, or on the Program page after the fact?
- Should friends see any of it (for example "built for 4 days, muscle first"), or is it private?

## Daniel's direction (2026-12-22)

"I think a way for the programming and nutritional programming to be transparent would be to have the reasoning behind movements and the reasoning behind meal choice picks be listed above the movement and meal choice pick for users who go into their settings and select that they want in depth coaching."

- One switch in Settings: In-depth coaching. Off by default, so nobody is buried in text.
- On: a line of reasoning sits above each movement (program and workout) and above each food the meal planner picks.
- This replaces the first slice above as the thing to build first. The other ideas stay as options.

