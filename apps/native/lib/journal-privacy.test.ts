// @vitest-environment node
// @ts-ignore node types are not installed (test-only, runs under Node)
import { readFileSync } from "node:fs";
// @ts-ignore node types are not installed (test-only, runs under Node)
import { join } from "node:path";

declare const __dirname: string;
import { describe, expect, it } from "vitest";

/**
 * Journal text must never reach notifications, widgets or Insights (SPEC-v4 section 7). Those
 * modules must not read the journal at all.
 */
const FORBIDDEN_READERS = [
  "lib/insights.ts",
  "lib/db/insights.ts",
  "lib/use-insights-data.ts",
  "lib/habit-reset-insights.ts",
  "lib/widget.ts",
  "lib/reminders.ts",
  "lib/reminder-runtime.ts",
  "lib/nudges.ts",
  "lib/db/nudge-store.ts",
  "lib/share-card.ts",
  "lib/companion.ts",
  "lib/use-companion-state.ts",
  "lib/db/mirror-all.ts",
];

describe("Journal privacy", () => {
  for (const file of FORBIDDEN_READERS) {
    it(`${file} never reads journal entries`, () => {
      const src = readFileSync(join(__dirname, "..", file), "utf8");
      expect(src).not.toMatch(/journal_entry|journal-store|from "\.\/journal"/);
    });
  }
});
