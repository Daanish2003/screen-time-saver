/**
 * Habit reminders (SPEC-v3 section 4): a local notification at each Habit's Cue time on its
 * scheduled days. Off by default, opted in per Habit. Pure planning plus the opt-in store; the
 * expo-notifications side is ./reminder-runtime. Times are device-local.
 */
import type { SqlDb } from "./db/sql-writer";
import { daysFromString } from "./schedules";
import { isActive, orderedHabits, type Habit } from "./habits";

export interface PlannedReminder {
  habitId: string;
  title: string;
  body: string;
  hour: number;
  minute: number;
  /** expo-notifications weekday: 1 = Sunday ... 7 = Saturday. */
  weekday: number;
}

/** Does the Habit have something to remind at (an active Habit with a time Cue)? */
export const canRemind = (h: Habit) => isActive(h) && h.cue.kind === "time";

export function planReminders(habits: Habit[], enabled: Set<string>): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const h of orderedHabits(habits)) {
    if (!enabled.has(h.id) || h.cue.kind !== "time") continue;
    const m = /^(\d{1,2}):(\d{2})$/.exec(h.cue.time);
    if (!m) continue;
    for (const iso of daysFromString(h.activeDays)) {
      out.push({
        habitId: h.id,
        title: h.name,
        body: `Starter: ${h.starter}`,
        hour: Number(m[1]),
        minute: Number(m[2]),
        weekday: (iso % 7) + 1,
      });
    }
  }
  return out;
}

export async function loadReminderIds(db: SqlDb): Promise<Set<string>> {
  const rows = (await db.all("SELECT habit_id FROM habit_reminder WHERE enabled = 1")) as {
    habit_id: string;
  }[];
  return new Set(rows.map((r) => r.habit_id));
}

export async function setReminder(
  db: SqlDb,
  habitId: string,
  enabled: boolean,
  now: number,
): Promise<void> {
  await db.run(
    `INSERT INTO habit_reminder (habit_id, enabled, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(habit_id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`,
    habitId,
    enabled ? 1 : 0,
    now,
  );
}
