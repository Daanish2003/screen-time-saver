import { mirrorStreakSoon } from "./streak";
import Blocker from "../../modules/blocker";
import { newId } from "../uuid";
import { drainQueue } from "../drain";
import { daysFromString, daysToString, scheduleLines, type ScheduleRow } from "../schedules";
import { pauseRecord } from "../wire";
import { getDb, transaction } from "./index";

export async function loadSchedules(): Promise<ScheduleRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    days: string;
    start_min: number;
    end_min: number;
    mode: "FOCUS" | "BEAST";
    pkg: string | null;
    group_id: string | null;
    enabled: number;
  }>("SELECT * FROM schedule ORDER BY start_min, id");
  return rows.map((r) => ({
    id: r.id,
    days: daysFromString(r.days),
    startMin: r.start_min,
    endMin: r.end_min,
    mode: r.mode,
    pkg: r.pkg,
    groupId: r.group_id,
    enabled: r.enabled === 1,
  }));
}

/** Schedules with Group members resolved; the service enforces them even with the app closed. */
export async function mirrorSchedules() {
  const db = await getDb();
  const blocks = await db.getAllAsync<{ pkg: string; group_id: string | null }>(
    "SELECT pkg, group_id FROM block",
  );
  const sites = await db.getAllAsync<{ domain: string; group_id: string | null }>(
    "SELECT domain, group_id FROM site",
  );
  Blocker.setSchedules(
    scheduleLines(await loadSchedules(), [
      ...blocks.map((b) => ({ pkg: b.pkg, groupId: b.group_id })),
      // A Schedule's pkg is a package or a Site domain, so a Group's Sites resolve like its apps.
      ...sites.map((s) => ({ pkg: s.domain, groupId: s.group_id })),
    ]),
  );
}

export async function addSchedule(s: Omit<ScheduleRow, "id" | "enabled">) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO schedule (id, days, start_min, end_min, mode, pkg, group_id, enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    newId(),
    daysToString(s.days),
    s.startMin,
    s.endMin,
    s.mode,
    s.pkg,
    s.groupId,
    Date.now(),
  );
  await mirrorSchedules();
}

export async function setScheduleEnabled(id: string, enabled: boolean) {
  const db = await getDb();
  await db.runAsync(
    "UPDATE schedule SET enabled = ?, updated_at = ? WHERE id = ?",
    enabled ? 1 : 0,
    Date.now(),
    id,
  );
  await mirrorSchedules();
}

export async function deleteSchedule(id: string) {
  const db = await getDb();
  await db.runAsync("DELETE FROM schedule WHERE id = ?", id);
  await mirrorSchedules();
}

/** Finished Pause periods from the service into SQLite; inserts are keyed by start time. */
export async function drainPausePeriods(): Promise<number> {
  const db = await getDb();
  const rows = await drainQueue({
    read: () => Blocker.getPauseRecords(),
    remove: (n) => Blocker.removePauseRecords(n),
    parse: pauseRecord.parse,
    transaction,
    insert: async (r) => {
      await db.runAsync(
        `INSERT INTO pause_period (start_millis, end_millis) VALUES (?, ?)
         ON CONFLICT(start_millis) DO UPDATE SET end_millis = excluded.end_millis`,
        r.startMillis,
        r.endMillis,
      );
    },
  });
  if (rows.length > 0) mirrorStreakSoon(); // paused days are skipped by the Streak
  return rows.length;
}

/** Records an open Pause period (end_millis NULL) so Streaks can skip paused days while it is on. */
export async function recordPauseStart(startMillis: number) {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR IGNORE INTO pause_period (start_millis, end_millis) VALUES (?, NULL)",
    startMillis,
  );
  mirrorStreakSoon();
}
