/** Local data export and import (ticket #64): every table in one versioned JSON file. */

export const EXPORT_FORMAT_VERSION = 1;
const APP_ID = "levelup";
/** Exports made before the rename (the app was called Stillquest) still import. */
const LEGACY_APP_ID = "stillquest";

/** The slice of a SQLite connection the export needs (adapted from expo-sqlite, or node:sqlite in tests). */
export interface ExportDb {
  all(sql: string, ...params: unknown[]): Promise<Record<string, unknown>[]>;
  run(sql: string, ...params: unknown[]): Promise<void>;
  exec(sql: string): Promise<void>;
}

/**
 * How a row from the file merges into an existing database:
 * - ignore: immutable or append-only rows; an existing row with the same key stays.
 * - updated: a row with updated_at; the newer one wins.
 * - replace: mutable rows without updated_at; the imported row wins.
 */
type Merge = "ignore" | "updated" | "replace";
interface ExportTable {
  name: string;
  key: string[];
  merge: Merge;
}

/** Parents before children (foreign keys). A test fails if a migrated table is missing here. */
export const EXPORT_TABLES: ExportTable[] = [
  { name: "app_group", key: ["id"], merge: "updated" },
  { name: "block", key: ["pkg"], merge: "updated" },
  { name: "limit_rule", key: ["id"], merge: "updated" },
  { name: "schedule", key: ["id"], merge: "updated" },
  { name: "block_event", key: ["at_millis", "pkg"], merge: "ignore" },
  { name: "stay", key: ["start_millis", "pkg"], merge: "ignore" },
  { name: "daily_usage", key: ["day", "pkg"], merge: "ignore" },
  { name: "focus_session", key: ["start_millis"], merge: "ignore" },
  { name: "award", key: ["id"], merge: "ignore" },
  { name: "badge_unlocked", key: ["badge_id"], merge: "ignore" },
  { name: "reward", key: ["id"], merge: "replace" },
  { name: "pause_period", key: ["start_millis"], merge: "replace" },
  { name: "nudge", key: ["at_millis", "pkg"], merge: "ignore" },
  { name: "setting", key: ["key"], merge: "replace" },
  { name: "boss_progress", key: ["id"], merge: "updated" },
  { name: "intent_note", key: ["id"], merge: "updated" },
  { name: "progress_event", key: ["type", "source_id"], merge: "ignore" },
  { name: "reset_program", key: ["id"], merge: "updated" },
  { name: "reset_day", key: ["program_id", "date"], merge: "replace" },
  {
    name: "reset_created",
    key: ["program_id", "kind", "ref"],
    merge: "ignore",
  },
  { name: "urge", key: ["id"], merge: "ignore" },
  { name: "urge_trigger", key: ["name"], merge: "ignore" },
  { name: "identity", key: ["id"], merge: "updated" },
  { name: "area", key: ["id"], merge: "updated" },
  { name: "habit", key: ["id"], merge: "updated" },
  { name: "habit_log", key: ["habit_id", "day"], merge: "replace" },
  { name: "measurement", key: ["habit_id"], merge: "updated" },
  { name: "measurement_entry", key: ["habit_id", "day"], merge: "replace" },
  { name: "project", key: ["id"], merge: "updated" },
  { name: "block_gate", key: ["pkg"], merge: "replace" },
  { name: "weekly_review", key: ["week_start"], merge: "updated" },
  {
    name: "weekly_review_choice",
    key: ["week_start", "habit_id"],
    merge: "replace",
  },
  { name: "habit_reminder", key: ["habit_id"], merge: "updated" },
  { name: "goal", key: ["id"], merge: "updated" },
  { name: "goal_milestone", key: ["id"], merge: "replace" },
  { name: "goal_habit", key: ["goal_id", "habit_id"], merge: "ignore" },
  { name: "mood_checkin", key: ["id"], merge: "ignore" },
  { name: "sleep_log", key: ["day"], merge: "updated" },
  { name: "reach_out_name", key: ["id"], merge: "replace" },
  { name: "journal_entry", key: ["day"], merge: "updated" },
  { name: "habit_prompt_set", key: ["habit_id"], merge: "replace" },
  { name: "journal_reflection", key: ["id"], merge: "ignore" },
  { name: "life_wheel_rating", key: ["month", "area_id"], merge: "replace" },
  { name: "monthly_review", key: ["month"], merge: "updated" },
  { name: "yearly_focus", key: ["year"], merge: "updated" },
  { name: "book", key: ["id"], merge: "updated" },
  { name: "workout_entry", key: ["habit_id", "day"], merge: "replace" },
];

/** Left out of an export unless the owner switched the journal on (SPEC-v4 section 7). */
const JOURNAL_TABLES = new Set(["journal_entry", "journal_reflection"]);
/** Settings that never leave the device: the journal lock and the include-journal switch itself. */
const LOCAL_ONLY_SETTINGS = new Set(["journal_lock", "export_include_journal"]);
const isLocalOnly = (table: string, row: Record<string, unknown>) =>
  table === "setting" && LOCAL_ONLY_SETTINGS.has(String(row.key));

export class ImportError extends Error {}

async function columnsOf(db: ExportDb, table: string): Promise<string[]> {
  return (await db.all(`PRAGMA table_info(${table})`)).map((c) => String(c.name));
}

export interface ExportOptions {
  /** Defaults to the owner's "include journal" setting. */
  includeJournal?: boolean;
}

export async function exportData(
  db: ExportDb,
  now = Date.now(),
  opts: ExportOptions = {},
): Promise<string> {
  const includeJournal =
    opts.includeJournal ??
    (await db.all("SELECT value FROM setting WHERE key = 'export_include_journal'"))[0]?.value ===
      "1";
  const tables: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) {
    if (JOURNAL_TABLES.has(t.name) && !includeJournal) continue;
    tables[t.name] = (await db.all(`SELECT * FROM ${t.name}`)).filter(
      (r) => !isLocalOnly(t.name, r),
    );
  }
  return JSON.stringify({
    app: APP_ID,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: now,
    tables,
  });
}

function isScalar(v: unknown) {
  return v === null || typeof v === "string" || typeof v === "number";
}

/** Parses and fully validates the file; throws ImportError before anything is written. */
async function parse(db: ExportDb, text: string) {
  let file: any;
  try {
    file = JSON.parse(text);
  } catch {
    throw new ImportError("This is not a Levelup export file.");
  }
  if (
    !file ||
    (file.app !== APP_ID && file.app !== LEGACY_APP_ID) ||
    !Number.isInteger(file.formatVersion) ||
    !file.tables ||
    typeof file.tables !== "object"
  ) {
    throw new ImportError("This is not a Levelup export file.");
  }
  if (file.formatVersion > EXPORT_FORMAT_VERSION) {
    throw new ImportError(
      "This file comes from a newer version of Levelup. Update the app first.",
    );
  }
  if (file.formatVersion < 1) throw new ImportError("This is not a Levelup export file.");
  const known = new Set(EXPORT_TABLES.map((t) => t.name));
  for (const name of Object.keys(file.tables)) {
    if (!known.has(name)) throw new ImportError(`Unknown table in file: ${name}.`);
  }
  const plan: {
    table: ExportTable;
    columns: string[];
    rows: Record<string, unknown>[];
  }[] = [];
  for (const table of EXPORT_TABLES) {
    const rows = file.tables[table.name];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) throw new ImportError(`Table ${table.name} is malformed.`);
    const columns = await columnsOf(db, table.name);
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        throw new ImportError(`Table ${table.name} has a malformed row.`);
      }
      for (const [col, v] of Object.entries(row)) {
        if (!columns.includes(col)) throw new ImportError(`Unknown column ${table.name}.${col}.`);
        if (!isScalar(v)) throw new ImportError(`Bad value in ${table.name}.${col}.`);
      }
      for (const k of table.key) {
        if (!(k in row)) throw new ImportError(`Row in ${table.name} is missing ${k}.`);
      }
    }
    plan.push({ table, columns, rows });
  }
  return plan;
}

/**
 * Import with the owner's say and a safety net: validates first (a newer or bad file is refused
 * before anything else), asks `confirm`, saves a backup export of the current data via
 * `saveBackup` (a failure aborts), then merges.
 */
export async function importWithBackup(
  db: ExportDb,
  text: string,
  io: {
    confirm: () => Promise<boolean>;
    saveBackup: (backupText: string) => Promise<void>;
  },
): Promise<"imported" | "cancelled"> {
  await parse(db, text);
  if (!(await io.confirm())) return "cancelled";
  // The backup stays in the app's private storage, so it keeps the journal.
  await io.saveBackup(await exportData(db, Date.now(), { includeJournal: true }));
  await importData(db, text);
  return "imported";
}

/** Merges the file into the database in one transaction; any failure leaves it untouched. */
export async function importData(db: ExportDb, text: string): Promise<void> {
  const plan = await parse(db, text);
  await db.exec("BEGIN");
  try {
    for (const { table, columns, rows } of plan) {
      for (const row of rows) {
        if (isLocalOnly(table.name, row)) continue;
        const cols = columns.filter((c) => c in row);
        const verb = table.merge === "replace" ? "OR REPLACE" : "OR IGNORE";
        const sql = `INSERT ${verb} INTO ${table.name} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`;
        const params = cols.map((c) => row[c]);
        if (table.merge === "updated") {
          const set = cols.filter((c) => !table.key.includes(c)).map((c) => `${c}=excluded.${c}`);
          await db.run(
            `${sql} ON CONFLICT(${table.key.join(",")}) DO UPDATE SET ${set.join(",")} WHERE excluded.updated_at > ${table.name}.updated_at`,
            ...params,
          );
        } else {
          await db.run(sql, ...params);
        }
      }
    }
    await db.exec("COMMIT");
  } catch (e) {
    await db.exec("ROLLBACK").catch(() => {});
    throw e;
  }
}
