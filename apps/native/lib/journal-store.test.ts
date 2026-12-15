// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { createHabit, loadHabitLogs, loadHabits, setIdentity } from "./habit-store";
import { JOURNAL_HABIT_ID } from "./journal";
import {
  getEntry,
  includeJournalInExport,
  isJournalLocked,
  loadEntries,
  saveEntry,
  setIncludeJournalInExport,
  setJournalLocked,
} from "./journal-store";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  return db;
}
const NOON = new Date("2026-12-10T12:00:00").getTime();
const day = "2026-12-10";

const events = async (db: SqlDb, type: string) =>
  (await db.all("SELECT * FROM progress_event WHERE type = ?", type)) as unknown[];

describe("saving a Journal entry", () => {
  it("rejects an empty entry and writes nothing", async () => {
    const db = fresh();
    await setIdentity(db, "I am a writer", NOON);
    const r = await saveEntry(db, { text: " " }, NOON);
    expect(r.ok).toBe(false);
    expect(await loadEntries(db)).toEqual([]);
  });

  it("keeps one entry per day: a second save edits it", async () => {
    const db = fresh();
    await saveEntry(db, { wentWell: "Walked" }, NOON);
    await saveEntry(db, { wentWell: "Walked", text: "Later thoughts" }, NOON + 1000);
    const all = await loadEntries(db);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ day, wentWell: "Walked", text: "Later thoughts" });
    expect(await getEntry(db, day)).toMatchObject({ text: "Later thoughts" });
  });

  it("logs the built-in Habit at Starter level through the normal Habit path", async () => {
    const db = fresh();
    await setIdentity(db, "I am a writer", NOON);
    await saveEntry(db, { text: "One sentence." }, NOON);
    const habit = (await loadHabits(db)).find((h) => h.id === JOURNAL_HABIT_ID);
    expect(habit).toMatchObject({ name: "Write today's entry", areaId: "mind" });
    expect(await loadHabitLogs(db)).toEqual([
      { habitId: JOURNAL_HABIT_ID, day, level: "starter", loggedAt: NOON },
    ]);
    expect(await events(db, "habit.done")).toHaveLength(1);
    expect(await events(db, "journal.entry")).toHaveLength(1);
  });

  it("saving twice in a day does not double the Habit event or XP", async () => {
    const db = fresh();
    await setIdentity(db, "I am a writer", NOON);
    await saveEntry(db, { text: "a" }, NOON);
    await saveEntry(db, { text: "b" }, NOON + 5);
    expect(await events(db, "habit.done")).toHaveLength(1);
    expect(await events(db, "journal.entry")).toHaveLength(1);
  });

  it("still saves the entry when there is no Identity yet", async () => {
    const db = fresh();
    const r = await saveEntry(db, { text: "hi" }, NOON);
    expect(r.ok).toBe(true);
    expect(await loadHabits(db)).toEqual([]);
  });

  it("does not use up one of the seven active Habit slots", async () => {
    const db = fresh();
    await setIdentity(db, "I am a writer", NOON);
    await saveEntry(db, { text: "x" }, NOON);
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const r = await createHabit(
        db,
        { name: `H${i}`, starter: "s", full: "f", activeDays: "1234567", cue: { kind: "none" } },
        NOON,
        () => `h${++n}`,
      );
      expect(r.ok).toBe(true);
    }
  });
});

describe("Journal settings", () => {
  it("lock and export opt-in default to off and can be switched", async () => {
    const db = fresh();
    expect(await isJournalLocked(db)).toBe(false);
    expect(await includeJournalInExport(db)).toBe(false);
    await setJournalLocked(db, true);
    await setIncludeJournalInExport(db, true);
    expect(await isJournalLocked(db)).toBe(true);
    expect(await includeJournalInExport(db)).toBe(true);
    await setJournalLocked(db, false);
    expect(await isJournalLocked(db)).toBe(false);
  });
});
