# Release hardening status (issue #52)

- Data extraction: `plugins/with-release-hardening.js` writes `data_extraction_rules.xml` and `full_backup_content.xml` excluding `sharedpref` and `database` domains (cloud backup and device transfer); `allowBackup` stays false.
- Release is pinned `debuggable false` in `app/build.gradle`. Verify on a built APK: `aapt dump xmltree app-release.apk AndroidManifest.xml | grep -i debuggable` must print nothing or `0x0`.
- Deep link: the VIEW/BROWSABLE intent filters (`stillquest://`, dev-client scheme) are removed from the main manifest and written to `android/app/src/debug/AndroidManifest.xml`, so release has no link scheme. Verify: `aapt dump xmltree app-release.apk AndroidManifest.xml | grep -i scheme` is empty. The `blocker` screen remains an in-app route and still ignores link params outside `__DEV__`.
- `bun audit`: the 5 moderate advisories (minimatch, css-what) are resolved by root `overrides`; CI runs `bun audit` as a non-blocking step. Result of `bun audit` (bun 1.3.12) on 2026-12-15, on the spec-49 integration branch: "No vulnerabilities found".
- History scan: see `docs/secrets-scan.md`. Kotlin dependencies: see `docs/kotlin-dependency-audit.md`.

## Clock guard (#56)

- `TamperGuardClock` (rules-engine) drives Passes, Focus Sessions and Pause with `anchorWall + monotonic delta`, so moving the device date does not lengthen or shorten them. A wall-clock jump of more than 2 minutes is a tamper signal: it is reported once as an Unprotected gap and the anchor is held.
- Limit and fix: while a jump stands, "now" is the trusted time, not the wall clock (it can be hours off if the owner really corrected a wrong clock). The anchor is released when the wall clock returns to the trusted time, on a reboot, or, since this round, once the wall clock has kept the same offset (within the 2 minute tolerance) for 24 hours (`RESYNC_AFTER_MILLIS`); the window is kept in memory, so a process kill restarts it, and moving the clock again restarts it. A Pass or Session shorter than 24 hours cannot be cut short this way.
- Not covered: the poller's `closeStay` and usage recording and the widget's today-time still read the system wall clock (`System.currentTimeMillis()`) rather than the guarded clock. Usage is reconciled with `UsageStatsManager` (system time), so a changed date can mis-file a Stay on the wrong day until reconciliation; it cannot extend or end a Pass or Session. Left as is: moving them is a wider change than a fix-up pass.
- Exit phrases use `java.security.SecureRandom`; the unused TypeScript copy was removed.
