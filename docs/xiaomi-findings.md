# Xiaomi findings

Filled in from the [device checklist](device-checklist.md) run on 2026-12-14. Everything below was observed on the
phone over adb (USB plugged in, Wi-Fi adb for most commands) unless it says "to verify on device". Nothing was
run unplugged for a long time.

- Phone model: Xiaomi 22041219PI (fingerprint `POCO/light_p_in/light:14/UP1A.231005.007/V816.0.4.0.ULSINXM:user/release-keys`)
- Android version and HyperOS/MIUI version: Android 14 (SDK 34), HyperOS OS1.0 (`ro.mi.os.version.incremental` OS1.0.4.0.ULSINXM), `ro.miui.ui.version.name` V816
- APK: built 2026-12-14 from commit f012fa1 (`bunx expo prebuild`, `assembleRelease -PreactNativeArchitectures=arm64-v8a`,
  lintVital tasks skipped), signed with the owner's new release keystore (`apksigner verify`: V2 signer
  `CN=screen-time-saver`, SHA-256 `a61160a6...2ee3791`, not the debug key). Installed with `adb install -r`; on this
  phone each `adb install` needs the owner to tap "Install" on a HyperOS prompt, and fails with
  `INSTALL_FAILED_USER_RESTRICTED` if "Install via USB" (Developer options) is off or the prompt is not accepted.

## Settings that were needed

Read over adb (these are states, not recommendations that were tested):

- Accessibility Service: not enabled by default. Enabled for the run with `settings put secure enabled_accessibility_services
  com.anonymous.screentimesaver/expo.modules.blocker.BlockerService`; the app's onboarding showed "(done)" for all three
  permissions after `pm grant ... POST_NOTIFICATIONS` and `appops set ... GET_USAGE_STATS allow`.
- `cmd appops get`: `RUN_ANY_IN_BACKGROUND: allow`, `SYSTEM_ALERT_WINDOW: ignore` (not needed, the overlay is an
  accessibility window), `ACCESS_RESTRICTED_SETTINGS: allow`, plus MIUI ops `MIUIOP(10008): ignore`,
  `MIUIOP(10017): ask`, `MIUIOP(10020): ignore`, `MIUIOP(10021): ignore`, `MIUIOP(10007)`/`(10023)`: allow. I could not
  map these to the Autostart or pop-up toggles, so I do not claim what they mean.
- `dumpsys deviceidle whitelist`: Screen Time Saver is NOT on the battery-optimisation allow list (0 matches).
  Battery saver was OFF (`dumpsys power`: "Battery Saver is currently: OFF"). Standby bucket was 10 (active) while in use.
- Autostart, Battery saver "No restrictions", lock in recents and the lock-screen/pop-up permissions: not readable over
  adb, so to verify on device. Whether any of them mattered is unknown: everything tested here worked with them
  at their defaults, but nothing was tested unplugged and long-idle (T5), which is where they would matter.
  Taps: Settings > Apps > Manage apps > Screen Time Saver > Autostart, and > Battery saver > No restrictions;
  Recents > long-press the app card > Lock.
- Quick Settings tile: not added. `cmd statusbar add-tile` did not put it in HyperOS Control Center. To verify on
  device: open Control Center > Edit (pencil/"Edit" button), find the Screen Time Saver / Focus tile, add it, tap it.

## App Lock (important for testing, not an app bug)

This phone has MIUI App Lock turned on for Chrome (`com.miui.securitycenter/com.miui.applicationlock.ConfirmAccessControl`).
After Chrome is force-stopped or after a reboot, launching Chrome shows that confirm screen (black in screenshots)
in front of Chrome and it needs the owner's credential, which I did not enter. Until it is passed the Screen Time
Saver block screen could not be checked for that launch. Consequences: Chrome-based tests (including the Nudge) after
a force-stop need the owner at the phone; I used Calculator, Compass and Clock (temporarily on the Blocklist) for the
Doze, Schedule and Nudge checks. Whether the block screen then appears over, under or after the App Lock screen was
not observed. All temporary Blocklist entries and the test Schedule were removed again.

## Block latency

Release build, plugged in, Chrome cold-started with `am start` after `am force-stop`, 5 runs, from the device logcat
clock: system `START ... chrome` to Screen Time Saver window taking focus: 102, 88, 85, 80, 82 ms; to the overlay
surface being shown: 170, 171, 182, 152, 168 ms (median 170 ms). `scripts/measure-block-latency.sh` itself was not
used because it needs the debug-only `block_shown` log line.

## Swipe-away

Not tested: adb `input swipe` only scrolls the HyperOS recents grid and does not dismiss the card, and the
process cannot be killed from adb. To do by hand (checklist T3). Unrelated observation: while the service was bound the
app process kept the same pid (24893, then 4160 after the reboot) across all my attempts.

## Reboot

Blocking worked after a reboot without opening the app: boot completed about 40 s after `adb reboot`; the service was
enabled and bound and the app process running by uptime 33 s; Chrome was blocked on first open. A Beast Mode session also
survived the reboot. HyperOS needed no extra setting for this (Autostart state unknown, see above).

## Long idle (Doze and App Standby)

Not done (needs the owner, unplugged). Forced checks on the plugged-in phone only: `dumpsys battery unplug`, `dumpsys
deviceidle force-idle` (deep state IDLE) and standby bucket `restricted` (45): the service stayed bound with the
same pid and a blocked app (Calculator) still got the block screen. Everything was restored afterwards. Wi-Fi adb
works on this network (`adb tcpip 5555`, then `adb connect <phone-ip>:5555`, phone IP 192.168.1.3 at the time), so
the owner can unplug and still run adb commands; it resets on reboot.

Owner steps for T5: unplug; leave it screen-off for 2 h (ideally overnight); open a Blocklist app that is not behind
App Lock; open Settings and read the Heartbeat; open Insights and look for Unprotected gaps; note battery saver on/off.

## Force-stop

`am force-stop` (same as Settings > Force stop): Android immediately removed the service from the enabled list and
unbound it; Chrome was no longer blocked. No warning appeared by itself (no running process, no alarm). Opening the app
(I did, 70 s later) showed a red "NOT being blocked" banner and the "Blocking is off / Tap to re-enable"
notification (high importance, persistent); tapping it opens Settings > Accessibility (general page; the service is
under Downloaded apps). Re-enabling cleared the notification and blocking resumed.

## Sunday report

Not tested (it was Monday). The `SUNDAY_REPORT` alarm is registered (RTC_WAKEUP, 2026-12-20 18:00, +1 h window) and
survived the reboot. To do by hand: leave the phone across Sunday 18:00 and note the delay.

## Beast Mode emergency exit

Worked as specified: no early end; 10 s hold does nothing; 32 s hold then wrong phrase leaves Exit disabled, right
phrase exits; session logged as "Emergency exit". The hold must be redone after a reboot. Force-stop in Beast Mode gave
no alert (known gap). See checklist T8 for details and the two wording notes.

## Nudge

Fired on a Pass after repeated opens, with both actions; "Block for 30 min" worked on 2 of 3 tries (the failing one:
Calculator, not reproduced, see checklist T9). Plugged in only.

## Anything else odd

- Focus Session (15 min, started from the Focus tab): Chrome showed the block screen with only "Go back" (no chips,
  no Continue); "End early" ended it and the normal block screen with chips returned.
- Schedules: a Focus-Session-type Schedule for Calculator, Mon to Fri 03:23 to 03:26, saved at 03:23: "Scheduled
  block" screen at 03:23:17; the overlay went away by itself at 03:26:02 (two seconds after the end time).
- `adb` over USB hung or dropped twice during recents gestures and a keyboard-heavy flow (the device re-enumerated each
  time); Wi-Fi adb was more stable.
- The block screen's "Wait N s to continue" is not a fixed number (seen 2, 3, 6, 7, 8): it counts down and the number
  seen depends on when the screenshot was taken.

## Google Pay and Developer options

Found on the owner's phone (2026-12-15): Google Pay payments failed while **Developer options** was switched on and
worked as soon as it was switched off, with the Screen Time Saver Accessibility Service still enabled. So the
service (and the sideloaded APK) was not the cause; an earlier guess that it was is withdrawn.

- Keep Developer options **off** for daily use and payments. Switching it off also turns USB debugging off.
- Turn it on only to install a build or use `adb` ("Install via USB" is a Developer option on this phone, see above),
  then switch it off again.
- File transfer (MTP) over USB, for copying photos and files, does not need Developer options.
- Not checked for other banking apps; some of them may also object to Developer options or to the service.

