import { newId } from "../uuid";
import type { DayResult, ResetDay, ResetProgram } from "../reset";
import { dayOf } from "../usage";
import { getDb } from "./index";
import {
  abandonProgram,
  activeProgram,
  listTriggers,
  logUrge,
  markDay,
  programDays,
  settleFinishedProgram,
  startProgram,
  type NewProgram,
  type NewUrge,
  type Urge,
} from "./reset-store";
import { mirrorBlocklist, mirrorSites } from "./rules";
import { sqlDb, type SqlDb } from "./sql-writer";

async function resetDb(): Promise<SqlDb> {
  return sqlDb(await getDb());
}

/** App-facing Reset API: the functions of ./reset-store on the app database. */
export async function currentProgram(): Promise<{
  program: ResetProgram;
  days: ResetDay[];
} | null> {
  await settleResetProgram();
  const db = await resetDb();
  const program = await activeProgram(db);
  return program ? { program, days: await programDays(db, program.id) } : null;
}

/**
 * Completes a program whose last day passed unmarked (badge, bonus, its rules removed) and
 * re-mirrors the Blocker. Cheap and idempotent: call on app open and whenever Today loads.
 */
export async function settleResetProgram(now = Date.now()): Promise<boolean> {
  const done = await settleFinishedProgram(await resetDb(), now);
  if (done) {
    await mirrorBlocklist();
    await mirrorSites();
  }
  return done !== null;
}

/** Starts a Reset program today, writing its Blocks and Schedule, then re-mirrors the Blocker. */
export async function startResetProgram(p: NewProgram): Promise<ResetProgram> {
  const program = await startProgram(await resetDb(), p, Date.now(), newId);
  await mirrorBlocklist();
  await mirrorSites();
  return program;
}

/** Marks today (or [date]) held or slipped; the first mark stands. Completes the program on its last day. */
export async function markResetDay(
  program: ResetProgram,
  result: DayResult,
  date = dayOf(Date.now()),
): Promise<boolean> {
  const marked = await markDay(await resetDb(), program, date, result, Date.now());
  // Marking the last day completes the program, which removes the rules it wrote.
  if (marked) {
    await mirrorBlocklist();
    await mirrorSites();
  }
  return marked;
}

/** Ends the program early; history stays. */
export async function endResetProgram(programId: string): Promise<void> {
  await abandonProgram(await resetDb(), programId, Date.now());
  await mirrorBlocklist();
  await mirrorSites(); // removes only the rules the program created
}

export async function saveUrge(u: NewUrge): Promise<Urge> {
  return logUrge(await resetDb(), u, Date.now(), newId);
}

export async function triggerList(): Promise<string[]> {
  return listTriggers(await resetDb());
}
