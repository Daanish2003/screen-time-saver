// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { exportData, importData, type ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { loadHabitLogs, loadHabits, setIdentity } from "./habit-store";
import { loadMeasurements } from "./measurement-store";
import {
  addChapter,
  createProject,
  finishProject,
  loadProjects,
  logWords,
  pauseProject,
  projectInsights,
  resumeProject,
} from "./project-store";

const at = (day: string) => new Date(`${day}T20:00:00`).getTime();
const NOW = at("2026-12-16"); // a Wednesday

function fresh() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb & ExportDb = {
    run: async (sql: string, ...p: any[]) => void raw.prepare(sql).run(...p),
    all: async (sql: string, ...p: any[]) => raw.prepare(sql).all(...p),
    exec: async (sql) => void raw.exec(sql),
  };
  return db;
}

let db: ReturnType<typeof fresh>;
let n = 0;
const ids = () => `id${++n}`;
beforeEach(async () => {
  db = fresh();
  n = 0;
  await setIdentity(db, "I write", 1);
});

const novel = (title = "Moon Gate") => ({
  title,
  wordsPerDay: 500,
  chapterCount: 0,
  postingSchedule: false,
});

describe("Projects", () => {
  it("creates a Project with a words Habit in Craft carrying a words Measurement", async () => {
    const r = await createProject(db, novel(), NOW, ids);
    expect(r.ok).toBe(true);
    const [p] = await loadProjects(db);
    expect(p).toMatchObject({
      title: "Moon Gate",
      wordsPerDay: 500,
      chapters: 0,
      status: "active",
    });
    const habit = (await loadHabits(db)).find((h) => h.id === p.habitId)!;
    expect(habit.areaId).toBe("craft");
    expect(await loadMeasurements(db)).toEqual([
      { habitId: p.habitId, unit: "words", cadence: "daily", direction: "up", target: 500 },
    ]);
  });

  it("rejects an empty title or a non-positive words target", async () => {
    expect((await createProject(db, novel(" "), NOW, ids)).ok).toBe(false);
    expect((await createProject(db, { ...novel(), wordsPerDay: 0 }, NOW, ids)).ok).toBe(false);
  });

  it("allows at most three active Projects; pausing or finishing frees a slot", async () => {
    for (const t of ["A", "B", "C"]) {
      expect((await createProject(db, novel(t), NOW, ids)).ok).toBe(true);
    }
    expect(await createProject(db, novel("D"), NOW, ids)).toMatchObject({ ok: false });
    const [a, b] = await loadProjects(db);
    await pauseProject(db, a.id, NOW);
    expect((await createProject(db, novel("D"), NOW, ids)).ok).toBe(true);
    // resuming A would be a fourth active one
    expect(await resumeProject(db, a.id, NOW)).toMatchObject({ ok: false });
    await finishProject(db, b.id, NOW);
    expect(await resumeProject(db, a.id, NOW)).toEqual({ ok: true });
  });

  it("pausing hides the words Habit from active Habits; resuming brings it back", async () => {
    await createProject(db, novel(), NOW, ids);
    const [p] = await loadProjects(db);
    await pauseProject(db, p.id, NOW);
    expect((await loadProjects(db))[0].status).toBe("paused");
    expect((await loadHabits(db)).find((h) => h.id === p.habitId)!.archivedAt).not.toBeNull();
    await resumeProject(db, p.id, NOW);
    expect((await loadHabits(db)).find((h) => h.id === p.habitId)!.archivedAt).toBeNull();
    await finishProject(db, p.id, NOW);
    expect((await loadProjects(db))[0].status).toBe("finished");
  });

  it("words entered log the Habit through the Measurement path", async () => {
    await createProject(db, novel(), NOW, ids);
    const [p] = await loadProjects(db);
    await logWords(db, p.id, 320, "2026-12-16", NOW);
    expect(await loadHabitLogs(db)).toMatchObject([
      { habitId: p.habitId, day: "2026-12-16", level: "starter" },
    ]);
    await logWords(db, p.id, 600, "2026-12-16", NOW);
    expect((await loadHabitLogs(db))[0].level).toBe("full");
  });

  it("the chapter plus-one tap increments the chapter count", async () => {
    await createProject(db, { ...novel(), chapterCount: 4 }, NOW, ids);
    const [p] = await loadProjects(db);
    await addChapter(db, p.id, NOW);
    await addChapter(db, p.id, NOW);
    expect((await loadProjects(db))[0].chapters).toBe(6);
  });

  it("an optional posting-schedule Habit is created in Craft", async () => {
    await createProject(db, { ...novel(), postingSchedule: true }, NOW, ids);
    const [p] = await loadProjects(db);
    expect(p.postingHabitId).not.toBeNull();
    const h = (await loadHabits(db)).find((x) => x.id === p.postingHabitId)!;
    expect(h.areaId).toBe("craft");
    expect(h.name).toContain("Moon Gate");
  });
});

describe("Project insights", () => {
  it("shows total words, words per week, best streak and chapters, per Project", async () => {
    await createProject(db, { ...novel("A"), chapterCount: 2 }, NOW, ids);
    await createProject(db, novel("B"), NOW, ids);
    const [a, b] = await loadProjects(db);
    // week of 2026-12-07: Wed 100, Thu 200, Fri 300 (3-day run); week of 12-14: Wed 400
    for (const [d, v] of [
      ["2026-12-09", 100],
      ["2026-12-10", 200],
      ["2026-12-11", 300],
      ["2026-12-16", 400],
    ] as const) {
      await logWords(db, a.id, v, d, at(d));
    }
    await logWords(db, b.id, 50, "2026-12-16", NOW);
    const all = await projectInsights(db, NOW);
    const ia = all.find((i) => i.projectId === a.id)!;
    expect(ia).toMatchObject({ totalWords: 1000, chapters: 2, bestStreak: 3 });
    expect(ia.wordsPerWeek).toEqual([
      { weekStart: "2026-12-07", words: 600 },
      { weekStart: "2026-12-14", words: 400 },
    ]);
    expect(all.find((i) => i.projectId === b.id)!.totalWords).toBe(50);
    // no cross-Project comparison fields
    expect(Object.keys(ia).sort()).toEqual(
      ["bestStreak", "chapters", "projectId", "title", "totalWords", "wordsPerWeek"].sort(),
    );
  });
});

describe("Projects export and import", () => {
  it("round-trips Projects with chapters, status and Habit links", async () => {
    await createProject(db, { ...novel(), chapterCount: 3, postingSchedule: true }, NOW, ids);
    const [p] = await loadProjects(db);
    await logWords(db, p.id, 250, "2026-12-16", NOW);
    await addChapter(db, p.id, NOW + 5);
    await pauseProject(db, p.id, NOW + 6);
    const text = await exportData(db, 1);
    const other = fresh();
    await importData(other, text);
    expect(await loadProjects(other)).toEqual(await loadProjects(db));
    expect((await loadProjects(other))[0]).toMatchObject({ chapters: 4, status: "paused" });
    expect((await projectInsights(other, NOW))[0].totalWords).toBe(250);
  });
});
