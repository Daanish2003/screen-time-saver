// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { BODY_TEMPLATES } from "./body-templates";
import { addBodyHabit, loadBodyProfile, saveBodyProfile, setWeightTarget } from "./body-store";
import { exportData, importData } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { loadHabits, setIdentity } from "./habit-store";
import { loadMeasurementEntries, loadMeasurements, logMeasurement } from "./measurement-store";

const NOW = new Date("2026-12-16T20:00:00").getTime();

function open() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb & {
    all(sql: string, ...p: any[]): Promise<any[]>;
    exec(sql: string): Promise<void>;
    raw: any;
  } = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql: string, ...p: any[]) => raw.prepare(sql).all(...p) as any[],
    exec: async (sql) => raw.exec(sql),
    raw,
  };
  return db;
}

let db: ReturnType<typeof open>;
beforeEach(async () => {
  db = open();
  await setIdentity(db, "I look after my body", 1);
});

describe("Body templates", () => {
  it("creates Weigh in as a weekly kg Habit in Body", async () => {
    const r = await addBodyHabit(db, "weigh-in", NOW, "kg");
    expect(r.ok).toBe(true);
    const [h] = await loadHabits(db);
    expect(h).toMatchObject({ name: "Weigh in", areaId: "body" });
    expect(await loadMeasurements(db)).toEqual([
      { habitId: h.id, unit: "kg", cadence: "weekly", direction: "maintain", target: null },
    ]);
  });

  it("creates Waist weekly, and eating Habits without a number", async () => {
    await addBodyHabit(db, "waist", NOW, "kg");
    for (const t of BODY_TEMPLATES.filter((x) => x.kind === "eating")) {
      expect((await addBodyHabit(db, t.id, NOW, "kg")).ok).toBe(true);
    }
    const habits = await loadHabits(db);
    expect(habits.map((h) => h.name)).toEqual(
      expect.arrayContaining([
        "Waist",
        "Protein at breakfast",
        "No sugary drinks",
        "Eating window",
        "Cook at home",
        "Walk 20 minutes",
      ]),
    );
    const ms = await loadMeasurements(db);
    expect(ms.map((m) => m.unit)).toEqual(["cm"]);
    expect(ms[0].cadence).toBe("weekly");
  });

  it("offers no calorie template", () => {
    expect(JSON.stringify(BODY_TEMPLATES)).not.toMatch(/calor/i);
  });
});

describe("weight target", () => {
  it("is refused for a non-adult or below BMI 18.5, and saved otherwise", async () => {
    const r = await addBodyHabit(db, "weigh-in", NOW, "kg");
    const id = (r as { id: string }).id;
    await saveBodyProfile(db, { adult: false, heightCm: 170 });
    expect(await setWeightTarget(db, id, 60, NOW)).toMatchObject({ ok: false });

    await saveBodyProfile(db, { adult: true, heightCm: 170 });
    expect(await setWeightTarget(db, id, 50, NOW)).toMatchObject({ ok: false });
    expect((await loadMeasurements(db))[0].target).toBeNull();

    expect(await setWeightTarget(db, id, 65, NOW)).toEqual({ ok: true });
    expect((await loadMeasurements(db))[0]).toMatchObject({ target: 65, direction: "down" });
  });
});

describe("export and import round trip", () => {
  it("carries the body profile, weigh-in Habit, entries and target", async () => {
    const id = ((await addBodyHabit(db, "weigh-in", NOW, "kg")) as { id: string }).id;
    await saveBodyProfile(db, { adult: true, heightCm: 172 });
    await setWeightTarget(db, id, 70, NOW);
    await logMeasurement(db, id, 82.4, "2026-12-16", NOW);

    const file = await exportData(db);
    const fresh = open();
    await importData(fresh, file);

    expect(await loadBodyProfile(fresh)).toEqual({ adult: true, heightCm: 172 });
    expect((await loadHabits(fresh))[0]).toMatchObject({ name: "Weigh in", areaId: "body" });
    expect((await loadMeasurements(fresh))[0]).toMatchObject({ unit: "kg", target: 70 });
    expect(await loadMeasurementEntries(fresh)).toEqual([
      { habitId: id, day: "2026-12-16", value: 82.4, loggedAt: NOW },
    ]);
  });
});
