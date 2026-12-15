// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { loadHabitLogs, loadHabits, setIdentity } from "./habit-store";
import { getEntry, saveEntry } from "./journal-store";
import {
  COMMUNICATION_TEMPLATES,
  PROMPT_SETS,
  addPromptHabit,
  loadPromptSetMap,
  loadReflections,
  saveReflection,
  weekJournalSummary,
} from "./prompt-set-store";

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
const NOON = new Date("2026-12-10T12:00:00").getTime(); // Thursday; week starts 2026-12-07
const reflections = async (db: SqlDb) => db.all("SELECT * FROM journal_reflection");

describe("communication practice Habits", () => {
  it("ships the five Habits, each with a Starter version, in People with the communication set", async () => {
    expect(COMMUNICATION_TEMPLATES.map((t) => t.name)).toEqual([
      "Start one conversation",
      "Speak up once in a meeting",
      "Ask one question",
      "Say a thank-you",
      "Listen without interrupting",
    ]);
    const db = fresh();
    await setIdentity(db, "I am a good communicator", NOON);
    for (const t of COMMUNICATION_TEMPLATES) {
      const r = await addPromptHabit(db, t.id, NOON);
      if (!r.ok) throw new Error(r.error);
    }
    const habits = await loadHabits(db);
    expect(habits.every((h) => h.areaId === "people" && h.starter.length > 0)).toBe(true);
    expect(Object.values(await loadPromptSetMap(db))).toEqual(Array(5).fill("communication"));
  });
});

describe("answering a prompt set", () => {
  async function withHabit(id: string) {
    const db = fresh();
    await setIdentity(db, "I am kind", NOON);
    const r = await addPromptHabit(db, id, NOON);
    if (!r.ok) throw new Error(r.error);
    return { db, habitId: r.id };
  }

  it("saves a Journal reflection tagged with the Area", async () => {
    const { db, habitId } = await withHabit("comm-thank-you");
    const r = await saveReflection(
      db,
      { habitId, answers: ["Thanked Sam", "Warm", "Do it sooner"] },
      NOON,
    );
    expect(r.ok).toBe(true);
    expect(await reflections(db)).toMatchObject([
      {
        set_id: "communication",
        area_id: "people",
        habit_id: habitId,
        day: "2026-12-10",
        a1: "Thanked Sam",
        a3: "Do it sooner",
      },
    ]);
  });

  it("lists reflections newest first for the Journal screen", async () => {
    const { db, habitId } = await withHabit("comm-thank-you");
    await saveReflection(db, { habitId, answers: ["Thanked Sam", "", ""] }, NOON);
    expect(await loadReflections(db)).toMatchObject([
      {
        day: "2026-12-10",
        title: "30-second reflection",
        areaId: "people",
        answers: ["Thanked Sam"],
      },
    ]);
  });

  it("is skippable: nothing is saved for blank answers", async () => {
    const { db, habitId } = await withHabit("comm-thank-you");
    expect((await saveReflection(db, { habitId, answers: [" ", "", ""] }, NOON)).ok).toBe(false);
    expect(await reflections(db)).toEqual([]);
  });

  it("gratitude is a prompt set of three good things and logs its Habit", async () => {
    const { db, habitId } = await withHabit("gratitude");
    expect(PROMPT_SETS.gratitude.prompts).toHaveLength(3);
    await saveReflection(db, { habitId, answers: ["Sun", "Tea", "Call"] }, NOON);
    expect(await loadHabitLogs(db)).toMatchObject([
      { habitId, day: "2026-12-10", level: "starter" },
    ]);
    expect(await reflections(db)).toMatchObject([{ set_id: "gratitude", area_id: "mind" }]);
  });

  it("evening review is a prompt set on a Habit with the bedtime Cue", async () => {
    const { db, habitId } = await withHabit("evening-review");
    const h = (await loadHabits(db)).find((x) => x.id === habitId)!;
    expect(h.cue).toEqual({ kind: "time", time: "22:00" });
    await saveReflection(db, { habitId, answers: ["Good day", "", ""] }, NOON);
    expect(await reflections(db)).toMatchObject([{ set_id: "evening-review" }]);
  });

  it("a communication reflection does not log the Habit itself", async () => {
    const { db, habitId } = await withHabit("comm-ask-question");
    await saveReflection(db, { habitId, answers: ["Asked", "", ""] }, NOON);
    expect(await loadHabitLogs(db)).toEqual([]);
  });
});

describe("Weekly review journal lines", () => {
  it("shows the count and only the what-I'll-change lines", async () => {
    const db = fresh();
    await setIdentity(db, "I am kind", NOON);
    const c = await addPromptHabit(db, "comm-ask-question", NOON);
    const g = await addPromptHabit(db, "gratitude", NOON);
    if (!c.ok || !g.ok) throw new Error("setup");
    await saveReflection(db, { habitId: c.id, answers: ["Asked", "Fine", "Ask earlier"] }, NOON);
    await saveReflection(db, { habitId: g.id, answers: ["Secret1", "Secret2", "Secret3"] }, NOON);
    await saveEntry(db, { wentWell: "Private win", willChange: "Sleep sooner" }, NOON);
    await saveEntry(db, { willChange: "Old" }, NOON - 14 * 86400000);
    const s = await weekJournalSummary(db, "2026-12-07");
    expect(s.count).toBe(3);
    expect([...s.changeLines].sort()).toEqual(["Ask earlier", "Sleep sooner"]);
    expect(JSON.stringify(s)).not.toMatch(/Secret|Private|Fine/);
    expect(await getEntry(db, "2026-12-10")).not.toBeNull();
  });
});
