# Device checklist: unplugged signed release build (owner's phone)

**Status: NOT YET RUN on the new blocking mechanism, and Site blocking (T16 to T24) has never run on any phone.** This needs the owner's phone, unplugged. Nothing below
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
Expected for an app: Chrome works during the Pass; at expiry the block screen returns over Chrome (also when Chrome has
been in front the whole time). Passes are capped at 3 per app per day and refused in Focus Session and Beast
Mode. If an intent note was typed, it comes back as a notification when the Pass ends.
For a Site Pass (Chrome, a Site such as reddit.com) there is no foreground-app check at expiry: the block
screen returns on the first new lookup of that Site after 5 minutes. Pages already open, kept-alive
connections and cached lookups can keep working until then; write down how long that took.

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

### T16. Sites in Chrome and Firefox (release build)

Steps: accept the system VPN consent dialog when turning on Site blocking (check the key icon and the "Site blocking
is on" notification). Block a Site such as `example.com` (and one with a subdomain). In Chrome, then Firefox, open it
from the address bar and from a link; try `www.` and a subdomain. Open an unrelated site.
Expected: the Site fails to load and the block screen appears over the browser within about a second (Go back goes
home); the unrelated site loads normally and browsing feels no slower. Note whether reloading a tab left open on a
blocked Site shows the block screen again.

- [ ] Pass (Chrome) [ ] Pass (Firefox) [ ] Fail. Result:

### T17. Site Pass, Log urge, Payment mode on a Site

Steps: on a Site block screen take a Pass and load the Site; wait for expiry and reload. Tap "Log this urge" (the Site
is pre-filled). With a Site blocked, tap "I'm paying: pause 60 s" and load it, then again after 60 s.
Expected: the Pass lets the Site load for 5 minutes, then it is blocked again; the urge is logged for the Site; during
Payment mode the Site loads, afterwards it is blocked again.

- [ ] Pass [ ] Fail. Result:

### T18. VPN off (revoked or switched off)

Steps: with Site blocking on, turn the VPN off in system settings (Settings > Network > VPN > Stillquest >
Disconnect or Forget). Open a blocked Site. Look at the notification and tap it. Then open Insights.
Expected: the Site now loads (the honest limit); a "Blocking is off / Website blocking is off" notification appears at
once and one tap restores it (the consent dialog if consent was lost); Insights shows an Unprotected gap for the
period; app blocking (Chrome) keeps working while the VPN is off.

- [ ] Pass [ ] Fail. Result:

### T19. Reboot with Site blocking on

Steps: restart the phone without opening Stillquest, unlock, open Chrome and the blocked Site.
Expected: the VPN restarts by itself (key icon, notification) and the Site is blocked; if it could not restart, the
"Blocking is off" notification is shown.

- [ ] Pass [ ] Fail. Result:

### T20. Another VPN running

Steps: with Site blocking on, start another VPN app. Then stop it, and with the other VPN already running turn on Site
blocking.
Expected: only one VPN can run: Stillquest shows "Blocking is off" and an Unprotected gap is recorded when the other
VPN takes over; the app explains the choice in plain words. Turning Site blocking back on takes the VPN back.

- [ ] Pass [ ] Fail. Result:

### T21. Private DNS on

Steps: Settings > Network > Private DNS: set to Automatic, then to a provider hostname (for example `dns.google`);
also turn on Secure DNS in Chrome. Open the Site each time.
Expected: the app shows its Private DNS warning (mode "opportunistic" or "hostname"); with a provider hostname or
Secure DNS the Site may still load (known bypass, record what happened for each setting); with Private DNS off the
Site is blocked.

- [ ] Pass [ ] Fail. Result:

### T22. Beast Mode always-on VPN prompt

Steps: start a Beast Mode session with Site blocking on.
Expected: the app asks the owner to turn on the system Always-on VPN and "Block connections without VPN" for
Stillquest and opens the VPN settings; it cannot set them itself. Sites stay blocked for the whole session, and
disconnecting the VPN during the session raises the louder Session alert.

- [ ] Pass [ ] Fail. Result:

### T23. Exempt apps and the VPN

Steps: with Site blocking on, use Google Pay, your bank app and the dialer and SMS apps; add an app under "Never
blocked" and use it.
Expected: they work normally and are never affected by the VPN (they are excluded from it); a blocked Site opened
inside an Exempt app is not blocked.

- [ ] Pass [ ] Fail. Result:

### T24. Payment mode with the VPN, and no browsing history

Steps: turn Payment mode on, open a payment app and a blocked Site. Then browse a few unblocked sites and open
Insights and Settings.
Expected: during Payment mode nothing is blocked, Sites included; Insights shows only per-Site Block counts and no list
of visited sites; no browsing history appears anywhere in the app.

- [ ] Pass [ ] Fail. Result:

## 3. Sign-off

- [ ] All of T1 to T24 pass on the signed release build, unplugged.
- [ ] Findings written in [xiaomi-findings.md](xiaomi-findings.md) or a findings file for this phone.
- [ ] **Owner only: release build verified on a phone.** No Android SDK was available when this was written, so
      neither the release build nor the Site blocking Kotlin (SiteVpnService and friends, never compiled) has been
      built or run. Steps: (1) install JDK 17 and the Android SDK (`ANDROID_HOME`, platform-tools); (2) run section 0
      steps 1 to 4 (keystore, `expo prebuild`, `./gradlew assembleRelease`, `apksigner verify`, `adb install -r`); fix any
      Kotlin compile errors first; (3) unplug, accept the VPN dialog, run T16 to T24 plus T4 and T7 to T9; (4) tick the
      boxes above and record phone, Android version and findings. Also confirm the merged release manifest lists
      `BIND_VPN_SERVICE` on `SiteVpnService`, then paste the VpnService and foreground-service text from
      [store/permissions.md](store/permissions.md) and the Data safety answers into Play Console, and publish the
      updated privacy policy.
- Date, phone model, Android version:
