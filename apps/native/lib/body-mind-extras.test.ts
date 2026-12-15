// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { addBodyHabit } from "./body-store";
import {
  MEDITATION_MINUTES,
  WORKOUT_TYPES,
  addMeditationHabit,
  loadWorkoutTypes,
  logMeditation,
  logWorkout,
} from "./body-mind-extras";
import { exportData, importData } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { loadHabits, setIdentity } from "./habit-store";
import { loadMeasurementEntries, loadMeasurements } from "./measurement-store";

const NOW = new Date("2026-12-16T20:00:00").getTime();

function open() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb & {
    exec(sql: string): Promise<void>;
    all(sql: string, ...p: any[]): Promise<any[]>;
  } = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql: string, ...p: any[]) => raw.prepare(sql).all(...p) as any[],
    exec: async (sql) => raw.exec(sql),
  };
  return db;
}

let db: ReturnType<typeof open>;
beforeEach(async () => {
  db = open();
  await setIdentity(db, "I look after my body", 1);
});

describe("water, steps and workout templates", () => {
  it("each creates a Body Habit with the right Measurement", async () => {
    for (const id of ["water", "steps", "workout"]) {
      expect((await addBodyHabit(db, id, NOW, "kg")).ok).toBe(true);
    }
    const habits = await loadHabits(db);
    expect(habits.map((h) => [h.name, h.areaId])).toEqual(
      expect.arrayContaining([
        ["Water", "body"],
        ["Steps", "body"],
        ["Workout", "body"],
      ]),
    );
    const ms = await loadMeasurements(db);
    const of = (n: string) => ms.find((m) => m.habitId === habits.find((h) => h.name === n)!.id)!;
    expect(of("Water")).toMatchObject({ unit: "glasses", cadence: "daily", direction: "up" });
    expect(of("Steps")).toMatchObject({ unit: "steps", cadence: "daily" });
    expect(of("Workout")).toMatchObject({ unit: "min", cadence: "daily" });
  });
});

describe("workout", () => {
  it("saves the type chip with the entry", async () => {
    const id = ((await addBodyHabit(db, "workout", NOW, "kg")) as { id: string }).id;
    expect(WORKOUT_TYPES).toEqual(["walk", "run", "strength", "other"]);
    await logWorkout(db, id, 30, "strength", "2026-12-16", NOW);
    expect((await loadMeasurementEntries(db))[0]).toMatchObject({ value: 30 });
    expect(await loadWorkoutTypes(db, id)).toEqual({ "2026-12-16": "strength" });
  });
  it("rejects an unknown type", async () => {
    const id = ((await addBodyHabit(db, "workout", NOW, "kg")) as { id: string }).id;
    await expect(logWorkout(db, id, 30, "yoga" as any, "2026-12-16", NOW)).rejects.toThrow();
  });
});

describe("meditation", () => {
  it("offers 1, 3, 5 and 10 minutes and accumulates minutes for the day", async () => {
    expect(MEDITATION_MINUTES).toEqual([1, 3, 5, 10]);
    const r = await addMeditationHabit(db, NOW);
    expect(r.ok).toBe(true);
    const id = (r as { id: string }).id;
    expect(await loadMeasurements(db)).toMatchObject([
      { habitId: id, unit: "min", cadence: "daily" },
    ]);
    expect((await loadHabits(db))[0]).toMatchObject({ areaId: "mind" });
    await logMeditation(db, 3, NOW);
    await logMeditation(db, 5, NOW);
    expect((await loadMeasurementEntries(db))[0]).toMatchObject({ habitId: id, value: 8 });
  });
  it("creates the Habit on first use and rejects other lengths", async () => {
    await logMeditation(db, 1, NOW);
    expect(await loadHabits(db)).toHaveLength(1);
    await expect(logMeditation(db, 2, NOW)).rejects.toThrow();
  });
});

describe("export and import round trip", () => {
  it("carries workout types and meditation minutes", async () => {
    const id = ((await addBodyHabit(db, "workout", NOW, "kg")) as { id: string }).id;
    await logWorkout(db, id, 20, "run", "2026-12-16", NOW);
    await logMeditation(db, 10, NOW);
    const fresh = open();
    await importData(fresh, await exportData(db));
    expect(await loadWorkoutTypes(fresh, id)).toEqual({ "2026-12-16": "run" });
    expect((await loadMeasurementEntries(fresh)).map((e) => e.value).sort()).toEqual([10, 20]);
  });
});
