# Stillquest

A personal, local-first Android self-improvement app: it helps one person build habits, change behaviour and track progress across the areas of their life, with screen-time blocking as one of its tools.

## Language

**Block**:
A rule that stops one app or one Site from opening freely; opening it shows the block screen.
_Avoid_: Lock, ban

**Site**:
A website named by its domain, covering every subdomain of it; a Block can target a Site instead of an app. A Site has no Daily Limit or Open Limit, only always-block, Schedules, Focus Sessions, Beast Mode and Habit gates.
_Avoid_: URL, link, page

**Blocklist**:
The set of all Blocks.
_Avoid_: Blacklist, app list

**Block screen**:
The screen shown in place of a blocked app or Site, with a delay, an intent prompt and "go back" as the default.
_Avoid_: Overlay, interstitial

**Pass**:
A short time-boxed permission (5 minutes) to use a blocked app, earned by getting through the block screen; at most 3 per app per day, and never during a Focus Session or Beast Mode.
_Avoid_: Unlock, snooze

**Daily Limit**:
A cap on time spent per day in a Block or Group; reaching it blocks it.
_Avoid_: Quota

**Schedule**:
A recurring time window during which the Blocklist is blocked completely.
_Avoid_: Downtime

**Focus Session**:
A timed, on-demand block of the whole Blocklist in which no Passes are allowed.
_Avoid_: Timer, pomodoro

**Points**:
Spendable score earned from finished Focus Sessions, days spent under every Limit and Quests.
_Avoid_: XP, coins

**Streak**:
The count of consecutive days spent under every Limit; Pause mode freezes it.
_Avoid_: Chain

**Quest**:
A simple fixed daily or weekly goal, such as "under 2h of social media"; finishing one earns Points and may unlock a Badge.
_Avoid_: Challenge, task

**Badge**:
A permanent award from a small fixed list, unlocked by milestones.
_Avoid_: Trophy, achievement

**Block event**:
A record that a Block was triggered (app, time, outcome), written by the blocking service and later counted into stats and Points.
_Avoid_: Hit, interruption

**Open Limit**:
A cap on how many times a Block or Group may be opened per day, optionally with minutes allowed per open.
_Avoid_: Launch limit

**Group**:
A named set of Blocks (such as "Social") that a Limit or Schedule applies to as one.
_Avoid_: Category, folder

**Beast Mode**:
A Focus Session with no early end; only a deliberately hard emergency exit leaves it.
_Avoid_: Strict mode, hardcore

**Nudge**:
A gentle notification sent when use of a Blocklist app looks habitual (10 minutes of continuous use or 6 opens in an hour by default); it never escalates into a block by itself.
_Avoid_: Alert, doomscroll warning

**XP**:
A permanent score that only grows and sets the Level, earned from the same actions as Points.
_Avoid_: Experience points

**Level**:
The rank derived from total XP.
_Avoid_: Tier, rank

**Reward**:
A treat the owner defines for themself and redeems with Points.
_Avoid_: Perk, prize

**Pause mode**:
A switch that suspends Blocks and freezes the Streak for sick days or travel.
_Avoid_: Vacation mode, snooze

**Reason log**:
The record of reasons chosen on the Block screen, shown in Insights.
_Avoid_: Journal entry, diary

**Stay**:
One continuous period in a single app; it ends after 60 seconds away.
_Avoid_: Visit, session

**Award**:
One row in the append-only ledger recording an XP change and a Points change, with its reason and source.
_Avoid_: Transaction, score entry

**Pause period**:
A recorded span during which Pause mode is on; paused days neither extend nor break the Streak.
_Avoid_: Break, holiday

**Heartbeat**:
The timestamp the blocking service keeps writing while it runs, used to tell when blocking was off.
_Avoid_: Ping, keepalive

**Unprotected gap**:
A span between the last Heartbeat and the moment the app noticed the service was off, shown in Insights.
_Avoid_: Outage, downtime

**Habit**:
A small repeated action the owner wants to do, with a Cue, a Starter version and a full version; at most 7 are active.
_Avoid_: Task, goal

**Identity**:
The one "I am someone who..." statement that Habits, Reset and the Blocker all vote for; its score counts the votes of the last 30 days.
_Avoid_: Profile, persona

**Cue**:
What prompts a Habit: a time, a place or finishing another Habit.
_Avoid_: Trigger (a Trigger belongs to an Urge)

**Starter version**:
The 2-minute form of a Habit, kept to one short sentence; doing it counts and keeps the streak.
_Avoid_: Easy mode, minimum

**Habit stack**:
Habits chained by "after Habit X", ordered by Cue time; at most 3 in a chain.
_Avoid_: Routine

**Habit gate**:
A Block set to stay locked until a chosen Habit is done today; Payment mode and Exempt apps still override it.
_Avoid_: Habit lock

**Reset program**:
A 3, 7 or 14 day run in which the owner cuts back chosen apps or Sites; a slipped day does not end it.
_Avoid_: Challenge, cleanse, treatment

**Urge**:
A logged moment of wanting to open a distracting app or Site, with a Trigger, intensity 1 to 5 and whether it was resisted or gave in.
_Avoid_: Craving, relapse

**Trigger**:
What set an Urge off (Boredom, Stress, Before bed, or the owner's own).
_Avoid_: Cause, Cue

**Weekly review**:
A once-a-week look back at each Habit, where the owner picks to keep, shrink or drop it.
_Avoid_: Report (the Sunday report is the Blocker's)

**Area**:
A named part of life the owner is improving (such as Body, Craft, People or Mind) that groups Habits; it is a label, not a tab.
_Avoid_: Category, module, goal

**Measurement**:
An optional number a Habit logs each day or week (such as weight or words written) so progress shows as a trend, not only done or missed.
_Avoid_: Metric, stat

**Journal entry**:
One private entry per day, made of optional prompt answers and free text; saving it logs the journal Habit.
_Avoid_: Diary, note, Reason log

**Goal**:
An outcome the owner wants (such as finishing a novel), with an Area, an optional date and up to 5 milestones, served by linked Habits; at most 3 are active.
_Avoid_: Target, objective

**Life wheel**:
A monthly 1 to 10 rating of each visible Area, shown beside last month's.
_Avoid_: Score, assessment

**Project**:
A novel the owner is writing, tracked as a words-per-day Habit with a chapter count; at most 3 are active.
_Avoid_: Book (a Book is something read)

**Rank**:
A letter (E to S) derived from Level, shown on the You tab; it never goes down.
_Avoid_: Tier, grade

**Stat**:
An Area's own score, grown from the XP earned in that Area, shown on the You tab.
_Avoid_: Attribute
