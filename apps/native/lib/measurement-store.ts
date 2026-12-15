/**
 * Measurement persistence and logging (SPEC-v4 section 6). A number logs its Habit through the
 * same habit_log and habit.done event as a plain log: Starter for any number, Full when the target
 * is met. A past day (up to seven back) is logged as a backfill: it counts for streaks and votes
 * but earns no XP, which is only for the original day.
 */
import type { SqlDb } from "./db/sql-writer";
import {
  BACKFILL_MESSAGE,
  canBackfill,
  levelForValue,
  validateMeasurement,
  type Measurement,
  type MeasurementEntry,
} from "./measurements";
import { recordEvent } from "./progress-events";
import { dayOf } from "./usage";

export type MeasurementInput = Omit<Measurement, "habitId">;
export type MeasurementResult = { ok: true } | { ok: false; error: string };

interface MeasurementRow {
  habit_id: string;
  unit: string;
  cadence: Measurement["cadence"];
  direction: Measurement["direction"];
  target: number | null;
}
interface EntryRow {
  habit_id: string;
  day: string;
  value: number;
  logged_at: number;
}

export async function loadMeasurements(db: SqlDb): Promise<Measurement[]> {
  const rows = (await db.all("SELECT * FROM measurement ORDER BY habit_id")) as MeasurementRow[];
  return rows.map((r) => ({
    habitId: r.habit_id,
    unit: r.unit,
    cadence: r.cadence,
    direction: r.direction,
    target: r.target,
  }));
}

export async function loadMeasurementEntries(db: SqlDb): Promise<MeasurementEntry[]> {
  const rows = (await db.all(
    "SELECT habit_id, day, value, logged_at FROM measurement_entry ORDER BY day, habit_id",
  )) as EntryRow[];
  return rows.map((r) => ({
    habitId: r.habit_id,
    day: r.day,
    value: r.value,
    loggedAt: r.logged_at,
  }));
}

/** Adds or edits the Habit's single Measurement. */
export async function setMeasurement(
  db: SqlDb,
  habitId: string,
  input: MeasurementInput,
  now: number,
): Promise<MeasurementResult> {
  const error = validateMeasurement(input);
  if (error) return { ok: false, error };
  if (
    ((await db.all("SELECT 1 AS x FROM habit WHERE id = ?", habitId)) as unknown[]).length === 0
  ) {
    return { ok: false, error: "That Habit no longer exists." };
  }
  await db.run(
    `INSERT INTO measurement (habit_id, unit, cadence, direction, target, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(habit_id) DO UPDATE SET unit = excluded.unit, cadence = excluded.cadence,
       direction = excluded.direction, target = excluded.target, updated_at = excluded.updated_at`,
    habitId,
    input.unit.trim(),
    input.cadence,
    input.direction,
    input.target,
    now,
    now,
  );
  return { ok: true };
}

/** Removes the Measurement; past entries and the Habit's logs are kept. */
export async function removeMeasurement(db: SqlDb, habitId: string): Promise<void> {
  await db.run("DELETE FROM measurement WHERE habit_id = ?", habitId);
}

/**
 * Logs [value] for Habit [habitId] on local [day] (today, or up to 7 days back). Replaces an
 * earlier entry for that day, so a past day can be fixed. XP only when [day] is today.
 */
export async function logMeasurement(
  db: SqlDb,
  habitId: string,
  value: number,
  day: string,
  now: number,
): Promise<void> {
  if (!Number.isFinite(value)) throw new Error("Enter a number.");
  const today = dayOf(now);
  if (!canBackfill(day, today)) throw new Error(BACKFILL_MESSAGE);
  const m = (await loadMeasurements(db)).find((x) => x.habitId === habitId);
  if (!m) throw new Error("This Habit has no Measurement.");
  const level = levelForValue(m, value);
  await db.run(
    `INSERT INTO measurement_entry (habit_id, day, value, logged_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(habit_id, day) DO UPDATE SET value = excluded.value, logged_at = excluded.logged_at`,
    habitId,
    day,
    value,
    now,
  );
  await db.run(
    `INSERT INTO habit_log (habit_id, day, level, logged_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(habit_id, day) DO UPDATE SET level = excluded.level, logged_at = excluded.logged_at`,
    habitId,
    day,
    level,
    now,
  );
  const backfill = day !== today;
  await recordEvent(db, {
    type: "habit.done",
    source: `habit:${habitId}`,
    sourceId: `habit:${habitId}:${day}`,
    // A past day's event sits on that day so streaks and the Identity score count it there.
    atMillis: backfill ? new Date(`${day}T12:00:00`).getTime() : now,
    level,
    area: (
      (await db.all("SELECT area_id FROM habit WHERE id = ?", habitId)) as {
        area_id: string;
      }[]
    )[0]?.area_id,
    backfill,
  });
}
