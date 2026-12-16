import * as SQLite from "expo-sqlite";

import Blocker from "../../modules/blocker";
import type { BlockEventRow } from "../block-events";
import { drainQueue } from "../drain";
import type { NudgeRow } from "../nudges";
import { newId } from "../uuid";
import { event, nudge } from "../wire";
import { insertBlockEventWithNote } from "./intent-note-store";
import { goBackEvent, recordEvent } from "../progress-events";
import { slipOnPass } from "./reset-store";
import { migrate } from "./migrations";
import { insertNudgeWithAward } from "./nudge-store";
import { sqlDb, sqlWriter } from "./sql-writer";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens the on-device database and runs migrations once. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  dbPromise ??= (async () => {
    const db = await SQLite.openDatabaseAsync("stillquest.db");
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

/** Runs [fn] in one SQLite transaction. */
export async function transaction(fn: () => Promise<void>): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(fn);
}

/** Called on app open: native event queue -> SQLite. */
export async function drainNativeEvents(): Promise<number> {
  const db = await getDb();
  const writer = sqlWriter(db);
  const rows = await drainQueue({
    read: () => Blocker.getBlockEvents(),
    remove: (n) => Blocker.removeBlockEvents(n),
    parse: event.parse,
    transaction,
    insert: async (e) => {
      await insertBlockEventWithNote(writer, e, newId, Date.now());
      if (e.outcome === "WENT_BACK") await recordEvent(sqlDb(db), goBackEvent(e));
      // Continuing past a block is a Pass; in a Reset program it counts as a slip (SPEC-v5).
      else await slipOnPass(sqlDb(db), e.pkg, e.atMillis);
    },
  });
  return rows.length;
}

/** Native Nudge queue -> SQLite, plus the XP bonus Award for responses that earned it. */
export async function drainNativeNudges(): Promise<number> {
  const db = await getDb();
  const writer = sqlWriter(db);
  const rows = await drainQueue({
    read: () => Blocker.getNudges(),
    remove: (n) => Blocker.removeNudges(n),
    parse: nudge.parse,
    transaction,
    insert: (n) => insertNudgeWithAward(writer, n, newId),
  });
  return rows.length;
}

export async function recentNudges(limit = 100): Promise<NudgeRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    at_millis: number;
    pkg: string;
    trigger_kind: NudgeRow["trigger"];
    outcome: NudgeRow["outcome"];
    bonus: number;
  }>("SELECT * FROM nudge ORDER BY at_millis DESC LIMIT ?", limit);
  return rows.map((r) => ({
    atMillis: r.at_millis,
    pkg: r.pkg,
    trigger: r.trigger_kind,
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

/** Every intent note, newest first (for the data export; local only). */
export async function loadIntentNotes(): Promise<
  { id: string; atMillis: number; pkg: string; note: string }[]
> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; at_millis: number; pkg: string; note: string }>(
    "SELECT id, at_millis, pkg, note FROM intent_note ORDER BY at_millis DESC",
  );
  return rows.map((r) => ({ id: r.id, atMillis: r.at_millis, pkg: r.pkg, note: r.note }));
}
