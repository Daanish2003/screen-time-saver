import type { PlanPick } from "./daily-plan";
import type { SqlDb } from "./db/sql-writer";

const ENABLED_KEY = "dailyPlanEnabled";
const PLAN_KEY = "dailyPlan";

async function read(db: SqlDb, key: string): Promise<string | null> {
  const rows = (await db.all("SELECT value FROM setting WHERE key = ?", key)) as {
    value: string;
  }[];
  return rows[0]?.value ?? null;
}

const write = (db: SqlDb, key: string, value: string) =>
  db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", key, value);

export async function isDailyPlanEnabled(db: SqlDb): Promise<boolean> {
  return (await read(db, ENABLED_KEY)) === "1";
}

export const setDailyPlanEnabled = (db: SqlDb, on: boolean) =>
  write(db, ENABLED_KEY, on ? "1" : "0");

/** The picks for [day]; a plan made on another day is gone. */
export async function loadPlan(db: SqlDb, day: string): Promise<PlanPick[]> {
  try {
    const raw = await read(db, PLAN_KEY);
    const v = raw ? (JSON.parse(raw) as { day: string; picks: PlanPick[] }) : null;
    return v && v.day === day && Array.isArray(v.picks) ? v.picks : [];
  } catch {
    return [];
  }
}

export const savePlan = (db: SqlDb, day: string, picks: PlanPick[]) =>
  write(db, PLAN_KEY, JSON.stringify({ day, picks }));
