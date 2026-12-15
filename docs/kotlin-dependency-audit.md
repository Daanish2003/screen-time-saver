# Kotlin Gradle dependency audit (issue #52)

Date: 2026-12-15.

## packages/rules-engine (JVM, tests only)

Resolved with `./gradlew dependencies --configuration testRuntimeClasspath`:

| Dependency                                           | Version | Notes                                           |
| ---------------------------------------------------- | ------- | ----------------------------------------------- |
| org.jetbrains.kotlin:kotlin-stdlib                   | 2.1.21  | no known advisories                             |
| org.jetbrains.kotlin:kotlin-test / kotlin-test-junit | 2.1.21  | test scope                                      |
| junit:junit                                          | 4.13.2  | CVE-2020-15250 fixed in 4.13.1; test scope only |
| org.hamcrest:hamcrest-core                           | 1.3     | no known advisories; test scope only            |

Repositories: `mavenCentral()` only. Nothing from this module ships in the APK except its sources, which are compiled into the blocker module (no third-party code).

## apps/native/modules/blocker/android (Android library)

Declares no third-party dependencies of its own: only the `com.android.library` and `expo-module-gradle-plugin` plugins. Its transitive AndroidX, Kotlin, React Native and Expo versions are pinned by the Expo SDK (`expo ~58`) and resolved at `expo prebuild` time into `apps/native/android` (generated, not committed).

Not done: the full resolved Android runtime graph was not scanned here because it needs a prebuild plus the Android SDK. Follow-up for the release pipeline: run `./gradlew :app:dependencies --configuration releaseRuntimeClasspath` after prebuild and feed it to OSV-Scanner, and keep Expo SDK patch versions current (`npx expo install --check`), since Expo pins the native versions.

## Result

No vulnerable Kotlin/Gradle dependencies found in what is declared in this repository. Gradle wrapper: 9.4.1 (rules-engine).
