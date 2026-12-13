# Security audit of the current app (issue #38)

Scope: Expo app (`apps/native`), Kotlin blocker module, manifest, build config, CI, dependencies. Static review of the tree at `main` (f1ad673) plus `bun audit`. Findings only; no exploit steps. Nothing was tested on a device. Severity is relative to a single-user, offline, personal self-control app with no backend, no accounts and no network use.

## Summary

No high or critical issues. The attack surface is small: nothing is exported except the Quick Settings tile, there is no network code, and the test deep link is ignored in release builds. The main residual risks are release signing silently falling back to the debug key, plaintext local storage, and the unavoidable fact that the user (or anyone with the unlocked phone) can defeat the blocker.

| # | Finding | Severity | Fix class |
|---|---------|----------|-----------|
| 1 | Release build falls back to the debug keystore | Medium | Build config: fail the release build when no keystore |
| 2 | Dependency advisories (5 moderate, transitive) | Low | Dependency bump / override |
| 3 | Deep link scheme registered in release; handler is dev-gated | Low | Defence in depth: drop route in release |
| 4 | Rules and history stored in plaintext | Low | Accept, or encrypt at rest |
| 5 | Backup / data-extraction rules only partly specified | Low | Manifest: add `dataExtractionRules` |
| 6 | Wall-clock time drives passes, sessions, pause | Low | Use monotonic clock for durations |
| 7 | `com.anonymous.*` package id | Low (hygiene) | Rename before first public release |
| 8 | Quick Settings tile is exported | Info | Accept |
| 9 | Bypass paths (data clear, uninstall, disable service, force stop) | Info | Accept; detection exists |
| 10 | Module bridge API surface | Info | Accept; validate inputs |
| 11 | Logging | Info (good) | None |
| 12 | Overlay and notification surfaces | Info (good) | None |
| 13 | CI secrets | Info (good) | None |

## Findings

### 1. Release build falls back to the debug keystore (Medium)
Location: `apps/native/plugins/with-release-signing.js`.
When neither `keystore.properties` nor the `STS_KEYSTORE_*` variables resolve to an existing file, the release build type is signed with the debug keystore, with no warning. A release APK signed with the well-known debug key can be replaced or updated by anyone, and the accessibility service holds a powerful permission. Practical risk is low while the APK is sideloaded by the owner, but it is a silent failure mode. Fix class: make the plugin (or a Gradle check) fail a release task when no release keystore is configured; keep the fallback for debug and CI debug builds only.
Positive: the keystore is generated outside the repo, `keystore.properties` is gitignored per the script, `*.jks`, `*.key`, `*.p12` are gitignored, and passwords are random.
Verify: confirm `keystore.properties` is covered by an ignore rule (the plugin and script refer to it; the root `.gitignore` excerpt reviewed lists `.env` and `local.db` but the `apps/native/.gitignore` lists key file extensions, not `keystore.properties` by name).

### 2. Dependency advisories (Low)
`bun audit` reports 5 moderate advisories, all transitive:
- `minimatch` (via `expo`): ReDoS and `escape()` correctness (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4).
- `css-what` (via `react-native-svg`): selector parsing issues (GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff).
Both are build-time or parse-untrusted-input libraries; the app does not feed untrusted input to them at runtime. Fix class: `bun update` or a lockfile override once patched versions land; re-run `bun audit` in CI as non-blocking.

### 3. Deep link scheme (Low)
Location: `apps/native/app.json` (`scheme: screen-time-saver`), `apps/native/lib/deep-link.ts`, `apps/native/app/blocker.tsx`.
The scheme is registered in all builds, so any app can open the `blocker` route. The parameters that could set the Blocklist or mode are accepted only when `__DEV__` is true (`acceptDeepLinkParams`), and there is a unit test file for it. Release behaviour is correct. Fix class: optionally exclude the route or scheme from release builds so the dev hook has no release surface at all.

### 4. Plaintext storage of rules and history (Low)
Location: `BlockerPrefs.kt` (SharedPreferences file `blocker`, `MODE_PRIVATE`), `apps/native/lib/db/*` (SQLite `screen-time-saver.db`).
Blocklist, limits, schedules, block events, per-app stays and counters, session and pause records, reasons logged, and the heartbeat are stored unencrypted in app-private storage. Other apps cannot read them without root. They reveal personal usage habits, and the reason log may contain free text. Fix class: accept for a personal app; optionally encrypt the reason log or use SQLCipher if the threat model includes a rooted or forensically examined device.

### 5. Backup and data extraction (Low)
Location: `apps/native/app.json` sets `android.allowBackup: false`. No `dataExtractionRules` or `fullBackupContent` is configured.
Cloud backup and `adb backup` are off, which covers the main exposure. On Android 12 and later, device-to-device transfer is governed by `dataExtractionRules`; adding an explicit rules file that excludes the `blocker` prefs and the database makes the intent unambiguous. Fix class: manifest or config-plugin addition.
Note: debuggable (dev) builds allow `run-as` data access; release builds should be verified non-debuggable.

### 6. Wall-clock dependence (Low)
Location: `SystemClock` in `BlockerLog.kt`, plus `System.currentTimeMillis()` in `BlockerService.kt`, `RuleTimers.kt`, `SundayReport.kt`, `BlockerPrefs.kt`.
Pass expiry, Focus/Beast session end, Pause end, schedule windows and daily caps are computed from the wall clock. Changing the device time or time zone can end a session early or reset daily counts. This is a bypass path rather than a vulnerability to third parties. Fix class: use elapsed-realtime for durations, and treat a backwards or large forward jump as a gap event; the existing heartbeat/gap detection (`Gaps.detect`) is a natural place to flag it.

### 7. Package id `com.anonymous.*` (Low, hygiene)
`android.package` is `com.anonymous.screentimesaver`; iOS bundle id is `com.anonymous.screen-time-saver`. This is the Expo template placeholder. It is not exploitable but it is hard to change after distribution (changing it breaks updates and permission grants), and it namespaces the signing identity. Fix class: choose a real reverse-domain id before any Play or public release.

### 8. Exported components (Info)
Manifest review (`modules/blocker/android/src/main/AndroidManifest.xml`):
- `BootReceiver`, `NudgeReceiver`, `ReportReceiver`, `BlockerService`: `exported="false"`.
- `FocusTileService`: exported, as required, and protected by `BIND_QUICK_SETTINGS_TILE` (only the system can bind). Tapping the tile starts a 25-minute Focus Session; it cannot weaken protection.
- `BlockerService` (accessibility) is protected by `BIND_ACCESSIBILITY_SERVICE`, `canRetrieveWindowContent="false"`, event types limited to `typeWindowStateChanged`. This is minimal privilege for the purpose.
- Permissions requested by the module are only `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`; there is no `INTERNET`, storage, or overlay permission in the module manifest.
- `BootReceiver` checks the action before acting.

### 9. Bypass paths (Info)
Inherent to a non-device-owner app; none are fixable by code alone:
- Disabling the accessibility service, force-stopping, clearing app data, or uninstalling removes protection. The app detects the first two via heartbeat, shows a "blocking off" notification, and lists Unprotected gaps. Clear-data and uninstall wipe local state and are not detectable by the app itself.
- Clock changes: see finding 6.
- Beast Mode emergency exit: a native overlay requiring a 30-second hold and a typed phrase (`EmergencyExitGate`). The phrase is a compile-time constant and is shown as the field hint, so the friction is time and effort rather than secrecy; that is the design. Only offered while a Beast session runs (a Beast schedule has no exit).
- Safe mode, adb, and a second user profile are outside the app's control.
Fix class: document as known limits; a stronger option would be device-admin or device-owner provisioning, which is a product decision.

### 10. Expo module bridge surface (Info)
Location: `modules/blocker/android/.../*Api.kt`, `src/api.ts`. About 40 functions are reachable from JS only (same process; no IPC). Inputs worth hardening: `Mode.valueOf(mode)` in `setMode` throws on an unknown name; list-of-lines setters parse by delimiter (newline, comma, space) so a package or reason string containing the delimiter could corrupt a stored list; `setItem` and `getItem` are a generic key-value store prefixed `kv_`. Since only the app's own JS calls these, impact is robustness, not security. Fix class: validate and escape at the Kotlin boundary.

### 11. Logging (Info, good)
`BlockerLog.i` logs only when the app is debuggable, because the events name blocked apps. JS-side `reporter` logs only when `__DEV__`. No logging of secrets found.

### 12. Overlay and notification surfaces (Info, good)
- Overlay uses `TYPE_ACCESSIBILITY_OVERLAY`, so no `SYSTEM_ALERT_WINDOW` permission. The overlay is opaque full-screen with native views.
- All `PendingIntent`s use `FLAG_IMMUTABLE`. Nudge actions use an explicit component. The Sunday report intent uses `setClass`. The notification tap intents open system settings or the app.
- `NudgeReceiver` trusts the `pkg` extra, but it is not exported and the PendingIntent is explicit and immutable, so only the system notification can deliver it.

### 13. CI secrets and workflow (Info, good)
`.github/workflows/ci.yml` uses no secrets, runs on `pull_request` with default read permissions, and has no release or signing job. Actions are pinned by major tag, not commit SHA (Low hardening option). `bun install --frozen-lockfile` is used. `apps/native/.env.schema` holds only `NODE_ENV`; no secrets in the repo were found in the files reviewed. No `permissions:` block is declared; adding `contents: read` is cheap hardening.

## Not covered
Dynamic testing on device, iOS (the project is Android-focused), full history scan for committed secrets, third-party library source review, and Gradle dependency vulnerabilities for the Kotlin side (only `bun audit` was run).
