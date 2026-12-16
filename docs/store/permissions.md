# Permissions and Play declarations

Each justification must read clearly on its own (paste it as written into the Play Console declaration).

## Foreground service (type: specialUse) - `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`

Stillquest keeps a visible "Blocking status" notification and a foreground service running while the owner has
Blocks, Limits, Schedules or a Focus Session on. The service checks which app is in front a couple of times a
second so the block screen can appear when the owner opens an app they chose to block. It stops when blocking is
turned off. The service does nothing else and is unrelated to Habits and Reset.

## Display over other apps - `SYSTEM_ALERT_WINDOW`

Used only to show the Stillquest block screen on top of an app the owner chose to block, with "Go back" as the
default. No other overlay is drawn and nothing is read from other apps' screens.

## Usage access - `PACKAGE_USAGE_STATS`

Used only to learn which app is in front and how long each app was used, to apply the owner's Blocks and Limits
and to show their own screen time in Insights. This data is stored on the device and is never sent anywhere.

## Notifications - `POST_NOTIFICATIONS` (Android 13+)

Needed for the blocking status notification, Nudges, the Sunday report and optional Habit reminders. Habit
reminders are off by default for each Habit and respect the system quiet settings.

## Start at boot - `RECEIVE_BOOT_COMPLETED`

Restarts blocking after the phone restarts, so blocks do not silently stay off.

## Vibration - `VIBRATE`

Added automatically by the `expo-notifications` library (ticket #74), so that notifications can vibrate. The app
does not request it at runtime and it needs no consent screen.

## Biometric lock - `USE_BIOMETRIC` (optional, v4)

Used only for the optional Journal lock, which asks for the device PIN or biometric before the Journal opens.
The lock is off by default. Nothing about the biometric is read or stored by Stillquest; the system does the check
and returns yes or no. The lock setting is never exported.

The library behind the lock is `expo-local-authentication` (in `apps/native/package.json`, with its config plugin in
`app.json`). It declares `USE_BIOMETRIC` and `USE_FINGERPRINT` on Android; on iOS the plugin sets the Face ID usage
text. No runtime permission prompt of our own is shown.

TODO (verify before release): check the merged manifest of a release build for the exact permission names and
correct this section if they differ.

## Note on SPEC-v3 section 8 ("no new permissions")

`POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED` were already declared by the Blocker module in v2. The only
permission added by v3 is `VIBRATE`, merged in by `expo-notifications` (also adding the library's own boot
handling for scheduled notifications). No new runtime permission prompts were introduced. Habits and Reset
themselves use no extra permissions.

## Data safety form

| Question                        | Answer                                                                                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does the app collect user data? | No. Nothing is sent off the device.                                                                                                                             |
| Does the app share user data?   | No.                                                                                                                                                             |
| Data types collected or shared  | None. Habits, Measurements, Journal, Goals, urge logs, usage and settings are stored only in a local database on the phone.                                     |
| Health and fitness data         | None collected. Weight, waist, sleep, mood and workout entries are typed in by the owner and stay on the device. No Health Connect or other health API is read. |
| Is data encrypted in transit?   | Not applicable: no data is transmitted.                                                                                                                         |
| Can users request deletion?     | Yes: uninstalling removes all data. Export and import are local files the owner controls.                                                                       |
| Third-party SDKs                | None that collect data. No ads, no analytics, no crash reporting service.                                                                                       |

## Backup

`allowBackup` is `false` in `apps/native/app.json`, so Android Auto Backup does not copy journal or body data to
the cloud.

TODO (verify before release): confirm in Play Console whether Android Auto Backup would count as "collection" for
Data safety. The plan keeps backup off so the answer stays "no data collected".

## Health apps declaration (Play Console)

Submit the Health apps declaration under Nutrition and Weight Management. Stillquest is not a medical device and
reads no health data; weigh-ins are optional manual Habits with no calorie targets.

TODO (verify before release): re-read the live Play policy wording in Play Console (the research read paraphrased
pages and found no effective date) and confirm the category choice.
