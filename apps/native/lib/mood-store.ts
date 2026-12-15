/**
 * Mood and energy check-in (SPEC-v4 sections 9 and 11). One to five each, an optional short note,
 * up to three a day. However many are saved, the day counts once toward the "Mood check-in" Habit
 * and its XP (the mood.checkin progress event is capped at one a day). Trends sit beside sleep,
 * Habits done and Urges in plain words; nothing here claims one thing causes another, and nothing
 * is medical.
 */
import { createHabit } from "./habit-store";
import type { SqlDb } from "./db/sql-writer";
import { loadSleepRest } from "./sleep-store";
import { recordEvent } from "./progress-events";
import { dayOf } from "./usage";
import { newId as defaultId } from "./uuid";

export const MAX_CHECKINS_PER_DAY = 3;
export const MAX_NOTE_LENGTH = 140;
export const MOOD_AREA_ID = "mind";
const HABIT_KEY = "mood.habit_id";

export interface CheckinInput {
  mood: number;
  energy: number;
  note: string;
}

export interface Checkin extends CheckinInput {
  id: string;
  day: string;
  atMillis: number;
}

export type MoodResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const validScore = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;

interface CheckinRow {
  id: string;
  day: string;
  at_millis: number;
  mood: number;
  energy: number;
  note: string | null;
}

export async function loadCheckins(db: SqlDb): Promise<Checkin[]> {
  const rows = (await db.all("SELECT * FROM mood_checkin ORDER BY at_millis, id")) as CheckinRow[];
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    atMillis: r.at_millis,
    mood: r.mood,
    energy: r.energy,
    note: r.note ?? "",
  }));
}

async function moodHabitId(db: SqlDb): Promise<string | null> {
  const r = (await db.all("SELECT value FROM setting WHERE key = ?", HABIT_KEY)) as {
    value: string;
  }[];
  return r[0]?.value ?? null;
}

/** Creates the "Mood check-in" Habit in Mind (once). Starts with the Starter: one tap. */
export async function addMoodHabit(db: SqlDb, now: number): Promise<MoodResult<{ id: string }>> {
  const existing = await moodHabitId(db);
  if (existing) return { ok: true, id: existing };
  const r = await createHabit(
    db,
    {
      name: "Mood check-in",
      starter: "Tap one mood",
      full: "Rate mood and energy",
      activeDays: "1234567",
      cue: { kind: "none" },
      areaId: MOOD_AREA_ID,
    },
    now,
  );
  if (!r.ok) return r;
  await db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", HABIT_KEY, r.id);
  return { ok: true, id: r.id };
}

/** Saves a check-in. The first of the day logs the Habit and earns XP; later ones add data only. */
export async function saveCheckin(
  db: SqlDb,
  input: CheckinInput,
  now: number,
  newId: () => string = defaultId,
): Promise<MoodResult<{ id: string }>> {
  if (!validScore(input.mood) || !validScore(input.energy)) {
    return { ok: false, error: "Pick a number from 1 to 5 for mood and energy." };
  }
  const note = input.note.trim();
  if (note.length > MAX_NOTE_LENGTH) {
    return { ok: false, error: `Keep the note under ${MAX_NOTE_LENGTH} characters.` };
  }
  const day = dayOf(now);
  const today = (await db.all("SELECT COUNT(*) AS n FROM mood_checkin WHERE day = ?", day)) as {
    n: number;
  }[];
  if (today[0].n >= MAX_CHECKINS_PER_DAY) {
    return {
      ok: false,
      error: `That is ${MAX_CHECKINS_PER_DAY} check-ins today. Try again tomorrow.`,
    };
  }
  const id = newId();
  await db.run(
    "INSERT INTO mood_checkin (id, day, at_millis, mood, energy, note) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    day,
    now,
    input.mood,
    input.energy,
    note || null,
  );
  const habitId = await moodHabitId(db);
  if (habitId) {
    await db.run(
      "INSERT OR IGNORE INTO habit_log (habit_id, day, level, logged_at) VALUES (?, ?, 'full', ?)",
      habitId,
      day,
      now,
    );
  }
  await recordEvent(db, {
    type: "mood.checkin",
    source: "mood",
    sourceId: `mood:${id}`,
    atMillis: now,
    area: MOOD_AREA_ID,
  });
  return { ok: true, id };
}

// ---- trends --------------------------------------------------------------------------------------

export interface TrendInput {
  days: string[];
  checkins: Checkin[];
  habitsDone: Record<string, number>;
  urges: Record<string, number>;
  /** Rest rating (1 to 5) per day, when a sleep log exists. */
  sleepRest: Record<string, number>;
}

export interface TrendRow {
  day: string;
  mood: number | null;
  energy: number | null;
  sleep: number | null;
  habits: number;
  urges: number;
}

export const MIN_TREND_DAYS = 3;

const avg = (xs: number[]) =>
  xs.length === 0 ? null : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;

export function moodTrend(i: TrendInput): { rows: TrendRow[]; copy: string } {
  const rows = i.days.map((day) => {
    const cs = i.checkins.filter((c) => c.day === day);
    return {
      day,
      mood: avg(cs.map((c) => c.mood)),
      energy: avg(cs.map((c) => c.energy)),
      sleep: i.sleepRest[day] ?? null,
      habits: i.habitsDone[day] ?? 0,
      urges: i.urges[day] ?? 0,
    };
  });
  const logged = rows.filter((r) => r.mood !== null).length;
  const copy =
    logged < MIN_TREND_DAYS
      ? "Not enough check-ins yet. A few days of them and the lines will show here."
      : "Your mood, sleep, Habits done and Urges, side by side. These are just your own numbers; they do not say what leads to what.";
  return { rows, copy };
}

/** Loads the trend inputs for [days] (local dates) from the database. */
export async function loadMoodTrend(db: SqlDb, days: string[]) {
  const checkins = await loadCheckins(db);
  const logs = (await db.all("SELECT day FROM habit_log")) as { day: string }[];
  const urgeRows = (await db.all("SELECT logged_at FROM urge")) as { logged_at: number }[];
  const count = (ds: string[]) =>
    ds.reduce<Record<string, number>>((m, d) => ((m[d] = (m[d] ?? 0) + 1), m), {});
  return moodTrend({
    days,
    checkins,
    habitsDone: count(logs.map((l) => l.day)),
    urges: count(urgeRows.map((u) => dayOf(u.logged_at))),
    sleepRest: await loadSleepRest(db),
  });
}
