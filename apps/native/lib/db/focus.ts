import Blocker from "../../modules/blocker";
import { drainQueue } from "../drain";
import type { SessionRecordRow } from "../focus";
import { logFocusSession } from "../craft-people-money";
import { recordEvent, sessionFinishedEvent } from "../progress-events";
import { sessionRecord } from "../wire";
import { getDb, transaction } from "./index";
import { sqlDb } from "./sql-writer";

const LABEL_KEY = "focus.pending_label";

async function pendingLabel(db: Awaited<ReturnType<typeof getDb>>) {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM setting WHERE key = ?",
    LABEL_KEY,
  );
  if (!row) return null;
  const [habitId, at] = row.value.split("|");
  return habitId ? { habitId, setAt: Number(at) || 0 } : null;
}

/** Labels the next Focus Session with a Habit (or clears the label with null). */
export async function setFocusLabel(habitId: string | null, now = Date.now()): Promise<void> {
  const db = await getDb();
  if (!habitId) return void (await db.runAsync("DELETE FROM setting WHERE key = ?", LABEL_KEY));
  await db.runAsync(
    "INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    LABEL_KEY,
    `${habitId}|${now}`,
  );
}

/** Native session outcomes -> SQLite. Safe to call often: inserts are keyed by start time. */
export async function drainSessionOutcomes(): Promise<number> {
  const db = await getDb();
  const rows = await drainQueue({
    read: () => Blocker.getSessionRecords(),
    remove: (n) => Blocker.removeSessionRecords(n),
    parse: sessionRecord.parse,
    transaction,
    insert: async (r) => {
      const label = await pendingLabel(db);
      // The label applies to a session started after the owner chose it.
      const habitId = label && r.startMillis >= label.setAt - 5000 ? label.habitId : null;
      await logFocusSession(sqlDb(db), r, habitId, Date.now());
      if (habitId) await db.runAsync("DELETE FROM setting WHERE key = ?", LABEL_KEY);
      if (r.outcome === "COMPLETED") await recordEvent(sqlDb(db), sessionFinishedEvent(r));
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
