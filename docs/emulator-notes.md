# Emulator-only notes (release hardening)

EMULATOR ONLY. These are observations from an Android 14 x86_64 emulator (`emulator-5554`, userdebug image,
plugged-in battery simulated unplugged with `dumpsys battery unplug`). They do not replace the owner's
unplugged run on the Xiaomi phone ([device-checklist.md](device-checklist.md)); Xiaomi's battery management
and autostart behaviour do not exist on the emulator.

Build under test: `assembleRelease -PreactNativeArchitectures=x86_64`, signed with a throwaway keystore
(deleted afterwards), `apksigner verify` passed (v2 scheme, certificate was the throwaway one, not the debug
key). Installed APK had no debuggable flag (`flags=[ HAS_CODE ALLOW_CLEAR_USER_DATA ]`).

Observed:

- Release manifest: `allowBackup=false`, not debuggable, `BootReceiver`, `NudgeReceiver`, `ReportReceiver` and
  `BlockerService` have `exported=false`; only `FocusTileService` (system-bound, protected by
  `BIND_QUICK_SETTINGS_TILE`), the launcher activity and a library `ProfileInstallReceiver` are exported.
- The debug-only test deep link is ignored in release: `screen-time-saver://blocker?block=com.android.chrome`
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

Not tested here: reboot, multi-hour idle, force-stop warning, Beast Mode emergency exit, Nudge, Pass expiry.
