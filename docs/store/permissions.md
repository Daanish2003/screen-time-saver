# Permissions and Play declarations

Each justification must read clearly on its own (paste it as written into the Play Console declaration).

## Foreground service (type: specialUse) - `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`

Stillquest keeps a visible "Blocking status" notification and a foreground service running while the owner has
Blocks, Limits, Schedules or a Focus Session on. The service checks which app is in front a couple of times a
second so the block screen can appear when the owner opens an app they chose to block. It stops when blocking is
turned off. The service does nothing else and is unrelated to Habits and Reset.

## Local VPN (website blocking) - `BIND_VPN_SERVICE` on `SiteVpnService`, foreground service type `specialUse`

Paste into the Play Console VpnService declaration and the foreground service type declaration.

**Core functionality:** Stillquest blocks the websites (Sites) the owner chose to block, in any browser. To do this
it uses `VpnService` to create a local, on-device VPN. It is not a VPN service for privacy, location change or
network access, and it does not connect to any VPN server.

**What it does:** only DNS lookups enter the tunnel (the single route is a virtual DNS server address); all other
traffic, including all web pages, video and app data, never touches it. For each lookup Stillquest checks the
requested domain name against the owner's Sites. A blocked name gets a "no such domain" answer, so the page does not
load. Any other lookup is relayed unchanged to the network's real DNS resolver on a socket that bypasses the VPN.

**What it does not do:** it does not read page content or URLs beyond the domain name in the lookup, does not
decrypt or inspect HTTPS, does not send any traffic to Stillquest or any third party, and does not store browsing
history. The only record kept is a Block event (the blocked Site, time and what the owner chose) which feeds the
owner's own Insights counts per domain, and it stays on the device. Apps on the owner's Exempt list (payment,
banking, phone, SMS apps) and Stillquest itself are excluded from the VPN entirely.

**Foreground service (`specialUse`, subtype `local_vpn_site_blocking`):** the VPN runs as a foreground service with a
visible "Site blocking is on" notification for as long as the owner has Site blocking switched on, and stops when
they switch it off. The Android system also shows its key icon and asks for consent once before the VPN can start.
No other work is done by this service.

**Honest limits (also shown in the app):** Private DNS / DNS over HTTPS in the browser or system can bypass a
DNS filter; the app warns when Private DNS is on and in Beast Mode asks the owner to turn on the system "Always-on
VPN" and "Block connections without VPN" settings. Only one VPN can run at a time; if another VPN takes over,
Stillquest records an Unprotected gap and shows a "Blocking is off" notification.

The existing `BlockerService` foreground service (type `specialUse`, subtype `app_blocking_foreground_detection`)
is unchanged.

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

Site blocking adds no manifest permission beyond `BIND_VPN_SERVICE` on the service (a service permission, not a
runtime prompt); the owner sees the system VPN consent dialog once. `FOREGROUND_SERVICE_SPECIAL_USE` already covers
the VPN's foreground service.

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
| Data types collected or shared  | None. The local VPN (website blocking) reads domain names of DNS lookups on the device only to decide block or allow; they are not stored, logged or sent anywhere (only a per-Site Block count stays on the device), and allowed lookups are relayed to the network's own DNS resolver unchanged, as the phone would do without the VPN. This is processed on device and is not collected by or shared with us or anyone. Habits, Measurements, Journal, Goals, urge logs, usage and settings are stored only in a local database on the phone.                                     |
| Health and fitness data         | None collected. Weight, waist, sleep, mood and workout entries are typed in by the owner and stay on the device. No Health Connect or other health API is read. |
| Web browsing history / app activity | Not collected. Domain names pass through the on-device filter transiently and are never stored or transmitted by Stillquest. Per-Site Block counts stay on the device. |
| Is data encrypted in transit?   | Not applicable: Stillquest transmits no data. (DNS relayed by the VPN goes to the network's resolver exactly as it would without Stillquest.)                                                                                                                         |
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
