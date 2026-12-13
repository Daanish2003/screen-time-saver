import * as SQLite from "expo-sqlite";

import Blocker from "../../modules/blocker";
import { drainBlockEvents, type BlockEventRow } from "../block-events";
import { drainNudges, nudgeAward, type NudgeRow } from "../nudges";
import { newId } from "../uuid";
import { migrate } from "./migrations";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens the on-device database and runs migrations once. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  dbPromise ??= (async () => {
    const db = await SQLite.openDatabaseAsync("screen-time-saver.db");
    await migrate({
      getUserVersion: async () =>
        (await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ??
        0,
      setUserVersion: (v) => db.execAsync(`PRAGMA user_version = ${Number(v)}`),
      exec: (sql) => db.execAsync(sql),
    });
    return db;
  })();
  return dbPromise;
}

/** Called on app open: native event queue -> SQLite. */
export async function drainNativeEvents(): Promise<number> {
  const db = await getDb();
  return drainBlockEvents(Blocker, {
    insert: async (e) => {
      await db.runAsync(
        "INSERT OR IGNORE INTO block_event (at_millis, pkg, outcome, reason) VALUES (?, ?, ?, ?)",
        e.atMillis,
        e.pkg,
        e.outcome,
        e.reason,
      );
    },
  });
}

/** Native Nudge queue -> SQLite, plus the XP bonus Award for responses that earned it. */
export async function drainNativeNudges(): Promise<number> {
  const db = await getDb();
  return drainNudges(Blocker, {
    insert: async (n) => {
      await db.runAsync(
        "INSERT OR IGNORE INTO nudge (at_millis, pkg, trigger, outcome, bonus) VALUES (?, ?, ?, ?, ?)",
        n.atMillis,
        n.pkg,
        n.trigger,
        n.outcome,
        n.bonus ? 1 : 0,
      );
      const a = nudgeAward(n);
      if (a) {
        await db.runAsync(
          "INSERT OR IGNORE INTO award (id, at_millis, xp, points, reason, source_id) VALUES (?, ?, ?, ?, ?, ?)",
          newId(),
          n.atMillis,
          a.xp,
          a.points,
          a.reason,
          a.sourceId,
        );
      }
    },
  });
}

export async function recentNudges(limit = 100): Promise<NudgeRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    at_millis: number;
    pkg: string;
    trigger: NudgeRow["trigger"];
    outcome: NudgeRow["outcome"];
    bonus: number;
  }>("SELECT * FROM nudge ORDER BY at_millis DESC LIMIT ?", limit);
  return rows.map((r) => ({
    atMillis: r.at_millis,
    pkg: r.pkg,
    trigger: r.trigger,
    outcome: r.outcome,
    bonus: r.bonus === 1,
  }));
}

export async function recentBlockEvents(limit = 100): Promise<BlockEventRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    at_millis: number;
    pkg: string;
    outcome: BlockEventRow["outcome"];
    reason: string | null;
  }>("SELECT * FROM block_event ORDER BY at_millis DESC LIMIT ?", limit);
  return rows.map((r) => ({
    atMillis: r.at_millis,
    pkg: r.pkg,
    outcome: r.outcome,
    reason: r.reason,
  }));
}
