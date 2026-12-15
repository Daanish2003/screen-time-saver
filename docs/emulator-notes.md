# Emulator-only notes (release hardening)

EMULATOR ONLY. These are observations from an Android 14 x86_64 emulator (`emulator-5554`, userdebug image,
plugged-in battery simulated unplugged with `dumpsys battery unplug`). They do not replace the owner's
unplugged run on the Xiaomi phone ([device-checklist.md](device-checklist.md)); Xiaomi's battery management
and autostart behaviour do not exist on the emulator.

**Superseded mechanism.** Everything below was observed on the old Accessibility Service build. Blocking is now a
usage-access foreground service (`BlockerService` polls `UsageStatsManager`) that draws the block screen with
the "Display over other apps" permission; there is no Accessibility Service, so lines about the service being
"bound" or `enabled_accessibility_services` no longer apply, and the manifest facts (not exported, not
debuggable, no release deep link) should be re-checked. The new build compiles and assembles (debug) but has
**not** been run on an emulator or phone yet. To grant the permissions on an emulator:
`adb shell appops set app.stillquest GET_USAGE_STATS allow` and
`adb shell appops set app.stillquest SYSTEM_ALERT_WINDOW allow`, then open the app and finish onboarding;
`adb shell dumpsys activity services app.stillquest` lists the running service. Real-phone checks are in
[device-checklist.md](device-checklist.md) (latency, overlay show/dismiss, Pass expiry, reboot, idle, Payment
mode, exempt apps, Google Pay with USB debugging off).

Build under test: `assembleRelease -PreactNativeArchitectures=x86_64`, signed with a throwaway keystore
(deleted afterwards), `apksigner verify` passed (v2 scheme, certificate was the throwaway one, not the debug
key). Installed APK had no debuggable flag (`flags=[ HAS_CODE ALLOW_CLEAR_USER_DATA ]`).

Observed:

- Release manifest: `allowBackup=false`, not debuggable, `BootReceiver`, `NudgeReceiver`, `ReportReceiver` and
  `BlockerService` have `exported=false`; only `FocusTileService` (system-bound, protected by
  `BIND_QUICK_SETTINGS_TILE`), the launcher activity and a library `ProfileInstallReceiver` are exported.
- The debug-only test deep link is ignored in release: `stillquest://blocker?block=com.android.chrome`
  left the Blocklist empty. The Blocklist was then set by typing in the in-app field.
- Chrome was blocked by the release build (`block_shown pkg=com.android.chrome` in logcat).
- Swipe-away from Recents: the app task disappeared from `dumpsys activity recents`, the app process stayed
  alive (same pid) and the accessibility service stayed bound; Chrome was still blocked afterwards.
- Doze: `dumpsys deviceidle force-idle` (deep state IDLE, screen off for 20 s, then woken) plus
  `am set-standby-bucket ... restricted` (bucket 45): with Chrome force-stopped and relaunched, the block screen
  still appeared and the service stayed bound with the same pid. Restored with `unforce`, `battery reset`,
  bucket `active`.
- Sunday report: the alarm was registered (`dumpsys alarm`: `SUNDAY_REPORT`, next Sunday 18:00, `RTC_WAKEUP`,
  inexact window +1h). An `am broadcast` to `ReportReceiver` did post "Your week is ready", but on this
  emulator adb shell runs as root, which bypasses `exported=false`, so this does NOT show that non-exported
  receivers reject other apps. That conclusion rests on the manifest only. On a normal phone (adb shell uid 2000), `adb shell am
  broadcast` to this receiver is expected to be refused (not observed), so the old adb-based Sunday-report test no longer applies; see T7 in
  the checklist.

Not tested here: reboot, multi-hour idle, force-stop warning, Beast Mode emergency exit, Nudge.

## Review-fix round (EMULATOR ONLY, release x86_64 build, fresh install, emulator-5554)

Note: release builds no longer write the `block_shown` / `outcome_recorded` logcat events (debuggable builds only), so
these checks were judged from screenshots. Running `uiautomator dump` while a block screen is up can make the overlay
vanish (UiAutomation temporarily takes over accessibility), so block checks used screenshots only.

- Debug deep link: the release manifest still registers the VIEW intent filter for the `stillquest` scheme
  (Expo generates it), but the JS ignores the `block` and `mode` params outside `__DEV__` (lib/deep-link.ts), so a
  link cannot change the Blocklist or mode. Left as is; the `/blocker` screen can be opened by a link but only edits
  anything when the user types in it.
- Chrome blocked after the fixes: yes (block screen with reason chips; in a Focus Session no chips).
- Pass expiry re-block (Pass set to 1 min in Settings): block screen returned about a minute after Continue.
- Reason chips on Insights after Continue with Bored and Work plus one Go back: "Work 1, Bored 1, Went back instead 1".
- Pause during a plain Focus Session: refused, red note "Pause is not available during a Focus Session or Beast Mode."
  and no pause in SharedPreferences. (An earlier run on a stale, differently signed install allowed it; that was the
  pre-fix build and is why the fresh install matters.)
- Settings persistence: Pass 1 min, force-stop, relaunch: Settings still show 1 min and the service mirror has
  `pass_minutes=1`; Chrome still blocked.
- Rewards on the You tab: created (Movie, 2 Points), edited (Tmp 9 to 8), archived (Tmp gone); with 0 Points the
  Redeem button is disabled, so redeeming without enough Points is refused. NOT verified on the emulator: a
  successful redeem (needs Points from a finished 15-minute Focus Session; covered by the rewards SQL tests).

## refactor/followups round (EMULATOR ONLY: AVD stsaver, x86_64 release build, not the physical phone)

- First launch race: Chrome force-stopped, added to the Blocklist, then launched immediately: block screen shown on
  the very first launch. Pass.
- Continue (reason "Look something up") allowed Chrome under a Pass. Pass expiry with Chrome left in front and no
  interaction (Pass 2 min, repeated twice; once 4 min): block screen returned in place. Pass.
- Observation, not explained: twice, when I opened this app and then Chrome again while a Pass was running, the
  Pass expiry did not re-block the Chrome already in front (it blocked on the next app switch). The expiry logic is
  unchanged from the base, so this is not attributed to the refactor; worth a look on the phone.
- Limit (1 min a day): "Limit reached, N min over your 1 min limit". Pass.
- Schedule (Focus Session, weekdays, window covering now, For Chrome): "Scheduled block" shown. Pause (not in a
  Focus Session): Chrome allowed while paused, blocked again after Resume. Pass. Pause during a Focus Session:
  refused. Pass.
- Focus Session 15 min: Chrome blocked with no chips; session record drained through the JSON wire into SQLite
  (XP 32, 14 Points, Daily Quest 1/1, badge First Focus). Pass.
- Nudge after 1 min of continuous use: notification "Take a breather?" posted. Pass. ("Block for 30 min" action
  not exercised.)
- Insights: Chrome by app, "Why you opened blocked apps" reasons listed. Pass.
- Rewards: created Movie (5 Points), Redeem dropped Points 14 to 9, "Redeemed Movie for 5 Points". Pass.
- Settings persistence: Pass 4 min, Countdown 7 s, Nudge 1 min kept after force-stop and relaunch. Pass.
