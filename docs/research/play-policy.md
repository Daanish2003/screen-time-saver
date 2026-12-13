# What do Google Play policies require of this app?

Research for issue #35. Sources are Google's own Play Console help pages and developer.android.com, read on 2026-12-14. Pages change; re-check before submitting. The app is judged as it stands in `SPEC.md` and `apps/native/modules/blocker/android/src/main/AndroidManifest.xml` (SPEC section 1 puts Play distribution out of scope today; section 9 calls it a policy risk).

## Bottom line

The hard problem is the Accessibility Service. A screen-time blocker is not a disability tool, so it cannot use `isAccessibilityTool`. It must ship an in-app prominent disclosure, pass the AccessibilityService declaration form with a video, and be approved. Everything else is paperwork or small manifest changes. A new personal developer account also needs a 12-tester, 14-day closed test first.

## Source of each requirement

| # | Topic | What Play demands | Complies now? | Gap |
|---|---|---|---|---|
| 1 | AccessibilityService policy, `isAccessibilityTool` | Only services whose primary purpose is helping people with disabilities may set `isAccessibilityTool`. Named non-qualifying categories include "monitoring apps" and "automation tools". Others must not declare it. [1] | Not declared (`blocker_service_config.xml` has no flag). Correct. | Do not add it. App is a non-tool app and takes the stricter path below. |
| 2 | Prominent disclosure and consent | In-app, shown in normal use, not only in settings, privacy policy or store listing. Describes data accessed and how used or shared. Needs an affirmative tap. Separate from other disclosures. The service `description` string cannot replace it. [1][2] | Partial. `onboarding.tsx` renders a per-permission `disclosure` text, and `blocker_service_description` exists. Whether the onboarding text meets the bar (affirmative action, before the system settings jump, standalone) is not verified. | Make a dedicated disclosure screen with an explicit Agree button shown before opening Accessibility settings. Say: reads only the foreground package name, not content, nothing leaves the device. |
| 3 | AccessibilityService declaration form | Required for apps using the API. Non-tool apps: pick purposes, say whether personal/sensitive data is collected or shared, and upload a video showing the disclosure, consent flow, non-consent flow and a core feature. Resubmit if usage changes. [1] | Not done. | Complete the form with a video. Approval is a gate to release. |
| 4 | Autonomous actions via the API | Non-tool apps may not use the API to autonomously "initiate, plan, and execute actions or decisions". Deterministic, rule-based scripts are allowed. [1] | Mostly fine. The service reacts to window changes with fixed rules, shows an overlay, and calls `performGlobalAction(GLOBAL_ACTION_HOME)` (`BlockerService.kt:156`) for "Go back". | Describe it in the declaration as a static, user-defined rule (user's own Blocklist). Keep `canRetrieveWindowContent=false`, which is already the case. |
| 5 | `PACKAGE_USAGE_STATS` | Not covered by any Play page I found. Android defines it as an app-op granted by the user in Settings. [3] Play's general restricted-permission rule: core functionality only, honor user denial, follow User Data policy. [4] | Not declared in the module manifest, but `BlockerPrefs.kt` checks `OPSTR_GET_USAGE_STATS` and `UsageReader.kt` uses `UsageStatsManager`. See Open questions. | Confirm the merged manifest declares it (needed for the Settings entry to list the app). Then check Play Console's permission declarations for any prompt. Expect to justify it as core. |
| 6 | Package visibility / `QUERY_ALL_PACKAGES` | Play forbids `QUERY_ALL_PACKAGES` when a "more targeted scoped package visibility declaration" works; allowed only for apps whose core purpose is searching/launching all apps; needs the declaration form. [5] Android says `<queries>` should be tried first. [6] The installed-app list is "personal and sensitive user data". [2][6] | The app uses a launcher-intent `<queries>` (MAIN/LAUNCHER) and `queryIntentActivities`. No `QUERY_ALL_PACKAGES`. | None for the permission. Do not add it. Mention app inventory in the privacy policy and data safety answers (it stays on device). Whether Play wants a declaration for the `<queries>` element was not stated on the pages read. |
| 7 | Overlay windows | Block screen uses `TYPE_ACCESSIBILITY_OVERLAY` (`OverlayHost.kt:34`), which needs no `SYSTEM_ALERT_WINDOW`. The Play permissions page only mentions `SYSTEM_ALERT_WINDOW` as a special permission. [4] | Compliant. No overlay permission declared. | None. Note the overlay is shown under the accessibility API, so the declaration video should show it. |
| 8 | Notifications | `POST_NOTIFICATIONS` is a runtime permission on Android 13+; notifications are off until granted when targeting 13+. [7] | Declared. Onboarding step requests it per SPEC. | Check the prompt is requested in context and the app degrades if denied. |
| 9 | Boot receiver | `RECEIVE_BOOT_COMPLETED` is a normal permission. The only relevant restriction found: apps targeting Android 15+ cannot launch certain foreground service types from a boot receiver. [8] | `BootReceiver` re-arms the Sunday alarm and checks service health. No foreground service is started. | None. |
| 10 | Exact alarms | `USE_EXACT_ALARM` is restricted to alarm, timer and calendar apps. `SCHEDULE_EXACT_ALARM` is for others; Play wants it only if core functionality needs exactness. [4][9] | Compliant. Neither permission is declared. `SundayReport.kt` uses `setAndAllowWhileIdle` (inexact). | None. Do not switch to exact alarms. Focus Session end timing is handled in the service, not by alarms. |
| 11 | Foreground service types | From Android 14, every foreground service needs a declared type and matching permission, and Play Console needs an App content declaration with video. [8][10] | Not applicable today. The manifest has no foreground-service permission or FGS. The accessibility service runs as a system-bound service. The "Blocking is off" notification is a normal notification. | None now. If a FGS is ever added, `specialUse` or `systemExempted` would be the only candidates and `systemExempted` is barred for this kind of app. [8] |
| 12 | Quick Settings tile | Android needs `BIND_QUICK_SETTINGS_TILE`, `exported=true`, label up to 18 chars, icon. No Play policy found specific to tiles. [11] | Matches. Label "Focus", permission set, exported (only system can bind). Icon is `@android:drawable/ic_lock_idle_lock`, a platform drawable; docs ask for a white 24dp vector. | Optional: ship an own vector icon. Docs advise against tiles that merely launch the app; this one starts a Focus Session. |
| 13 | Target SDK | New apps and updates must target API 36 by 2026-08-31 (past). Existing apps target 35+ to stay visible to new users on newer devices. Extension to 2026-11-01 (past). [12] | Unknown. No `android/` dir is committed and no `targetSdk` in config (Expo prebuild decides). | Verify the built APK's targetSdk is 36 (aapt dump badging). |
| 14 | 64-bit | Apps with native code must ship 64-bit libraries for every 32-bit ABI included. [13] | React Native and Expo ship native libs. The emulator test built x86_64 only (`docs/emulator-notes.md`). Release ABI set not checked. | Build release with `arm64-v8a` (default RN ABIs include it) and inspect the APK/AAB. |
| 15 | Data safety form | Required for every app on closed, open or production tracks (not internal only). Needs a privacy policy URL even with no data collected. "Collect" means data leaving the device; on-device-only data need not be listed. Sharing with another app on the device must be disclosed. [14] | Not done. SPEC section 7: no server, no account. | Fill the form as "no data collected or shared". Re-check the on-device sharing rule if any other app reads the data. |
| 16 | Privacy policy | Link in Play Console and inside the app; public, non-geofenced URL, not a PDF; required even if no sensitive data is accessed. Must cover data accessed and handling. [2][14] | None exists in the repo. | Write and host one. Add a link in Settings. |
| 17 | Permissions declaration forms | Needed for high-risk permissions such as `QUERY_ALL_PACKAGES`, exact alarms, full-screen intent. [4][5] The AccessibilityService form is separate (row 3). | Only the Accessibility form applies. | Row 3 only. |
| 18 | Content rating | IARC questionnaire on the App content page for new apps and for updates that change content. Misrepresentation can cause removal. [15] | Not done. | Complete it. Low-risk answers expected. |
| 19 | New personal account closed testing | Personal accounts created after 2023-11-13 must run a closed test with at least 12 testers opted in continuously for 14 days, then apply for production (about 7 days review). [16] | Unknown whether the account is new. | If new: recruit 12 testers and run 14 days before production access. |

## Other notes from the sources

- Declaring the accessibility service only through a `description` string is explicitly insufficient. [1]
- Play says a violation can lead to suspension or developer account termination. [1]
- The Android accessibility guide calls an accessibility service "a specialized tool" for assistive technology and warns against it for other uses. [17] This is a review-risk signal even though the Play form has a non-tool path.
- The Android docs state a Play-published app's `QUERY_ALL_PACKAGES` use is "subject to approval". [6]

## Open questions (not answered by the sources read)

1. Does Play review a launcher-intent `<queries>` element, and does it expect a declaration? The QUERY_ALL_PACKAGES page says nothing about `<queries>`.
2. Is `PACKAGE_USAGE_STATS` declared in the final merged manifest? Neither the module manifest nor `app.json` lists it. Check `aapt dump permissions` on a release build.
3. Is there any Play policy on digital-wellbeing or app-blocker apps using the Accessibility API? The policy page does not address blocking apps. Approval outcome for this app type cannot be predicted from the documents; the only way to learn it is to submit the declaration.
4. Whether the developer account is subject to the 12-tester rule.
5. Actual built targetSdk and ABI set.

## Sources

1. Play AccessibilityService API policy: https://support.google.com/googleplay/android-developer/answer/10964491
2. Play User Data policy: https://support.google.com/googleplay/android-developer/answer/10144311
3. Android `PACKAGE_USAGE_STATS`: https://developer.android.com/reference/android/Manifest.permission#PACKAGE_USAGE_STATS
4. Play permissions and APIs that access sensitive information: https://support.google.com/googleplay/android-developer/answer/9888170
5. Play QUERY_ALL_PACKAGES policy: https://support.google.com/googleplay/android-developer/answer/10158779
6. Android package visibility: https://developer.android.com/training/package-visibility
7. Android notification permission: https://developer.android.com/develop/ui/views/notifications/notification-permission
8. Android foreground service types: https://developer.android.com/develop/background-work/services/fgs/service-types
9. Android 14 exact alarm change: https://developer.android.com/about/versions/14/changes/schedule-exact-alarms
10. Play foreground service declaration: https://support.google.com/googleplay/android-developer/answer/13392821
11. Android Quick Settings tiles: https://developer.android.com/develop/ui/views/quicksettings-tiles
12. Play target API level: https://support.google.com/googleplay/android-developer/answer/11926878
13. Android 64-bit requirement: https://developer.android.com/google/play/requirements/64-bit
14. Play Data safety form: https://support.google.com/googleplay/android-developer/answer/10787469
15. Play content ratings: https://support.google.com/googleplay/android-developer/answer/9859655
16. Play testing requirement for new personal accounts: https://support.google.com/googleplay/android-developer/answer/14151465
17. Android accessibility service guide: https://developer.android.com/guide/topics/ui/accessibility/service

Caveat: the exact-alarm Play policy text was read from the permissions page; the 2022 announcement came only via search results. Page contents were read through a summarizing fetcher, so quote exact wording from the source before relying on it in a declaration.
