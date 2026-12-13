# Screen Time Saver: build-ready spec

A personal, Android-only clone of the BePresent screen-time app, for one user. Local-first, no payments, no social features. Vocabulary is in [GLOSSARY.md](GLOSSARY.md). Each decision links to the ticket that holds its detail (see the [map](https://github.com/Daanish2003/screen-time-saver/issues/1)). Where tickets disagree, the later one wins; those places are marked **Supersedes**.

## 1. Scope

**In v1:** Blocklist with Groups; Daily Limits and Open Limits; Schedules; Focus Sessions and Beast Mode; Passes; Nudges; Points, XP, Levels, Streaks, Quests, ~10 Badges; self-defined Rewards; Insights with a Sunday report; Reason log; Pause mode; permission health check; Quick Settings tile to start a Focus Session; Backup to a server.

**Out of scope:** iOS, social features (leaderboards, friends, accountability), payments and tiers, multi-user, partner perks, data export, home widget, stakes, Play Store distribution, pickups in usage stats, automated UI end-to-end tests.

## 2. Architecture

- **Monorepo:** Better-T-Stack (Turborepo, Bun, Biome). `apps/native` (Expo, `native-uniwind`, heroui-native), `apps/server` (Hono), `packages/{api,auth,db,config}`. tRPC, Drizzle, Postgres, Better-Auth, varlock for env.
- **Native blocking module:** a local Expo module (Kotlin, Android only) in `apps/native/modules/blocker`. A custom dev build is required; Expo Go does not work.
- **Source of truth:** on-device SQLite. The app works fully offline. The server only holds a Backup.
- **App to service bridge:** the app owns SQLite and mirrors rules (Blocklist, Limits, Schedules, thresholds, Streak and Points for the block screen) into SharedPreferences for the Accessibility Service. The service appends Block events and Stays to a small native queue; the app drains it on open and reconciles usage with UsageStats.

## 3. Native module (Kotlin)

Always-on pieces are native so they work when the React Native app is not running:

- Accessibility Service on window-state changes; foreground package detection only, never screen content.
- Block screen as native views in a `TYPE_ACCESSIBILITY_OVERLAY` (**Supersedes** the earlier RN block screen: launching the app is denied by MIUI and shows the blocked app for ~0.5 s).
- Beast Mode emergency-exit screen, Nudge notifications, Sunday report notification, Heartbeat writer.
- **Rules engine:** decision logic (blocked? Pass active? Limit reached? which Schedule?) in plain Kotlin with no Android imports. The service and overlay are thin wrappers. Every rule takes a `Clock`.
- **JS API (small):** set rules, read and clear the event queue, check service state, open settings, grant and read Passes.
- **Measured on a Xiaomi 22041219PI, Android 14:** overlay in ~40 to 120 ms; survives swipe-away, reboot and a 34-minute idle with battery saver on; a force-stop disables the service until re-enabled. See the [phone test](https://github.com/Daanish2003/screen-time-saver/issues/7).

## 4. Behaviour

**Block screen** ([build](https://github.com/Daanish2003/screen-time-saver/issues/13), [look](https://github.com/Daanish2003/screen-time-saver/issues/6)): Cost reframe layout: how far over the Limit, Streak, Passes used today, opens this week. A 10-second countdown, then one tap on a **reason chip** (Bored, Message someone, Look something up, Habit, Work, Other). **Supersedes** typed reasons in the data-model ticket. Continue grants a 5-minute Pass; at most 3 per app per day; no Continue in Focus Sessions or Beast Mode. The block screen reappears when a Pass ends. Go back sends the user Home and records the outcome.

**Limits and Schedules:** an app or Group may have a Daily Limit (minutes), an Open Limit (opens, optional minutes per open) and Schedules; any one blocks. A Schedule can run as a Focus Session or Beast Mode.

**Focus Session:** timed, whole Blocklist, no Passes. Beast Mode adds no early end and a hard emergency exit (hold 30 s and type a phrase). Alert if the service is disabled during it (Android cannot truly lock it).

**Nudges** ([detail](https://github.com/Daanish2003/screen-time-saver/issues/10)): evaluated and posted by the service. 10 minutes continuous or 6 opens in an hour (adjustable). Actions: Block for 30 min, Dismiss. Cooldown 30 min per app, 5 a day; silent during Schedules, Focus, Beast Mode and Pause. Small XP for responding, capped at 3 a day.

**Awards:** Points (spendable) and XP (permanent, drives Level) from the same actions: finished Focus Sessions, days under Limits, Quests, Nudge responses. A Streak counts consecutive days under every Limit and skips Pause periods. Quests are fixed; Badges are fixed (~10).

**Service switched off** ([recovery](https://github.com/Daanish2003/screen-time-saver/issues/13)): the service writes a Heartbeat. The app checks on every open and after boot. A persistent "Blocking is off, tap to re-enable" notification appears while the app is alive; Home shows a loud banner; Insights lists Unprotected gaps.

**Onboarding permissions:** exactly three: Accessibility Service (with a plain disclosure that it only reads which app is in front), notifications (Android 13+), usage access. Battery exemption, autostart and overlay settings are not needed.

## 5. Screens ([layouts](https://github.com/Daanish2003/screen-time-saver/issues/14))

Five bottom tabs: **Home** (Ring layout plus today's Quests), **Apps** (Blocklist, Groups collapsed by default, Limits), **Focus** (timer and presets, with Beast Mode as a toggle with a warning), **Insights** (7-day chart, reason chips breakdown, Unprotected gaps, Sunday report), **You** (Quests, Badges, Rewards, Settings; blocking status and Heartbeat first). Plus Onboarding and Schedules (reached from Apps and Settings) and the native Block screen. Prototype: branch `prototype/remaining-screens`, and `prototype/block-and-home-ui`. Components: heroui-native with uniwind.

## 6. Data model ([base](https://github.com/Daanish2003/screen-time-saver/issues/5), [amended](https://github.com/Daanish2003/screen-time-saver/issues/11))

Tables: Block (at most one Group), Group, Limit (kind: minutes or opens, target Group or Block, value), Schedule (with mode), Focus Session (mode, source, planned and actual duration, how it ended), daily usage totals (per day and per app: minutes and opens), Block event (outcome and reason chip), Nudge, Quest progress, Badge unlocked, Award (append-only: XP change, Points change, reason, source id), Reward (name, Points cost, active; a redemption is a negative-Points Award), Pause period, Settings. Streaks and Level are derived. The weekly report is derived on open. Every synced row has a client UUID, `updated_at` and a soft-delete flag. Raw Stays are rolled into daily totals and dropped after 90 days.

## 7. Backend and Backup

One-way phone-to-server Backup, last-write-wins per row, restore as a one-time pull. tRPC with push-changes and pull-snapshot only. Better-Auth with a single seeded account (no sign-up page); session in secure storage. Postgres mirrors the synced tables through Drizzle with an owner id, upserting by id. Triggers: on open, daily on Wi-Fi while charging, manual "Back up now"; failures are silent apart from a "last backed up" line.

## 8. Dev, test and release ([hosting](https://github.com/Daanish2003/screen-time-saver/issues/8), [testing](https://github.com/Daanish2003/screen-time-saver/issues/15))

- **Dev:** Postgres in Docker Compose; JDK 17 and the Android SDK; local Gradle builds; USB `adb` with `adb reverse`.
- **Release:** a locally built, signed APK sideloaded by hand; keystore out of git. Server on a managed host (such as Fly.io) with a managed free-tier Postgres (such as Neon); check current limits at setup.
- **Secrets:** only in gitignored `.env` files and the host's secret store; a committed `.env.schema` lists names only. The repo is public.
- **Tests:** Vitest for TypeScript rules; JUnit on the JVM for the Kotlin rules engine; injected clocks; a manual adb device checklist plus script before each release (blocks Chrome, Pass expiry, swipe-away, reboot, idle); CI (GitHub Actions) runs type-check, Biome, Vitest, JVM tests and a debug Android build.

## 9. Risks and open points

- Tested on one phone (Xiaomi, Android 14), a debug build, plugged into USB, so Doze and App Standby were not truly exercised. Re-check on a release build unplugged.
- Typing inside the overlay is untested, hence reason chips.
- A force-stop silently disables blocking; mitigated, not preventable.
- Sideloaded only. Play distribution would be a policy risk for Accessibility use.
- React Native Reusables not adopted; Expo SDK 58 support unverified.

## 10. Build slices, in order

1. **CI and test scaffold:** Vitest, JVM test setup, GitHub Actions, Docker Compose Postgres, `.env.schema`.
2. **Rules and data:** pure TypeScript and Kotlin rule modules with injected clocks; SQLite schema and migrations.
3. **Native blocker:** Accessibility Service, overlay block screen with chips, Passes, Heartbeat, event queue, SharedPreferences mirror, adb device script.
4. **Core app:** tab navigation, Onboarding, Apps (Blocklist, Groups, Limits), Home, Settings with blocking status and health check.
5. **Focus and Schedules:** Focus Sessions, Beast Mode with emergency exit, Schedules, Quick Settings tile.
6. **Progress:** Awards, Points, XP, Streaks, Quests, Badges, Rewards.
7. **Insights and Nudges:** daily totals, 7-day chart, reason breakdown, Unprotected gaps, Nudges, Sunday report.
8. **Backend and Backup:** Hono, tRPC push and pull, Better-Auth seed, Drizzle schema, scheduled and manual sync, deploy.
9. **Release hardening:** unplugged release-build device checklist, signing, sideload.
