import Blocker from "../../modules/blocker";
import { drainSessionRecords, type SessionRecordRow } from "../focus";
import { getDb } from "./index";

/** Native session outcomes -> SQLite. Safe to call often: inserts are keyed by start time. */
export async function drainSessionOutcomes(): Promise<number> {
  const db = await getDb();
  return drainSessionRecords(Blocker, {
    insert: async (r) => {
      await db.runAsync(
        `INSERT OR IGNORE INTO focus_session (start_millis, mode, source, planned_ms, actual_ms, outcome)
         VALUES (?, ?, 'manual', ?, ?, ?)`,
        r.startMillis,
        r.mode,
        r.plannedMillis,
        r.actualMillis,
        r.outcome,
      );
    },
  });
}

export async function recentSessions(limit = 20): Promise<SessionRecordRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    start_millis: number;
    mode: SessionRecordRow["mode"];
    planned_ms: number;
    actual_ms: number;
    outcome: SessionRecordRow["outcome"];
  }>("SELECT * FROM focus_session ORDER BY start_millis DESC LIMIT ?", limit);
  return rows.map((r) => ({
    startMillis: r.start_millis,
    mode: r.mode,
    plannedMillis: r.planned_ms,
    actualMillis: r.actual_ms,
    outcome: r.outcome,
  }));
}
