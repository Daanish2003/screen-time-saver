// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import type { ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import { createGoal } from "./goal-store";
import { createHabit, logHabit, setIdentity } from "./habit-store";
import { saveRatings } from "./life-wheel-store";
import { logMeasurement, setMeasurement } from "./measurement-store";
import { loadProgressTab } from "./progress-tab-store";

const at = (day: string, h = 20) =>
  new Date(`${day}T${String(h).padStart(2, "0")}:00:00`).getTime();

let db: ExportDb;
beforeEach(async () => {
  const r = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) r.exec(m);
  db = {
    run: async (sql: string, ...p: unknown[]) => void r.prepare(sql).run(...p),
    all: async (sql: string, ...p: unknown[]) => r.prepare(sql).all(...p),
    exec: async (sql: string) => void r.exec(sql),
  } as ExportDb;
  await setIdentity(db, "I am steady", 1);
});

const habit = async (name: string, now = at("2026-12-01")) => {
  const r = await createHabit(
    db,
    { name, starter: "s", full: "f", activeDays: "1234567", cue: { kind: "none" } },
    now,
  );
  if (!r.ok) throw new Error(r.error);
  return r.id;
};

describe("loadProgressTab", () => {
  it("is empty on a fresh install, with Area Stats at zero and no recovery quest", async () => {
    const p = await loadProgressTab(db, at("2026-12-16"));
    expect(p.goals).toEqual([]);
    expect(p.trends).toEqual([]);
    expect(p.cross).toBeNull();
    expect(p.recovery).toBeNull();
    expect(p.rank).toBe("E");
    expect(p.stats.map((s) => s.areaId)).toEqual(["body", "mind", "craft", "people", "money"]);
    expect(p.stats.every((s) => s.value === 0)).toBe(true);
    expect(p.wheel.every((w) => w.current === null)).toBe(true);
  });

  it("surfaces the wheel, active Goals, Measurement trends, Stats and recovery", async () => {
    const id = await habit("Write");
    await setMeasurement(
      db,
      id,
      { unit: "words", cadence: "daily", direction: "up", target: null },
      1,
    );
    await logMeasurement(db, id, 300, "2026-12-14", at("2026-12-14"));
    await saveRatings(db, "2026-12", { body: 6 }, 5);
    const g = await createGoal(db, { title: "Draft", areaId: "craft", targetDate: null }, 1);
    if (!g.ok) throw new Error(g.error);
    const p = await loadProgressTab(db, at("2026-12-16"));
    expect(p.wheel.find((w) => w.areaId === "body")?.current).toBe(6);
    expect(p.goals.map((x) => x.title)).toEqual(["Draft"]);
    expect(p.trends).toEqual([
      { habitId: id, name: "Write", areaId: "mind", line: "300 words in the last 7 days" },
    ]);
    expect(p.stats.find((s) => s.areaId === "mind")!.value).toBeGreaterThan(0);
    // Done on the 14th, nothing on the 15th or today: a gentle recovery quest.
    expect(p.recovery?.title).toBe("Pick up where you were");
  });

  it("has no recovery quest once today has a Habit", async () => {
    const id = await habit("Walk");
    await logHabit(db, id, "full", at("2026-12-16", 9));
    expect((await loadProgressTab(db, at("2026-12-16"))).recovery).toBeNull();
  });
});
