/** Append-only list: index + 1 is the schema version stored in PRAGMA user_version. */
export const MIGRATIONS: string[] = [
  `CREATE TABLE block_event (
    at_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    outcome TEXT NOT NULL,
    reason TEXT,
    PRIMARY KEY (at_millis, pkg)
  )`,
  // Rules (ticket #23). A Block is in at most one Group; rows carry updated_at for later sync-free edits.
  `CREATE TABLE app_group (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE block (
    pkg TEXT PRIMARY KEY NOT NULL,
    label TEXT,
    group_id TEXT REFERENCES app_group(id) ON DELETE SET NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Usage (ticket #23): raw Stays (pruned after 90 days) rolled into daily per-app totals.
  `CREATE TABLE stay (
    start_millis INTEGER NOT NULL,
    end_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    PRIMARY KEY (start_millis, pkg)
  );
  CREATE TABLE daily_usage (
    day TEXT NOT NULL,
    pkg TEXT NOT NULL,
    ms INTEGER NOT NULL,
    opens INTEGER NOT NULL,
    PRIMARY KEY (day, pkg)
  )`,
  // Focus Sessions (ticket #26): one row per finished session, keyed by start time so drains are idempotent.
  `CREATE TABLE focus_session (
    start_millis INTEGER PRIMARY KEY NOT NULL,
    mode TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    planned_ms INTEGER NOT NULL,
    actual_ms INTEGER NOT NULL,
    outcome TEXT NOT NULL
  )`,
  // Limits (ticket #24): a Daily Limit (minutes) or Open Limit (opens, optional minutes per open)
  // on one app or one Group.
  `CREATE TABLE limit_rule (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('minutes', 'opens')),
    value INTEGER NOT NULL CHECK (value > 0),
    per_open INTEGER,
    pkg TEXT,
    group_id TEXT REFERENCES app_group(id) ON DELETE CASCADE,
    updated_at INTEGER NOT NULL,
    CHECK ((pkg IS NULL) <> (group_id IS NULL))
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
