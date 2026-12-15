import { describe, expect, it } from "vitest";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyReleaseSigning } = require("./with-release-signing.js") as {
  applyReleaseSigning: (gradle: string) => string;
};

const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled true
        }
    }
}
`;

describe("applyReleaseSigning", () => {
  it("adds a release signing config and uses it in the release build type", () => {
    const out = applyReleaseSigning(TEMPLATE);
    expect(out).toContain("keystore.properties");
    expect(out).toMatch(
      /signingConfigs \{[\s\S]*\n        release \{\n\s+if \(hasReleaseKeystore\)/,
    );
    expect(out).toContain(
      "signingConfig hasReleaseKeystore ? signingConfigs.release : signingConfigs.debug",
    );
    // debug build type is untouched
    expect(out).toMatch(/debug \{\s+signingConfig signingConfigs\.debug\s+\}/);
  });

  it("fails release builds with a clear message when no upload keystore is configured", () => {
    const out = applyReleaseSigning(TEMPLATE);
    expect(out).toContain("GradleException");
    expect(out).toContain("No upload keystore configured");
    expect(out).toContain("scripts/create-release-keystore.sh");
    // only release-variant packaging tasks are guarded, never debug ones
    expect(out).toContain("^(assemble|bundle|package).*Release$");
    expect(out).not.toMatch(/Debug/);
  });

  it("is idempotent", () => {
    const once = applyReleaseSigning(TEMPLATE);
    expect(applyReleaseSigning(once)).toBe(once);
  });

  it("throws if the template is not recognised", () => {
    expect(() => applyReleaseSigning("android {}")).toThrow();
  });
});
