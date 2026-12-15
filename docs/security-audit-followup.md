# Release hardening status (issue #52)

- Data extraction: `plugins/with-release-hardening.js` writes `data_extraction_rules.xml` and `full_backup_content.xml` excluding `sharedpref` and `database` domains (cloud backup and device transfer); `allowBackup` stays false.
- Release is pinned `debuggable false` in `app/build.gradle`. Verify on a built APK: `aapt dump xmltree app-release.apk AndroidManifest.xml | grep -i debuggable` must print nothing or `0x0`.
- Deep link: the VIEW/BROWSABLE intent filters (`stillquest://`, dev-client scheme) are removed from the main manifest and written to `android/app/src/debug/AndroidManifest.xml`, so release has no link scheme. Verify: `aapt dump xmltree app-release.apk AndroidManifest.xml | grep -i scheme` is empty. The `blocker` screen remains an in-app route and still ignores link params outside `__DEV__`.
- `bun audit`: the 5 moderate advisories (minimatch, css-what) are resolved by root `overrides`; CI runs `bun audit` as a non-blocking step.
- History scan: see `docs/secrets-scan.md`. Kotlin dependencies: see `docs/kotlin-dependency-audit.md`.
