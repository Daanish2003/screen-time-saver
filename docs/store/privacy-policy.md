# Stillquest privacy policy

Publish this page on GitHub Pages and put its URL in the Play Console.

**Short version: Stillquest does not collect, send or share your data. Everything stays on your phone.**

## What the app stores, on your device only

- Your Blocks (apps and Sites), Limits, Schedules, Focus Sessions, Passes and the reasons you give when continuing past a block.
- App usage times and counts read through Android Usage access, to apply your rules and show Insights.
- Your Identity statement, Habits, Habit logs, Weekly reviews and reminder choices.
- Reset programs, urge logs (trigger, intensity, what happened, optional note) and your own trigger names.
- Areas, Measurements you choose to log (for example weight, waist, steps, water, workouts, sleep, mood and
  energy), Goals and milestones, Projects and Books.
- Your Journal entries, if you write any. The journal and your body data stay on this device and are never sent
  anywhere.
- Points, XP, Rank, Stats, badges and settings.

## What leaves the device

Nothing. There is no account, no server, no advertising, no analytics and no crash reporting. The app does not
need the internet for any feature.

## Website blocking (local VPN)

If you block Sites, Stillquest sets up a local VPN on your phone. It is not a VPN service: it has no server, and it
sends nothing to us or anyone else. Only DNS lookups (the step where a browser turns a name like example.com into an
address) pass through it. Stillquest compares the requested domain name with your list of Sites on the device. A
blocked name is answered "no such site" and the page does not load; every other lookup is passed on unchanged to your
network's normal DNS resolver, as if the VPN were not there. Your pages, videos and other traffic do not go through
the VPN.

Stillquest does not store which sites you visit and keeps no browsing history. It keeps only a count of Block events
per blocked Site (with the time and your choice, as for blocked apps) on your device for your Insights. Apps on your
Exempt list (payment, banking, phone, SMS) and Stillquest itself are left out of the VPN. Android shows a consent
dialog the first time and a key icon in the status bar while it is on. You can turn it off in the app or in the
system VPN settings. Private DNS or DNS over HTTPS can bypass this filter, and only one VPN can run at a time.

## Export and import

You can export your data to a file and import it again. The file is created on your device and goes only where you
choose to put it, for example a file manager or your own cloud storage. Keep it safe: it contains your logs. The journal is left out unless you switch it on, and the file is not encrypted.

## Permissions

The only permission added in this version is the optional biometric lock for the Journal. It is off by default,
and Stillquest never sees or stores your fingerprint or face; the system only says yes or no.

Usage access, Display over other apps, Notifications, foreground services (app blocking and the local VPN) and start at boot are used only for
blocking, reminders and reports as described in the app. See the permissions list in the repository
(docs/store/permissions.md).

## Not a medical product

Stillquest is a self-improvement tool for habits, goals and focus. It is not a medical device and does not
diagnose, treat, cure or prevent any medical condition. Talk to a healthcare professional before changing your
diet, exercise or sleep, especially if you have a health condition.

## Deleting your data

Uninstalling the app deletes everything it stored. Automatic backup is turned off (`allowBackup=false`), so your journal and body data are not copied to cloud backups.

## Contact

Open an issue on the project's GitHub repository.
