# Device checklist: unplugged signed release build (owner's phone)

**Status: NOT YET RUN on the new blocking mechanism.** This needs the owner's phone, unplugged. Nothing below
is ticked. The earlier Xiaomi run (2026-12-14) tested the old Accessibility Service build; its results do not
carry over and are kept only as history in [xiaomi-findings.md](xiaomi-findings.md). Emulator-only notes are in
[emulator-notes.md](emulator-notes.md) and do not replace this run.

How blocking works now (no Accessibility Service): a foreground service (`BlockerService`) polls Usage access
(`UsageStatsManager`) for the app in front while the screen is on, asks the rules engine whether to block it,
and shows the block screen as a window drawn over other apps (the "Display over other apps" permission).
Three permissions the owner grants: Usage access, Display over other apps, Notifications. Habits and Reset add no
new grants (the manifest also gains `VIBRATE` from expo-notifications; see [store/permissions.md](store/permissions.md)).

## 0. Build, sign and install

1. One time: `scripts/create-release-keystore.sh`. It writes the keystore to `~/.config/stillquest/`
   (outside the repo) and `apps/native/keystore.properties` (gitignored). **Back up the keystore and its
   password now.** Without them an installed release cannot be updated; you would have to uninstall and lose
   local data. Never commit either file.
2. Build for the phone (arm64):
   `cd apps/native && bunx expo prebuild --platform android && cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`
   (add `-x lintVitalRelease -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x generateReleaseLintVitalReportModel` if lintVital hangs).
   Without `keystore.properties` (or the `STS_KEYSTORE_*` env vars) a release build **fails** with "No upload
   keystore configured"; there is no debug-key fallback for release. If `./gradlew` picks a JDK that is too
   new, set `JAVA_HOME` to a JDK 17.
3. Verify the signature: `apksigner verify --print-certs apps/native/android/app/build/outputs/apk/release/app-release.apk`
   shows your certificate, not "Android Debug".
4. Install once over USB: `adb install -r app-release.apk`. Then **unplug** the cable for every test below
   (USB keeps the phone out of Doze and keeps the CPU awake, so a plugged-in run proves nothing).
5. Open the app and finish first run: pick one Area and tap "Add this Habit" (Today must not flash first, and back
   must leave the app). Then add Chrome (`com.android.chrome`) from the Blocker tab ("Set up blocking" > Apps); the
   first Block opens the permission screen (Usage access, Display over other apps, Notifications). The test deep link
   is debug-only; do not rely on it.

   First-run checks: day one Today shows only the Next up hero and the checklist; after the first log the player
   strip, Journal, Sleep, Reading and "I have an urge" appear; "Make this yours" edits the Identity; the Blocker tab
   shows only the "Set up blocking" card until a Block exists.

## 1. Recommended phone setup (to verify on device)

Menu names differ between vendors; these are the usual places. Record what the phone really offered in
[xiaomi-findings.md](xiaomi-findings.md) (or a new findings file for another phone).

- [ ] Autostart ON for Stillquest (needed for the boot receiver).
- [ ] Battery: No restrictions for Stillquest, so the foreground service is not killed.
- [ ] Lock the app in Recents.
- [ ] Notifications allowed for Stillquest, including the "Blocking status" and Nudge channels.
- [ ] "Display over other apps" is ON, and any "Display pop-up windows while running in the background" /
      "Show on lock screen" permission the phone lists is ON.

## 2. Tests

For every test: do the steps unplugged, tick Pass or Fail, and write what you saw.

### T1. Latency to block

Steps: Blocklist contains Chrome, blocking on, no Focus Session. Press home, open Chrome from the launcher,
5 times (also once from a link and once from Recents). Optional measurement over adb on a debug build:
`scripts/measure-block-latency.sh -n 5`.
Expected: the block screen appears over Chrome within about a second (the service polls every 0.5 s); Chrome
content is not usable.

- [ ] Pass [ ] Fail. Result (ms, median):

### T2. Block screen shows and dismisses

Steps: open Chrome (blocked). Tap "Go back"; check you land on the home screen and Chrome stays closed behind it.
Open Chrome again, wait out the countdown, pick a reason and Continue; check Chrome is usable.
Expected: the block screen shows over the blocked app and goes away on both actions; nothing is left over the
home screen; the keyboard opening over the emergency-exit phrase field in Beast Mode does not drop the screen.

- [ ] Pass [ ] Fail. Result:

### T3. Pass expiry

Steps: take a Pass (5 minutes) in Chrome and use Chrome normally. After 5 minutes, with Chrome still in front,
and again after leaving and coming back.
Expected: Chrome works during the Pass; at expiry the block screen returns over Chrome (also when Chrome has
been in front the whole time). Passes are capped at 3 per app per day and refused in Focus Session and Beast
Mode. If an intent note was typed, it comes back as a notification when the Pass ends.

- [ ] Pass [ ] Fail. Result:

### T4. Reboot

Steps: restart the phone. Do not open Stillquest. Unlock, then open Chrome.
Expected: Chrome is blocked (the boot receiver restarted the service). Then open the app: Settings shows
blocking on and a fresh Heartbeat.

- [ ] Pass [ ] Fail. Result:

### T5. Long idle (Doze and App Standby)

Steps: with blocking on and the phone unplugged, screen off, leave it untouched for at least 2 hours (ideally
overnight, 8 hours). Wake it and open Chrome. Then open the app and look at Settings (Heartbeat) and
Insights (Unprotected gaps).
Expected: Chrome is blocked on the first open; no Unprotected gap covers the idle period (or any gap is
explained by findings you record).

- [ ] Pass (2 h) [ ] Pass (overnight) [ ] Fail. Result:

### T6. Force-stop and swipe-away

Steps: (a) swipe the app out of Recents, wait 10 s, open Chrome. (b) Settings > Apps > Stillquest > Force stop,
then look for the "Blocking is off, tap to turn it back on" notification and tap it.
Expected: (a) Chrome is still blocked (a foreground service survives the swipe). (b) Force-stop is only mitigated,
never prevented: write down how long blocking was off and how you were told.

- [ ] Pass [ ] Fail. Result:

### T7. Payment mode

Steps: pull down the "Blocking is on" notification and tap "I'm paying: pause 60 s". Open a blocked app, then
wait 60 s and open it again. Also check the same action on the block screen.
Expected: during the 60 s nothing is blocked and the notification says "Payment mode: blocking paused" with no
second start action; blocking resumes by itself after 60 s.

- [ ] Pass [ ] Fail. Result:

### T8. Exempt apps are never blocked

Steps: put a bundled exempt app (Google Pay, your bank, the phone app, Messages) and your default dialer and
SMS app on the Blocklist (the picker should show them disabled with a reason; if one is on the list anyway,
that is a bug), start a Beast Mode session, and open each.
Expected: none of them is ever blocked, not even in Beast Mode, by a Limit, a Schedule or a Nudge block. Time
in them shows in Insights but does not count toward a Limit. An app you add under "Never blocked" behaves the
same.

- [ ] Pass [ ] Fail. Result:

### T9. Google Pay with USB debugging off

Steps: Developer options and USB debugging OFF (turn them off after the install steps above). Open Google Pay
and pay or scan with it, with blocking on and Beast Mode running.
Expected: Google Pay works. It failed while Developer options was on and worked once it was off (see
[xiaomi-findings.md](xiaomi-findings.md)); this repeats that check on the new build, which also never blocks it.

- [ ] Pass [ ] Fail. Result:

### T10. Sunday report

The report is a notification armed for the next Sunday 18:00 local time (Settings > Sunday report must be on).
The receiver is not exported, so `am broadcast` from adb does not work.
Option A (preferred): leave the phone unplugged and idle across a Sunday 18:00 and check the notification
arrives (Doze may delay it; note the delay). Option B: set the phone clock to Sunday 17:58 (turn off automatic
date and time), wait for 18:00, then set automatic time back on.
Expected: a "Your week is ready" notification appears; tapping opens the app.

- [ ] Pass (A) [ ] Pass (B) [ ] Fail. Result:

### T11. Beast Mode emergency exit

Steps: Blocker tab, Focus section, start a Beast Mode session. Confirm there is no early end button, that Chrome is blocked with
no Pass, then open the emergency exit. Hold the button for 30 seconds, then type the (random) phrase and confirm.
Expected: the exit stays disabled until the hold finishes; a wrong phrase does not exit; the right phrase ends
the session ("Emergency exit" in recent sessions). The session survives swipe-away and reboot.
Known limit: force-stop during Beast Mode may give no alert; the Heartbeat gap is still recorded on Insights.

- [ ] Pass [ ] Fail. Result:

### T12. Nudge

Steps: lower the Nudge thresholds in Settings if offered (default 10 minutes continuous or 6 opens in an hour).
Use a Blocklist-adjacent app until the Nudge fires; try "Block for 30 min" and "Dismiss" on separate Nudges.
Expected: "Take a breather?" appears with the screen on; "Block for 30 min" blocks the app for 30 minutes (then
re-test Calculator, which did not block once on the old build); Dismiss clears it; silent during Schedules,
Focus, Beast Mode and Pause.

- [ ] Pass [ ] Fail. Result:

### T13. Habit gate

Steps: Today tab, add a Habit (for example "Read", Starter version "Read one page"). In the Blocker, set Chrome to
"locked until Read is done today". Open Chrome. Then log the Habit (Starter version is enough) and open Chrome again.
Also turn on Payment mode (or open an Exempt app such as the dialer) while the Habit is not done.
Expected: Chrome is blocked with a gate message until the Habit is logged today; after logging, Chrome opens
normally; the gate returns the next day. Payment mode and Exempt apps are never blocked by the gate.

- [ ] Pass [ ] Fail. Result:

### T14. Urge log from the block screen

Steps: with Chrome blocked, open it and tap "Log this urge" (beside Go back; Go back stays the primary button).
Check the blocked app is pre-filled, name a Trigger, rate intensity, do the breathing step and choose "resisted".
Repeat once choosing "gave in". Open Insights.
Expected: the flow takes about a minute with no shame copy; after "resisted" some XP is awarded, after "gave in" none
and nothing is lost; both Urges appear under Reset in Insights (top Triggers, time of day, resisted versus gave-in).
Also check "Do my Starter version" opens the next due Habit.

- [ ] Pass [ ] Fail. Result:

### T15. Full 3-day Reset program (release build)

Steps: start a 3-day Reset program choosing a Block or Group and an optional Schedule. Check the matching rules
appear in the Blocker. Mark day 1 held, day 2 slipped, day 3 held on three consecutive days (leave the phone
unplugged; reboot once between days). Then start a second program and abandon it.
Expected: the program survives reboot; the slipped day does not end it; it completes on day 3 with a Badge and
the Weekly boss bonus; ending or abandoning removes only the rules the program created, never ones that existed
before. Export from Settings, wipe or use a second install, import, and check Habits, Urges and the program return.

- [ ] Pass [ ] Fail. Result:

## 3. Sign-off

- [ ] All of T1 to T15 pass on the signed release build, unplugged.
- [ ] Findings written in [xiaomi-findings.md](xiaomi-findings.md) or a findings file for this phone.
- Date, phone model, Android version:
