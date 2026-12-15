/**
 * Sleep log and wind-down (SPEC-v4 section 9). A morning log of bedtime, wake time and a one to
 * five rest rating, for today or up to seven days back. The duration is derived and logged as the
 * Sleep Habit's Measurement (hours), so it earns XP for logging like any other number. Manual
 * only: no Health Connect and no new permission.
 *
 * The optional Wind down Habit is cued at bedtime and can create a digital-sunset Schedule
 * (bedtime to wake time) over the Blocklist, the same Schedules the Bedtime preset makes. The
 * Schedule rows are written here and handed to the Blocker through [mirror] (the existing
 * `mirrorSchedules`); the ids it made are remembered so ending the Habit removes only those.
 */
import { bedtimePreset } from "./bedtime";
import type { SqlDb } from "./db/sql-writer";
import { archiveHabit, createHabit, type SaveResult } from "./habit-store";
import { loadMeasurements, logMeasurement, setMeasurement } from "./measurement-store";
import { BACKFILL_MESSAGE, canBackfill } from "./measurements";
import { daysToString } from "./schedules";
import { dayOf } from "./usage";
import { newId } from "./uuid";

export const SLEEP_AREA_ID = "body";
const SLEEP_HABIT_KEY = "sleep.habit_id";
const WIND_DOWN_KEY = "sleep.winddown_habit_id";
const SUNSET_KEY = "sleep.sunset_schedule_ids";

export interface SleepInput {
  /** "HH:MM", the evening (or small hours) the owner went to bed. */
  bedtime: string;
  /** "HH:MM" the owner woke up on the logged day. */
  wakeTime: string;
  rest: number;
}

export interface SleepLog extends SleepInput {
  /** The morning (wake day), local YYYY-MM-DD. */
  day: string;
  minutes: number;
}

export type SleepResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const toMinutes = (t: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
};

/** Minutes from bedtime to wake time, running past midnight when the wake time is earlier. */
export function durationMinutes(bedtime: string, wakeTime: string): number | null {
  const b = toMinutes(bedtime);
  const w = toMinutes(wakeTime);
  if (b === null || w === null || b === w) return null;
  return (w - b + 1440) % 1440;
}

async function getSetting(db: SqlDb, key: string): Promise<string | null> {
  const r = (await db.all("SELECT value FROM setting WHERE key = ?", key)) as {
    value: string;
  }[];
  return r[0]?.value ?? null;
}
const putSetting = (db: SqlDb, key: string, value: string) =>
  db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", key, value);

interface SleepRow {
  day: string;
  bedtime: string;
  wake_time: string;
  rest: number;
  minutes: number;
}

export async function loadSleepLogs(db: SqlDb): Promise<SleepLog[]> {
  const rows = (await db.all("SELECT * FROM sleep_log ORDER BY day")) as SleepRow[];
  return rows.map((r) => ({
    day: r.day,
    bedtime: r.bedtime,
    wakeTime: r.wake_time,
    rest: r.rest,
    minutes: r.minutes,
  }));
}

/** Rest rating per day, for the mood trend. */
export async function loadSleepRest(db: SqlDb): Promise<Record<string, number>> {
  return Object.fromEntries((await loadSleepLogs(db)).map((l) => [l.day, l.rest]));
}

/** Creates the "Sleep" Habit in Body with an hours Measurement (once). */
export async function addSleepHabit(db: SqlDb, now: number): Promise<SleepResult<{ id: string }>> {
  const existing = await getSetting(db, SLEEP_HABIT_KEY);
  if (existing) return { ok: true, id: existing };
  const r = await createHabit(
    db,
    {
      name: "Log my sleep",
      starter: "Log when I woke up",
      full: "Log bedtime, wake time and rest",
      activeDays: "1234567",
      cue: { kind: "none" },
      areaId: SLEEP_AREA_ID,
    },
    now,
  );
  if (!r.ok) return r;
  await setMeasurement(
    db,
    r.id,
    { unit: "h", cadence: "daily", direction: "maintain", target: null },
    now,
  );
  await putSetting(db, SLEEP_HABIT_KEY, r.id);
  return { ok: true, id: r.id };
}

/** Saves (or edits) the sleep for morning [day]: today or the last seven days. */
export async function saveSleep(
  db: SqlDb,
  day: string,
  input: SleepInput,
  now: number,
): Promise<SleepResult> {
  if (!Number.isInteger(input.rest) || input.rest < 1 || input.rest > 5) {
    return { ok: false, error: "Pick a rest rating from 1 to 5." };
  }
  const minutes = durationMinutes(input.bedtime, input.wakeTime);
  if (minutes === null) return { ok: false, error: "Enter a bedtime and a different wake time." };
  if (!canBackfill(day, dayOf(now))) {
    return { ok: false, error: BACKFILL_MESSAGE };
  }
  const habit = await addSleepHabit(db, now);
  if (!habit.ok) return habit;
  const exists = (await loadMeasurements(db)).some((m) => m.habitId === habit.id);
  if (!exists) {
    return { ok: false, error: "The Sleep Habit lost its number. Open the Habit to fix it." };
  }
  await db.run(
    `INSERT INTO sleep_log (day, bedtime, wake_time, rest, minutes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET bedtime = excluded.bedtime, wake_time = excluded.wake_time,
       rest = excluded.rest, minutes = excluded.minutes, updated_at = excluded.updated_at`,
    day,
    input.bedtime,
    input.wakeTime,
    input.rest,
    minutes,
    now,
  );
  await logMeasurement(db, habit.id, Math.round((minutes / 60) * 100) / 100, day, now);
  return { ok: true };
}

// ---- wind down -----------------------------------------------------------------------------------

export interface WindDownInput {
  bedtime: string;
  wakeTime: string;
  /** Also create the digital-sunset Schedule from bedtime to wake time. */
  sunset: boolean;
}

/** Creates the Wind down Habit cued at bedtime; optionally the digital-sunset Schedules. */
export async function addWindDownHabit(
  db: SqlDb,
  input: WindDownInput,
  now: number,
  mirror: () => Promise<void>,
): Promise<SaveResult> {
  const existing = await getSetting(db, WIND_DOWN_KEY);
  if (existing) return { ok: false, error: "You already have a Wind down Habit." };
  const bed = toMinutes(input.bedtime);
  const wake = toMinutes(input.wakeTime);
  if (bed === null || wake === null || bed === wake) {
    return { ok: false, error: "Enter a bedtime and a different wake time." };
  }
  const r = await createHabit(
    db,
    {
      name: "Wind down",
      starter: "Put the phone down",
      full: "Screens off and wind down",
      activeDays: "1234567",
      cue: { kind: "time", time: input.bedtime.padStart(5, "0") },
      areaId: SLEEP_AREA_ID,
    },
    now,
  );
  if (!r.ok) return r;
  await putSetting(db, WIND_DOWN_KEY, r.id);
  if (input.sunset) {
    const blocks = (await db.all("SELECT pkg, group_id FROM block")) as {
      pkg: string;
      group_id: string | null;
    }[];
    const { schedules } = bedtimePreset(
      blocks.map((b) => ({ pkg: b.pkg, groupId: b.group_id })),
      bed,
      wake,
    );
    const ids: string[] = [];
    for (const s of schedules) {
      const id = newId();
      ids.push(id);
      await db.run(
        `INSERT INTO schedule (id, days, start_min, end_min, mode, pkg, group_id, enabled, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        id,
        daysToString(s.days),
        s.startMin,
        s.endMin,
        s.mode,
        s.pkg,
        s.groupId,
        now,
      );
    }
    await putSetting(db, SUNSET_KEY, JSON.stringify(ids));
    await mirror();
  }
  return r;
}

/** The Schedules the Wind down Habit created (empty when it made none). */
export async function sunsetScheduleIds(db: SqlDb): Promise<string[]> {
  const raw = await getSetting(db, SUNSET_KEY);
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function windDownHabitId(db: SqlDb): Promise<string | null> {
  return getSetting(db, WIND_DOWN_KEY);
}

/** Ends the Wind down Habit and removes only the Schedules it created; the owner's stay. */
export async function endWindDownHabit(
  db: SqlDb,
  now: number,
  mirror: () => Promise<void>,
): Promise<void> {
  const habitId = await getSetting(db, WIND_DOWN_KEY);
  const ids = await sunsetScheduleIds(db);
  for (const id of ids) await db.run("DELETE FROM schedule WHERE id = ?", id);
  await db.run("DELETE FROM setting WHERE key IN (?, ?)", WIND_DOWN_KEY, SUNSET_KEY);
  if (habitId) await archiveHabit(db, habitId, now);
  if (ids.length > 0) await mirror();
}
