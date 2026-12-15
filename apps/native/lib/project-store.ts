/**
 * Projects (SPEC-v4 Craft, ticket #130): a Project per web novel. Its words Habit carries a words
 * Measurement, so entered words log through the Measurement path; chapters are a plain +1 counter.
 * At most three active Projects. Insights are per Project and never compare Projects.
 */
import type { SqlDb } from "./db/sql-writer";
import { MAX_ACTIVE_HABITS } from "./habits";
import { archiveHabit, createHabit, loadHabits } from "./habit-store";
import { loadMeasurementEntries, logMeasurement, setMeasurement } from "./measurement-store";
import { addDays, weekStart } from "./progress";
import { newId as defaultId } from "./uuid";

export const MAX_ACTIVE_PROJECTS = 3;
export type ProjectStatus = "active" | "paused" | "finished";
export type ProjectResult = { ok: true } | { ok: false; error: string };

export interface Project {
  id: string;
  title: string;
  wordsPerDay: number;
  chapters: number;
  status: ProjectStatus;
  habitId: string;
  postingHabitId: string | null;
}

export interface ProjectInput {
  title: string;
  wordsPerDay: number;
  chapterCount: number;
  /** Also create a "post a chapter" Habit. */
  postingSchedule: boolean;
}

export interface ProjectInsight {
  projectId: string;
  title: string;
  totalWords: number;
  chapters: number;
  /** The longest run of consecutive days with words entered. */
  bestStreak: number;
  wordsPerWeek: { weekStart: string; words: number }[];
}

interface ProjectRow {
  id: string;
  title: string;
  words_per_day: number;
  chapters: number;
  status: Project["status"];
  habit_id: string;
  posting_habit_id: string | null;
}

export async function loadProjects(db: SqlDb): Promise<Project[]> {
  const rows = (await db.all("SELECT * FROM project ORDER BY created_at, id")) as ProjectRow[];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    wordsPerDay: r.words_per_day,
    chapters: r.chapters,
    status: r.status,
    habitId: r.habit_id,
    postingHabitId: r.posting_habit_id,
  }));
}

const activeCount = (ps: Project[]) => ps.filter((p) => p.status === "active").length;
const CAP_ERROR = `You can have at most ${MAX_ACTIVE_PROJECTS} active Projects. Pause or finish one first.`;

export async function createProject(
  db: SqlDb,
  input: ProjectInput,
  now: number,
  newId: () => string = defaultId,
): Promise<ProjectResult> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Give the Project a title." };
  if (!Number.isFinite(input.wordsPerDay) || input.wordsPerDay <= 0) {
    return { ok: false, error: "Set a words-per-day target above zero." };
  }
  if (!Number.isInteger(input.chapterCount) || input.chapterCount < 0) {
    return { ok: false, error: "Chapters must be zero or more." };
  }
  if (activeCount(await loadProjects(db)) >= MAX_ACTIVE_PROJECTS) {
    return { ok: false, error: CAP_ERROR };
  }
  const words = await createHabit(
    db,
    {
      name: `Write ${title}`,
      starter: "Write one sentence",
      full: `Write ${input.wordsPerDay} words`,
      activeDays: "1234567",
      cue: { kind: "none" },
      areaId: "craft",
    },
    now,
    newId,
  );
  if (!words.ok) return words;
  await setMeasurement(
    db,
    words.id,
    { unit: "words", cadence: "daily", direction: "up", target: input.wordsPerDay },
    now,
  );
  let postingId: string | null = null;
  if (input.postingSchedule) {
    const posting = await createHabit(
      db,
      {
        name: `Post ${title}`,
        starter: "Queue one chapter",
        full: "Post a chapter",
        activeDays: "1234567",
        cue: { kind: "none" },
        areaId: "craft",
      },
      now,
      newId,
    );
    if (!posting.ok) return posting;
    postingId = posting.id;
  }
  await db.run(
    `INSERT INTO project (id, title, words_per_day, chapters, status, habit_id, posting_habit_id,
       created_at, updated_at) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    newId(),
    title,
    Math.round(input.wordsPerDay),
    input.chapterCount,
    words.id,
    postingId,
    now,
    now,
  );
  return { ok: true };
}

async function setStatus(db: SqlDb, p: Project, status: ProjectStatus, now: number) {
  await db.run("UPDATE project SET status = ?, updated_at = ? WHERE id = ?", status, now, p.id);
  for (const id of [p.habitId, p.postingHabitId]) {
    if (!id) continue;
    if (status === "active") {
      await db.run("UPDATE habit SET archived_at = NULL, updated_at = ? WHERE id = ?", now, id);
    } else {
      await archiveHabit(db, id, now);
    }
  }
}

async function find(db: SqlDb, id: string): Promise<Project | null> {
  return (await loadProjects(db)).find((p) => p.id === id) ?? null;
}

export async function pauseProject(db: SqlDb, id: string, now: number): Promise<void> {
  const p = await find(db, id);
  if (p && p.status === "active") await setStatus(db, p, "paused", now);
}

export async function finishProject(db: SqlDb, id: string, now: number): Promise<void> {
  const p = await find(db, id);
  if (p && p.status !== "finished") await setStatus(db, p, "finished", now);
}

export async function resumeProject(db: SqlDb, id: string, now: number): Promise<ProjectResult> {
  const p = await find(db, id);
  if (!p) return { ok: false, error: "That Project no longer exists." };
  if (p.status === "active") return { ok: true };
  if (activeCount(await loadProjects(db)) >= MAX_ACTIVE_PROJECTS) {
    return { ok: false, error: CAP_ERROR };
  }
  const activeHabits = (await loadHabits(db)).filter((h) => h.archivedAt === null).length;
  if (activeHabits + (p.postingHabitId ? 2 : 1) > MAX_ACTIVE_HABITS) {
    return { ok: false, error: "You have too many active Habits. Archive one first." };
  }
  await setStatus(db, p, "active", now);
  return { ok: true };
}

/** Logs words written on [day] (today or up to 7 days back) through the Measurement path. */
export async function logWords(
  db: SqlDb,
  projectId: string,
  words: number,
  day: string,
  now: number,
): Promise<void> {
  const p = await find(db, projectId);
  if (!p) throw new Error("That Project no longer exists.");
  await logMeasurement(db, p.habitId, words, day, now);
}

/** The chapter plus-one tap. */
export async function addChapter(db: SqlDb, projectId: string, now: number): Promise<void> {
  await db.run(
    "UPDATE project SET chapters = chapters + 1, updated_at = ? WHERE id = ?",
    now,
    projectId,
  );
}

/** Per-Project totals, words per week and best writing streak. Never compares Projects. */
export async function projectInsights(db: SqlDb, _now: number): Promise<ProjectInsight[]> {
  const projects = await loadProjects(db);
  const entries = await loadMeasurementEntries(db);
  return projects.map((p) => {
    const mine = entries.filter((e) => e.habitId === p.habitId);
    const perWeek = new Map<string, number>();
    for (const e of mine) {
      const w = weekStart(e.day);
      perWeek.set(w, (perWeek.get(w) ?? 0) + e.value);
    }
    const days = [...new Set(mine.map((e) => e.day))].sort();
    let best = 0;
    let run = 0;
    for (let i = 0; i < days.length; i++) {
      run = i > 0 && days[i] === addDays(days[i - 1], 1) ? run + 1 : 1;
      best = Math.max(best, run);
    }
    return {
      projectId: p.id,
      title: p.title,
      totalWords: mine.reduce((s, e) => s + e.value, 0),
      chapters: p.chapters,
      bestStreak: best,
      wordsPerWeek: [...perWeek.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([w, words]) => ({ weekStart: w, words })),
    };
  });
}
