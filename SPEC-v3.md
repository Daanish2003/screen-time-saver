# Stillquest: SPEC v3 addendum

Amends [SPEC.md](SPEC.md) and [SPEC-v2.md](SPEC-v2.md). SPEC v2 is closed and shipped on `main`. Where this disagrees with either, **this wins**. Vocabulary stays in [GLOSSARY.md](GLOSSARY.md) (add: **Habit**, **Identity**, **Cue**, **Starter version**, **Habit stack**, **Habit gate**, **Reset program**, **Urge**, **Trigger**, **Weekly review**).

## 1. Goals

Turn Stillquest from a screen-time blocker into one personal behaviour-change app with three modules that feed each other:

| Module      | What it is                                                                                | Status |
| ----------- | ----------------------------------------------------------------------------------------- | ------ |
| **Blocker** | Blocks, Limits, Schedules, Focus Sessions, Passes, Payment mode, Exempt apps              | Exists |
| **Habits**  | Atomic Habits: identity, cues, stacking, Starter version, never-miss-twice, Weekly review | New    |
| **Reset**   | Time-boxed Reset programs, an Urge log and Trigger tracking                               | New    |

The point of one app is the links between them (section 6), not three tabs side by side.

**Non-goals:** a server, an account, a social graph, iOS, or any medical claim. All data stays on the device, as in v2.

## 2. Principles from Atomic Habits

Each feature in sections 4 and 5 exists to serve one of these. A feature that serves none is cut.

| Idea                       | Where it lives                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Identity-based habits      | One **Identity** statement; every completed Habit, Reset day and resisted Urge is a "vote" for it                       |
| Make it obvious            | **Cue** (time and place) and **Habit stack** ("After I X, I will Y"); a reminder at the Cue                             |
| Make it attractive         | Optional reward note (temptation bundling), the Companion and XP                                                        |
| Make it easy               | **Starter version**: a 2-minute form of every Habit; scale up only after it sticks                                      |
| Make it satisfying         | Trail, streak, Companion reactions, sound and haptics (already built in v2)                                             |
| Never miss twice           | A missed day shows a recovery prompt; the streak only breaks on the second miss in a row                                |
| Break bad habits (inverse) | Make it invisible and hard: the Blocker and Reset programs                                                              |
| Review                     | **Weekly review**: what worked, what to shrink or grow, whether difficulty is right                                     |

## 3. Shared foundation (build first)

Habits and Reset both need the progress system that today sits inside the Blocker (Points, Streak, Companion, Badges, Weekly boss, Streak freeze).

- Extract XP, Points, Streak, Badges and Companion state into a module that takes **events** (`habit.done`, `reset.day`, `urge.resisted`, `block.goback`, `session.finished`) and does not know which module sent them.
- **Streaks become per source.** Keep the existing screen-time Streak as is. Each Habit has its own streak with never-miss-twice. A new **Identity score** (votes cast in the last 30 days) sits on Home.
- **Streak freeze** applies to the screen-time Streak only; Habits use never-miss-twice instead, so the two do not stack into an exploit.
- One database, one migration chain (`lib/db/migrations.ts`), included in the local export and import.
- Awards stay a small fixed list; add new Badges for Habits and Reset in the same table.

## 4. Habits module

**Data.** `identity` (single row: text, created_at). `habit`: id, name, identity_id, Cue (time, place, or "after" another Habit id), Starter version text, full version text, active days, reward note, archived_at. `habit_log`: habit_id, local date, level (`starter` | `full`), logged_at.

**Screens.**

- **Today** (replaces the top of Home): the Identity line, today's Habits as a checklist, tap to log. Long-press to log at Starter level.
- **New Habit** flow: pick or write the Identity ("I am someone who…"), name the Habit, set the Cue, write the Starter version (2 minutes or less, enforced by wording not a timer), optional reward.
- **Habit detail**: trail of the last weeks, streak, never-miss-twice state, edit and archive.
- **Weekly review** (Sunday prompt, reachable any time): per Habit, kept or missed; for each, three choices: keep, shrink to Starter, or grow. Ends with one free-text "what to change" note, stored.

**Rules.**

- A Habit counts for the day once logged at either level; the Starter level earns less XP so it does not dominate.
- Never miss twice: miss one day and the next open shows "Missed yesterday. Do the Starter version today to keep your streak." Miss two in a row and the streak resets. No penalty beyond that.
- Habit stacks are a chain: logging Habit A can surface Habit B as the next card. A stack is limited to 3 Habits so it stays usable.
- Reminders are local notifications at the Cue time, off by default per Habit, and respect the system quiet settings.
- Cap at 7 active Habits; the cap is a feature, not a limit to lift later.

## 5. Reset module

A **Reset program** is a fixed-length run (3, 7 or 14 days) in which the owner commits to cutting back chosen stimulation, such as short video, social feeds or games. It is a behaviour-change tool and the app makes no medical or neuroscience claims in the UI, the store listing or the privacy policy; the Play Data safety form lists no health data.

**Data.** `reset_program`: id, length, start, chosen Blocks or Group, optional Schedule, status. `reset_day`: program_id, date, result (`held` | `slipped`). `urge`: id, logged_at, Trigger (preset list plus free text), intensity 1 to 5, what happened (`resisted` | `gave_in`), optional note. `trigger`: preset list plus owner additions.

**Screens.**

- **Start a program**: choose length, choose what to cut (Blocks or a Group from the Blocker), choose an optional replacement ("when I feel the urge I will…", tied to a Habit's Starter version).
- **Program day**: day count, today's result, a one-tap "Log an urge" button.
- **Urge log**: a 60-second flow: name the Trigger, rate intensity, a breathing step (reuse the v2 breathing component), then choose `resisted` or `gave_in`. No shame copy.
- **Triggers in Insights**: top Triggers by count, time of day heatmap, resisted versus gave-in rate.

**Rules.**

- A slip does not end the program; the day is marked `slipped`, the program continues, and the next day starts clean. A program completes when its length is reached, not when it is perfect.
- Finishing a program earns a Badge and a Weekly boss bonus; resisting an Urge earns small XP, giving in earns none and loses nothing.
- Starting a program writes the matching Schedule and Block rules through the existing Blocker API, and ending or abandoning it removes only what it created.

## 6. How the modules connect

1. **Habit gate.** A Block can be set to "locked until Habit X is done today". The rules engine treats the gate like a Schedule that clears when the Habit is logged. Payment mode and Exempt apps still override it.
2. **Block screen links.** The block screen gains two secondary actions beside Go back: **Log this urge** (opens the Urge log pre-filled with the blocked app) and **Do my Starter version** (opens the next due Habit). Go back stays primary.
3. **Reset program writes Blocker rules** (section 5).
4. **One Identity, one Companion.** Habits, Reset and Blocker all earn Points and XP through the shared events in section 3; Mo reacts to any of them.
5. **Insights** gains a Habits and Reset section; the Blocker tiles stay.

## 7. Navigation

Tabs become **Today** (Identity, Habits, Reset program status, the Trail), **Blocker** (current Apps, Focus and Schedules), **Insights**, **You**. Existing routes `blocker`, `schedules`, `reason-log`, `onboarding`, `settings` stay. Habits and Reset live under Today and open as stack screens, so the bottom bar stays at four items.

## 8. Platform and Play

- The new modules are pure TypeScript and SQLite; they add **no new permissions**. The only native change is the Habit gate, which is a rules-engine input (section 9).
- Update the store listing, Data safety form and privacy policy: still no data leaves the device. Describe the app as a habit and screen-time tool; avoid "detox", "addiction" or "treatment" wording in the listing.
- The foreground-service, overlay and usage-access justifications stay tied to the Blocker and must still read clearly on their own.

## 9. Tests

- Vitest: Identity score, never-miss-twice (one miss, two misses, freeze interaction), Habit stack ordering and the 3-Habit cap, Reset day results and program completion with slips, Urge log, migrations and export and import round trip.
- Kotlin rules engine: Habit gate cases in `packages/rules-engine` (gated, cleared by Habit, overridden by Payment mode and Exempt apps), plus a fixture row in `packages/wire-fixtures` so TypeScript and Kotlin agree on the wire format.
- Device checklist: add the Habit gate, the Urge log from the block screen and a full 3-day Reset program on a release build.

## 10. Build order

1. Shared progress module and event bus (section 3). No behaviour change for the Blocker; existing tests must pass unchanged.
2. Habits data, Today screen, New Habit flow, never-miss-twice.
3. Weekly review and reminders.
4. Habit gate in the rules engine and the Blocker UI.
5. Reset data, program flow, Urge log.
6. Block screen links and Reset writing Blocker rules.
7. Insights for Habits and Reset; export and import; store listing and privacy policy updates.

Each step ships on its own branch off `main` and merges when its tests pass. Steps 1 to 3 are releasable without 4 to 7.

## 11. Open questions

- Should an Identity be one global statement or one per Habit group? Start with one; revisit after a month of use.
- Does the Habit gate need an emergency bypass beyond Payment mode? Decide after trying it on the owner's own phone.
- Reminder time zone and travel behaviour: use the device's local date everywhere, same as the v2 monotonic clock rule for Passes.
