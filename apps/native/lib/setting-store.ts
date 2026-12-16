/** Key/value `setting` rows, shared by the stores that keep a flag, an id or a day there. */
import type { SqlDb } from "./db/sql-writer";

export async function getSetting(db: SqlDb, key: string): Promise<string | null> {
  const rows = (await db.all("SELECT value FROM setting WHERE key = ?", key)) as {
    value: string;
  }[];
  return rows[0]?.value ?? null;
}

export const putSetting = (db: SqlDb, key: string, value: string) =>
  db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", key, value);
