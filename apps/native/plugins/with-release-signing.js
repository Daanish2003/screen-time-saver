// Expo config plugin: durable release signing for the generated android/ project (`expo prebuild`).
// Release builds are signed with the owner's keystore when one is configured, via either
//   - apps/native/keystore.properties (gitignored; written by scripts/create-release-keystore.sh), or
//   - env vars STS_KEYSTORE_FILE, STS_KEYSTORE_PASSWORD, STS_KEY_ALIAS, STS_KEY_PASSWORD.
// Otherwise release builds (assemble/bundle/package ...Release) FAIL with a clear message; the debug
// keystore is only used by debug builds (local and CI `assembleDebug`).
const { withAppBuildGradle } = require("expo/config-plugins");

const HELPER = `
def keystorePropsFile = rootProject.file('../keystore.properties')
def keystoreProps = new Properties()
if (keystorePropsFile.exists()) {
    keystorePropsFile.withInputStream { keystoreProps.load(it) }
}
def keystoreValue = { String prop, String env -> System.getenv(env) ?: keystoreProps.getProperty(prop) }
def releaseStoreFile = keystoreValue('storeFile', 'STS_KEYSTORE_FILE')
def hasReleaseKeystore = releaseStoreFile != null && file(releaseStoreFile).exists()
tasks.configureEach { task ->
    if (!hasReleaseKeystore && task.name ==~ '^(assemble|bundle|package).*Release$') {
        task.doFirst {
            throw new GradleException("No upload keystore configured: release builds must be signed with the upload key. Run scripts/create-release-keystore.sh (writes apps/native/keystore.properties) or set STS_KEYSTORE_FILE, STS_KEYSTORE_PASSWORD, STS_KEY_ALIAS and STS_KEY_PASSWORD.")
        }
    }
}
`;

const RELEASE_CONFIG = `        release {
            if (hasReleaseKeystore) {
                storeFile file(releaseStoreFile)
                storePassword keystoreValue('storePassword', 'STS_KEYSTORE_PASSWORD')
                keyAlias keystoreValue('keyAlias', 'STS_KEY_ALIAS')
                keyPassword keystoreValue('keyPassword', 'STS_KEY_PASSWORD')
            }
        }
`;

const MARKER = "hasReleaseKeystore";

function applyReleaseSigning(gradle) {
  if (gradle.includes(MARKER)) return gradle;
  if (!/^android \{/m.test(gradle) || !/signingConfigs \{[\s\S]*?\n    \}/.test(gradle)) {
    throw new Error("with-release-signing: unrecognised app/build.gradle template");
  }
  // 1. helper before the android block
  let out = gradle.replace(/^android \{/m, () => `${HELPER}\nandroid {`);
  // 2. release signing config appended inside signingConfigs { ... }
  out = out.replace(/(signingConfigs \{[\s\S]*?\n)(    \})/, (_m, a, b) => a + RELEASE_CONFIG + b);
  // 3. release build type uses it
  const before = out;
  out = out.replace(
    /(buildTypes \{[\s\S]*?\n        release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
    (_m, a) =>
      `${a}signingConfig hasReleaseKeystore ? signingConfigs.release : signingConfigs.debug`,
  );
  if (out === before) throw new Error("with-release-signing: release buildType not found");
  return out;
}

module.exports = (config) =>
  withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = applyReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
module.exports.applyReleaseSigning = applyReleaseSigning;
