# Device checklist: unplugged signed release build (Xiaomi)

The owner runs this on their own Xiaomi phone. Nothing here has been run on the phone yet: every box is
unticked and every "Result" line is blank. Emulator-only notes are in [emulator-notes.md](emulator-notes.md)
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

- [ ] Pass [ ] Fail. Result:

### T2. Pass expiry

(Release builds do not write the `block_shown` / `outcome_recorded` logcat events, which name the blocked app;
only debuggable builds do. On a release build judge by what the screen shows.)

Steps: open Chrome, get through the block screen and take a Pass (5 minutes). Use Chrome normally. Note the
time. After 5 minutes (stay in Chrome, or leave and come back after expiry) look at what happens.
Expected: Chrome works during the Pass; at expiry the block screen returns. Taking Passes is capped at 3 per
app per day and is refused in Focus Session and Beast Mode.

- [ ] Pass [ ] Fail. Result:

### T3. Swipe-away from recents

Steps: with blocking on, open Recents, swipe the Screen Time Saver card away (if you locked it in recents,
unlock first; this test is the swipe case). Wait 10 seconds. Open Chrome.
Expected: Chrome is still blocked without opening the app again.

- [ ] Pass [ ] Fail. Result:

### T4. Reboot

Steps: restart the phone. Do not open Screen Time Saver. Unlock, then open Chrome.
Expected: Chrome is blocked (accessibility service restarted by the system). Then open the app: Settings
shows blocking on and a fresh Heartbeat.

- [ ] Pass [ ] Fail. Result:

### T5. Long idle (Doze and App Standby)

Steps: with blocking on and the phone unplugged, screen off, leave it untouched for at least 2 hours (ideally
overnight, 8 hours). Wake it and open Chrome. Then open the app and look at Settings (Heartbeat) and
Insights (Unprotected gaps).
Expected: Chrome is blocked on the first open; no Unprotected gap covers the idle period (or any gap is
explained by findings you record).

- [ ] Pass (2 h) [ ] Pass (overnight) [ ] Fail. Result:

### T6. Force-stop warning

Steps: Settings > Apps > Screen Time Saver > Force stop. Look for the "Blocking is off / Tap to
re-enable" notification (it may take a short while, or show on next unlock). Tap it.
Expected: the warning appears, tapping it leads to re-enabling the accessibility service, and Chrome is
blocked again afterwards. Force-stop is only mitigated, never prevented: write down how long blocking was off
and how you were told.

- [ ] Pass [ ] Fail. Result:

### T7. Sunday report

The report is a notification armed for the next Sunday 18:00 local time (Settings > Sunday report must be on).
There is no adb trigger any more: the receiver is not exported, so `am broadcast` from adb does not work.
Option A (honest end-to-end, preferred): leave the phone unplugged and idle across a Sunday 18:00 and check
the notification arrives (Doze may delay it; note the delay).
Option B (faster): on a Saturday or Sunday, set the phone clock to Sunday 17:58 (turn off automatic date and
time), wait for 18:00, then set automatic time back on. Tap the notification.
Expected: a "Your week is ready" notification (channel "Weekly report") appears; tapping opens the app.

- [ ] Pass (A) [ ] Pass (B) [ ] Fail. Result:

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

- [ ] Pass [ ] Fail. Result:

### T9. Nudge

Steps: set Nudge thresholds low in Settings if offered (default is 10 minutes continuous or 6 opens in an
hour). Use a Blocklist-adjacent app (or a Pass in Chrome) until the Nudge fires. Try both actions on separate
Nudges: "Block for 30 min" and "Dismiss". Cooldown is 30 min per app, 5 a day.
Expected: a "Take a breather?" notification appears while the phone is unplugged and the screen on; "Block
for 30 min" blocks the app for 30 minutes; Dismiss clears it; it stays silent during Schedules, Focus, Beast
Mode and Pause.

- [ ] Pass [ ] Fail. Result:

## 3. Sign-off

- [ ] All of T1 to T9 pass on the signed release build, unplugged.
- [ ] Xiaomi findings written in [xiaomi-findings.md](xiaomi-findings.md).
- Date, phone model, Android/HyperOS version:
