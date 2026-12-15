/**
 * Weekly review (SPEC-v3 section 4): per Habit, kept or missed days for a Monday-to-Sunday week,
 * one choice each (keep, shrink to the Starter version, grow) and a free-text "what to change"
 * note. All dates are device-local YYYY-MM-DD days. Runs on the minimal SqlDb connection.
 */
import { loadMeasurementEntries, loadMeasurements } from "./measurement-store";
import { trendLine } from "./progress-tab";
import { loadHabitLogs, loadHabits } from "./habit-store";
import type { SqlDb } from "./db/sql-writer";
import { isActive, isScheduledOn, type HabitLevel } from "./habits";
import { addDays } from "./progress";
import { dayOf } from "./usage";

export type ReviewChoice = "keep" | "shrink" | "grow";
export const REVIEW_CHOICES: ReviewChoice[] = ["keep", "shrink", "grow"];

export interface Review {
  weekStart: string;
  note: string;
  choices: Record<string, ReviewChoice>;
}

export interface WeekHabitSummary {
  habitId: string;
  name: string;
  scheduled: number;
  done: number;
  missed: number;
  choice: ReviewChoice | null;
}

const isoWeekdayOf = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
};

/** The Monday of the week containing [day]. */
export const weekStartOf = (day: string) => addDays(day, 1 - isoWeekdayOf(day));

/** The Sunday prompt: due on Sunday until that week's review is saved. */
export const isReviewDue = (today: string, reviewedWeeks: string[]) =>
  isoWeekdayOf(today) === 7 && !reviewedWeeks.includes(weekStartOf(today));

export async function reviewedWeeks(db: SqlDb): Promise<string[]> {
  const rows = (await db.all("SELECT week_start FROM weekly_review")) as { week_start: string }[];
  return rows.map((r) => r.week_start);
}

export async function getReview(db: SqlDb, weekStart: string): Promise<Review | null> {
  const head = (await db.all("SELECT note FROM weekly_review WHERE week_start = ?", weekStart)) as {
    note: string;
  }[];
  if (!head[0]) return null;
  const rows = (await db.all(
    "SELECT habit_id, choice FROM weekly_review_choice WHERE week_start = ?",
    weekStart,
  )) as { habit_id: string; choice: ReviewChoice }[];
  return {
    weekStart,
    note: head[0].note,
    choices: Object.fromEntries(rows.map((r) => [r.habit_id, r.choice])),
  };
}

/**
 * The level each Habit is aimed at, from the latest shrink or grow choice (keep changes nothing):
 * shrink aims at the Starter version, grow at the full one. Habits never shrunk are absent (full).
 */
export async function habitTargets(db: SqlDb): Promise<Record<string, HabitLevel>> {
  const rows = (await db.all(
    "SELECT habit_id, choice FROM weekly_review_choice WHERE choice != 'keep' ORDER BY week_start, habit_id",
  )) as { habit_id: string; choice: ReviewChoice }[];
  const out: Record<string, HabitLevel> = {};
  for (const r of rows) out[r.habit_id] = r.choice === "shrink" ? "starter" : "full";
  return out;
}

/** Active Habits' week: scheduled days (from creation up to today), done days, missed, saved choice. */
export async function summarizeWeek(
  db: SqlDb,
  weekStart: string,
  today: string = dayOf(Date.now()),
): Promise<WeekHabitSummary[]> {
  const habits = (await loadHabits(db)).filter(isActive);
  const logs = await loadHabitLogs(db);
  const saved = (await getReview(db, weekStart))?.choices ?? {};
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return habits.map((h) => {
    // Only days the Habit existed and that have already started can be missed.
    const since = dayOf(h.createdAt);
    const scheduled = days.filter((d) => d >= since && d <= today && isScheduledOn(h, d));
    const done = scheduled.filter((d) => logs.some((l) => l.habitId === h.id && l.day === d));
    return {
      habitId: h.id,
      name: h.name,
      scheduled: scheduled.length,
      done: done.length,
      missed: scheduled.length - done.length,
      choice: saved[h.id] ?? null,
    };
  });
}

/** Saves (or replaces) the review for [weekStart]: one choice per Habit and the note. */
export async function saveReview(
  db: SqlDb,
  weekStart: string,
  choices: Record<string, ReviewChoice>,
  note: string,
  now: number,
): Promise<void> {
  for (const c of Object.values(choices)) {
    if (!REVIEW_CHOICES.includes(c)) throw new Error(`Unknown review choice: ${c}`);
  }
  await db.run(
    `INSERT INTO weekly_review (week_start, note, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(week_start) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
    weekStart,
    note.trim(),
    now,
    now,
  );
  await db.run("DELETE FROM weekly_review_choice WHERE week_start = ?", weekStart);
  for (const [habitId, choice] of Object.entries(choices)) {
    await db.run(
      "INSERT INTO weekly_review_choice (week_start, habit_id, choice) VALUES (?, ?, ?)",
      weekStart,
      habitId,
      choice,
    );
  }
}

export interface WeekExtras {
  trends: { habitId: string; name: string; line: string }[];
  milestonesDone: number;
}

/**
 * The Weekly review's v4 lines: a one-line trend per active Measurement Habit that has entries
 * (as of the week's end, or today if the week is still running) and the milestones done that week.
 */
export async function weekExtras(
  db: SqlDb,
  weekStart: string,
  today: string = dayOf(Date.now()),
): Promise<WeekExtras> {
  const end = addDays(weekStart, 6);
  const asOf = end < today ? end : today;
  const habits = (await loadHabits(db)).filter(isActive);
  const entries = await loadMeasurementEntries(db);
  const trends: WeekExtras["trends"] = [];
  for (const m of await loadMeasurements(db)) {
    const h = habits.find((x) => x.id === m.habitId);
    const line = h ? trendLine(m, entries, asOf) : null;
    if (h && line) trends.push({ habitId: h.id, name: h.name, line });
  }
  const done = (await db.all("SELECT done_at FROM goal_milestone WHERE done_at IS NOT NULL")) as {
    done_at: number;
  }[];
  return {
    trends,
    milestonesDone: done.filter((m) => dayOf(m.done_at) >= weekStart && dayOf(m.done_at) <= end)
      .length,
  };
}
