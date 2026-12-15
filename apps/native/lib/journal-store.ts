/**
 * Journal persistence (SPEC-v4 section 7). Entry text lives only in journal_entry and is read only
 * by the Journal screen and the opt-in export: nothing here feeds notifications, widgets or
 * Insights. Saving logs the built-in "Write today's entry" Habit through logHabit, the same path
 * as any Habit.
 */
import type { SqlDb } from "./db/sql-writer";
import { logHabit } from "./habit-store";
import {
  JOURNAL_HABIT_ID,
  normalizeEntry,
  validateEntry,
  type JournalEntry,
  type JournalInput,
} from "./journal";
import { recordEvent } from "./progress-events";
import { dayOf } from "./usage";

export type JournalResult = { ok: true } | { ok: false; error: string };

/** Setting keys that are never exported (see data-export). */
export const JOURNAL_LOCK_KEY = "journal_lock";
export const JOURNAL_EXPORT_KEY = "export_include_journal";

interface Row {
  day: string;
  went_well: string;
  was_hard: string;
  will_change: string;
  body: string;
  tag: string | null;
  created_at: number;
  updated_at: number;
}

const toEntry = (r: Row): JournalEntry => ({
  day: r.day,
  wentWell: r.went_well,
  wasHard: r.was_hard,
  willChange: r.will_change,
  text: r.body,
  tag: r.tag,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export async function loadEntries(db: SqlDb): Promise<JournalEntry[]> {
  return ((await db.all("SELECT * FROM journal_entry ORDER BY day DESC")) as Row[]).map(toEntry);
}

export async function getEntry(db: SqlDb, day: string): Promise<JournalEntry | null> {
  const rows = (await db.all("SELECT * FROM journal_entry WHERE day = ?", day)) as Row[];
  return rows[0] ? toEntry(rows[0]) : null;
}

/** Creates the built-in Habit once an Identity exists. Never counts toward the 7-Habit cap. */
export async function ensureJournalHabit(db: SqlDb, now: number): Promise<boolean> {
  if (
    ((await db.all("SELECT 1 AS x FROM habit WHERE id = ?", JOURNAL_HABIT_ID)) as unknown[]).length
  ) {
    return true;
  }
  if (((await db.all("SELECT 1 AS x FROM identity WHERE id = 1")) as unknown[]).length === 0) {
    return false;
  }
  await db.run(
    `INSERT INTO habit (id, name, identity_id, cue_kind, cue_value, starter, full_version,
       active_days, reward_note, archived_at, created_at, updated_at, area_id)
     VALUES (?, ?, 1, 'none', NULL, ?, ?, '1234567', NULL, NULL, ?, ?, 'mind')`,
    JOURNAL_HABIT_ID,
    "Write today's entry",
    "Write one sentence",
    "Write today's entry",
    now,
    now,
  );
  return true;
}

/**
 * Saves today's entry (one per day; a second save edits it) and logs the Journal Habit at Starter
 * level. Either a prompt answer or free text is enough.
 */
export async function saveEntry(
  db: SqlDb,
  input: JournalInput,
  now: number,
): Promise<JournalResult> {
  const error = validateEntry(input);
  if (error) return { ok: false, error };
  const e = normalizeEntry(input);
  const day = dayOf(now);
  await db.run(
    `INSERT INTO journal_entry (day, went_well, was_hard, will_change, body, tag, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET went_well = excluded.went_well, was_hard = excluded.was_hard,
       will_change = excluded.will_change, body = excluded.body, tag = excluded.tag,
       updated_at = excluded.updated_at`,
    day,
    e.wentWell,
    e.wasHard,
    e.willChange,
    e.text,
    input.tag ?? null,
    now,
    now,
  );
  if (await ensureJournalHabit(db, now)) await logHabit(db, JOURNAL_HABIT_ID, "starter", now);
  await recordEvent(db, {
    type: "journal.entry",
    source: "journal",
    sourceId: `journal:${day}`,
    atMillis: now,
    area: "mind",
  });
  return { ok: true };
}

// ---- settings --------------------------------------------------------------------------------

async function flag(db: SqlDb, key: string): Promise<boolean> {
  const rows = (await db.all("SELECT value FROM setting WHERE key = ?", key)) as {
    value: string;
  }[];
  return rows[0]?.value === "1";
}

const setFlag = (db: SqlDb, key: string, on: boolean) =>
  db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", key, on ? "1" : "0");

export const isJournalLocked = (db: SqlDb) => flag(db, JOURNAL_LOCK_KEY);
export const setJournalLocked = (db: SqlDb, on: boolean) => setFlag(db, JOURNAL_LOCK_KEY, on);
export const includeJournalInExport = (db: SqlDb) => flag(db, JOURNAL_EXPORT_KEY);
export const setIncludeJournalInExport = (db: SqlDb, on: boolean) =>
  setFlag(db, JOURNAL_EXPORT_KEY, on);
