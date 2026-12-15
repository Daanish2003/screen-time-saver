// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { exportData, importData, type ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import { loadHabitLogs, loadHabits, setIdentity } from "./habit-store";
import {
  addMoodHabit,
  loadCheckins,
  moodTrend,
  saveCheckin,
  MAX_CHECKINS_PER_DAY,
} from "./mood-store";
import { earnedAwards, identityScore, loadProgressEvents } from "./progress-events";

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
let n = 0;
beforeEach(async () => {
  n = 0;
  db = open();
  await setIdentity(db, "I notice how I feel", 1);
});
const id = () => `c${++n}`;
const ci = (mood = 3, energy = 3, note = "") => ({ mood, energy, note });

describe("mood check-ins", () => {
  it("saves up to three a day and refuses the fourth", async () => {
    expect(MAX_CHECKINS_PER_DAY).toBe(3);
    for (const h of [8, 13, 18]) {
      expect((await saveCheckin(db, ci(4), at("2026-12-16", h), id)).ok).toBe(true);
    }
    expect((await saveCheckin(db, ci(2), at("2026-12-16", 21), id)).ok).toBe(false);
    expect(await loadCheckins(db)).toHaveLength(3);
    expect((await saveCheckin(db, ci(3, 3, "ok"), at("2026-12-17"), id)).ok).toBe(true);
  });

  it("rejects values outside one to five and long notes", async () => {
    const t = at("2026-12-16");
    expect((await saveCheckin(db, ci(0), t, id)).ok).toBe(false);
    expect((await saveCheckin(db, ci(3, 6), t, id)).ok).toBe(false);
    expect((await saveCheckin(db, ci(3, 3.5), t, id)).ok).toBe(false);
    expect((await saveCheckin(db, ci(3, 3, "x".repeat(141)), t, id)).ok).toBe(false);
  });

  it("counts once toward the Habit log and XP however many check-ins", async () => {
    expect((await addMoodHabit(db, at("2026-12-16"))).ok).toBe(true);
    for (const h of [8, 13, 18]) await saveCheckin(db, ci(), at("2026-12-16", h), id);
    expect(await loadHabitLogs(db)).toHaveLength(1);
    const events = await loadProgressEvents(db);
    expect(earnedAwards(events).reduce((s, a) => s + a.xp, 0)).toBe(5);
    expect(identityScore(events, at("2026-12-16", 22))).toBe(1);
    const [habit] = await loadHabits(db);
    expect(habit).toMatchObject({ name: "Mood check-in", areaId: "mind" });
  });

  it("still saves a check-in without the Habit, and addMoodHabit is idempotent", async () => {
    expect((await saveCheckin(db, ci(), at("2026-12-16"), id)).ok).toBe(true);
    await addMoodHabit(db, 1);
    await addMoodHabit(db, 1);
    expect(await loadHabits(db)).toHaveLength(1);
  });
});

describe("mood trend", () => {
  it("shows daily averages beside sleep, Habits done and Urges, with neutral copy", () => {
    const t = moodTrend({
      days: ["2026-12-14", "2026-12-15", "2026-12-16"],
      checkins: [
        { id: "z", day: "2026-12-14", atMillis: 0, mood: 3, energy: 3, note: "" },
        { id: "a", day: "2026-12-15", atMillis: 1, mood: 2, energy: 4, note: "" },
        { id: "b", day: "2026-12-15", atMillis: 2, mood: 4, energy: 2, note: "" },
        { id: "c", day: "2026-12-16", atMillis: 3, mood: 5, energy: 5, note: "" },
      ],
      habitsDone: { "2026-12-15": 2, "2026-12-16": 3 },
      urges: { "2026-12-15": 1 },
      sleepRest: { "2026-12-15": 3 },
    });
    expect(t.rows).toEqual([
      { day: "2026-12-14", mood: 3, energy: 3, sleep: null, habits: 0, urges: 0 },
      { day: "2026-12-15", mood: 3, energy: 3, sleep: 3, habits: 2, urges: 1 },
      { day: "2026-12-16", mood: 5, energy: 5, sleep: null, habits: 3, urges: 0 },
    ]);
    expect(t.copy).toMatch(/side by side/i);
    expect(t.copy).not.toMatch(/caus|because|diagnos|depress|anxiety|disorder|treat/i);
  });

  it("says there is not enough yet with fewer than three check-in days", () => {
    const t = moodTrend({
      days: ["2026-12-16"],
      checkins: [],
      habitsDone: {},
      urges: {},
      sleepRest: {},
    });
    expect(t.copy).toMatch(/not enough/i);
  });
});

describe("export and import", () => {
  it("round-trips check-ins and the mood Habit setting", async () => {
    await addMoodHabit(db, at("2026-12-16"));
    await saveCheckin(db, ci(4, 2, "slow start"), at("2026-12-16"), id);
    const text = await exportData(db, 99);
    const b = open();
    await importData(b, text);
    expect(await loadCheckins(b)).toEqual(await loadCheckins(db));
    expect((await loadCheckins(b))[0]).toMatchObject({ mood: 4, energy: 2, note: "slow start" });
    expect(await b.all("SELECT value FROM setting WHERE key = 'mood.habit_id'")).toHaveLength(1);
  });
});
