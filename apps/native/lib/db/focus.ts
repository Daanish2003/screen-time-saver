import Blocker from "../../modules/blocker";
import { drainQueue } from "../drain";
import type { SessionRecordRow } from "../focus";
import { recordEvent, sessionFinishedEvent } from "../progress-events";
import { sessionRecord } from "../wire";
import { getDb, transaction } from "./index";
import { sqlWriter } from "./sql-writer";

/** Native session outcomes -> SQLite. Safe to call often: inserts are keyed by start time. */
export async function drainSessionOutcomes(): Promise<number> {
  const db = await getDb();
  const rows = await drainQueue({
    read: () => Blocker.getSessionRecords(),
    remove: (n) => Blocker.removeSessionRecords(n),
    parse: sessionRecord.parse,
    transaction,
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
      if (r.outcome === "COMPLETED") await recordEvent(sqlWriter(db), sessionFinishedEvent(r));
    },
  });
  return rows.length;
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
