// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { createHabit, loadHabitLogs, setIdentity } from "./habit-store";
import {
  loadMeasurementEntries,
  loadMeasurements,
  logMeasurement,
  removeMeasurement,
  setMeasurement,
} from "./measurement-store";
import { loadProgressEvents } from "./progress-events";

const at = (day: string) => new Date(`${day}T20:00:00`).getTime();
const NOW = at("2026-12-16");

let db: SqlDb;
beforeEach(async () => {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  db = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  await setIdentity(db, "I write", 1);
  await createHabit(
    db,
    {
      name: "Write",
      starter: "One sentence",
      full: "500 words",
      activeDays: "1234567",
      cue: { kind: "none" },
    },
    1,
    () => "h1",
  );
  await setMeasurement(
    db,
    "h1",
    { unit: "words", cadence: "daily", direction: "up", target: 500 },
    2,
  );
});

const xp = async () =>
  (
    (await db.all("SELECT COALESCE(SUM(xp),0) AS xp FROM award")) as {
      xp: number;
    }[]
  )[0].xp;

describe("Measurement on a Habit", () => {
  it("adds, edits and removes the single Measurement", async () => {
    expect(await loadMeasurements(db)).toEqual([
      {
        habitId: "h1",
        unit: "words",
        cadence: "daily",
        direction: "up",
        target: 500,
      },
    ]);
    await setMeasurement(
      db,
      "h1",
      { unit: "pages", cadence: "weekly", direction: "down", target: null },
      3,
    );
    expect(await loadMeasurements(db)).toEqual([
      {
        habitId: "h1",
        unit: "pages",
        cadence: "weekly",
        direction: "down",
        target: null,
      },
    ]);
    await removeMeasurement(db, "h1");
    expect(await loadMeasurements(db)).toEqual([]);
  });

  it("refuses a Measurement without a unit", async () => {
    const r = await setMeasurement(
      db,
      "h1",
      { unit: "", cadence: "daily", direction: "up", target: null },
      3,
    );
    expect(r.ok).toBe(false);
  });
});

describe("logMeasurement", () => {
  it("any number logs Starter; meeting the target logs Full", async () => {
    await logMeasurement(db, "h1", 120, "2026-12-16", NOW);
    expect((await loadHabitLogs(db))[0]).toMatchObject({
      day: "2026-12-16",
      level: "starter",
    });
    await logMeasurement(db, "h1", 600, "2026-12-16", NOW);
    expect((await loadHabitLogs(db))[0].level).toBe("full");
    expect(await loadMeasurementEntries(db)).toMatchObject([
      { day: "2026-12-16", value: 600 },
    ]);
  });

  it("earns XP for logging, never for the number", async () => {
    await logMeasurement(db, "h1", 1, "2026-12-16", NOW);
    expect(await xp()).toBe(5);
  });

  it("backfills up to seven days back with no XP, and counts for the streak", async () => {
    await logMeasurement(db, "h1", 300, "2026-12-10", NOW);
    expect(await xp()).toBe(0);
    expect((await loadHabitLogs(db)).map((l) => l.day)).toEqual(["2026-12-10"]);
    expect(await loadProgressEvents(db)).toHaveLength(1);
  });

  it("fixing a backfilled day keeps no XP", async () => {
    await logMeasurement(db, "h1", 300, "2026-12-10", NOW);
    await logMeasurement(db, "h1", 700, "2026-12-10", NOW);
    expect(await xp()).toBe(0);
    expect((await loadMeasurementEntries(db))[0].value).toBe(700);
  });

  it("refuses older than seven days, the future and non-numbers", async () => {
    await expect(
      logMeasurement(db, "h1", 1, "2026-12-08", NOW),
    ).rejects.toThrow();
    await expect(
      logMeasurement(db, "h1", 1, "2026-12-17", NOW),
    ).rejects.toThrow();
    await expect(
      logMeasurement(db, "h1", Number.NaN, "2026-12-16", NOW),
    ).rejects.toThrow();
  });

  it("XP only on the original day: logging late never pays", async () => {
    await logMeasurement(db, "h1", 100, "2026-12-15", NOW);
    expect(await xp()).toBe(0);
    // Today still earns once.
    await logMeasurement(db, "h1", 100, "2026-12-16", NOW);
    expect(await xp()).toBe(5);
  });
});
