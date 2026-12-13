import * as SQLite from "expo-sqlite";

import Blocker from "../../modules/blocker";
import { drainBlockEvents, type BlockEventRow } from "../block-events";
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
