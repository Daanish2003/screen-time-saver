import { insertAward } from "../awards";
import { recordEvent } from "../progress-events";
import {
  PRESET_TRIGGERS,
  RESET_LENGTHS,
  dayDate,
  programState,
  isIntensity,
  type DayResult,
  type ResetDay,
  type ResetLength,
  type ResetProgram,
  type UrgeOutcome,
} from "../reset";
import { daysToString } from "../schedules";
import { RESET_BADGE_ID } from "../progress";
import { dayOf } from "../usage";
import type { SqlDb } from "./sql-writer";

/** The Weekly boss bonus for finishing a program (an Award, so it counts toward XP and Points). */
export const RESET_COMPLETE_BONUS = { xp: 100, points: 50 };
const SOURCE = "reset";

interface ProgramRow {
  id: string;
  length: number;
  start: string;
  group_id: string | null;
  pkgs: string;
  sites: string;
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
  sites: JSON.parse(r.sites) as string[],
  scheduleId: r.schedule_id,
  replacement: r.replacement,
  status: r.status,
});

const COLS = "id, length, start, group_id, pkgs, sites, schedule_id, replacement, status";

/** A Schedule the program writes for what it cuts (one per Block, or one for the Group). */
export interface ProgramSchedule {
  /** ISO weekdays: 1 = Monday .. 7 = Sunday. */
  days: number[];
  startMin: number;
  endMin: number;
  mode: "FOCUS" | "BEAST";
}

export interface NewProgram {
  length: ResetLength;
  groupId?: string | null;
  pkgs?: string[];
  /** Site domains to cut (bare, normalized). */
  sites?: string[];
  schedule?: ProgramSchedule | null;
  replacement?: string | null;
}

/** The program in progress, or null. */
export async function activeProgram(db: SqlDb): Promise<ResetProgram | null> {
  const rows = (await db.all(
    `SELECT ${COLS} FROM reset_program WHERE status = 'active' LIMIT 1`,
  )) as ProgramRow[];
  return rows[0] ? toProgram(rows[0]) : null;
}

/**
 * Starts a program today (day 1). Only one can run at a time. Writes the Blocks (for chosen apps not
 * yet blocked) and the optional Schedule, recording each in `reset_created`; rules the owner already
 * had are never recorded, so ending the program leaves them alone. The caller re-mirrors the Blocker.
 * (The rules module writes through the app connection and mirrors on every call, so the rows are
 * inserted here, on the caller's connection, in the same shape.)
 */
export async function startProgram(
  db: SqlDb,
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
    sites: p.sites ?? [],
    scheduleId: null,
    replacement: p.replacement?.trim() || null,
    status: "active",
  };
  await insertProgramRow(db, program, nowMillis);
  await createProgramBlocks(db, program, nowMillis);
  if (p.schedule) await createProgramSchedules(db, program, p.schedule, nowMillis, newId);
  return program;
}

async function insertProgramRow(db: SqlDb, program: ResetProgram, nowMillis: number) {
  await db.run(
    `INSERT INTO reset_program (${COLS}, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    program.id,
    program.length,
    program.start,
    program.groupId,
    JSON.stringify(program.pkgs),
    JSON.stringify(program.sites),
    program.scheduleId,
    program.replacement,
    program.status,
    nowMillis,
  );
}

const recordCreated = (db: SqlDb, programId: string, kind: "block" | "schedule", ref: string) =>
  db.run(
    "INSERT OR IGNORE INTO reset_created (program_id, kind, ref) VALUES (?, ?, ?)",
    programId,
    kind,
    ref,
  );

/**
 * Blocks for the chosen apps and Sites that are not blocked yet. A created Site is recorded as kind
 * 'block' with the domain as ref (the table's CHECK allows only block and schedule).
 */
async function createProgramBlocks(db: SqlDb, program: ResetProgram, nowMillis: number) {
  for (const pkg of program.pkgs) {
    const had = (await db.all("SELECT 1 AS x FROM block WHERE pkg = ?", pkg)) as unknown[];
    if (had.length > 0) continue;
    await db.run(
      "INSERT INTO block (pkg, label, group_id, updated_at) VALUES (?, NULL, NULL, ?)",
      pkg,
      nowMillis,
    );
    await recordCreated(db, program.id, "block", pkg);
  }
  for (const domain of program.sites) {
    const had = (await db.all("SELECT 1 AS x FROM site WHERE domain = ?", domain)) as unknown[];
    if (had.length > 0) continue;
    await db.run("INSERT INTO site (domain, updated_at) VALUES (?, ?)", domain, nowMillis);
    await recordCreated(db, program.id, "block", domain);
  }
}

/** One Schedule per cut Block, or one for the cut Group; the first id is kept on the program. */
async function createProgramSchedules(
  db: SqlDb,
  program: ResetProgram,
  sched: ProgramSchedule,
  nowMillis: number,
  newId: () => string,
) {
  const keys = [...program.pkgs, ...program.sites]; // a Schedule's pkg holds a package or a domain
  if (!program.groupId && keys.length === 0) return;
  const targets = program.groupId
    ? [{ pkg: null, groupId: program.groupId }]
    : keys.map((pkg) => ({ pkg, groupId: null }));
  for (const t of targets) {
    const id = newId();
    await db.run(
      `INSERT INTO schedule (id, days, start_min, end_min, mode, pkg, group_id, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      id,
      daysToString(sched.days),
      sched.startMin,
      sched.endMin,
      sched.mode,
      t.pkg,
      t.groupId,
      nowMillis,
    );
    await recordCreated(db, program.id, "schedule", id);
    program.scheduleId ??= id;
  }
  await db.run(
    "UPDATE reset_program SET schedule_id = ? WHERE id = ?",
    program.scheduleId,
    program.id,
  );
}

/** Removes exactly the Blocks and Schedules this program created (and the Block's Habit gate). Idempotent. */
export async function removeProgramRules(db: SqlDb, programId: string): Promise<void> {
  const rows = (await db.all(
    "SELECT kind, ref FROM reset_created WHERE program_id = ?",
    programId,
  )) as { kind: "block" | "schedule"; ref: string }[];
  for (const r of rows) {
    if (r.kind === "schedule") {
      await db.run("DELETE FROM schedule WHERE id = ?", r.ref);
    } else {
      await db.run("DELETE FROM block_gate WHERE pkg = ?", r.ref);
      await db.run("DELETE FROM block WHERE pkg = ?", r.ref);
      await db.run("DELETE FROM site WHERE domain = ?", r.ref);
    }
  }
  await db.run("DELETE FROM reset_created WHERE program_id = ?", programId);
}

/** Every marked day of a program, oldest first. */
export async function programDays(db: SqlDb, programId: string): Promise<ResetDay[]> {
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
  db: SqlDb,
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

/**
 * A Pass used on [key] (a package or a Site domain) counts as a slip in the running Reset program
 * (SPEC-v5), when the program cuts it directly or through its Group. Marks the day of the Pass
 * slipped; an already marked day stands. Returns whether a slip was recorded.
 */
export async function slipOnPass(db: SqlDb, key: string, atMillis: number): Promise<boolean> {
  const program = await activeProgram(db);
  if (!program) return false;
  let cut = program.pkgs.includes(key) || program.sites.includes(key);
  if (!cut && program.groupId) {
    const inGroup = (await db.all(
      "SELECT 1 AS x FROM block WHERE pkg = ? AND group_id = ? UNION SELECT 1 FROM site WHERE domain = ? AND group_id = ?",
      key,
      program.groupId,
      key,
      program.groupId,
    )) as unknown[];
    cut = inGroup.length > 0;
  }
  return cut ? markDay(db, program, dayOf(atMillis), "slipped", atMillis) : false;
}

/**
 * What a drained Block event does to a Reset program: only a Pass (CONTINUED) is a slip; going back never is.
 * Passes are recorded nowhere else, and a day already marked stands, so a Pass counts once per day.
 */
export async function slipOnBlockEvent(
  db: SqlDb,
  e: { pkg: string; outcome: "WENT_BACK" | "CONTINUED"; atMillis: number },
): Promise<boolean> {
  return e.outcome === "CONTINUED" ? slipOnPass(db, e.pkg, e.atMillis) : false;
}

/** Completes a program: status, the Badge and the bonus Award. Idempotent. */
export async function completeProgram(
  db: SqlDb,
  programId: string,
  nowMillis: number,
): Promise<void> {
  await db.run(
    "UPDATE reset_program SET status = 'completed', updated_at = ? WHERE id = ? AND status = 'active'",
    nowMillis,
    programId,
  );
  await removeProgramRules(db, programId);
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

/**
 * Completes the active program when its last day has passed without being marked (or was marked
 * already): badge, bonus, rules removed. Idempotent; returns the program it completed, if any.
 */
export async function settleFinishedProgram(
  db: SqlDb,
  nowMillis: number,
): Promise<ResetProgram | null> {
  const program = await activeProgram(db);
  if (!program) return null;
  const state = programState(program, await programDays(db, program.id), dayOf(nowMillis));
  if (!state.complete) return null;
  await completeProgram(db, program.id, nowMillis);
  return program;
}

/** Ends a program early. History stays; nothing is earned. */
export async function abandonProgram(
  db: SqlDb,
  programId: string,
  nowMillis: number,
): Promise<void> {
  await db.run(
    "UPDATE reset_program SET status = 'abandoned', updated_at = ? WHERE id = ? AND status = 'active'",
    nowMillis,
    programId,
  );
  await removeProgramRules(db, programId);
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
  /** The blocked Site's domain, when the log was opened from a Site block screen. */
  site: string | null;
}
export type NewUrge = Omit<Urge, "id" | "loggedAt">;

/** Presets first, then the owner's own Triggers (oldest first). */
export async function listTriggers(db: SqlDb): Promise<string[]> {
  const own = (await db.all("SELECT name FROM urge_trigger ORDER BY created_at, name")) as {
    name: string;
  }[];
  return [...PRESET_TRIGGERS, ...own.map((r) => r.name)];
}

/** Remembers an owner Trigger; presets and repeats are ignored. */
export async function addTrigger(db: SqlDb, name: string, nowMillis: number): Promise<void> {
  const n = name.trim();
  if (!n || PRESET_TRIGGERS.includes(n)) return;
  await db.run("INSERT OR IGNORE INTO urge_trigger (name, created_at) VALUES (?, ?)", n, nowMillis);
}

/** Saves an Urge. Resisting is an `urge.resisted` event (small XP); giving in earns and loses nothing. */
export async function logUrge(
  db: SqlDb,
  u: NewUrge,
  nowMillis: number,
  newId: () => string,
): Promise<Urge> {
  if (!isIntensity(u.intensity)) throw new Error("Intensity is 1 to 5.");
  const trigger = u.trigger.trim();
  if (!trigger) throw new Error("Name a Trigger.");
  const urge: Urge = { id: newId(), loggedAt: nowMillis, ...u, trigger };
  await db.run(
    "INSERT INTO urge (id, logged_at, trigger_name, intensity, outcome, note, pkg, site) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    urge.id,
    urge.loggedAt,
    urge.trigger,
    urge.intensity,
    urge.outcome,
    urge.note,
    urge.pkg,
    urge.site,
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

export async function recentUrges(db: SqlDb, limit = 50): Promise<Urge[]> {
  const rows = (await db.all(
    "SELECT id, logged_at, trigger_name, intensity, outcome, note, pkg, site FROM urge ORDER BY logged_at DESC, id LIMIT ?",
    limit,
  )) as {
    id: string;
    logged_at: number;
    trigger_name: string;
    intensity: number;
    outcome: UrgeOutcome;
    note: string | null;
    pkg: string | null;
    site: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id,
    loggedAt: r.logged_at,
    trigger: r.trigger_name,
    intensity: r.intensity,
    outcome: r.outcome,
    note: r.note,
    pkg: r.pkg,
    site: r.site,
  }));
}
