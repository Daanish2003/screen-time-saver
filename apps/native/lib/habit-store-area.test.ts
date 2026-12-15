// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import { createHabit, logHabit, setIdentity } from "./habit-store";
import type { SqlDb } from "./db/sql-writer";

const recorded: any[] = [];
vi.mock("./progress-events", () => ({
  recordEvent: async (_db: unknown, e: unknown) => void recorded.push(e),
}));

describe("logHabit", () => {
  it("passes the Habit's Area into the habit.done event", async () => {
    const raw = new DatabaseSync(":memory:");
    for (const m of MIGRATIONS) raw.exec(m);
    const db: SqlDb = {
      run: async (sql, ...p) => void raw.prepare(sql).run(...p),
      all: async (sql, ...p) => raw.prepare(sql).all(...p),
    };
    await setIdentity(db, "I am a runner", 1);
    const r = await createHabit(
      db,
      {
        name: "Run",
        starter: "Shoes",
        full: "Run 30",
        activeDays: "1234567",
        cue: { kind: "none" },
        areaId: "body",
      },
      5,
      () => "h1",
    );
    expect(r.ok).toBe(true);
    await logHabit(db, "h1", "full", Date.now());
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ type: "habit.done", area: "body" });
  });
});
