# Xiaomi findings

Owner fills this in from the [device checklist](device-checklist.md) run. Leave a section as "not tested"
until it is. Only write what you observed.

- Phone model:
- Android version and HyperOS/MIUI version:
- APK: build date, git commit, signed with the release keystore (yes/no):

## Settings that were needed

Which of Autostart, Battery saver "No restrictions", lock in recents, accessibility keep-alive, notification
permissions mattered? What was the menu path on this OS version?

## Block latency

(`scripts/measure-block-latency.sh` needs a debug build for the Blocklist deep link; on a release build set the
Blocklist in the app first.)

## Swipe-away

## Reboot

## Long idle (Doze and App Standby)

Idle duration, battery saver on/off, what the Heartbeat and Unprotected gaps showed.

## Force-stop

What the warning looked like, how long until it appeared, how re-enabling went.

## Sunday report

Which option (A real wait, B clock change), and the delivery delay.

## Beast Mode emergency exit

## Nudge

## Anything else odd

OEM kills, notification suppression, "Blocking is off" false alarms, accessibility service silently turned
off, and so on.
