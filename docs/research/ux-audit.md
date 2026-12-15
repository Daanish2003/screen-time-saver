# StillQuest native app: UX / information-architecture audit

Method: code reading only (no emulator, no adb, no screenshots). Everything below is inferred from JSX, so "above the fold" claims are estimates (typical phone, about 700-800 dp usable height, QScreen padding 24 dp, gap 16 dp). Repo untouched. Paths are relative to `/home/daanish2003/hobby/stillquest/apps/native`.

## 0. Navigation skeleton

- Visible tabs (`app/(tabs)/_layout.tsx:8-13`): Today (index), Blocker (blocking), Insights, You.
- `apps` and `focus` are hidden Tabs routes (`_layout.tsx:17`) but `blocking.tsx` imports both and renders them as two chips ("Apps" / "Focus", `blocking.tsx:12-15`, default Apps). So Blocker = Apps + Focus in one tab, switched by chips; each inner screen then draws its own big title ("Apps" / "Focus") under the chips.
- Stack screens above the tabs: settings, schedules (titled in `app/_layout.tsx:42-43`), habit/new, habit/[id], weekly-review, reset, reset-start, urge (set their own title via `Stack.Screen`), onboarding / blocker / reason-log (header hidden).
- First launch: `app/_layout.tsx:36-38` pushes `/onboarding` on top of Today if `onboarded !== "1"`.
- Not reachable from any UI: `app/blocker.tsx` (dev/debug screen, deep link only), `app/habit/next.tsx` (redirect, target of the native block screen), `urge` is reachable from `/reset` and from the native block screen only.
- Two component families coexist: house `Q*` components (`components/ui/*`) and raw `heroui-native` `Card`/`Text` (settings, schedules, boss-card, buy-freeze). Plus fully unstyled RN `Text` screens (blocker, reason-log).

## 1. Per-screen audit

Legend: scroll = needs scrolling to see all; "taps" = taps from app start (already onboarded, app opens on Today).

### Today `app/(tabs)/index.tsx` (tab 1, 0 taps)
- Purpose: stated nowhere; it is simultaneously a habit checklist, screen-time dashboard, gamification feed and Reset entry.
- Sections top to bottom: 8 always-on blocks plus 2 conditional:
  1. (cond) BlockingOffBanner, red alert card (`:40`)
  2. (cond) IntentCheckin "Pass ended" tinted card (`:41`)
  3. TodayHabits card (`:42`): inside it "Next up" block, identity title, identity score, N habit rows each with a ghost "Details" button, "Weekly review" button, "New Habit" button
  4. Companion mascot (`:43-45`, 96 px, no label)
  5. Ring: "Today" label + 220 px ring "Xh Ym of 3h goal" (`:47-66`)
  6. Streak + Points text row (`:68-75`)
  7. ResetCard (`:77`)
  8. "Today's trail" card (`:79`): screen-time goal node + daily quests (2 focus quests)
  9. "This week" tinted card (`:86`): weekly quests (3) with progress bars
  10. Weekly boss card (`:117`)
  11. "Most used today" card (`:119`)
- First thing seen: a banner or IntentCheckin if present; otherwise the TodayHabits card (starts with "Next up" if there is a due habit, else the identity sentence).
- Primary action: logging a habit. But in the same card there are 3 to 4 other buttons ("Done"/"Starter" in Next up, one "Details" per habit, "Weekly review", "New Habit"), so no single dominant action.
- Scroll: yes, heavily. Roughly 4+ screens of content. The screen-time ring is pushed below the habits card, so "how am I doing today" is at or below the fold with 2+ habits.
- Empty / first run: habits card says "Pick an Identity and add your first Habit." with only a secondary "New Habit" button (`today-habits.tsx:41-44,59-64`); ring shows 0m of 3h goal; trail shows goals with 0 progress; "This week" says "No weekly goals yet."; Most used says "No usage recorded yet today."; Reset says "No Reset running." Nothing says what the app is or what to do first; 7 of the cards render in empty form.
- Loading: skeleton cards (`:28-36`).

### Blocker tab `app/(tabs)/blocking.tsx` (tab 2, 1 tap)
- Purpose: container with 2 chips, Apps / Focus. No title of its own, so the chip row sits directly under the status bar.
- Sections: chip row (2), then the selected inner screen.
- First seen: chips, then big "Apps" title (+ "+ Add app" button, `apps.tsx:195-204`).
- Primary action: none at tab level; inner screen decides.
- Scroll: inner screens scroll; the chip row scrolls away? No, it is outside the ScrollView, so stays fixed (good).
- Selection state resets to Apps each time the tab remounts (plain `useState`, `blocking.tsx:21`).

### Apps (inside Blocker, section "Apps") `app/(tabs)/apps.tsx`
- Purpose: manage the Blocklist, never-blocked list, Limits, Groups.
- Sections: header "Apps" + "+ Add app"; then (cond) picker card "Installed apps" with search + full installed-app list; Blocklist (n) card; "Never blocked (n added by you)" card with paragraph, package-name input and button; "Schedules and Pause" link card; Limits (n) card with inline add form; Groups (n) collapsed card. = 5 cards + 1 conditional.
- First seen: "Apps" + "+ Add app" and the Blocklist card.
- Primary action: "+ Add app" (header right, filled button). Clear.
- Scroll: yes (~3 screens when Limits form or Groups are open; picker list is very long, inline).
- Empty: Blocklist "Nothing blocked yet. Tap "+ Add app" or start a Group." Limits "No Limits. Cap an app or Group by minutes a day, or by opens a day." Groups hidden by default so presets are invisible until tapped.
- Per-row actions: "Lock"/"Gate" (habit-gated blocking) and "Remove", both text links, 48 dp high. "Lock" is unexplained until tapped.

### Focus (inside Blocker, section "Focus") `app/(tabs)/focus.tsx`
- Purpose: start a Focus Session or Beast Mode; see history.
- Sections idle: header "Focus"; Beast Mode switch card; "Start a Focus Session" card with four buttons 15/25/45/60 min; "Recent sessions" card. = 3 cards. Running: session card (countdown + "End early" or "Emergency exit") + Recent sessions = 2 cards.
- First seen: "Beast Mode" card (a dangerous opt-in comes BEFORE the normal start card).
- Primary action: the four duration buttons (primary colour). No default; user must choose a duration.
- Scroll: usually no (3 short cards), history may push it.
- Empty: "None yet." Nothing explains that a Focus Session blocks the whole Blocklist, except after it starts ("Your whole Blocklist is blocked, with no Passes.", `:70`).

### Insights `app/(tabs)/insights.tsx` (tab 3, 1 tap)
- Purpose: 7-day usage and block analytics (also habits and Reset stats).
- Sections: 1 tile grid (7 tiles: Total, Daily average, Busiest day, Top app, App opens, Went back, Unprotected) + 6 cards (Last 7 days bar chart, By app, Why you opened blocked apps, Unprotected gaps, Habits, Reset: Triggers) + Share button = 14 distinct items.
- First seen: the stat-tile grid (7 numbers, no heading).
- Primary action: none (Share button is last, `:290`).
- Scroll: yes, long (about 4-5 screens).
- Empty: per-card muted sentences, but all 7 tiles still render ("None", "n/a", "0m"). Habits card: "No Habits yet. Add one from Today."
- Content overlap inside the screen: tile "Total" = "Last 7 days" total; tile "Top app" = first row of "By app"; tile "Went back" = "Went back instead" row; tile "Unprotected" = "Unprotected gaps" card.

### You `app/(tabs)/you.tsx` (tab 4, 1 tap)
- Purpose: gamification, rewards, data export, settings entry. "You" does not say that.
- Sections: header "You" + theme toggle; 1 Settings link card ("Settings, blocking status and Heartbeat"); Level/XP card; 2 Share cards (week, level); Streak freeze card; Daily Quests card; Weekly Quests card; Rewards card (with add form); Badges card (12 badges, all listed, locked ones at 50% opacity); Export/Import data card; links card (Schedules and Pause, Reason log, Permissions setup). = 11 cards/blocks.
- First seen: a single-row card whose label is "Settings, blocking status and Heartbeat" (jargon).
- Primary action: none.
- Scroll: yes, longest screen in the app (about 5-6 screens).
- Empty: progress-dependent cards are hidden until `progress` loads (no skeleton); Rewards "No Rewards yet. Add something to spend Points on."; badges all shown locked.

### habit/new `app/habit/new.tsx` (2 taps: Today > New Habit)
- Purpose: create a habit. Step 0 (first time only): "Who do you want to become?" + prefilled input "I am someone who " + Continue. Step 1: identity echo + HabitForm.
- HabitForm (`components/habit-form.tsx`) = 8 fields: Habit name, Cue (4 chips + sub-input), Starter version, Full version (optional), Days (7 chips), Reward (optional), error, submit. Only name and starter are really required; cue defaults to time 07:00 and days default to every day.
- First seen: the label "Habit name" and input. Primary action: "Create Habit" at the bottom. Scroll: yes (keyboard on top of it). Empty: n/a.
- Jargon with no explainer: Cue, Starter version (only hint is "something you can do in 2 minutes").

### habit/[id] `app/habit/[id].tsx` (2 taps: Today > Details)
- Sections: streak card with 28-day dot trail; (cond) reminder card; the full edit HabitForm (Save); "Archive Habit" ghost button. Title = habit name.
- First seen: "N-day streak". Primary action: Save (edit form dominates a detail screen; there is no read-only view). Scroll: yes.

### habit/next `app/habit/next.tsx`
- Invisible redirect (blank QScreen then Redirect) to the next due habit or Today. Only from native block screen.

### weekly-review `app/weekly-review.tsx` (2 taps: Today > Weekly review; only visible if at least one habit today)
- Purpose: per habit Keep / Shrink to Starter / Grow, plus a note.
- Sections: one card per habit (name, "x of y days done, z missed", 3 chips, conditional hint and "Edit the full version" button) + label + multiline note + Save review. Count = N + 3.
- First seen: first habit card (no intro). Primary action: "Save review" at bottom. Scroll: yes with 3+ habits.
- Empty: "No Habits to review yet." (unreachable since the entry button only shows with habits).
- Note: "Weekly review" button is "primary" only when `reviewDue`, otherwise ghost; the Sunday report notification is separate (Settings toggle).

### reset `app/reset.tsx` (2 taps: Today > Open Reset)
- Sections: "Day x of y" card (progress bar, held/slipped counts, replacement sentence); "Today" card (I held / I slipped); "Log an urge" secondary button; "End this Reset" ghost. = 2 cards + 2 buttons.
- Primary action: "I held today". Scroll: no. Empty (no program): card "No Reset running" + Start button.
- "End this Reset" has no confirmation (`:83-87`).

### reset-start `app/reset-start.tsx` (2 taps: Today > Start a Reset)
- Sections: How long (chips from RESET_LENGTHS, default 3 days); What will you cut back (group/app chips + overnight toggle chip + explainer); "When I feel the urge I will..." (habit chips + free text); "Start N day Reset" (size lg). = 3 cards + CTA.
- Primary action: Start button at bottom (large). Scroll: yes if many apps (every blocklisted app is a chip). Empty: "Add apps or a Group in the Blocker first, or start without." (no link).
- Toggle for overnight block is rendered as a chip, not a switch.

### urge `app/urge.tsx` (4 taps minimum; see section 2)
- 5-step wizard in one card: trigger (chips + free text + Next) > intensity (1-5 + Breathe) > breathe (20 s, Skip/Next) > outcome (resisted / gave in) > saved (Done). Optional "From a blocked app" line. Primary action per step is clear; best-structured flow in the app.
- No way in from Today or any tab.

### settings `app/settings.tsx` (2 taps: You > Settings)
- Sections (heroui cards): Blocking status (On/Off + last heartbeat), Passes (3 steppers), Nudges (toggle + 2 steppers), Pause and reports (Pause toggle + Sunday report toggle). = 4 cards. Plain ScrollView, no Q components.
- First seen: "Blocking status ... Last heartbeat: never". Primary action: none. Scroll: about 1.5 screens.
- Daily screen-time goal (ring on Today) has no control anywhere; `daily_goal_min` is read at `lib/use-home-data.ts:27` but never written in the UI, so the goal is fixed at 180 min.

### schedules `app/schedules.tsx` (2 taps from Apps or You)
- Sections: Pause mode card; Schedules (n) card with add-form (start, end, days, mode, app targets). 2 cards, 335 lines, heroui components. Reached from Blocker>Apps (3 taps), You (2 taps).
- Pause also lives in Settings (toggle). Same state, two UIs.

### reason-log `app/reason-log.tsx` (2 taps: You > Reason log)
- One FlatList of raw lines "date · com.package.name · Continued: reason / Went back". Header hidden, unstyled RN Text, no back button in UI (only system back). Shows package names not app names. Empty: "No blocks yet".

### onboarding `app/onboarding.tsx` (auto on first launch; later You > Permissions setup)
- Sections: title, one line, 3 permission steps (only the current one has a button, others at 50% opacity), Done/"Skip for now". Primary action: "Grant X". Clear, linear. No scroll expected. Header hidden. Note: the first screen after onboarding is the full Today dump.

### blocker `app/blocker.tsx`
- Dev tool; raw text. Unreachable except by deep link in debug. Ignore for IA but it is a route.

### Shared components of note
- `QCard` has 3 variants (plain / tinted / alert) (`components/ui/card.tsx:8`). Tinted is used for unrelated meanings (This week goals, Pass-ended check-in, urge saved). `BossCard` and `BuyFreeze` use heroui `Card variant="secondary"` instead, so they look different from QCards.
- `QScreen` heading is a `display`-size title (`screen.tsx:31`), so tab titles are huge; Today has no title at all, only a muted "Today" label above the ring.

## 2. Tap counts from launch (already onboarded; app opens on Today)

| Job | Taps | Path / notes |
|---|---|---|
| Log a Habit (existing) | 1 | Tap the row on Today (`today-habits.tsx:50-60`), or the "Done" button in Next up. May need a scroll if banners are showing. Long-press = Starter version (hidden gesture, only in a11y hint `:56`). |
| Create a Habit | 2 taps + 2 text fields (returning); 3 taps + 3 text fields (first ever) | New Habit (button at bottom of the habits card) > [identity text + Continue on first ever] > name + starter > Create Habit. Cue/days/reward optional but all 8 fields are in view. |
| Start a Focus Session | 3 | Blocker tab > "Focus" chip > pick a duration. Beast Mode: +2 (switch + confirm Alert). |
| Add a Block | 3 (4 with Done) | Blocker tab (opens on Apps) > "+ Add app" > tap an app in the long installed-app list (search optional, +1 to 2). |
| See today's progress | 0 taps, but scroll | Ring is the 5th block on Today, under the habits card and mascot. There is no single "progress" number: habits (identity score), screen-time ring, Streak/Points, trail, weekly goals, boss are six separate indicators. |
| Do the Weekly review | 2 minimum (scroll + 1) then 1 save; realistic 4-6 | Today > scroll to the bottom of the habits card > "Weekly review" > (choose per habit; default Keep) > Save review. Only reachable once a habit exists. |
| Log an Urge | 8 with a Reset running; 10 without | With Reset: Today > scroll to Reset card > Open Reset (1) > Log an urge (2) > trigger chip (3) > Next (4) > Breathe (5) > Skip (6) > I resisted/I gave in (7) > Done (8). With no Reset it is only reachable via the block screen or by starting a Reset first (Start a Reset > Start N day Reset > Log an urge ...). No home/tab shortcut; first-run user cannot find it. |
| Start a Reset program | 2 minimum | Today > scroll to Reset card > "Start a Reset" > "Start 3 day Reset" (defaults for length, no apps, no replacement). Realistic 4-7 taps with a Group, apps, overnight chip, replacement. The card is 7th block, below the ring. |

## 3. Ranked structure / clarity problems (15)

1. **HIGH: Today is an unprioritised dump of 8-10 blocks answering different questions.** `index.tsx:40-142`. Habit checklist, mascot, screen-time ring, Streak/Points, Reset, trail, weekly goals, boss, usage list. No heading, no hierarchy: ring is display-size 220 px while the thing the user does daily (log habit) is a regular card above it. Hurts: no first-glance answer, long scroll, empty-state clutter (7 blocks say "none yet" for a new user).
2. **HIGH: The core action (Habit logging) lives in a card with 5 competing buttons.** `today-habits.tsx:22-27,42-48,51-64`: Next-up CTA, per-habit Details button (repeats for every habit), Weekly review, New Habit. The same habit appears twice (Next up + list) and the "Done" button logs the same thing as tapping the row. Hurts: no single primary action; habit list gets taller with every habit.
3. **HIGH: You tab is 11 unrelated blocks with no grouping and no title meaning.** `you.tsx:49-125`. Settings link, Level, two Share cards, Freeze, daily and weekly Quests, Rewards, 12 Badges, data export/import, three links incl. Schedules/Reason log/Permissions. Mixes gamification, config, backup and navigation. Hurts: the tab name "You" gives no way to predict where Schedules or Reason log live; the longest scroll in the app.
4. **HIGH: Same concepts reappear on several screens with different shapes** (see section 4). Streak (5 places), Points (4), Daily/Weekly Quests (Today trail/This week vs You lists), Pause/Schedules (4 entry points), usage by app (Today, Insights, Apps). User cannot tell which is the "real" one.
5. **HIGH: Unexplained game/domain jargon on first sight.** Streak, Points, XP, Level, Trail, Boss, Quests, Pass, Blocklist, Reset, Group, Limits, Heartbeat, Cue, Starter version, Identity score/votes, Nudges, Beast Mode, Gate/Lock, Freeze, Rewards. Evidence: `index.tsx:70,72,80` ("Today's trail", "N-day Streak", "N Points" with no unit meaning), `boss-card.tsx:50,61` ("Weekly boss: ...; reward 50 XP, 20 Points"), `intent-checkin.tsx:45` ("Pass ended"), `you.tsx:50` ("Heartbeat"), `today-habits.tsx:39` ("Identity score: N votes in the last 30 days"). Only "Streak freeze" and "Never blocked" carry a one-line explanation. No glossary / help screen exists.
6. **HIGH: Several flagship features are buried behind other flows.** Urge log: 8 taps, only inside a running Reset or the native block screen (`reset.tsx:82`); Focus: tab > chip (second level, `blocking.tsx:12-15`) and Today has no link to it although the Today trail's daily quests are Focus quests (`progress.ts:156,166`); Weekly review: a ghost button at the bottom of the habits card (`today-habits.tsx:51-58`); Schedules: reachable from Apps and You, not from Blocker top level; Permissions setup/Reason log: only via You.
7. **MED: Blocker tab hides two distinct features under a chip toggle and gives neither a title/purpose.** `blocking.tsx:24-46` + `apps.tsx:195` / `focus.tsx:57` (inner titles "Apps" and "Focus" stacked under the chips, so the screen has chips + display title). "Blocker" tab contains "Apps" which contains Blocklist + Never blocked + Limits + Groups + link to Schedules; Focus has its own mode switch. Chip selection is not persisted.
8. **MED: Apps screen mixes 5 management areas in one scroll, with Schedules link sandwiched between lists.** `apps.tsx:253-524`: Blocklist, Never blocked (with a raw package-name input, `:295-313`), Schedules link card (`:316`), Limits (inline multi-field form `:369-438`), Groups (collapsed, so presets are hidden `:441`). Per-row "Lock"/"Remove" text links (`:138,151`) are unlabelled-purpose and equal weight. The Limit form's target step (chips + search + "(pick a Group or search an app)") is hard to parse.
9. **MED: Focus screen leads with Beast Mode, not the normal start.** `focus.tsx:92-110` vs `:111-127`. A dangerous, irreversible mode toggle is the first card; no default duration; page title is "Focus" but the start card is titled "Start a Focus Session" (redundant) and the effect of a session ("whole Blocklist is blocked, with no Passes") is only revealed after starting (`:70`).
10. **MED: Insights is a data wall: 14 items, tiles duplicate cards, no insight or takeaway.** `insights.tsx:148-290`. 7 stat tiles first (no title), then 6 cards. Habit and Reset stats are appended at the bottom of a screen titled for screen time, and Insights contains no actions except Share. Today also has "Most used today", so top apps appear on both.
11. **MED: Inconsistent screen chrome and component families.** Tabs: custom QScreen display title (Today has none). Stack screens: native header (settings, schedules, habit, reset, urge, weekly-review) vs hidden header (onboarding, reason-log, blocker). Settings, Schedules, BossCard, BuyFreeze use heroui `Card variant="secondary"` + Tailwind classes; the rest use `QCard`. Reason-log is bare `Text` with raw package names and no back button. Three card variants carry no consistent meaning (`card.tsx:8`).
12. **MED: First-run / empty state tells the user nothing about what to do first.** Today shows ring 0m of 3h, "No weekly goals yet.", "No Reset running.", "No usage recorded yet today.", "Pick an Identity and add your first Habit." (`index.tsx:91,124`, `today-habits.tsx:42`, `reset-card.tsx:98`). Onboarding ends by dropping the user on this screen; it only covers 3 permissions, not Habit/Blocker. No sample, no single CTA. Reset-start says "Add apps ... in the Blocker first" with no link (`reset-start.tsx:80`).
13. **MED: Settings are split across 4 places and the key goal setting has no UI.** Pause is in Settings (toggle) and Schedules (card) and in Apps/You links; Sunday report toggle is under "Pause and reports"; "Schedules and Pause" is a Stack title while "Settings" is a separate screen; daily screen-time goal (the ring on Today) is read from `Blocker.getItem("daily_goal_min")` (`use-home-data.ts:27`) with default 180 and no UI to change it, so the primary dashboard number cannot be tuned.
14. **LOW: Streak means three different things.** Today `N-day Streak` (global, `index.tsx:70`), per-habit `Nd` (`today-habits.tsx:35`) and the You tab's streak, plus "Streak freeze" which protects only one of them. Not distinguished in label.
15. **LOW: Destructive / hidden actions lack safeguards or discoverability.** "End this Reset" fires immediately (`reset.tsx:83-87`); "Archive Habit" immediate (`habit/[id].tsx:93-103`); "Remove" on blocklist/limits/exempt rows immediate; long-press for the Starter version is only an accessibility hint; Habit detail has no read-only mode (it is the edit form).

## 4. Duplicated concepts shown on more than one screen

| Concept | Where |
|---|---|
| Streak (global) | Today `index.tsx:69-71`; You `you.tsx:63-66`; Habit detail `habit/[id].tsx:48`; Insights `insights.tsx:60` (per habit) |
| Streak (per habit) | Today row `today-habits.tsx:35`; Habit detail; Insights Habits card |
| Points | Today `index.tsx:72`; You level card `:65`; BuyFreeze; RewardsCard; BossCard reward text |
| Daily quests | Today trail (`index.tsx:79`) and You "Daily Quests" (`you.tsx:83`) |
| Weekly quests | Today "This week" (`index.tsx:86`) and You "Weekly Quests" (`you.tsx:87`) |
| Boss / XP | Today BossCard only, but XP/Level exist only on You |
| Identity score | Today `today-habits.tsx:38`; Insights `insights.tsx:50` |
| Habits summary | Today list, Insights Habits card, Weekly review, You (none) |
| Screen time by app | Today "Most used today", Insights "By app" + Top app tile, Apps row "x today" |
| Total time | Today ring; Insights "Total" tile + "Last 7 days" total |
| Reset | Today ResetCard; Reset screen; Insights "Reset: Triggers" |
| Urge log | Reset screen, Insights heatmap; block screen (native) |
| Schedules / Pause | Apps link (`apps.tsx:316`), You link (`you.tsx:121`), Settings Pause toggle (`settings.tsx:158`), Schedules screen Pause card |
| Blocking on/off status | Today banner, Settings status card, Insights "Unprotected" tile and card |
| Block reasons | Insights "Why you opened blocked apps" and You > Reason log |
| Share | You (week + level, 2 cards), Insights "Share weekly summary" |
| Focus | Blocker>Focus; quests on Today and You count Focus sessions; Settings mention "Focus Session or Beast Mode" in Pause note |
| Settings link | You first card, You links card (Permissions), Apps (Schedules) |

## 5. What works well and should be kept

- Four-tab bar with clear icons and the small label set (`_layout.tsx`).
- Urge wizard (`urge.tsx`): one question per step, one primary button, 60 s breathing, ends with "Done". Best-structured flow.
- Onboarding (`onboarding.tsx`): linear, only the current step has a button, clear Skip/Done.
- Reset-start: clear question-per-card structure and a single large CTA; Reset day screen has an obvious primary action ("I held today") and fits one screen.
- Weekly review: per-habit card with 3 chips and a single Save; defaults to "Keep", so the minimum path is short.
- Apps: single clear primary action ("+ Add app") and collapsed Groups; "Never blocked" explanation text.
- Habit logging itself: 1 tap, optimistic checkbox rows, min 48 dp touch targets, a11y labels everywhere (`today-habits.tsx`, `ui/*`).
- Habit form defaults (cue 07:00, every day) so creation can be done by filling 2 fields.
- Empty-state sentences are actionable in Apps/Insights/Rewards ("Tap "+ Add app"").
- Alert-variant banner for "Blocking is off" is appropriately loud and actionable.
- Focus running state (single countdown card with one button) and consistent skeleton loading cards.
- `QScreen`/`QCard`/`QButton`/`QChip` primitives are small and consistent where used; migrating the heroui screens to them would be low-risk.
