import { describe, expect, it } from "vitest";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const h = require("./with-release-hardening.js") as {
  extractionRulesXml: () => string;
  fullBackupContentXml: () => string;
  moveLinkFiltersToDebug: (manifest: any) => { manifest: any; debugFilters: any[] };
  debugManifestXml: (filters: any[]) => string;
  forceReleaseNonDebuggable: (gradle: string) => string;
};

const filter = (scheme: string) => ({
  action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
  category: [{ $: { "android:name": "android.intent.category.BROWSABLE" } }],
  data: [{ $: { "android:scheme": scheme } }],
});
const launcher = {
  action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
  category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }],
};
const manifest = () => ({
  manifest: {
    application: [
      {
        activity: [
          {
            $: { "android:name": ".MainActivity" },
            "intent-filter": [launcher, filter("stillquest"), filter("exp+stillquest")],
          },
        ],
      },
    ],
  },
});

describe("data extraction rules", () => {
  it("exclude prefs and database from cloud backup and device transfer", () => {
    const xml = h.extractionRulesXml();
    for (const section of ["cloud-backup", "device-transfer"]) {
      const block = xml.match(new RegExp(`<${section}>[\\s\\S]*?</${section}>`))?.[0] ?? "";
      expect(block).toContain('<exclude domain="sharedpref" path="." />');
      expect(block).toContain('<exclude domain="database" path="." />');
    }
  });
  it("legacy full-backup-content excludes the same", () => {
    const xml = h.fullBackupContentXml();
    expect(xml).toContain('<exclude domain="sharedpref" path="." />');
    expect(xml).toContain('<exclude domain="database" path="." />');
  });
});

describe("deep-link scheme", () => {
  it("is removed from the main manifest and moved to the debug manifest", () => {
    const { manifest: out, debugFilters } = h.moveLinkFiltersToDebug(manifest());
    const filters = out.manifest.application[0].activity[0]["intent-filter"];
    expect(filters).toEqual([launcher]);
    expect(debugFilters).toHaveLength(2);
    const xml = h.debugManifestXml(debugFilters);
    expect(xml).toContain('android:scheme="stillquest"');
    expect(xml).toContain('android:name=".MainActivity"');
    expect(xml).toContain('tools:node="merge"');
  });
});

describe("release non-debuggable", () => {
  const T = `android {\n    buildTypes {\n        release {\n            minifyEnabled true\n        }\n    }\n}\n`;
  it("pins debuggable false on the release build type, idempotently", () => {
    const out = h.forceReleaseNonDebuggable(T);
    expect(out).toMatch(/release \{\s+debuggable false/);
    expect(h.forceReleaseNonDebuggable(out)).toBe(out);
  });
});
