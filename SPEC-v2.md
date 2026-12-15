# Stillquest: SPEC v2 addendum

Amends [SPEC.md](SPEC.md) (the app was called Screen Time Saver). Each decision links to the ticket that holds its detail; see the [map](https://github.com/Daanish2003/screen-time-saver/issues/34). Where this disagrees with SPEC.md, **this wins**. Vocabulary stays in [GLOSSARY.md](GLOSSARY.md) (add: **Companion**, **Payment mode**, **Exempt app**, **Streak freeze**, **Weekly boss**).

## 1. Goals

1. Pass Google Play review. 2. Fix the security findings. 3. A modern, gamified UI on every screen including the block screen. 4. Never obstruct payment, banking or phone apps. 5. Add the accepted features.

**Supersedes SPEC.md:** "Play Store distribution" is now **in scope**; sideload-only release, Accessibility blocking, "widget" and "data export" deferrals are replaced as below.

## 2. Release identity ([ticket](https://github.com/Daanish2003/screen-time-saver/issues/42))

- Name **Stillquest**, application id **`app.stillquest`**; repo and folder renamed to `stillquest`.
- Personal Play account (12 testers, 14-day closed test before production), Play App Signing with a separate upload key.
- Start fresh: no migration from the sideloaded `com.anonymous.*` install.
- Privacy policy on GitHub Pages.

## 3. Blocking mechanism ([ticket](https://github.com/Daanish2003/screen-time-saver/issues/39), [Play policy](https://github.com/Daanish2003/screen-time-saver/issues/35), [mechanisms](https://github.com/Daanish2003/screen-time-saver/issues/36))

- **Remove the Accessibility Service** from the Play build. Detect the foreground app by polling **UsageStats** in a **foreground service**; show the block screen in a **`SYSTEM_ALERT_WINDOW` overlay**. The pure-Kotlin rules engine, rules mirror and Block event queue are unchanged.
- Accept a brief (up to about 1 s) flash of the blocked app before the overlay.
- A quiet persistent notification shows blocking status and is the "Blocking is off" recovery surface; it needs a declared foreground-service type.
- Onboarding permissions become: usage access, display over other apps, notifications (Android 13+). Each needs a prominent in-app explanation.
- **Payment mode:** a one-tap 60-second pause from the block screen and the notification, for cases the exempt list misses.
- **Risks, unverified:** Play review of `SYSTEM_ALERT_WINDOW`, `PACKAGE_USAGE_STATS` and the foreground-service type; overlays also count in Play Integrity's app-access-risk signal, so payment apps may still be affected; polling latency and battery cost on MIUI.
- **Slice 0 test:** the owner believes the Google Pay refusal comes from USB debugging or the debug build, not accessibility. Before building, test the *current* build as a release APK without USB debugging. If accessibility proves harmless, revisit this section with that evidence.

## 4. Exempt apps ([ticket](https://github.com/Daanish2003/screen-time-saver/issues/40), [research](https://github.com/Daanish2003/screen-time-saver/issues/46))

Built from a bundled package-name list shipped with each release, default dialer and SMS read at runtime, apps discovered via `upi://pay` (declared in `<queries>`; no `QUERY_ALL_PACKAGES`) and owner additions. Shown **disabled with a reason** in the picker. Time in exempt apps shows in Insights but never counts toward Limits. Bundled package names are sourced from Google Play listings (see `packages/wire-fixtures/exempt-bundled.tsv`). Open: Telecom getter permissions; verify `upi://pay` discovery on the device.

## 5. Security ([ticket](https://github.com/Daanish2003/screen-time-saver/issues/41), [audit](https://github.com/Daanish2003/screen-time-saver/issues/38))

Release builds fail without an upload keystore; explicit `dataExtractionRules` and non-debuggable release verified; no database encryption; monotonic clock for Pass, Session and Pause with clock jumps logged as Unprotected gaps; random Beast Mode exit phrase per attempt; dependency bumps; no deep-link scheme in release; bridge input validation; non-blocking `bun audit` or Dependabot in CI; one-off git-history secrets scan; Kotlin Gradle dependency audit.

## 6. Look and feel ([ticket](https://github.com/Daanish2003/screen-time-saver/issues/43))

Base look **Quest Map**: light pastel, a trail of daily goals, a fox **Companion** (Mo) that levels with XP, weekly boss. Dark variant required. **Block screen:** breathing companion with calm copy, streak at stake, **Go back** primary, the 10-second wait becomes the breathing step, Continue secondary, **"I'm paying: pause 60 s"** always visible, and "Payment, banking and phone apps are never blocked". Dense stat tiles live in Insights. **Rules:** honour reduced motion (static companion), font scaling and TalkBack labels; haptics and sound respect system settings. Build with the design-system skill: tokens first, then shared components. Prototype: branch `prototype/gamified-ui`.

## 7. Added features ([ticket](https://github.com/Daanish2003/screen-time-saver/issues/44))

Streak freeze tokens (cost Points); weekly boss challenge; companion creature; haptics and sound on rewards; breathing step before Continue; payment-mode shortcut; bedtime wind-down (a Schedule preset); intent check-in note that returns after a Pass; home screen widget; local export and import; shareable progress card image. No server, account or social graph.

## 8. Play submission

Privacy policy URL; Data safety form (all data stays on the device); content rating questionnaire; declarations for foreground-service type, overlay and usage access, each with a plain justification; check targetSdk 36 and arm64-v8a in the release bundle; store listing and screenshots; 12-tester, 14-day closed test.

## 9. Tests

Keep Vitest and JVM tests. Replace the adb Accessibility checks with: foreground-app detection latency, overlay shows and dismisses, Pass expiry, reboot and idle on an unplugged **release** build, payment mode, exempt apps never blocked, Google Pay payment succeeds on a release build with USB debugging off. Add JVM tests for the monotonic clock and tamper gaps.

## 10. Build slices, in order

0. **Verify Google Pay** on a release APK of the current build (see section 3).
1. **Identity and hardening:** rename repo and app, `app.stillquest`, signing guard, extraction rules, deep-link removal, dependency bumps, CI audit, secrets scan.
2. **Mechanism swap:** UsageStats polling, foreground service, overlay block screen, new onboarding permissions, heartbeat, monotonic clock and tamper gaps, payment mode.
3. **Exempt apps:** bundled list, UPI discovery, picker UX.
4. **Design system and new look:** tokens, shared components, companion, Home, Apps, Focus, Insights, You, the new block screen, dark mode, accessibility.
5. **Gamification features:** streak freeze, weekly boss, breathing step, intent check-in, bedtime wind-down, haptics and sound, random exit phrase.
6. **Data and reach:** export and import, widget, share card.
7. **Play readiness:** privacy policy page, declarations, listing, closed test, release.

## 11. Decisions made during build

Choices that went beyond the text above. They are intentional and listed so they are explicit; change them here first.

- **Streak freeze (#58):** a freeze token costs **50 Points**, at most **2** are held at once, and a held token only covers a missed day on or after the day it was bought and at most **30 days** back (the same horizon as back-filling day-under-Limits Awards, `AWARD_BACKFILL_DAYS`). Today is never frozen. Tokens live in the Award ledger as `FREEZE_BUY` / `FREEZE_USE` rows, so nothing is stored twice.
- **Haptics switch (#61):** `FeedbackSettings.hapticsEnabled` (default on) turns reward haptics off without touching sound; reduced motion softens haptics to one light tap. There is no UI for it yet. Reward sounds are three short synthesized WAVs (`scripts/generate-sounds.py`), played with `expo-audio` unless the owner's silent setting is on, never in the device's silent mode, and mixed with other audio.
- **Payment mode and gaps (#55):** Payment mode pauses all blocking for 60 s and is recorded as an Unprotected gap of kind `payment` so Insights shows it, but it is excluded from "blocking was lost" alerts and counts: the pause was on purpose.
- **Pass-end prompt (#62):** the prompt appears only when the owner typed an intent note, as a notification and again as a card on Home on the next open. A Pass without a note ends silently (the block screen simply returns); a notification per Pass would be noise.
- **Clock guard (#56):** a wall-clock jump holds the trusted time until the wall clock agrees again, the phone reboots, or the same offset has lasted 24 h (`TamperGuardClock.RESYNC_AFTER_MILLIS`). See `docs/security-audit-followup.md`.
- **Exempt apps (#54):** the bundled list is only package names confirmed on Google Play (sources in the header of `packages/wire-fixtures/exempt-bundled.tsv`); the rules engine is the only place that decides an app is exempt.
