import { insertAward } from "../awards";
import { recordEvent, type EventReader } from "../progress-events";
import {
  PRESET_TRIGGERS,
  RESET_LENGTHS,
  dayDate,
  isIntensity,
  type DayResult,
  type ResetDay,
  type ResetLength,
  type ResetProgram,
  type UrgeOutcome,
} from "../reset";
import { dayOf } from "../usage";

/** The slice of a SQLite connection the Reset store needs (tests supply node:sqlite). */
export type ResetDb = EventReader;

/** Badge id unlocked when a program completes. */
export const RESET_BADGE_ID = "reset-complete";
/** The Weekly boss bonus for finishing a program (an Award, so it counts toward XP and Points). */
export const RESET_COMPLETE_BONUS = { xp: 100, points: 50 };
const SOURCE = "reset";

interface ProgramRow {
  id: string;
  length: number;
  start: string;
  group_id: string | null;
  pkgs: string;
  schedule_id: string | null;
  replacement: string | null;
  status: ResetProgram["status"];
}

const toProgram = (r: ProgramRow): ResetProgram => ({
  id: r.id,
  length: r.length as ResetLength,
  start: r.start,
  groupId: r.group_id,
  pkgs: JSON.parse(r.pkgs) as string[],
  scheduleId: r.schedule_id,
  replacement: r.replacement,
  status: r.status,
});

const COLS = "id, length, start, group_id, pkgs, schedule_id, replacement, status";

export interface NewProgram {
  length: ResetLength;
  groupId?: string | null;
  pkgs?: string[];
  scheduleId?: string | null;
  replacement?: string | null;
}

/** The program in progress, or null. */
export async function activeProgram(db: ResetDb): Promise<ResetProgram | null> {
  const rows = (await db.all(
    `SELECT ${COLS} FROM reset_program WHERE status = 'active' LIMIT 1`,
  )) as ProgramRow[];
  return rows[0] ? toProgram(rows[0]) : null;
}

/** Starts a program today (day 1). Only one can run at a time. Does not write Blocker rules (#77). */
export async function startProgram(
  db: ResetDb,
  p: NewProgram,
  nowMillis: number,
  newId: () => string,
): Promise<ResetProgram> {
  if (!RESET_LENGTHS.includes(p.length)) throw new Error("A program is 3, 7 or 14 days.");
  if (await activeProgram(db)) throw new Error("A program is already running.");
  const program: ResetProgram = {
    id: newId(),
    length: p.length,
    start: dayOf(nowMillis),
    groupId: p.groupId ?? null,
    pkgs: p.pkgs ?? [],
    scheduleId: p.scheduleId ?? null,
    replacement: p.replacement?.trim() || null,
    status: "active",
  };
  await db.run(
    `INSERT INTO reset_program (${COLS}, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    program.id,
    program.length,
    program.start,
    program.groupId,
    JSON.stringify(program.pkgs),
    program.scheduleId,
    program.replacement,
    program.status,
    nowMillis,
  );
  return program;
}

/** Every marked day of a program, oldest first. */
export async function programDays(db: ResetDb, programId: string): Promise<ResetDay[]> {
  return (await db.all(
    "SELECT date, result FROM reset_day WHERE program_id = ? ORDER BY date",
    programId,
  )) as ResetDay[];
}

/**
 * Marks a day of the program held or slipped. The first mark stands (returns false if the day was
 * already marked or is outside the program). A held day is a `reset.day` progress event; a slip
 * earns nothing, loses nothing and never ends the program. Marking the last day completes it.
 */
export async function markDay(
  db: ResetDb,
  program: ResetProgram,
  date: string,
  result: DayResult,
  nowMillis: number,
): Promise<boolean> {
  if (program.status !== "active") return false;
  if (date < program.start || date > dayDate(program, program.length)) return false;
  const existing = (await db.all(
    "SELECT 1 AS x FROM reset_day WHERE program_id = ? AND date = ?",
    program.id,
    date,
  )) as unknown[];
  if (existing.length > 0) return false;
  await db.run(
    "INSERT INTO reset_day (program_id, date, result) VALUES (?, ?, ?)",
    program.id,
    date,
    result,
  );
  if (result === "held") {
    await recordEvent(db, {
      type: "reset.day",
      source: SOURCE,
      sourceId: `reset:${program.id}:${date}`,
      atMillis: nowMillis,
    });
  }
  if (date === dayDate(program, program.length)) await completeProgram(db, program.id, nowMillis);
  return true;
}

/** Completes a program: status, the Badge and the bonus Award. Idempotent. */
export async function completeProgram(
  db: ResetDb,
  programId: string,
  nowMillis: number,
): Promise<void> {
  await db.run(
    "UPDATE reset_program SET status = 'completed', updated_at = ? WHERE id = ? AND status = 'active'",
    nowMillis,
    programId,
  );
  await db.run(
    "INSERT OR IGNORE INTO badge_unlocked (badge_id, at_millis) VALUES (?, ?)",
    RESET_BADGE_ID,
    nowMillis,
  );
  await insertAward(db, {
    id: `reset-complete:${programId}`,
    atMillis: nowMillis,
    reason: "RESET_COMPLETE",
    sourceId: programId,
    ...RESET_COMPLETE_BONUS,
  });
}

/** Ends a program early. History stays; nothing is earned. */
export async function abandonProgram(
  db: ResetDb,
  programId: string,
  nowMillis: number,
): Promise<void> {
  await db.run(
    "UPDATE reset_program SET status = 'abandoned', updated_at = ? WHERE id = ? AND status = 'active'",
    nowMillis,
    programId,
  );
}

// ---- Urge log ----------------------------------------------------------------------------------

export interface Urge {
  id: string;
  loggedAt: number;
  trigger: string;
  intensity: number;
  outcome: UrgeOutcome;
  note: string | null;
  /** The blocked app, when the log was opened from the block screen. */
  pkg: string | null;
}
export type NewUrge = Omit<Urge, "id" | "loggedAt">;

/** Presets first, then the owner's own Triggers (oldest first). */
export async function listTriggers(db: ResetDb): Promise<string[]> {
  const own = (await db.all("SELECT name FROM urge_trigger ORDER BY created_at, name")) as {
    name: string;
  }[];
  return [...PRESET_TRIGGERS, ...own.map((r) => r.name)];
}

/** Remembers an owner Trigger; presets and repeats are ignored. */
export async function addTrigger(db: ResetDb, name: string, nowMillis: number): Promise<void> {
  const n = name.trim();
  if (!n || PRESET_TRIGGERS.includes(n)) return;
  await db.run("INSERT OR IGNORE INTO urge_trigger (name, created_at) VALUES (?, ?)", n, nowMillis);
}

/** Saves an Urge. Resisting is an `urge.resisted` event (small XP); giving in earns and loses nothing. */
export async function logUrge(
  db: ResetDb,
  u: NewUrge,
  nowMillis: number,
  newId: () => string,
): Promise<Urge> {
  if (!isIntensity(u.intensity)) throw new Error("Intensity is 1 to 5.");
  const trigger = u.trigger.trim();
  if (!trigger) throw new Error("Name a Trigger.");
  const urge: Urge = { id: newId(), loggedAt: nowMillis, ...u, trigger };
  await db.run(
    "INSERT INTO urge (id, logged_at, trigger_name, intensity, outcome, note, pkg) VALUES (?, ?, ?, ?, ?, ?, ?)",
    urge.id,
    urge.loggedAt,
    urge.trigger,
    urge.intensity,
    urge.outcome,
    urge.note,
    urge.pkg,
  );
  await addTrigger(db, trigger, nowMillis);
  if (urge.outcome === "resisted") {
    await recordEvent(db, {
      type: "urge.resisted",
      source: SOURCE,
      sourceId: `urge:${urge.id}`,
      atMillis: nowMillis,
    });
  }
  return urge;
}

export async function recentUrges(db: ResetDb, limit = 50): Promise<Urge[]> {
  const rows = (await db.all(
    "SELECT id, logged_at, trigger_name, intensity, outcome, note, pkg FROM urge ORDER BY logged_at DESC, id LIMIT ?",
    limit,
  )) as {
    id: string;
    logged_at: number;
    trigger_name: string;
    intensity: number;
    outcome: UrgeOutcome;
    note: string | null;
    pkg: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id,
    loggedAt: r.logged_at,
    trigger: r.trigger_name,
    intensity: r.intensity,
    outcome: r.outcome,
    note: r.note,
    pkg: r.pkg,
  }));
}
