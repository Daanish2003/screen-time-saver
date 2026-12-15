/**
 * Goals with milestones (SPEC-v4 section 8). A Goal has a title, an Area, an optional date, up to
 * five milestones and linked Habits; at most three are active. Progress is milestones done (plus
 * the linked Habits' Measurements, shown by the screen), never a percent. Pausing or dropping is
 * free and keeps the linked Habits. XP flows through the progress events.
 */
import type { SqlDb } from "./db/sql-writer";
import { claimMoLine, moLineFor } from "./mo-line";
import { addDays } from "./progress";
import { GOAL_BADGE_ID } from "./progress";
import { GOAL_EARLY_FINISH_DAYS, recordEvent } from "./progress-events";
import { dayOf } from "./usage";
import { newId as defaultId } from "./uuid";

export const MAX_ACTIVE_GOALS = 3;
export const MAX_MILESTONES = 5;

export type GoalStatus = "active" | "paused" | "dropped" | "finished";
export type GoalResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface GoalInput {
  title: string;
  areaId: string;
  /** Local date (YYYY-MM-DD) or null. */
  targetDate: string | null;
}

export interface Milestone {
  id: string;
  title: string;
  position: number;
  doneAt: number | null;
}

export interface GoalProgress {
  milestonesDone: number;
  milestonesTotal: number;
  label: string;
}

interface GoalRow {
  id: string;
  title: string;
  area_id: string;
  target_date: string | null;
  status: GoalStatus;
  created_at: number;
  finished_at: number | null;
}
interface MilestoneRow {
  id: string;
  goal_id: string;
  title: string;
  position: number;
  done_at: number | null;
}
interface GoalHabitRow {
  goal_id: string;
  habit_id: string;
}

export interface Goal extends GoalInput {
  id: string;
  status: GoalStatus;
  createdAt: number;
  finishedAt: number | null;
  milestones: Milestone[];
  habitIds: string[];
  progress: GoalProgress;
}

export function goalProgress(milestones: Milestone[]): GoalProgress {
  const done = milestones.filter((m) => m.doneAt !== null).length;
  return {
    milestonesDone: done,
    milestonesTotal: milestones.length,
    label: `${done} of ${milestones.length} milestones done`,
  };
}

export async function loadGoals(db: SqlDb): Promise<Goal[]> {
  const rows = (await db.all("SELECT * FROM goal ORDER BY created_at, id")) as GoalRow[];
  const ms = (await db.all("SELECT * FROM goal_milestone ORDER BY position, id")) as MilestoneRow[];
  const links = (await db.all("SELECT * FROM goal_habit ORDER BY habit_id")) as GoalHabitRow[];
  return rows.map((r) => {
    const milestones: Milestone[] = ms
      .filter((m) => m.goal_id === r.id)
      .map((m) => ({ id: m.id, title: m.title, position: m.position, doneAt: m.done_at }));
    return {
      id: r.id,
      title: r.title,
      areaId: r.area_id,
      targetDate: r.target_date,
      status: r.status,
      createdAt: r.created_at,
      finishedAt: r.finished_at,
      milestones,
      habitIds: links.filter((l) => l.goal_id === r.id).map((l) => l.habit_id),
      progress: goalProgress(milestones),
    };
  });
}

async function activeCount(db: SqlDb): Promise<number> {
  const r = (await db.all("SELECT COUNT(*) AS n FROM goal WHERE status = 'active'")) as {
    n: number;
  }[];
  return r[0].n;
}

const capError = `You can have at most ${MAX_ACTIVE_GOALS} active Goals. Pause or drop one first.`;

export async function createGoal(
  db: SqlDb,
  input: GoalInput,
  now: number,
  newId: () => string = defaultId,
): Promise<GoalResult<{ id: string }>> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Give the Goal a title." };
  if (input.targetDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) {
    return { ok: false, error: "Use a date like 2026-12-31." };
  }
  const area = (await db.all("SELECT 1 AS x FROM area WHERE id = ?", input.areaId)) as unknown[];
  if (area.length === 0) return { ok: false, error: "Pick an Area." };
  if ((await activeCount(db)) >= MAX_ACTIVE_GOALS) return { ok: false, error: capError };
  const id = newId();
  await db.run(
    `INSERT INTO goal (id, title, area_id, target_date, status, finished_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'active', NULL, ?, ?)`,
    id,
    title,
    input.areaId,
    input.targetDate,
    now,
    now,
  );
  return { ok: true, id };
}

/** Pause, drop or resume. Free: no XP is lost and linked Habits are untouched. */
export async function setGoalStatus(
  db: SqlDb,
  id: string,
  status: "active" | "paused" | "dropped",
  now: number,
): Promise<GoalResult> {
  const cur = (
    (await db.all("SELECT status FROM goal WHERE id = ?", id)) as {
      status: GoalStatus;
    }[]
  )[0];
  if (!cur) return { ok: false, error: "That Goal no longer exists." };
  if (cur.status === "finished") return { ok: false, error: "A finished Goal stays finished." };
  if (
    status === "active" &&
    cur.status !== "active" &&
    (await activeCount(db)) >= MAX_ACTIVE_GOALS
  ) {
    return { ok: false, error: capError };
  }
  await db.run("UPDATE goal SET status = ?, updated_at = ? WHERE id = ?", status, now, id);
  return { ok: true };
}

export async function addMilestone(
  db: SqlDb,
  goalId: string,
  title: string,
  now: number,
  newId: () => string = defaultId,
): Promise<GoalResult<{ id: string }>> {
  const t = title.trim();
  if (!t) return { ok: false, error: "Give the milestone a title." };
  const rows = (await db.all(
    "SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) AS p FROM goal_milestone WHERE goal_id = ?",
    goalId,
  )) as { n: number; p: number }[];
  if (rows[0].n >= MAX_MILESTONES) {
    return { ok: false, error: `A Goal holds at most ${MAX_MILESTONES} milestones.` };
  }
  const id = newId();
  await db.run(
    "INSERT INTO goal_milestone (id, goal_id, title, position, done_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
    id,
    goalId,
    t,
    rows[0].p + 1,
    now,
  );
  return { ok: true, id };
}

/** Marks a milestone done. XP comes from the progress event (once per milestone, one a day). */
export async function completeMilestone(db: SqlDb, id: string, now: number): Promise<void> {
  const m = (
    (await db.all(
      `SELECT m.done_at, g.area_id FROM goal_milestone m JOIN goal g ON g.id = m.goal_id WHERE m.id = ?`,
      id,
    )) as { done_at: number | null; area_id: string }[]
  )[0];
  if (!m) return;
  if (m.done_at === null) {
    await db.run("UPDATE goal_milestone SET done_at = ? WHERE id = ?", now, id);
  }
  await recordEvent(db, {
    type: "goal.milestone",
    source: "goal",
    sourceId: `milestone:${id}`,
    atMillis: m.done_at ?? now,
    area: m.area_id,
  });
}

export async function linkHabit(db: SqlDb, goalId: string, habitId: string): Promise<void> {
  await db.run(
    "INSERT OR IGNORE INTO goal_habit (goal_id, habit_id) VALUES (?, ?)",
    goalId,
    habitId,
  );
}

export async function unlinkHabit(db: SqlDb, goalId: string, habitId: string): Promise<void> {
  await db.run("DELETE FROM goal_habit WHERE goal_id = ? AND habit_id = ?", goalId, habitId);
}

/**
 * Finishes a Goal: 100 XP and a Badge, unless it was created and finished within seven days
 * (no bonus then, and no Badge, so a Goal cannot be farmed). Also returns Mo's Goal line when
 * today's one line is still unclaimed (SPEC-v4 section 11), else null.
 */
export async function finishGoal(
  db: SqlDb,
  id: string,
  now: number,
): Promise<GoalResult<{ moLine: string | null }>> {
  const g = ((await db.all("SELECT * FROM goal WHERE id = ?", id)) as GoalRow[])[0];
  if (!g) return { ok: false, error: "That Goal no longer exists." };
  if (g.status === "finished") return { ok: true, moLine: null };
  await db.run(
    "UPDATE goal SET status = 'finished', finished_at = ?, updated_at = ? WHERE id = ?",
    now,
    now,
    id,
  );
  await recordEvent(db, {
    type: "goal.finished",
    source: "goal",
    sourceId: `goal:${id}`,
    atMillis: now,
    area: g.area_id,
    goalCreatedMillis: g.created_at,
  });
  const early = addDays(dayOf(g.created_at), GOAL_EARLY_FINISH_DAYS) >= dayOf(now);
  if (!early) {
    await db.run(
      "INSERT OR IGNORE INTO badge_unlocked (badge_id, at_millis) VALUES (?, ?)",
      GOAL_BADGE_ID,
      now,
    );
  }
  const moLine = (await claimMoLine(db, dayOf(now))) ? moLineFor("goal", g.area_id) : null;
  return { ok: true, moLine };
}
