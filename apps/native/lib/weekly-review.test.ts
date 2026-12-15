import type { SqlDb } from "./db/sql-writer";
// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import { addMilestone, completeMilestone, createGoal } from "./goal-store";
import { createHabit, logHabit, setIdentity } from "./habit-store";
import { logMeasurement, setMeasurement } from "./measurement-store";
import {
  getReview,
  habitTargets,
  isReviewDue,
  saveReview,
  summarizeWeek,
  weekExtras,
  weekStartOf,
} from "./weekly-review";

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
const at = (day: string, h = 9) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const input = {
  name: "Run",
  starter: "Put on shoes",
  full: "Run 30 min",
  activeDays: "1234567",
  cue: { kind: "none" as const },
};

describe("week helpers", () => {
  it("starts the week on Monday, local date", () => {
    expect(weekStartOf("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-09")).toBe("2026-12-07");
  });
  it("prompts on Sunday until the week is reviewed", () => {
    expect(isReviewDue("2026-12-13", [])).toBe(true);
    expect(isReviewDue("2026-12-13", ["2026-12-07"])).toBe(false);
    expect(isReviewDue("2026-12-12", [])).toBe(false);
  });
});

describe("weekly review store", () => {
  it("summarises kept and missed days per Habit", async () => {
    const db = fresh();
    await setIdentity(db, "I am a runner", 1);
    const r = await createHabit(db, { ...input, activeDays: "12345" }, 1);
    if (!r.ok) throw new Error(r.error);
    await logHabit(db, r.id, "full", at("2026-12-07"));
    await logHabit(db, r.id, "starter", at("2026-12-08"));
    const s = await summarizeWeek(db, "2026-12-07", "2026-12-13");
    expect(s).toEqual([
      { habitId: r.id, name: "Run", scheduled: 5, done: 2, missed: 3, choice: null },
    ]);
  });

  it("does not count days before the Habit existed or days still to come", async () => {
    const db = fresh();
    await setIdentity(db, "I am a runner", 1);
    const r = await createHabit(db, { ...input, activeDays: "1234567" }, at("2026-12-10"));
    if (!r.ok) throw new Error(r.error);
    await logHabit(db, r.id, "full", at("2026-12-10"));
    const [s] = await summarizeWeek(db, "2026-12-07", "2026-12-11");
    expect(s).toMatchObject({ scheduled: 2, done: 1, missed: 1 });
  });

  it("saves choices and the note, and replaces them on re-save", async () => {
    const db = fresh();
    await setIdentity(db, "I am a runner", 1);
    const r = await createHabit(db, input, 1);
    if (!r.ok) throw new Error(r.error);
    await saveReview(db, "2026-12-07", { [r.id]: "shrink" }, "Start smaller", 10);
    let rev = await getReview(db, "2026-12-07");
    expect(rev).toEqual({
      weekStart: "2026-12-07",
      note: "Start smaller",
      choices: { [r.id]: "shrink" },
    });
    await saveReview(db, "2026-12-07", { [r.id]: "grow" }, "Go bigger", 20);
    rev = await getReview(db, "2026-12-07");
    expect(rev?.choices[r.id]).toBe("grow");
    expect(rev?.note).toBe("Go bigger");
    expect((await summarizeWeek(db, "2026-12-07"))[0].choice).toBe("grow");
  });

  it("rejects an unknown choice", async () => {
    const db = fresh();
    await expect(saveReview(db, "2026-12-07", { x: "nope" as never }, "", 1)).rejects.toThrow();
  });
});

describe("habit targets from the review", () => {
  it("shrink aims a Habit at its Starter version; grow switches it back", async () => {
    const db = fresh();
    await setIdentity(db, "I am a runner", 1);
    const a = await createHabit(db, input, 1);
    const b = await createHabit(db, { ...input, name: "Read" }, 2);
    if (!a.ok || !b.ok) throw new Error("setup");
    expect(await habitTargets(db)).toEqual({});
    await saveReview(db, "2026-12-07", { [a.id]: "shrink", [b.id]: "keep" }, "", 10);
    expect(await habitTargets(db)).toEqual({ [a.id]: "starter" });
    await saveReview(db, "2026-12-14", { [a.id]: "keep" }, "", 20);
    expect((await habitTargets(db))[a.id]).toBe("starter"); // keep changes nothing
    await saveReview(db, "2026-12-21", { [a.id]: "grow" }, "", 30);
    expect((await habitTargets(db))[a.id]).toBe("full");
  });
});

describe("review extras", () => {
  it("gives a trend line per Measurement Habit and the milestones done that week", async () => {
    const db = fresh();
    await setIdentity(db, "I am a writer", 1);
    const r = await createHabit(db, { ...input, name: "Write" }, 1);
    if (!r.ok) throw new Error(r.error);
    await setMeasurement(
      db,
      r.id,
      { unit: "words", cadence: "daily", direction: "up", target: null },
      1,
    );
    await logMeasurement(db, r.id, 400, "2026-12-09", at("2026-12-09"));
    const g = await createGoal(db, { title: "Draft", areaId: "craft", targetDate: null }, 1);
    if (!g.ok) throw new Error(g.error);
    const a = await addMilestone(db, g.id, "Ch 1", 1);
    const b = await addMilestone(db, g.id, "Ch 2", 1);
    if (!a.ok || !b.ok) throw new Error("setup");
    await completeMilestone(db, a.id, at("2026-12-10"));
    await completeMilestone(db, b.id, at("2026-12-20"));
    const x = await weekExtras(db, "2026-12-07", "2026-12-13");
    expect(x.trends).toEqual([
      { habitId: r.id, name: "Write", line: "400 words in the last 7 days" },
    ]);
    expect(x.milestonesDone).toBe(1);
  });
  it("leaves out Measurement Habits with no entries", async () => {
    const db = fresh();
    await setIdentity(db, "I am a writer", 1);
    const r = await createHabit(db, input, 1);
    if (!r.ok) throw new Error(r.error);
    await setMeasurement(
      db,
      r.id,
      { unit: "min", cadence: "daily", direction: "up", target: null },
      1,
    );
    expect((await weekExtras(db, "2026-12-07", "2026-12-13")).trends).toEqual([]);
  });
});
