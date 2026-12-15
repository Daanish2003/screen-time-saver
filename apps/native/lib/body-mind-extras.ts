/**
 * Body and Mind extras (SPEC-v4 section 9, ticket #134): the workout type chip saved beside a
 * workout's minutes, and the meditation timer's minutes. Both are plain Measurements on Habits;
 * no sets or reps, no guided audio. Water and steps are manual numbers (see ./body-templates).
 */
import type { SqlDb } from "./db/sql-writer";
import { createHabit } from "./habit-store";
import { loadMeasurementEntries, logMeasurement, setMeasurement } from "./measurement-store";
import { dayOf } from "./usage";

export const WORKOUT_TYPES = ["walk", "run", "strength", "other"] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number];
export const MEDITATION_MINUTES = [1, 3, 5, 10] as const;

const MEDITATION_KEY = "meditation.habit_id";

/** Logs workout [minutes] with its type chip for [day] (today or up to 7 days back). */
export async function logWorkout(
  db: SqlDb,
  habitId: string,
  minutes: number,
  type: WorkoutType,
  day: string,
  now: number,
): Promise<void> {
  if (!WORKOUT_TYPES.includes(type)) throw new Error("Pick walk, run, strength or other.");
  await logMeasurement(db, habitId, minutes, day, now);
  await db.run(
    `INSERT INTO workout_entry (habit_id, day, type) VALUES (?, ?, ?)
     ON CONFLICT(habit_id, day) DO UPDATE SET type = excluded.type`,
    habitId,
    day,
    type,
  );
}

/** The saved type chip per day for a workout Habit. */
export async function loadWorkoutTypes(
  db: SqlDb,
  habitId: string,
): Promise<Record<string, WorkoutType>> {
  const rows = (await db.all(
    "SELECT day, type FROM workout_entry WHERE habit_id = ?",
    habitId,
  )) as { day: string; type: WorkoutType }[];
  return Object.fromEntries(rows.map((r) => [r.day, r.type]));
}

async function meditationHabitId(db: SqlDb): Promise<string | null> {
  const r = (await db.all("SELECT value FROM setting WHERE key = ?", MEDITATION_KEY)) as {
    value: string;
  }[];
  const id = r[0]?.value;
  if (!id) return null;
  const alive = (await db.all("SELECT 1 AS x FROM habit WHERE id = ?", id)) as unknown[];
  return alive.length ? id : null;
}

/** Creates the "Meditate" Habit in Mind (once), with a daily minutes Measurement. */
export async function addMeditationHabit(
  db: SqlDb,
  now: number,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const existing = await meditationHabitId(db);
  if (existing) return { ok: true, id: existing };
  const r = await createHabit(
    db,
    {
      name: "Meditate",
      starter: "Sit and breathe for 1 minute",
      full: "Meditate for 5 minutes",
      activeDays: "1234567",
      cue: { kind: "none" },
      areaId: "mind",
    },
    now,
  );
  if (!r.ok) return r;
  await setMeasurement(
    db,
    r.id,
    { unit: "min", cadence: "daily", direction: "up", target: 5 },
    now,
  );
  await db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", MEDITATION_KEY, r.id);
  return { ok: true, id: r.id };
}

/** Logs a finished timer of [minutes] (1, 3, 5 or 10); the day's minutes add up. */
export async function logMeditation(db: SqlDb, minutes: number, now: number): Promise<void> {
  if (!(MEDITATION_MINUTES as readonly number[]).includes(minutes)) {
    throw new Error("Choose 1, 3, 5 or 10 minutes.");
  }
  const made = await addMeditationHabit(db, now);
  if (!made.ok) throw new Error(made.error);
  const day = dayOf(now);
  const so_far = (await loadMeasurementEntries(db)).find(
    (e) => e.habitId === made.id && e.day === day,
  );
  await logMeasurement(db, made.id, (so_far?.value ?? 0) + minutes, day, now);
}
