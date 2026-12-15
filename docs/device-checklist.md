# Device checklist: unplugged signed release build (Xiaomi)

Run on the owner's Xiaomi phone (22041219PI, HyperOS OS1.0.4.0, Android 14) on 2026-12-14 over adb, with the
signed arm64 release build (commit f012fa1), **while the phone was plugged into USB** (Wi-Fi adb was used for
most commands). Ticked boxes are things actually observed; unticked ones were not done and say why. Nothing in
the unplugged, long-idle sense (T5) has been run yet. Emulator-only notes are in [emulator-notes.md](emulator-notes.md)
and do not replace this run. Record Xiaomi-specific findings in [xiaomi-findings.md](xiaomi-findings.md).

## 0. Build, sign and install

1. One time: `scripts/create-release-keystore.sh`. It writes the keystore to `~/.config/screen-time-saver/`
   (outside the repo) and `apps/native/keystore.properties` (gitignored). **Back up the keystore and its
   password now.** Without them an installed release cannot be updated; you would have to uninstall and lose
   local data. Never commit either file.
2. Build for the phone (arm64):
   `cd apps/native && bunx expo prebuild --platform android && cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`
   (add `-x lintVitalRelease -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x generateReleaseLintVitalReportModel` if lintVital hangs).
   Without `keystore.properties` (or the `STS_KEYSTORE_*` env vars) the build falls back to the debug key; do
   not use that APK for this checklist.
3. Verify the signature: `apksigner verify --print-certs apps/native/android/app/build/outputs/apk/release/app-release.apk`
   shows your certificate, not "Android Debug".
4. Install once over USB: `adb install -r app-release.apk`. Then **unplug** the cable for every test below
   (USB keeps the phone out of Doze and keeps the CPU awake, so a plugged-in run proves nothing).
5. Open the app, finish onboarding, switch the accessibility service on, and add Chrome
   (`com.android.chrome`) to the Blocklist from the Apps tab. The test deep link is debug-only; do not rely on it.

## 1. Recommended Xiaomi setup (to verify on device)

Menu names differ between MIUI and HyperOS; these are the usual places. Mark what you actually changed and
what the phone really offered in [xiaomi-findings.md](xiaomi-findings.md).

- [ ] Autostart: Settings > Apps > Manage apps > Screen Time Saver > Autostart ON (needed for the boot receiver).
- [ ] Battery: Settings > Apps > Manage apps > Screen Time Saver > Battery saver > **No restrictions**.
- [ ] Lock in recents: open Recents, long-press the app card (or the menu icon), choose Lock.
- [ ] Accessibility keep-alive: Settings > Accessibility > Screen Time Saver is ON; if HyperOS offers a
      "keep running / don't restrict" toggle there, enable it.
- [ ] Notifications: allowed for Screen Time Saver, including the Nudge channel (Nudges) and lock-screen display.
- [ ] "Display pop-up windows while running in the background" / "Show on lock screen" permissions, if the
      phone lists them for the app.

All of the above is a recommendation, not a verified result. Run the tests below once with the setup applied.
If a test fails, note whether it passes after a setting change.

## 2. Tests

Use this template for every test: do the steps unplugged, tick Pass or Fail, and write what you saw.

### T1. Blocks Chrome

Steps: Blocklist contains Chrome, service ON, no Focus Session. Press home, open Chrome from the launcher.
Expected: the block screen appears over Chrome within about a second; Chrome content is not usable.
Also try opening Chrome from a link in another app and from Recents.

- [x] Pass (plugged in) [ ] Fail. Result: with Chrome on the Blocklist the block screen came up for a cold
      `am start` (Chrome force-stopped first), a `VIEW https://example.com -p com.android.chrome` link, and the Chrome
      card in Recents (focus went to the Screen Time Saver overlay window each time). Time to block, measured from the
      device logcat clock (ActivityTaskManager `START ... chrome` to the first Screen Time Saver window taking focus /
      its surface being shown), 5 cold launches: window added 80 to 102 ms (median 85), surface shown 152 to 182 ms
      (median 170). Release builds do not log `block_shown`, so this uses system log lines only. Not tested with
      the phone unplugged. See "App Lock" in xiaomi-findings.md: this phone has MIUI App Lock on Chrome, whose
      confirm screen sits in front of Chrome after a force-stop or reboot, and it must be passed before the block
      screen can show.

### T2. Pass expiry

(Release builds do not write the `block_shown` / `outcome_recorded` logcat events, which name the blocked app;
only debuggable builds do. On a release build judge by what the screen shows.)

Steps: open Chrome, get through the block screen and take a Pass (5 minutes). Use Chrome normally. Note the
time. After 5 minutes (stay in Chrome, or leave and come back after expiry) look at what happens.
Expected: Chrome works during the Pass; at expiry the block screen returns. Taking Passes is capped at 3 per
app per day and is refused in Focus Session and Beast Mode.

- [x] Pass (plugged in) [ ] Fail. Result: Pass taken 02:55:49 (reason chip "Work", after the 3 s wait); Chrome
      worked; the block screen returned at 03:00:50 (5 min 1 s later, polled every second). Passes shown: "0 of 3"
      before, "1 of 3" after. In Focus Session and Beast Mode the block screen had no Continue and no reason chips
      (see T8).

### T3. Swipe-away from recents

Steps: with blocking on, open Recents, swipe the Screen Time Saver card away (if you locked it in recents,
unlock first; this test is the swipe case). Wait 10 seconds. Open Chrome.
Expected: Chrome is still blocked without opening the app again.

- [ ] Pass [ ] Fail. Result: NOT DONE. adb `input swipe` on the HyperOS recents screen only scrolled the card
      grid (the card was never dismissed, five attempts with different speeds, `dumpsys activity recents` still listed
      the app task and the process kept the same pid), so a real swipe-away was not reproduced. The process also
      cannot be killed from adb (`kill`/`am kill` refused or ignored while the Accessibility Service is bound).
      Owner: please do this one by hand (steps above).

### T4. Reboot

Steps: restart the phone. Do not open Screen Time Saver. Unlock, then open Chrome.
Expected: Chrome is blocked (accessibility service restarted by the system). Then open the app: Settings
shows blocking on and a fresh Heartbeat.

- [x] Pass (blocking part) [ ] Fail. Result: `adb reboot` at 03:14:22; `sys.boot_completed` at about 03:15:04
      (uptime 33 s); at 03:15:22 `enabled_accessibility_services` still listed the service, it was bound, the app
      process was already running (pid 4160) without the app ever being opened, and there was no "Blocking is off"
      notification. Opening Chrome at 03:15:30 showed the block screen (seen in a screenshot about 8 s later). The
      Beast Mode session started before the reboot was still running afterwards (T8). Not checked: Settings
      "fresh Heartbeat" screen text (not opened after boot).

### T5. Long idle (Doze and App Standby)

Steps: with blocking on and the phone unplugged, screen off, leave it untouched for at least 2 hours (ideally
overnight, 8 hours). Wake it and open Chrome. Then open the app and look at Settings (Heartbeat) and
Insights (Unprotected gaps).
Expected: Chrome is blocked on the first open; no Unprotected gap covers the idle period (or any gap is
explained by findings you record).

- [ ] Pass (2 h) [ ] Pass (overnight) [ ] Fail. Result: NOT DONE (needs the owner, unplugged, hours). What was
      checked instead, plugged in with a simulated unplug (`dumpsys battery unplug`), `dumpsys deviceidle
  force-idle` (deep state IDLE) and `am set-standby-bucket ... restricted` (bucket 45): the Accessibility Service
      stayed bound with the same pid (4160) through screen-off, wake and a Calculator launch (blocked), at 03:18 to
      03:19. All forced states were restored (`unforce`, `battery reset`, bucket `active`). This is not a substitute
      for the real run. Owner steps: unplug, leave the phone untouched and screen off for 2 h (ideally overnight),
      then open a Blocklist app (not one behind App Lock), then Settings (Heartbeat) and Insights (Unprotected gaps).

### T6. Force-stop warning

Steps: Settings > Apps > Screen Time Saver > Force stop. Look for the "Blocking is off / Tap to
re-enable" notification (it may take a short while, or show on next unlock). Tap it.
Expected: the warning appears, tapping it leads to re-enabling the accessibility service, and Chrome is
blocked again afterwards. Force-stop is only mitigated, never prevented: write down how long blocking was off
and how you were told.

- [x] Pass with a caveat [ ] Fail. Result: `am force-stop` at 03:09:54 (same code path as Settings > Force
      stop). The system immediately dropped the service from `enabled_accessibility_services` (it became null) and
      nothing was bound; Chrome was NOT blocked. No notification appeared by itself: after 1 min the app process was
      gone and no alarm was left, so nothing could post one. At 03:11:04 I opened the app: a red "apps are NOT being
      blocked" banner and a persistent high-importance "Blocking is off / Tap to re-enable" notification appeared at
      once. Tapping it opened Settings > Accessibility (the general page, not the app's own entry; the service is
      under Downloaded apps). After re-enabling the service the notification cleared and Chrome was blocked again.
      Blocking was off from 03:09:54 until I opened the app (about 70 s here; with nobody opening the app it stays
      off until the next boot or app open). That matches SPEC: mitigated, not prevented.

### T7. Sunday report

The report is a notification armed for the next Sunday 18:00 local time (Settings > Sunday report must be on).
There is no adb trigger any more: the receiver is not exported, so `am broadcast` from adb does not work.
Option A (honest end-to-end, preferred): leave the phone unplugged and idle across a Sunday 18:00 and check
the notification arrives (Doze may delay it; note the delay).
Option B (faster): on a Saturday or Sunday, set the phone clock to Sunday 17:58 (turn off automatic date and
time), wait for 18:00, then set automatic time back on. Tap the notification.
Expected: a "Your week is ready" notification (channel "Weekly report") appears; tapping opens the app.

- [ ] Pass (A) [ ] Pass (B) [ ] Fail. Result: NOT DONE (it is Monday; the phone clock was not touched). Observed:
      the alarm is armed and survived the reboot: `dumpsys alarm` shows `expo.modules.blocker.SUNDAY_REPORT`,
      RTC_WAKEUP, origWhen 2026-12-20 18:00:00, window +1 h. Owner: leave the phone to Sunday 18:00 (option A) and
      note the delay.

### T8. Beast Mode emergency exit

Steps: Focus tab, start a Beast Mode session with a long duration (the warning dialog appears). Confirm there
is no early end button, that Chrome is blocked with no Pass, then open the emergency exit. Hold the button
for 30 seconds, then type the phrase and confirm.
Expected: the exit button stays disabled until the 30-second hold finishes; the wrong phrase does not exit;
the right phrase ends the session and the session shows as ended by emergency exit. Then test that swipe-away
and reboot during Beast Mode keep the session running (it survives).

Known limit, verified on the phone only: the alert "Beast Mode is on but blocking was switched off" is sent from
`onUnbind` of the Accessibility Service, and Android does not guarantee `onUnbind` is called on a force-stop or
a process kill. So: start Beast Mode, then force-stop the app from App info (and separately switch the service
off in Accessibility settings) and record whether the alert appeared. A missing alert on force-stop is a known
gap, not a regression; the Heartbeat gap is still recorded on Insights when blocking returns.

- [x] Pass (plugged in; swipe-away not done) [ ] Fail. Result: Beast Mode 60 min started 03:11 after the warning
      dialog; the Focus tab showed only "Emergency exit" (no early end). Chrome: block screen with "Beast Mode: no
      early end", no Continue and no reason chips, still none after 12 s. Emergency exit (native overlay button, driven
      with `input`): a 10 s hold did nothing (exit stayed disabled); after a 32 s hold the button read "Held. Now type
      the phrase"; the wrong phrase "wrong phrase" left "Exit Beast Mode" disabled; the phrase "I choose to quit my
      focus session" enabled it. Reboot in the middle (03:14:22) kept the session: Chrome was still blocked in Beast
      Mode after boot, and the hold had to be done again from scratch (progress is not kept across reboot). Second run
      after the reboot: 32 s hold, phrase, Exit: the session ended 03:16; Focus > Recent sessions shows
      "14/12/2026, 3:11:56 am . Beast 60 min . Emergency exit". Force-stop during Beast Mode at 03:12:18: the service
      was dropped and NO alert appeared (known gap, confirmed). Opening the app afterwards showed the plain "Blocking
      is off" banner and notification, not the "Focus Session: blocking is off" wording. Switching the service off via
      settings mid-session: a "Blocking is off / Tap to re-enable" notification appeared within 4 s, with the plain
      title (it is not obvious from this whether `onUnbind` or the app raised it). Swipe-away during Beast Mode: not
      done (see T3).

### T9. Nudge

Steps: set Nudge thresholds low in Settings if offered (default is 10 minutes continuous or 6 opens in an
hour). Use a Blocklist-adjacent app (or a Pass in Chrome) until the Nudge fires. Try both actions on separate
Nudges: "Block for 30 min" and "Dismiss". Cooldown is 30 min per app, 5 a day.
Expected: a "Take a breather?" notification appears while the phone is unplugged and the screen on; "Block
for 30 min" blocks the app for 30 minutes; Dismiss clears it; it stays silent during Schedules, Focus, Beast
Mode and Pause.

- [x] Pass (plugged in) [ ] Fail. Result: a "Take a breather?" / "You keep opening Chrome." notification with
      "Block for 30 min" and "Dismiss" appeared at 02:55 right after a Pass was taken in Chrome with 10 opens this week
      (screen on, USB plugged in, so the "while unplugged" part is untested). Dismiss: the notification cleared and
      Chrome stayed usable. "Block for 30 min": worked for Compass and Clock (the block screen "Blocked for 30 min"
      with no Continue came up at once and again after leaving and re-opening). It did NOT work on one attempt with
      Calculator (03:27 to 03:28): after tapping "Block for 30 min" the app stayed usable and a re-launch 14 s later
      was not blocked; I could not reproduce it (cooldown) and have no log (release build). Treat as an open question.
      The Nudge only fired when a Pass was taken (7 quick opens alone did not fire it before the Pass).

## 3. Sign-off

- [ ] All of T1 to T9 pass on the signed release build, unplugged. (Not yet: T3, T5, T7 still to do by hand,
      everything else was observed plugged in only.)
- [x] Xiaomi findings written in [xiaomi-findings.md](xiaomi-findings.md).
- Date, phone model, Android/HyperOS version: 2026-12-14, Xiaomi 22041219PI (POCO light_p_in), HyperOS
  OS1.0.4.0.ULSINXM, Android 14, arm64-v8a.

## Note: Developer options and Google Pay

Google Pay failed while Developer options was on and worked once it was off (see [xiaomi-findings.md](xiaomi-findings.md)).
Turn Developer options on only for the install and `adb` steps above, then switch it off again before using payment apps.

