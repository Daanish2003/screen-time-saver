/**
 * Craft, People and Money extras (SPEC-v4 section 9, ticket #135). Everything is a Habit template:
 * Deep work and Skill practice are minutes Habits, Reach out keeps up to ten typed names (no
 * contacts access), No-spend day is a one-tap Habit and Spending is a daily amount. A Focus Session
 * labelled with a Habit logs its minutes to that Habit once.
 */
import type { SqlDb } from "./db/sql-writer";
import { createHabit, type SaveResult } from "./habit-store";
import {
  loadMeasurementEntries,
  loadMeasurements,
  logMeasurement,
  setMeasurement,
} from "./measurement-store";
import { CPM_TEMPLATES, MONEY_COPY, type CpmTemplate } from "./template-registry";
import { dayOf } from "./usage";
import { newId as defaultId } from "./uuid";

export const MAX_REACH_OUT_NAMES = 10;
export const MAX_NAME_LENGTH = 40;

export { CPM_TEMPLATES, MONEY_COPY, type CpmTemplate };

export async function addCraftPeopleMoneyHabit(
  db: SqlDb,
  templateId: CpmTemplate["id"],
  now: number,
): Promise<SaveResult | { ok: false; error: string }> {
  const t = CPM_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return { ok: false, error: "Unknown template." };
  const r = await createHabit(
    db,
    {
      name: t.name,
      starter: t.starter,
      full: t.full,
      activeDays: "1234567",
      cue: { kind: "none" },
      areaId: t.areaId,
    },
    now,
  );
  if (r.ok && t.measurement) await setMeasurement(db, r.id, t.measurement, now);
  return r;
}

export interface FocusSessionRow {
  startMillis: number;
  mode: string;
  plannedMillis: number;
  actualMillis: number;
  outcome: string;
}

/**
 * Stores a finished Focus Session and, when it completed with a Habit label, adds its minutes to
 * that Habit's minutes Measurement for the day it ended. A session already stored is skipped
 * entirely, so one session makes one entry however often the drain runs.
 */
export async function logFocusSession(
  db: SqlDb,
  s: FocusSessionRow,
  labelHabitId: string | null,
  now: number,
): Promise<void> {
  const seen = (await db.all(
    "SELECT 1 AS x FROM focus_session WHERE start_millis = ?",
    s.startMillis,
  )) as unknown[];
  if (seen.length > 0) return;
  const m =
    s.outcome === "COMPLETED" && labelHabitId
      ? (await loadMeasurements(db)).find((x) => x.habitId === labelHabitId && x.unit === "min")
      : undefined;
  await db.run(
    `INSERT INTO focus_session (start_millis, mode, source, planned_ms, actual_ms, outcome, habit_id)
     VALUES (?, ?, 'manual', ?, ?, ?, ?)`,
    s.startMillis,
    s.mode,
    s.plannedMillis,
    s.actualMillis,
    s.outcome,
    m ? labelHabitId : null,
  );
  if (!m || !labelHabitId) return;
  const day = dayOf(s.startMillis + s.actualMillis);
  const before =
    (await loadMeasurementEntries(db)).find((e) => e.habitId === labelHabitId && e.day === day)
      ?.value ?? 0;
  await logMeasurement(db, labelHabitId, before + Math.round(s.actualMillis / 60000), day, now);
}

export interface ReachOutName {
  id: string;
  name: string;
}

export async function loadReachOutNames(db: SqlDb): Promise<ReachOutName[]> {
  return (
    (await db.all("SELECT id, name FROM reach_out_name ORDER BY created_at, id")) as ReachOutName[]
  ).map((r) => ({ id: r.id, name: r.name }));
}

export async function addReachOutName(
  db: SqlDb,
  raw: string,
  now: number,
  newId: () => string = defaultId,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = raw.trim();
  if (!name) return { ok: false, error: "Type a name." };
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `Keep the name under ${MAX_NAME_LENGTH} characters.`,
    };
  }
  const names = await loadReachOutNames(db);
  if (names.length >= MAX_REACH_OUT_NAMES) {
    return {
      ok: false,
      error: `You can keep up to ${MAX_REACH_OUT_NAMES} names. Remove one first.`,
    };
  }
  if (names.some((n) => n.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: "That name is already on the list." };
  }
  await db.run(
    "INSERT INTO reach_out_name (id, name, created_at) VALUES (?, ?, ?)",
    newId(),
    name,
    now,
  );
  return { ok: true };
}

export async function removeReachOutName(db: SqlDb, id: string): Promise<void> {
  await db.run("DELETE FROM reach_out_name WHERE id = ?", id);
}

/** One name at a time, rotating through the list by [cursor]. Null when the list is empty. */
export function suggestReachOut(names: ReachOutName[], cursor: number): string | null {
  if (names.length === 0) return null;
  return names[((cursor % names.length) + names.length) % names.length].name;
}
