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
  startProgram,
  type NewProgram,
  type NewUrge,
  type ResetDb,
  type Urge,
} from "./reset-store";
import { sqlWriter } from "./sql-writer";

async function resetDb(): Promise<ResetDb> {
  const db = await getDb();
  return { ...sqlWriter(db), all: (sql, ...p) => db.getAllAsync(sql, ...p) };
}

/** App-facing Reset API: the functions of ./reset-store on the app database. */
export async function currentProgram(): Promise<{
  program: ResetProgram;
  days: ResetDay[];
} | null> {
  const db = await resetDb();
  const program = await activeProgram(db);
  return program ? { program, days: await programDays(db, program.id) } : null;
}

/** Starts a Reset program today. Blocker rules are written separately (ticket #77). */
export async function startResetProgram(p: NewProgram): Promise<ResetProgram> {
  return startProgram(await resetDb(), p, Date.now(), newId);
}

/** Marks today (or [date]) held or slipped; the first mark stands. Completes the program on its last day. */
export async function markResetDay(
  program: ResetProgram,
  result: DayResult,
  date = dayOf(Date.now()),
): Promise<boolean> {
  return markDay(await resetDb(), program, date, result, Date.now());
}

/** Ends the program early; history stays. */
export async function endResetProgram(programId: string): Promise<void> {
  await abandonProgram(await resetDb(), programId, Date.now());
}

export async function saveUrge(u: NewUrge): Promise<Urge> {
  return logUrge(await resetDb(), u, Date.now(), newId);
}

export async function triggerList(): Promise<string[]> {
  return listTriggers(await resetDb());
}
