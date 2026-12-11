# Can an Accessibility Service reliably block apps on Android?

Resolves issue #2. Researched 2026-12-11 from primary sources only (Android developer docs, Google Play Console Help, Expo docs). Claims the primary sources did not state are listed as "Not verified".

## Recommendation

Use an `AccessibilityService` for detection and enforcement, wrapped in a local Expo Module (Kotlin) plus a config plugin that registers the service in the manifest. This is technically viable for a sideloaded or personal build. It is a policy risk on Google Play, so treat distribution as a separate decision (see section 3).

Suggested shape:

1. The service listens only for `TYPE_WINDOW_STATE_CHANGED`, reads the event's package name, and compares it to a blocklist.
2. On a match, show a block screen (a full-screen Activity, or a `TYPE_ACCESSIBILITY_OVERLAY` window) and/or call `performGlobalAction(GLOBAL_ACTION_HOME)`.
3. The user enables the service by hand in system Accessibility settings. The app deep-links there and checks whether the service is on.

## 1. Detecting the foreground app

- A service extends `AccessibilityService`, must override `onAccessibilityEvent` and `onInterrupt`, and can do setup in `onServiceConnected`. [Create your own accessibility service](https://developer.android.com/guide/topics/ui/accessibility/service)
- Event types are set in the XML config (`android:accessibilityEventTypes`) or at runtime via `setServiceInfo()`. The guide warns `typeAllMask` "can be resource intensive", so narrow to `typeWindowStateChanged`. `android:packageNames` can restrict which packages send events (omit for all). [AccessibilityServiceInfo](https://developer.android.com/reference/android/accessibilityservice/AccessibilityServiceInfo)
- The reference's own sample handles `AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED` as "a window opened, closed, or changed state". [AccessibilityService reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)
- `canRetrieveWindowContent` is needed to read the UI tree. Reading only the event's package name should not need it (inference; the docs do not say so explicitly). Leaving it off shrinks the permission surface and the disclosure burden.
- `getWindows()` returns the windows on the default display and is a fallback. It needs window content retrieval. [reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)

## 2. Showing a block screen

| Option | Source | Notes |
|---|---|---|
| `performGlobalAction(GLOBAL_ACTION_HOME)` or `GLOBAL_ACTION_BACK` | [Service guide](https://developer.android.com/guide/topics/ui/accessibility/service) | No extra permission. Ejects the user from the app. |
| `TYPE_ACCESSIBILITY_OVERLAY` window | [WindowManager.LayoutParams](https://developer.android.com/reference/android/view/WindowManager.LayoutParams) | Window type "overlaid only by a connected AccessibilityService". The reference states no separate permission for it. Windows beneath stay introspectable. |
| `TYPE_APPLICATION_OVERLAY` | same | Needs `SYSTEM_ALERT_WINDOW`. The system may change its position or visibility at any time, and it is not a trusted window type. Prefer the accessibility overlay type. |

Newer API levels also offer `attachAccessibilityOverlayToWindow` and `attachAccessibilityOverlayToDisplay` (SurfaceControl overlays). [reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)

Reliability note: blocking is reactive. The blocked app's window appears first and the service reacts to the event, so expect a brief flash. The docs give no latency bound.

## 3. Permissions and Play / sideload constraints

Manifest requirements: `android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"`, an intent-filter for `android.accessibilityservice.AccessibilityService`, and `<meta-data android:name="android.accessibilityservice" android:resource="@xml/...">`. Without these the system ignores the service. There is no runtime permission prompt; the user enables the service in system Accessibility settings. [Service guide](https://developer.android.com/guide/topics/ui/accessibility/service), [reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)

`android:isAccessibilityTool` defaults to false. Per the reference: "If this flag is false, system will show a notification after a duration to inform the user about the privacy implications of the service." [AccessibilityServiceInfo](https://developer.android.com/reference/android/accessibilityservice/AccessibilityServiceInfo)

Google Play policy ([Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491)):

- Only services designed to help people with disabilities may set `isAccessibilityTool`. Listed non-qualifying examples include "antivirus software, automation tools, assistants, monitoring apps".
- A self-control app blocker is therefore a non-accessibility-tool use. It needs an in-app prominent disclosure (not only the store listing, privacy policy, or the manifest service description) with affirmative user consent.
- Apps targeting API 31+ with an AccessibilityService must complete a Play Console declaration, including a video of the disclosure, consent flow and non-consent flow.
- Changing how the API is used requires resubmission. Deceptive or undeclared use can lead to suspension.
- Autonomous initiate/plan/execute actions are prohibited. The policy says deterministic, rule-based automation with a fixed human-defined script is not covered by that prohibition, which a fixed blocklist fits.

Conclusion: not clearly prohibited for a non-tool app with disclosure and declaration, but review outcome is uncertain. A sideloaded personal build avoids review.

Not verified: Android 13+ "restricted settings" for sideloaded apps is commonly reported to gate enabling accessibility services. The Android 13 behavior-changes page did not mention it. Test on a real device.

## 4. Surviving battery optimisation and process death

Established by the primary sources:

- Doze and App Standby restrict network, jobs, wakelocks and alarms for background apps. [Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby) The blocking path does not use those; the system binds the service and delivers events directly.
- An app is not put in App Standby while it has a foreground process or foreground service. [same page](https://developer.android.com/training/monitoring-device-state/doze-standby)
- Users can exempt an app from battery optimisation. Play policy prohibits requesting direct exemption (`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) unless the core function breaks; opening the settings list (`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`) is the permitted route. [same page](https://developer.android.com/training/monitoring-device-state/doze-standby)
- For apps targeting Android 13, if the user puts the app in the "restricted" background state, `BOOT_COMPLETED` is not delivered until the app starts for another reason. [Android 13 behavior changes](https://developer.android.com/about/versions/13/behavior-changes-13)
- The system binds the service once the user enables it and manages its lifecycle. It stops when the user disables it or the service calls `disableSelf()`. [reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)

Not verified from primary docs (test on device, including OEM skins): whether the system rebinds the service automatically after the process is killed, and whether OEM task killers disable it. Design so the service holds no essential in-memory state: persist the blocklist and schedule to storage, read it in `onServiceConnected`, and have the app detect "service not enabled" and prompt the user.

Bypass note: the user can always switch the service off in Settings. This is a friction tool, not a lock.

## 5. Wiring a Kotlin module into an Expo custom dev build

- Native code needs a development build (`expo-dev-client`), not Expo Go. Native projects are generated by `npx expo prebuild` (Continuous Native Generation); use `--clean` after adding native dependencies. [Expo: develop with native code](https://docs.expo.dev/workflow/overview/)
- Local module: `npx create-expo-module@latest --local` creates `modules/<name>/` with `android/`, `ios/`, `src/`, `expo-module.config.json`, `index.ts`. Kotlin lives under `android/src/main/java/expo/modules/<name>/`. Native changes require rebuilding the app. [Expo Modules: get started](https://docs.expo.dev/modules/get-started/)
- The Expo Modules API lets you write Kotlin and Swift and supports the New Architecture. [Expo Modules overview](https://docs.expo.dev/modules/overview/)
- Config plugins run at prebuild, are listed under `plugins` in app config, and mod functions such as `withAndroidManifest` edit native files. [Config plugins](https://docs.expo.dev/config-plugins/introduction/), [Plugins and mods](https://docs.expo.dev/config-plugins/plugins-and-mods/)
- Use `withAndroidManifest` to add the `<service>` entry and `withDangerousMod('android', ...)` to write `app/src/main/res/xml/accessibility_service_config.xml`. [Dangerous mods](https://docs.expo.dev/config-plugins/dangerous-mods/) (Whether a module's own `AndroidManifest.xml` merges the service automatically was not covered by the Expo pages fetched.)
- The AccessibilityService is a plain Android `Service`, not an Expo Module. The Expo module exposes JS functions (open accessibility settings, is-service-enabled, push blocklist) and writes shared storage (e.g. SharedPreferences) that the service reads.

Android-side pieces to build: service class, `res/xml/accessibility_service_config.xml`, label/description strings, block Activity or overlay view, blocklist storage.

## Risks and open questions

- Play review outcome for a non-accessibility-tool blocker (section 3).
- Unverified: auto-rebind after process death, OEM killers, sideload restricted-settings behaviour. Device-test before issue #6 commits to the design.
- Blocking is reactive (brief flash) and user-defeatable.
- Alternatives (UsageStatsManager polling with foreground service plus overlay, Device Owner) were not researched; the issue asked only about the Accessibility Service.
