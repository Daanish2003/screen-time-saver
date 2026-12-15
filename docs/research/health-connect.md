# Health Connect: permissions and Play requirements

Research for GitHub issue #107 (child of map issue #85). Researched 2026-12-15.

Question: what does reading step counts and sleep sessions through Android Health Connect require for Stillquest (Expo, local-only, no server, Android only, existing custom Kotlin Expo module `apps/native/modules/blocker`)?

Sources are primary (developer.android.com, support.google.com/googleplay, library repo and npm registry). Pages were read through a fetch tool that summarises; quoted strings are as returned by it. Items marked **verify** should be re-read in the live Play Console before submission.

## Short answer

- Two read permissions: `android.permission.health.READ_STEPS` and `android.permission.health.READ_SLEEP`. Nothing else is needed for foreground reads of the last 30 days.
- Google Play gates this: you must complete the **Health apps declaration** and the **Health Connect data type declaration** (App content) and justify each data type. Without approval, users see a "can't access Health Connect" dialog.
- Data safety: data read from Health Connect and kept on device is not "collected", so the form can stay "no data collected". A privacy policy is still mandatory and Health Connect makes the policy a hard runtime requirement (rationale activity).
- Library: `react-native-health-connect@5.2.0` fits Expo SDK 58 / RN 0.88.1. v6.0.0 needs RN >= 0.89. The alternative is writing it in the Kotlin module with `androidx.health.connect:connect-client`. Both are viable (see recommendation).

## 1. Permissions and manifest

Permission strings (data types table, https://developer.android.com/health-and-fitness/guides/health-connect/data-and-data-types/data-types):

| Data | Record class | Read permission |
| --- | --- | --- |
| Steps | `StepsRecord` | `android.permission.health.READ_STEPS` |
| Sleep session | `SleepSessionRecord` | `android.permission.health.READ_SLEEP` |

Sleep guide confirms the same: https://developer.android.com/health-and-fitness/health-connect/features/sleep-sessions ("To read sleep session, you need to request ... `android.permission.health.READ_SLEEP`").

Do not declare the `WRITE_*` permissions. Play wants the minimum, and the declaration form must match the manifest ("declare read and write permissions in the `AndroidManifest.xml` file based on those required data types, which should match the ones you declared access to in the Play Console"; https://developer.android.com/health-and-fitness/health-connect/get-started).

Manifest entries required (get-started, same URL):

1. `<uses-permission>` for each permission above.
2. A privacy-policy rationale activity. Quote: "Your Android manifest needs to have an Activity that displays your app's privacy policy". Two declarations:
   - an `<activity>` with intent filter action `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` (Android 13 and lower, where Health Connect is an APK);
   - an `<activity-alias>` named `ViewPermissionUsageActivity` targeting that activity, `android:permission="android.permission.START_VIEW_PERMISSION_USAGE"`, action `android.intent.action.VIEW_PERMISSION_USAGE`, category `android.intent.category.HEALTH_PERMISSIONS` (Android 14+).
   Note: "The activity must display the same privacy policy you provide for your app in the Google Play Console."
3. A `<queries><package android:name="com.google.android.apps.healthdata" /></queries>` entry so the app can see the Health Connect provider package.
4. Optional onboarding activity (`androidx.health.ACTION_SHOW_ONBOARDING` plus an Android 14 alias). Only needed if the app requires extra interaction beyond permission grant. Not needed for a read-only feature.

Not needed for the stated use:

- `READ_HEALTH_DATA_IN_BACKGROUND`: only for reads while the app is backgrounded (https://developer.android.com/health-and-fitness/guides/health-connect/develop/read-data). A foreground read when the user opens the screen suffices.
- `READ_HEALTH_DATA_HISTORY`: default read window is 30 days before the first permission grant. Quote: "By default, all applications can read data from Health Connect for up to 30 days prior to when any permission was first granted." History beyond that needs this extra permission, which also needs its own justification. Not needed unless Stillquest wants to backfill older trends.

Availability and OS notes:

- Android 14+ (API 34): Health Connect is part of the framework, no setup. Android 13 and lower: user must install the Health Connect app from Play; the app is only compatible with Android 9 (API 28)+, SDK supports API 26+ (get-started).
- `HealthConnectClient.getSdkStatus()` returns `SDK_UNAVAILABLE` or `SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED`; handle both (sleep-sessions guide).
- Stillquest has to handle "user denies" and "user later revokes": "your app needs to check for permissions every time before using them" (get-started).
- Steps: on Android 14 with SDK extension 20+, "If any app has been granted the `READ_STEPS` permission, Health Connect starts capturing steps from the Android-powered device". So reading steps alone gives phone-sensor steps with no wearable. Steps are best read with `aggregate()` (`StepsRecord.COUNT_TOTAL`) to avoid double counting across sources. From the June 2026 Health Connect update, on-device steps move from package name `android` to a per-app synthetic package name; unfiltered aggregates are unaffected, but any `DataOrigin` filter must include both (https://developer.android.com/health-and-fitness/guides/health-connect/develop/read-data).
- Sleep: read `SleepSessionRecord` with `readRecords`; stages are optional on each record, check `stages` (sleep-sessions guide). No feature-availability flag is needed ("There is no feature availability flag for this data type").
- Rate limits and pagination apply (`pageToken`; check with `isNullOrEmpty()`), see read-data page.

Build requirements: `androidx.health.connect:connect-client` 1.1.0 and later "require `compileSdk = 36` and Android Gradle plugin (AGP) version `8.9.1` or higher" (get-started). Release page (https://developer.android.com/jetpack/androidx/releases/health-connect): latest stable 1.1.0 (2025-10-08); latest alpha 1.2.0-alpha06 (2026-08-26); minSdk 24 from 1.2.0-alpha05. The project's current compileSdk/AGP was not checked; **verify** against Expo SDK 58 defaults before adding the dependency.

## 2. Expo / native-module options

### A. `react-native-health-connect` (matinzd)

Repo: https://github.com/matinzd/react-native-health-connect. MIT licence. Docs: https://matinzd.github.io/react-native-health-connect/docs/get-started.

Maintenance (npm registry and GitHub API, 2026-12-15): active. v5.0.0 on 2026-12-03, v5.1.0 on 2026-12-08, v5.2.0 on 2026-12-09, v6.0.0 on 2026-12-11; last push 2026-12-13; 8 open issues; not archived.

Compatibility with Stillquest (Expo `~58.1.0`, React Native `0.88.1`, from `apps/native/package.json`):

- v6.0.0 has peer dependency `react-native >= 0.89.0`. The README says: "Expo apps need an SDK on React Native 0.89+, and no stable SDK meets that yet, so those apps must stay on 5.x." Therefore pin **5.x (5.2.0)**.
- v5.2.0 peer deps: `expo *`, `react *`, `react-native *`, `@expo/config-plugins >= 6.0.2`. 
- v6 is a TurboModule that requires the New Architecture; v4 is for the old architecture. Whether 5.x requires New Architecture was not confirmed; **verify** in the 5.x README (Expo SDK 58 / RN 0.88 is New Architecture by default anyway).
- Not usable in Expo Go (Stillquest already uses native modules and dev builds).

Expo setup (docs get-started page): add `"react-native-health-connect"` to `plugins` in app config, add `expo-build-properties` with `minSdkVersion` 26, run `expo prebuild`. The older `expo-health-connect` plugin is deprecated and "Leaving `expo-health-connect` installed is not supported".

Caveat that matters for Play: the README states the library adds no extra activity or manifest entry for its permission dialogs, and the get-started page does not describe a rationale activity. The `ACTION_SHOW_PERMISSIONS_RATIONALE` activity and `ViewPermissionUsageActivity` alias, the `<queries>` entry (**verify** whether the plugin adds it), and the `uses-permission` lines must be added by Stillquest, most naturally with a small config plugin next to the existing `apps/native/plugins/with-release-hardening.js`. That is true for option B as well.

### B. Write it in the local Kotlin module

Add `implementation "androidx.health.connect:connect-client:1.1.0"` (stable) to `apps/native/modules/blocker/android/build.gradle` (or a new `health` module next to it) and expose a few `AsyncFunction`s through the Expo Modules API (Kotlin): `getAvailability()`, `requestPermission()`, `readDailySteps(start, end)`, `readSleepSessions(start, end)`. Official API docs are the primary source for everything: https://developer.android.com/health-and-fitness/health-connect/get-started.

Considerations:

- Permission request needs an `ActivityResultContract` (`PermissionController.createRequestPermissionResultContract()`); in an Expo module that means `registerForActivityResult` via the Expo `AppContext` activity result registry or a small launcher activity. This is the fiddly bit; the third-party library already solves it.
- Surface area is tiny (two read calls), so a wrapper is about 100-150 lines and adds no extra JS dependency, no extra maintainers in the supply chain, and no unused data types in the binary. The repo already has a `docs/kotlin-dependency-audit.md` and a security audit habit, which favours fewer third-party libraries.
- The blocker module is named for blocking; a separate `health` module avoids mixing concerns (**decision for the issue, not a source fact**).
- Costs: you own API drift (for example the June 2026 steps attribution change) and the test surface. Jetpack ships `connect-testing` with `FakeHealthConnectClient` (https://developer.android.com/jetpack/androidx/releases/health-connect), so unit tests are possible.

### Recommendation (for the map issue to confirm)

Prefer **B (own Kotlin module with Jetpack `connect-client` 1.1.0)** if the team wants minimum dependencies and has already accepted native work; otherwise **A pinned to 5.2.0** is lower effort, and the permission-launch plumbing is solved. Both need the same manifest config plugin and the same Play declarations. Do not adopt 6.x until Expo SDK moves to RN 0.89.

## 3. Play Console requirements

Primary sources:

- Publish guide: https://developer.android.com/health-and-fitness/guides/health-connect/publish/declare-access
- Health Connect permissions policy: https://support.google.com/googleplay/android-developer/answer/9888170
- Health Connect approved use cases / permission policy page: https://support.google.com/googleplay/android-developer/answer/12991134
- Health apps declaration: https://support.google.com/googleplay/android-developer/answer/14738291
- Data safety: https://support.google.com/googleplay/android-developer/answer/10787469

Steps required before release:

1. **Health apps declaration** (App content > Health apps). "All developers that have an app published on Google Play must complete the Health apps declaration", including apps with no health features. Mandatory since 2024-08-31. Stillquest must therefore complete it regardless; today it presumably says "no health features". If Health Connect is added, it must declare features such as "Activity and fitness" (steps) and "Sleep management" (sleep), and answer follow-up questions. Reviewed as part of normal app review.
2. **Health Connect data type declaration**, same page: for each requested data type, "provide a clear and detailed justification explaining how your app uses the data to benefit the user"; "If your app does not require access to specific data types, you must not request access to them." Steps and sleep sit under "Activity and fitness" and "Sleep management" categories in that form. This is required "for all publishing requests, both for a new app ... or when updating an existing, already published app that now uses a different set of data types". Access is allow-listed per package name, not per version, though "When you submit a new app version, your app's declaration may be reviewed again." Adding or dropping data types later means re-filing with the full list.
3. **Policy compliance**: the app must meet an approved use case. The policy summary lists fitness/wellness/coaching, rewards, corporate wellness, medical care, research and health-integrated games. Access must be "directly tied to providing a clear benefit to the user".
4. **Privacy policy** on the Play listing that is the same one the Health Connect permission screen links to.
5. The Play policy also bans: headless apps (needs a visible launcher icon), selling or transferring health data to ad platforms or data brokers, using it for ads, credit or lending, and syncing between incompatible devices. Stillquest satisfies these as designed. Third-party transfer needs explicit consent, which is moot with no transfer.

Where does Stillquest sit on use case? Its purpose is blocking apps and building habits (urge logging, weekly review). Reading steps and sleep would be justified as wellness context for the user's own habit reviews (for example "show your sleep and steps next to your urges"). That is a plausible "fitness and wellness" use but is not obviously a core feature of a blocker app, so this is the main rejection risk below.

Typical rejection risks (derived from the policy text above; the Play pages do not publish a rejection catalogue):

- **Weak or generic justification.** The docs repeatedly demand specific, detailed, user-benefit justification per data type. A vague "improves insights" answer is the most likely failure. Write what screen shows the data, what the user does with it, and that it stays on device.
- **Data not core to the app's purpose.** "Do not request permissions beyond your core functionality." A reviewer can ask why a screen-time blocker reads sleep. Expect questions; make the feature visible and testable (screenshots, test steps in the reviewer notes).
- **Manifest mismatch.** Permissions in the manifest not declared in the console (or declared but not requested). The docs say they "should match". Keep manifest to exactly `READ_STEPS` and `READ_SLEEP`. Remember merged manifests: a library may add extra health permissions, so inspect the merged manifest after prebuild.
- **Privacy policy gaps.** The policy must name the health data accessed, how it is used and shared, retention and deletion, and security (12991134). `docs/store/privacy-policy.md` currently says nothing about health data and `docs/store/permissions.md` says "reads no health data"; both must change first. Also the policy URL must be the one the rationale activity shows.
- **Missing rationale activity.** If absent, the Health Connect permission screen has no privacy-policy target; a policy-link failure is a common integration defect (inference from the get-started requirement, not a published rejection reason).
- **Inaccurate store listing / in-app disclosures.** The policy requires listing, in-app copy and actual data practice to agree; the repo's current "no health claims" language needs revisiting.
- **Unrequested access.** Shipping without approval does not fail the upload, but users get "can't access Health Connect" at runtime ("Unable to access Health Connect" section, publish guide).

Review timing is not documented on the pages read; plan for the declaration to be reviewed together with the release that first includes the permissions, and use internal or closed testing first (the declaration form includes closed and open testing tracks per 14738291).

## 4. Data safety form and privacy policy impact for a local-only app

Data safety (https://support.google.com/googleplay/android-developer/answer/10787469):

- "Collect" means "transmitting data from your app off a user's device". Data that is only processed locally "is not sent off device" and need not be disclosed. Stillquest never sends anything, so reading steps and sleep from Health Connect into local state does **not** make it a collector, and the answers in `docs/store/permissions.md` stay "No" for collect and share.
- Health info lives under the "Health and fitness" category in the form (Health info vs Fitness info). Because nothing is transmitted, nothing is ticked. If steps or sleep ever went into a server, backup (including cloud backup of the app database that leaves the device is **verify**: Android Auto Backup to Google Drive can be an off-device transfer; check whether Stillquest allows backup in its manifest), analytics, or crash report, the answer changes to "collected" with Health and fitness > Health info and Fitness info.
- A privacy policy link is still mandatory: "The policy is required to complete the form". Developers collecting nothing must still complete the form and give a link.
- The form's text about the Health Connect developer guide says to still "Fill out the Data Safety section" (publish guide step 2): do so, and keep the answers consistent with the Health apps declaration.

Privacy policy changes needed (12991134 and publish guide):

- Name Health Connect and the data types read (steps, sleep sessions); purpose (shown to the user alongside habit or urge data, nothing else); that data is processed and stored only on the device; no sharing, no sale, no ads, no transfer; retention (stays in the local database until the user deletes it or uninstalls) and how users revoke (Health Connect settings, in-app control) and delete (clear app data or uninstall).
- The same text must be served by the rationale activity (WebView to a hosted URL or in-app screen); `docs/store/privacy-policy.md` is the existing source.
- Update `docs/store/permissions.md`: add a Health Connect section with the paste-ready per-data-type justification, and change the Data safety table row "Health and fitness data" from "reads no health data".

## 5. Open points to verify before implementation

- Compile SDK and AGP versions in `apps/native/android` versus connect-client 1.1.0 requirements.
- Whether `react-native-health-connect@5.2.0` adds `<queries>` and permissions through its config plugin, and whether 5.x needs New Architecture (relevant only if option A is chosen).
- Exact current Play Console wording and the review SLA when filing the declaration (not published on the pages read).
- Whether the product use case (steps and sleep as context for habit review) is acceptable to Play; consider a short closed-test submission to learn early.
- Whether Auto Backup is enabled for the app (affects "off-device" status of stored health values).
