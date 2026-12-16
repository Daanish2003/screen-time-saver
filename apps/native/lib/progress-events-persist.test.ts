// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import { areaStats, loadProgressEvents, recordEvent } from "./progress-events";

function open() {
  const r = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) r.exec(m);
  return {
    run: async (sql: string, ...p: unknown[]) => void r.prepare(sql).run(...p),
    all: async (sql: string, ...p: unknown[]) => r.prepare(sql).all(...p),
  };
}

describe("progress events keep what Stats and caps need", () => {
  it("stores and reloads area, level, backfill and Goal creation time", async () => {
    const db = open();
    await recordEvent(db, {
      type: "habit.done",
      source: "habit:a",
      sourceId: "habit:a:2026-12-01",
      atMillis: 1000,
      level: "starter",
      area: "body",
    });
    await recordEvent(db, {
      type: "habit.done",
      source: "habit:a",
      sourceId: "habit:a:2026-11-30",
      atMillis: 500,
      area: "body",
      backfill: true,
    });
    await recordEvent(db, {
      type: "goal.finished",
      source: "goal",
      sourceId: "goal:g",
      atMillis: 9_000_000_000,
      goalCreatedMillis: 1,
    });
    const events = await loadProgressEvents(db);
    expect(events).toEqual([
      expect.objectContaining({ sourceId: "habit:a:2026-11-30", area: "body", backfill: true }),
      expect.objectContaining({ sourceId: "habit:a:2026-12-01", area: "body", level: "starter" }),
      expect.objectContaining({ sourceId: "goal:g", goalCreatedMillis: 1 }),
    ]);
    // Starter earns 5 XP, backfill nothing: a Stat of 1 (0.5 rounds up) from stored data alone.
    expect(areaStats(events.slice(0, 2))).toEqual({ body: 1 });
  });
});
