import type { PausePeriod } from "../progress";
import { getDb } from "./index";

/**
 * Seam for Pause periods (ticket #25 owns the table and writes). Reads `pause_period`
 * (start_millis, end_millis NULL while on) if that table exists, else reports none, so the
 * Streak works before #25 merges. Adjust the names here if #25 chose different columns.
 */
export async function loadPausePeriods(): Promise<PausePeriod[]> {
  const db = await getDb();
  const t = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pause_period'",
  );
  if (!t) return [];
  const rows = await db.getAllAsync<{ start_millis: number; end_millis: number | null }>(
    "SELECT start_millis, end_millis FROM pause_period",
  );
  return rows.map((r) => ({ startMillis: r.start_millis, endMillis: r.end_millis }));
}
