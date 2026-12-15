// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import {
  MAX_REACH_OUT_NAMES,
  MONEY_COPY,
  addCraftPeopleMoneyHabit,
  addReachOutName,
  loadReachOutNames,
  logFocusSession,
  removeReachOutName,
  suggestReachOut,
} from "./craft-people-money";
import { exportData, importData } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { loadHabits, setIdentity } from "./habit-store";
import { loadMeasurementEntries, loadMeasurements } from "./measurement-store";

const NOW = new Date("2026-12-16T20:00:00").getTime();
const START = new Date("2026-12-16T19:00:00").getTime();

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
  await setIdentity(db, "I build things that matter", 1);
});

const session = (over = {}) => ({
  startMillis: START,
  mode: "FOCUS" as const,
  plannedMillis: 25 * 60000,
  actualMillis: 25 * 60000,
  outcome: "COMPLETED" as const,
  ...over,
});

describe("templates", () => {
  it("creates Deep work and Skill practice as Craft minutes Habits", async () => {
    await addCraftPeopleMoneyHabit(db, "deep-work", NOW);
    await addCraftPeopleMoneyHabit(db, "skill-practice", NOW);
    const habits = await loadHabits(db);
    expect(habits.map((h) => h.areaId)).toEqual(["craft", "craft"]);
    expect((await loadMeasurements(db)).map((m) => m.unit)).toEqual(["min", "min"]);
  });

  it("No-spend day is a plain one-tap Habit in Money; Spending is a daily amount", async () => {
    await addCraftPeopleMoneyHabit(db, "no-spend", NOW);
    await addCraftPeopleMoneyHabit(db, "spending", NOW);
    const habits = await loadHabits(db);
    expect(habits.every((h) => h.areaId === "money")).toBe(true);
    const ms = await loadMeasurements(db);
    expect(ms).toHaveLength(1);
    expect(ms[0]).toMatchObject({
      cadence: "daily",
      direction: "maintain",
      target: null,
    });
  });

  it("carries tracking-only copy with no budgets or advice", () => {
    expect(MONEY_COPY).toMatch(/tracking only/i);
    expect(MONEY_COPY).not.toMatch(/invest|save more|you should/i);
  });
});

describe("labelled Focus Session", () => {
  it("logs its minutes once to the labelled Habit", async () => {
    const r = await addCraftPeopleMoneyHabit(db, "deep-work", NOW);
    if (!r.ok) throw new Error("setup");
    await logFocusSession(db, session(), r.id, NOW);
    await logFocusSession(db, session(), r.id, NOW);
    expect(await loadMeasurementEntries(db)).toEqual([
      { habitId: r.id, day: "2026-12-16", value: 25, loggedAt: NOW },
    ]);
    const events = await db.all("SELECT * FROM progress_event WHERE type = 'habit.done'");
    expect(events).toHaveLength(1);
  });

  it("two sessions the same day add up; each only once", async () => {
    const r = await addCraftPeopleMoneyHabit(db, "deep-work", NOW);
    if (!r.ok) throw new Error("setup");
    await logFocusSession(db, session(), r.id, NOW);
    await logFocusSession(db, session({ startMillis: START - 7200000 }), r.id, NOW);
    expect((await loadMeasurementEntries(db))[0].value).toBe(50);
  });

  it("does not log an unlabelled or unfinished session", async () => {
    const r = await addCraftPeopleMoneyHabit(db, "deep-work", NOW);
    if (!r.ok) throw new Error("setup");
    await logFocusSession(db, session(), null, NOW);
    await logFocusSession(db, session({ startMillis: 5, outcome: "ENDED_EARLY" }), r.id, NOW);
    expect(await loadMeasurementEntries(db)).toEqual([]);
  });
});

describe("Reach out", () => {
  it("stores up to ten typed names and refuses the eleventh", async () => {
    for (let i = 0; i < MAX_REACH_OUT_NAMES; i++) {
      expect((await addReachOutName(db, `Person ${i}`, NOW)).ok).toBe(true);
    }
    expect((await addReachOutName(db, "One more", NOW)).ok).toBe(false);
    expect(await loadReachOutNames(db)).toHaveLength(10);
  });

  it("rejects blanks and duplicates", async () => {
    expect((await addReachOutName(db, "  ", NOW)).ok).toBe(false);
    await addReachOutName(db, "Sam", NOW);
    expect((await addReachOutName(db, "sam", NOW)).ok).toBe(false);
  });

  it("suggests one name at a time, rotating", async () => {
    await addReachOutName(db, "Ann", NOW);
    await addReachOutName(db, "Bo", NOW + 1);
    const names = await loadReachOutNames(db);
    expect(suggestReachOut(names, 0)).toBe("Ann");
    expect(suggestReachOut(names, 1)).toBe("Bo");
    expect(suggestReachOut(names, 2)).toBe("Ann");
    expect(suggestReachOut([], 0)).toBeNull();
  });

  it("removing a name keeps the rest", async () => {
    await addReachOutName(db, "Ann", NOW);
    await addReachOutName(db, "Bo", NOW + 1);
    const [ann] = await loadReachOutNames(db);
    await removeReachOutName(db, ann.id);
    expect((await loadReachOutNames(db)).map((n) => n.name)).toEqual(["Bo"]);
  });
});

describe("export round trip", () => {
  it("carries names, session labels and the minutes", async () => {
    const r = await addCraftPeopleMoneyHabit(db, "deep-work", NOW);
    if (!r.ok) throw new Error("setup");
    await logFocusSession(db, session(), r.id, NOW);
    await addReachOutName(db, "Ann", NOW);
    const text = await exportData(db, NOW);
    const b = open();
    await importData(b, text);
    const dump = (x: any) => ({
      names: x.raw.prepare("SELECT * FROM reach_out_name").all(),
      sessions: x.raw.prepare("SELECT * FROM focus_session").all(),
      entries: x.raw.prepare("SELECT * FROM measurement_entry").all(),
    });
    expect(dump(b)).toEqual(dump(db));
    expect(dump(b).names).toHaveLength(1);
    expect((dump(b).sessions[0] as any).habit_id).toBe(r.id);
  });
});
