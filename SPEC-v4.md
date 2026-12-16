# Stillquest: SPEC v4 addendum

Amends [SPEC.md](SPEC.md), [SPEC-v2.md](SPEC-v2.md) and [SPEC-v3.md](SPEC-v3.md). SPEC v3 is shipped on `main`. Where this disagrees with any of them, **this wins**. Vocabulary stays in [GLOSSARY.md](GLOSSARY.md) (added: **Area**, **Measurement**, **Journal entry**, **Goal**, **Life wheel**, **Project**, **Rank**, **Stat**).

Every decision below lives in a ticket on the map [Map: Stillquest becomes a self-improvement app](https://github.com/Daanish2003/stillquest/issues/85); the ticket holds the detail and the reasons, this file is the build-ready summary.

## 1. Goals

Turn Stillquest from "a screen-time app with habits" into **one self-improvement app**. Screen-time blocking becomes one tool inside it. The owner's own goals must fit: lose weight, eat healthier, change habits, dopamine reset, write web novels, communicate better, keep a daily journal, and future goals by configuration, not new code.

**Non-goals:** a server, an account, cloud sync, an AI coach, online accountability, calorie counting or a food database, an in-app editor for novels, Health Connect (later effort), skins or themes, any medical claim.

**Positioning:** keep the name Stillquest. The store listing, onboarding and glossary lead with self-improvement. ([Areas, Identity and onboarding](https://github.com/Daanish2003/stillquest/issues/86), [Store listing, Data safety and privacy policy rewrite](https://github.com/Daanish2003/stillquest/issues/117))

## 2. One general model, not a module per goal

Habits stay the core. Two additions make every goal fit:

- **Area**: a label that groups Habits. Defaults: Body, Mind, Craft, People, Money. The owner can hide any and add up to 2 custom. Areas are not tabs.
- **Measurement**: an optional number on a Habit.

Weight, writing, reading, sleep, mood, water, steps, workouts, meditation, deep work, skill practice and spending are **Habit templates with a Measurement**, not new modules. A new goal is a new template.

The 7-active-Habit cap from v3 stays.

## 3. Look and feel

([Visual language and component system](https://github.com/Daanish2003/stillquest/issues/103), [Screen layouts](https://github.com/Daanish2003/stillquest/issues/116))

One modern look in the style of shadcn and Apple: neutral palette, hairline borders, soft shadows, system font, 12px card and button radius, **one indigo accent** (light `#6366F1`, dark `#818CF8`). Light or dark follows the phone; there is no theme or skin setting.

- Five card levels: **hero** (tinted surface with one accent button, never a full-colour fill), standard, tinted, quiet (no box), alert (danger, only for blocking-off and errors). One hero per screen.
- Red is for alerts only. Accent only on the hero's button and key progress.
- 48dp touch targets, the existing type scale, one empty-state pattern: one line, one optional action.
- The visual reference is the prototype on branch `prototype/today-ia` (v3).
- Gamified through components: player strip, daily progress bar, XP toast, level-up moment, haptics. No punishments, no shame copy.

## 4. Information architecture

([Information architecture and navigation](https://github.com/Daanish2003/stillquest/issues/102), [UX audit](https://github.com/Daanish2003/stillquest/issues/101))

Four tabs: **Today**, **Progress**, **Blocker**, **You**. Rules for every screen: one primary action, at most 5 blocks, empty blocks are not rendered, one home per number.

**Today**: Identity line; player strip (Rank chip, Level, XP bar, streak); a **Weekly review ready** card only when due; one **Next up** hero (the next due Habit; a Measurement Habit shows its number field and a single Log button); Habits under plain Area headings with counts in one shared card (an Area collapses when done); a quiet "I have an urge" link (the Urge log in at most 3 taps). Cue time decides Next up. A Habit row has one tap to log; Starter, edit and skip are in a long-press menu.

**Progress**: Life wheel hero; Goals; Measurement trends (only those in use); review rows; a drill-down list (Writing and reading, Mood and sleep, Habits, Reset, Screen time). The old Insights tiles move under Screen time.

**Blocker**: a Status row (blocking on or off, Pause, daily screen-time goal), one hero **Start Focus**, then list rows: Apps, Schedules, Reset programs, Reason log. Pause lives only here. Reset has one hero: "How did today go?" with Held and Slipped.

**You**: Identity (with yearly focus word) and Mo; a status card (Rank, Level, XP, Area Stats); Rewards (Points, Badges, Weekly challenge, Quests); Settings; Help. Streak appears only on Today.

**Settings** is grouped lists, no hero: Blocking (daily screen-time goal, Pause, reminders and quiet hours), Optional modules (Daily plan, Evening review), Privacy (journal lock), Backup (export, include journal, import), About.

**Copy and consistency:** Weekly boss becomes **Weekly challenge**, Trail becomes **Last 7 days**, Heartbeat shows as **Blocking status**. Explain a term once where it appears and in You > Help. One card component (no raw `Card`), one header with a back button on pushed screens, readable app names instead of package names. The daily screen-time goal, fixed at 180 minutes today, becomes a setting.

**First run:** modules appear only when they matter; Blocker is a single "Set up blocking" card until a Block exists.

## 5. Areas, Identity and onboarding

One global Identity statement plus an optional one-line statement per Area; all votes count to the one Identity score. Onboarding asks "what do you want to improve?", the owner picks 1 to 3 Areas, one editable template each, and starts with at most 3 Habits. Blocker setup is offered afterwards. Habits made before v4 move to **Mind**, with the Blocker and Reset programs, and can be moved.

## 6. Measurements

([Measurement model](https://github.com/Daanish2003/stillquest/issues/87))

- A Habit has at most one Measurement: free-text unit, cadence (daily or weekly), direction (up, down, maintain), optional target. It always belongs to a Habit; there are no standalone trackers.
- Any number logs the Habit at **Starter** level; meeting the target logs **Full**.
- A weekly Habit uses "never miss two weeks" instead of never-miss-twice-days.
- XP rewards logging, never the result. Backfill is allowed up to 7 days back, with XP only for the original day, using the device's local date.

## 7. Journal and reflections

([Daily journal and reflection log](https://github.com/Daanish2003/stillquest/issues/94), [Communication practice and reflections](https://github.com/Daanish2003/stillquest/issues/90), [Mind extras](https://github.com/Daanish2003/stillquest/issues/110), [Daily plan and evening review](https://github.com/Daanish2003/stillquest/issues/113))

- One **Journal entry** per day: three optional prompts (went well, was hard, will change) plus free text; either is enough. Saving it logs the built-in "Write today's entry" Habit (Starter: one sentence).
- A Habit can carry a **prompt set** that saves a tagged Journal entry: communication ("tried, how it went, what I'll change"), gratitude ("three good things"), evening review.
- Private: local only, optional device PIN or biometric lock, text never appears in notifications, widgets or Insights, export includes the journal only if switched on. The glossary's Reason log is unrelated.
- **Daily plan** (top 3 from today's Habits or Goal milestones, sets Next up order) and **Evening review** (a prompt set at the bedtime Cue) are optional and off by default.

## 8. Goals, Life wheel and reviews

([Goals with milestones](https://github.com/Daanish2003/stillquest/issues/96), [Life wheel and Monthly review](https://github.com/Daanish2003/stillquest/issues/97), [Insights, Progress tab and review changes](https://github.com/Daanish2003/stillquest/issues/105))

- **Goal**: title, Area, optional date, up to 5 milestones, linked Habits; at most 3 active. Progress is milestones done plus the linked Measurement trend; never a percent-of-weight-goal figure. Dropping or pausing is free and keeps its Habits.
- **Life wheel**: once a month, rate each visible Area 1 to 10 for satisfaction; shown beside last month. The lowest or dropping Area gets one suggested Habit or Goal, never auto-created.
- **Monthly review**: the wheel, Goals and milestones done, the month's Identity score, one free-text "next month's focus", and the yearly focus word. It neither blocks nor replaces the Weekly review.
- **Weekly review** (v3) adds, per Measurement Habit, a one-line trend; the Journal entry count with the owner's "what I'll change" lines; and milestones done. It still ends in keep, shrink or grow.
- At most one neutral "goes with" cross-Area card after 14 days of data, never causal wording.

## 9. Habit templates by Area

| Area   | Templates (each a Habit, with a Measurement where noted)                                                                                                                                                                                                                                                                                                                                     |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Body   | Weigh in (weekly, kg or lb), Waist (weekly), eating Habits (protein at breakfast, no sugary drinks, eating window, cook at home, walk 20 minutes), Water (daily number), Steps (manual daily number), Workout (minutes plus a type chip: walk, run, strength, other), Sleep (bedtime, wake time, 1 to 5 rest; Wind down Habit with optional digital-sunset Schedule through the Blocker API) |
| Mind   | Mood and energy check-in (1 to 5 each, up to 3 a day, counts once), Meditation (reuses the breathing component, 1, 3, 5 or 10 minutes, minutes Measurement, no audio), Gratitude, Write today's entry, Reset programs                                                                                                                                                                        |
| Craft  | **Project** (a novel: title, words-per-day target, chapter count with a +1 tap, optional posting-schedule Habit; up to 3 active; words entered by hand), Reading (Books with pages or minutes per day, one active Book per Habit, finished list), Deep work (a Focus Session with an optional Habit or Project label whose minutes auto-log to that Habit), Skill practice (a minutes Habit) |
| People | Communication practice (start one conversation, speak up once in a meeting, ask one question, say a thank-you, listen without interrupting; each with a Starter version) with the reflection prompt set; Reach out (up to 10 typed names, a rotating suggestion, no contacts access)                                                                                                         |
| Money  | No-spend day (one tap), Spending (daily amount in free text); tracking only, no budgets, no advice                                                                                                                                                                                                                                                                                           |

Tickets: [Weight and body check-ins](https://github.com/Daanish2003/stillquest/issues/88), [Writing log for web novels](https://github.com/Daanish2003/stillquest/issues/89), [Sleep log and wind-down](https://github.com/Daanish2003/stillquest/issues/98), [Mood and energy check-in](https://github.com/Daanish2003/stillquest/issues/99), [Reading log](https://github.com/Daanish2003/stillquest/issues/100), [Body extras](https://github.com/Daanish2003/stillquest/issues/109), [Craft extras](https://github.com/Daanish2003/stillquest/issues/111), [People and Money extras](https://github.com/Daanish2003/stillquest/issues/112).

## 10. Weight and eating safety

([Weight and body check-ins](https://github.com/Daanish2003/stillquest/issues/88), research branches `research/weight-trend-pacing` and `research/play-policy-weight`)

- Weigh-in is a weekly Habit. The screen shows an **EWMA trend** (0.1 smoothing, a day without a weigh-in leaves the trend unchanged); raw numbers are one tap away.
- A target weight is optional and for adults only; it is floored at BMI 18.5, with a soft note above about 1 kg a week.
- No calorie target, no red or green colouring, no before and after comparison, no glamorising of restriction. Eating is Habits only.
- The app says it is not a medical device: in onboarding for Body and in the Play listing.

## 11. Progress events and levelling

([Shared progress events and anti-exploit rules](https://github.com/Daanish2003/stillquest/issues/104), [Game layer](https://github.com/Daanish2003/stillquest/issues/118))

Extends the v3 shared progress module; events are independent of the module that sends them.

| Event                                                               | XP     |
| ------------------------------------------------------------------- | ------ |
| Habit logged at Starter / Full (a Measurement entry earns the same) | 5 / 10 |
| Goal milestone                                                      | 20     |
| Goal finished (also a Badge)                                        | 100    |
| Review finished                                                     | 15     |
| Urge resisted                                                       | 3      |

**Caps:** each Habit earns once per day; up to 3 mood check-ins count as one; backfill earns no XP; a milestone earns XP once and at most one per day; a Goal created and finished within 7 days earns no finish bonus.

**Rank** comes from Level and never goes down: E 1 to 3, D 4 to 9, C 10 to 19, B 20 to 34, A 35 to 49, S 50 and up. An Area's **Stat** is that Area's XP divided by 10, rounded. **Identity score**: one vote per Habit per day plus one per milestone and one for a Journal entry, over the last 30 days.

A missed day gives a recovery quest (never-miss-twice, as in v3). No penalties. Mo is the only companion and appears as one dismissible line on Today only on events (finishing Next up, recovery after a miss, a Goal done), at most one a day, copy varying by Area and never shaming ([Area-aware Companion](https://github.com/Daanish2003/stillquest/issues/115)). The series name, characters and art that inspired the progression feel are never used, including in the store listing.

## 12. Data, migration, export

([Migration and export and import](https://github.com/Daanish2003/stillquest/issues/106))

- One **additive** migration in `lib/db/migrations.ts`: Areas, Measurements and their entries, Goals, milestones, goal-Habit links, Journal entries, Projects, Books, Life wheel ratings. Existing Habits go to Mind. Nothing is dropped or rewritten.
- Export is one versioned JSON file. Import refuses a newer version, asks before replacing, and first saves an automatic backup of current data. The journal is left out unless switched on, with a warning that the file is not encrypted. The lock setting is never exported. No encryption in v4.

## 13. Platform, Play and privacy

([Store listing, Data safety and privacy policy rewrite](https://github.com/Daanish2003/stillquest/issues/117), [Health Connect decision](https://github.com/Daanish2003/stillquest/issues/108), [Play policy research](https://github.com/Daanish2003/stillquest/issues/91))

- Short description leads with habits, goals and focus; screen-time blocking is one tool. Include the "not a medical device and does not diagnose, treat, cure or prevent any medical condition" line and a reminder to consult a healthcare professional, in the listing and in the app.
- Submit the Play **Health apps declaration** under Nutrition and Weight Management. No testimonials or ranking claims; screenshots are real app screens.
- Data safety says no data collected; set `allowBackup` to false to keep that simple. The privacy policy names journal and body data as staying on the device. Update `docs/store/permissions.md` and `docs/store/privacy-policy.md`.
- Only new permission: the optional biometric lock. Steps and sleep are **manual**; Health Connect is deferred to a later effort (research on branch `research/health-connect`).
- **Widget** ([Home-screen widget and yearly focus](https://github.com/Daanish2003/stillquest/issues/114)): one small "Next up" widget, the last optional slice. It never shows Measurement values or Journal text, Journal and weigh-in Habits show as "Next habit", a tap opens Today, it refreshes on a Habit log and at midnight with no polling and no new permission. Cut it first if the build runs long.

## 14. Tests

- Vitest: Measurement logging (Starter, Full, weekly cadence, never-miss-two-weeks, backfill); XP table, caps and anti-exploit cases; Rank bands and Stat maths; Identity score; Goal rules (cap of 3, milestone cap, early-finish rule); Journal prompt sets and the lock setting; EWMA trend and the BMI floor; migration from v3 data (Habits land in Mind); export and import round trip, newer-version refusal, journal opt-in.
- Component tests for the new card levels, the Next up hero, Area grouping and collapse, empty blocks not rendering.
- Device checklist additions: each tab at one-hero and at-most-5-blocks, urge in at most 3 taps, logging a weigh-in, a full first run with onboarding, journal lock, export and import on a release build.

## 15. Build order

1. **Shared progress changes and the migration** (events, XP table, Rank and Stat, additive schema). No behaviour change for existing screens; existing tests pass unchanged.
2. **Visual language and the structure restructure** (card levels, tabs, Today, Blocker, You, Settings, renames, screen-time goal setting). Work started on branch `feat/ux-restructure` covers the parts that need no new data.
3. **Areas, Identity and onboarding**, then **Measurements** with the first templates.
4. **Journal and prompt sets**, then **Goals**, **Life wheel** and the Monthly review.
5. **Template Areas**: Body (weight with trend, sleep, extras), Craft (Projects, reading, deep work), Mind (mood, meditation), People, Money.
6. **Progress tab**, review changes and the cross-Area card.
7. **Store listing, Data safety and privacy policy** updates.
8. **Widget**, optional.

Each step ships on its own branch off `main` and merges when its tests pass. Steps 1 and 2 are releasable on their own.

## 16. Open items to verify before release

- Re-read the live Play policy wording in Play Console; the research read paraphrased pages and found no effective date.
- A cited safe weekly pace from NHS or NICE: the research could not read them. Until then keep only the soft note, or drop target weights.
- Whether Android Auto Backup counts as "collection" for Data safety (the plan sets `allowBackup` to false).
- Asian-population BMI cut-offs are backed only by secondary sources; keep the single adult floor of 18.5 or add a cited alternative.
- Health Connect, when revisited: `react-native-health-connect` 5.2.0 or a small Kotlin module, a rationale activity, and a per-data-type Play justification (see the research branch).
