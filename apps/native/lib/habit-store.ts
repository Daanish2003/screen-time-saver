/**
 * Habit persistence: Identity, Habits and Habit logs over SQLite, plus the one entry point that
 * logs a Habit and feeds the shared progress bus (habit.done). Takes a minimal connection so it
 * runs against expo-sqlite on the device and node:sqlite in tests; the app adapter is ./db/habits.
 */
import { DEFAULT_AREA_ID } from "./areas";
import {
  dueHabits,
  isActive,
  isHabitDoneToday,
  nextDueHabit,
  validateHabit,
  type Habit,
  type HabitCue,
  type HabitInput,
  type HabitLevel,
  type HabitLog,
} from "./habits";
import type { SqlDb } from "./db/sql-writer";
import { recordEvent } from "./progress-events";
import { dayOf } from "./usage";
import { newId as defaultId } from "./uuid";

export interface Identity {
  text: string;
  createdAt: number;
}

export type HabitSaveInput = HabitInput & { reward?: string | null };
export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

// ---- Identity ------------------------------------------------------------------------------------

export async function getIdentity(db: SqlDb): Promise<Identity | null> {
  const rows = (await db.all("SELECT text, created_at FROM identity WHERE id = 1")) as {
    text: string;
    created_at: number;
  }[];
  return rows[0] ? { text: rows[0].text, createdAt: rows[0].created_at } : null;
}

/** Writes the single Identity row ("I am someone who..."); the first write fixes created_at. */
export async function setIdentity(db: SqlDb, text: string, now: number): Promise<void> {
  await db.run(
    `INSERT INTO identity (id, text, created_at, updated_at) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`,
    text.trim(),
    now,
    now,
  );
}

// ---- Habits --------------------------------------------------------------------------------------

interface HabitRow {
  id: string;
  name: string;
  identity_id: number;
  cue_kind: HabitCue["kind"];
  cue_value: string | null;
  starter: string;
  full_version: string;
  active_days: string;
  reward_note: string | null;
  archived_at: number | null;
  created_at: number;
  area_id: string;
}

function cueOf(kind: HabitCue["kind"], value: string | null): HabitCue {
  switch (kind) {
    case "time":
      return { kind, time: value ?? "" };
    case "place":
      return { kind, place: value ?? "" };
    case "after":
      return { kind, habitId: value ?? "" };
    default:
      return { kind: "none" };
  }
}

function cueValue(cue: HabitCue): string | null {
  switch (cue.kind) {
    case "time":
      return cue.time;
    case "place":
      return cue.place;
    case "after":
      return cue.habitId;
    default:
      return null;
  }
}

/** Every Habit, archived ones included, oldest first. */
export async function loadHabits(db: SqlDb): Promise<Habit[]> {
  const rows = (await db.all("SELECT * FROM habit ORDER BY created_at, id")) as HabitRow[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    identityId: r.identity_id,
    areaId: r.area_id,
    cue: cueOf(r.cue_kind, r.cue_value),
    starter: r.starter,
    full: r.full_version,
    activeDays: r.active_days,
    reward: r.reward_note,
    archivedAt: r.archived_at,
    createdAt: r.created_at,
  }));
}

export async function loadHabitLogs(db: SqlDb): Promise<HabitLog[]> {
  const rows = (await db.all(
    "SELECT habit_id, day, level, logged_at FROM habit_log ORDER BY day, habit_id",
  )) as { habit_id: string; day: string; level: HabitLevel; logged_at: number }[];
  return rows.map((r) => ({
    habitId: r.habit_id,
    day: r.day,
    level: r.level,
    loggedAt: r.logged_at,
  }));
}

/** Creates a Habit under the Identity. Enforces the 7-active cap and the 3-Habit stack. */
export async function createHabit(
  db: SqlDb,
  input: HabitSaveInput,
  now: number,
  newId: () => string = defaultId,
): Promise<SaveResult> {
  if (!(await getIdentity(db))) return { ok: false, error: "Write your Identity first." };
  const error = validateHabit(input, await loadHabits(db), null);
  if (error) return { ok: false, error };
  const id = newId();
  await db.run(
    `INSERT INTO habit (id, name, identity_id, cue_kind, cue_value, starter, full_version,
       active_days, reward_note, archived_at, created_at, updated_at, area_id)
     VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    id,
    input.name.trim(),
    input.cue.kind,
    cueValue(input.cue),
    input.starter.trim(),
    input.full.trim(),
    input.activeDays,
    input.reward?.trim() || null,
    now,
    now,
    input.areaId ?? DEFAULT_AREA_ID,
  );
  return { ok: true, id };
}

export async function updateHabit(
  db: SqlDb,
  id: string,
  input: HabitSaveInput,
  now: number,
): Promise<SaveResult> {
  const habits = await loadHabits(db);
  if (!habits.some((h) => h.id === id)) return { ok: false, error: "That Habit no longer exists." };
  const error = validateHabit(input, habits, id);
  if (error) return { ok: false, error };
  await db.run(
    `UPDATE habit SET name = ?, cue_kind = ?, cue_value = ?, starter = ?, full_version = ?,
       active_days = ?, reward_note = ?, updated_at = ? WHERE id = ?`,
    input.name.trim(),
    input.cue.kind,
    cueValue(input.cue),
    input.starter.trim(),
    input.full.trim(),
    input.activeDays,
    input.reward?.trim() || null,
    now,
    id,
  );
  return { ok: true, id };
}

/** Archives a Habit (kept for history). Habits that followed it fall back to no Cue. */
export async function archiveHabit(db: SqlDb, id: string, now: number): Promise<void> {
  await db.run("UPDATE habit SET archived_at = ?, updated_at = ? WHERE id = ?", now, now, id);
  await db.run(
    "UPDATE habit SET cue_kind = 'none', cue_value = NULL, updated_at = ? WHERE cue_kind = 'after' AND cue_value = ?",
    now,
    id,
  );
}

// ---- logging -------------------------------------------------------------------------------------

/**
 * Logs a Habit for the local day of [now] (starter or full) and emits habit.done on the progress
 * bus. One log per day: a full log upgrades a Starter one, never the other way, and the Award is
 * earned once per day.
 */
export async function logHabit(
  db: SqlDb,
  habitId: string,
  level: HabitLevel,
  now: number,
): Promise<void> {
  const habit = (await loadHabits(db)).find((h) => h.id === habitId);
  if (!habit || !isActive(habit)) throw new Error("No such active Habit.");
  const day = dayOf(now);
  await db.run(
    `INSERT INTO habit_log (habit_id, day, level, logged_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(habit_id, day) DO UPDATE SET level = 'full', logged_at = excluded.logged_at
     WHERE habit_log.level = 'starter' AND excluded.level = 'full'`,
    habitId,
    day,
    level,
    now,
  );
  await recordEvent(db, {
    type: "habit.done",
    source: `habit:${habitId}`,
    sourceId: `habit:${habitId}:${day}`,
    atMillis: now,
    level,
    area: habit.areaId,
  });
}

// ---- queries -------------------------------------------------------------------------------------

/** Is Habit [habitId] done on the local day of [now]? */
export async function habitDoneToday(db: SqlDb, habitId: string, now: number): Promise<boolean> {
  return isHabitDoneToday(await loadHabitLogs(db), habitId, dayOf(now));
}

/** The next due Habit today (its `starter` is the Starter version to offer), or null. */
export async function nextDue(db: SqlDb, now: number): Promise<Habit | null> {
  return nextDueHabit(await loadHabits(db), await loadHabitLogs(db), dayOf(now));
}

/** All Habits still to do today, in stack order. */
export async function dueToday(db: SqlDb, now: number): Promise<Habit[]> {
  return dueHabits(await loadHabits(db), await loadHabitLogs(db), dayOf(now));
}
