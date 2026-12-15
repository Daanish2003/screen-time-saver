// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { exportData, importData, type ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import { loadHabitLogs, loadHabits, setIdentity } from "./habit-store";
import { loadMeasurementEntries } from "./measurement-store";
import { loadMoodTrend } from "./mood-store";
import {
  addSleepHabit,
  addWindDownHabit,
  durationMinutes,
  endWindDownHabit,
  loadSleepLogs,
  saveSleep,
} from "./sleep-store";

const at = (day: string, h = 9) => new Date(`${day}T${String(h).padStart(2, "0")}:00:00`).getTime();

function open() {
  const r = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) r.exec(m);
  return {
    run: async (sql: string, ...p: unknown[]) => void r.prepare(sql).run(...p),
    all: async (sql: string, ...p: unknown[]) => r.prepare(sql).all(...p),
    exec: async (sql: string) => void r.exec(sql),
  } as ExportDb;
}

let db: ExportDb;
let mirrors: number;
const mirror = async () => void mirrors++;
const log = (bed: string, wake: string, rest = 4) => ({ bedtime: bed, wakeTime: wake, rest });
const wd = (sunset: boolean) => ({ bedtime: "22:30", wakeTime: "06:30", sunset });

beforeEach(async () => {
  mirrors = 0;
  db = open();
  await setIdentity(db, "I rest well", 1);
});

describe("duration", () => {
  it("runs across midnight and within the same morning", () => {
    expect(durationMinutes("23:30", "07:00")).toBe(450);
    expect(durationMinutes("01:00", "08:00")).toBe(420);
  });
  it("is never zero", () => {
    expect(durationMinutes("07:00", "07:00")).toBeNull();
  });
});

describe("sleep log", () => {
  it("logs bedtime, wake and rest, and the duration as the Measurement", async () => {
    await addSleepHabit(db, at("2026-12-16"));
    const r = await saveSleep(db, "2026-12-16", log("23:30", "07:00", 4), at("2026-12-16"));
    expect(r.ok).toBe(true);
    expect(await loadSleepLogs(db)).toEqual([
      { day: "2026-12-16", bedtime: "23:30", wakeTime: "07:00", rest: 4, minutes: 450 },
    ]);
    expect((await loadMeasurementEntries(db))[0]).toMatchObject({ day: "2026-12-16", value: 7.5 });
    expect((await loadHabitLogs(db))[0].day).toBe("2026-12-16");
  });

  it("edits the last seven days and refuses older or future days", async () => {
    await addSleepHabit(db, at("2026-12-16"));
    const now = at("2026-12-16");
    expect((await saveSleep(db, "2026-12-09", log("23:00", "06:00"), now)).ok).toBe(true);
    expect((await saveSleep(db, "2026-12-09", log("22:00", "06:00", 5), now)).ok).toBe(true);
    expect(await loadSleepLogs(db)).toHaveLength(1);
    expect((await loadSleepLogs(db))[0]).toMatchObject({ minutes: 480, rest: 5 });
    expect((await saveSleep(db, "2026-12-08", log("23:00", "06:00"), now)).ok).toBe(false);
    expect((await saveSleep(db, "2026-12-17", log("23:00", "06:00"), now)).ok).toBe(false);
  });

  it("rejects bad times and ratings", async () => {
    await addSleepHabit(db, at("2026-12-16"));
    const now = at("2026-12-16");
    expect((await saveSleep(db, "2026-12-16", log("25:00", "07:00"), now)).ok).toBe(false);
    expect((await saveSleep(db, "2026-12-16", log("23:00", "07:00", 6), now)).ok).toBe(false);
    expect((await saveSleep(db, "2026-12-16", log("07:00", "07:00"), now)).ok).toBe(false);
    expect(await loadSleepLogs(db)).toHaveLength(0);
  });

  it("feeds the rest rating into the mood trend", async () => {
    await addSleepHabit(db, at("2026-12-16"));
    await saveSleep(db, "2026-12-16", log("23:00", "07:00", 2), at("2026-12-16"));
    const t = await loadMoodTrend(db, ["2026-12-15", "2026-12-16"]);
    expect(t.rows.map((r) => r.sleep)).toEqual([null, 2]);
  });
});

describe("wind down and digital sunset", () => {
  const seed = async () => {
    await db.run("INSERT INTO app_group (id, name, updated_at) VALUES ('g1', 'Social', 1)");
    await db.run("INSERT INTO block (pkg, group_id, updated_at) VALUES ('com.a', 'g1', 1)");
    await db.run("INSERT INTO block (pkg, group_id, updated_at) VALUES ('com.b', NULL, 1)");
    // The owner's own Schedule.
    await db.run(
      "INSERT INTO schedule (id, days, start_min, end_min, mode, pkg, group_id, enabled, updated_at) VALUES ('mine', '12345', 540, 1020, 'FOCUS', 'com.b', NULL, 1, 1)",
    );
  };

  it("creates a Wind down Habit cued at bedtime and no Schedule by default", async () => {
    await seed();
    const r = await addWindDownHabit(db, wd(false), at("2026-12-16"), mirror);
    expect(r.ok).toBe(true);
    const h = (await loadHabits(db)).find((x) => x.name === "Wind down")!;
    expect(h.cue).toEqual({ kind: "time", time: "22:30" });
    expect(await db.all("SELECT id FROM schedule")).toHaveLength(1);
  });

  it("creates the sunset Schedule from bedtime to wake time and mirrors it", async () => {
    await seed();
    await addWindDownHabit(db, wd(true), at("2026-12-16"), mirror);
    const rows = (await db.all("SELECT * FROM schedule WHERE id <> 'mine'")) as any[];
    expect(rows.length).toBe(2); // one for the Group, one for the ungrouped app
    for (const s of rows) {
      expect(s).toMatchObject({ start_min: 22 * 60 + 30, end_min: 6 * 60 + 30, mode: "FOCUS" });
    }
    expect(mirrors).toBeGreaterThan(0);
  });

  it("ending the Habit removes only what it created", async () => {
    await seed();
    await addWindDownHabit(db, wd(true), at("2026-12-16"), mirror);
    mirrors = 0;
    await endWindDownHabit(db, at("2026-12-17"), mirror);
    expect((await db.all("SELECT id FROM schedule")) as any[]).toEqual([{ id: "mine" }]);
    expect(
      (await db.all("SELECT archived_at FROM habit WHERE name = 'Wind down'")) as any[],
    ).toEqual([{ archived_at: at("2026-12-17") }]);
    expect(mirrors).toBeGreaterThan(0);
  });
});

describe("export and import", () => {
  it("round-trips the log and the settings", async () => {
    await addSleepHabit(db, at("2026-12-16"));
    await saveSleep(db, "2026-12-16", log("23:30", "07:00", 3), at("2026-12-16"));
    const text = await exportData(db, 99);
    const b = open();
    await importData(b, text);
    expect(await loadSleepLogs(b)).toEqual(await loadSleepLogs(db));
    expect(await b.all("SELECT value FROM setting WHERE key = 'sleep.habit_id'")).toHaveLength(1);
  });
});
