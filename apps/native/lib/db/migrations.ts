/** Append-only list: index + 1 is the schema version stored in PRAGMA user_version. */
export const MIGRATIONS: string[] = [
  `CREATE TABLE block_event (
    at_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    outcome TEXT NOT NULL,
    reason TEXT,
    PRIMARY KEY (at_millis, pkg)
  )`,
];

/** The slice of a SQLite connection that migrations need (adapted from expo-sqlite in ./index). */
export interface MigratableDb {
  getUserVersion(): Promise<number>;
  setUserVersion(version: number): Promise<void>;
  exec(sql: string): Promise<void>;
}

export async function migrate(db: MigratableDb, migrations: string[] = MIGRATIONS): Promise<void> {
  const current = await db.getUserVersion();
  for (let i = current; i < migrations.length; i++) {
    await db.exec(migrations[i]);
    await db.setUserVersion(i + 1);
  }
}
