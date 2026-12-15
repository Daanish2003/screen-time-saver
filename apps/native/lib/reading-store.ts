/**
 * Reading log (SPEC-v4 Craft, ticket #131): Books on a reading Habit. Pages or minutes log through
 * the Measurement path. One active Book per reading Habit; finished Books form a list. Insights
 * are books finished and weekly totals, per unit (never compared across units).
 */
import type { SqlDb } from "./db/sql-writer";
import { createHabit } from "./habit-store";
import {
  loadMeasurementEntries,
  loadMeasurements,
  logMeasurement,
  setMeasurement,
} from "./measurement-store";
import { weekStart } from "./progress";
import { newId as defaultId } from "./uuid";

export type ReadingUnit = "pages" | "minutes";
export type BookStatus = "active" | "finished";
export type BookResult = { ok: true } | { ok: false; error: string };

export interface Book {
  id: string;
  title: string;
  pageCount: number | null;
  status: BookStatus;
  habitId: string;
  finishedAt: number | null;
}

export interface BookInput {
  title: string;
  pageCount: number | null;
  unit: ReadingUnit;
}

export interface ReadingInsights {
  booksFinished: number;
  weekly: { weekStart: string; unit: string; total: number }[];
}

interface BookRow {
  id: string;
  title: string;
  page_count: number | null;
  status: Book["status"];
  habit_id: string;
  finished_at: number | null;
}

export async function loadBooks(db: SqlDb): Promise<Book[]> {
  const rows = (await db.all("SELECT * FROM book ORDER BY created_at, id")) as BookRow[];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    pageCount: r.page_count,
    status: r.status,
    habitId: r.habit_id,
    finishedAt: r.finished_at,
  }));
}

const habitName = (unit: ReadingUnit) => `Read ${unit}`;

/** The unarchived reading Habit for [unit], created in Craft with its Measurement if missing. */
async function ensureReadingHabit(
  db: SqlDb,
  unit: ReadingUnit,
  now: number,
  newId: () => string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const rows = (await db.all(
    "SELECT id FROM habit WHERE name = ? AND archived_at IS NULL ORDER BY created_at LIMIT 1",
    habitName(unit),
  )) as { id: string }[];
  if (rows[0]) return { ok: true, id: rows[0].id };
  const made = await createHabit(
    db,
    {
      name: habitName(unit),
      starter: "Read one page",
      full: unit === "pages" ? "Read your pages" : "Read your minutes",
      activeDays: "1234567",
      cue: { kind: "none" },
      areaId: "craft",
    },
    now,
    newId,
  );
  if (!made.ok) return made;
  const m = await setMeasurement(
    db,
    made.id,
    { unit, cadence: "daily", direction: "up", target: null },
    now,
  );
  if (!m.ok) return m;
  return { ok: true, id: made.id };
}

export async function addBook(
  db: SqlDb,
  input: BookInput,
  now: number,
  newId: () => string = defaultId,
): Promise<BookResult> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Give the Book a title." };
  if (input.pageCount !== null && (!Number.isInteger(input.pageCount) || input.pageCount <= 0)) {
    return { ok: false, error: "Pages must be a whole number above zero, or left empty." };
  }
  const habit = await ensureReadingHabit(db, input.unit, now, newId);
  if (!habit.ok) return habit;
  const active = (await db.all(
    "SELECT 1 AS x FROM book WHERE habit_id = ? AND status = 'active'",
    habit.id,
  )) as unknown[];
  if (active.length > 0) {
    return { ok: false, error: "You are already reading a Book here. Finish it first." };
  }
  await db.run(
    `INSERT INTO book (id, title, page_count, status, habit_id, finished_at, created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, NULL, ?, ?)`,
    newId(),
    title,
    input.pageCount,
    habit.id,
    now,
    now,
  );
  return { ok: true };
}

export async function finishBook(db: SqlDb, id: string, now: number): Promise<void> {
  await db.run(
    "UPDATE book SET status = 'finished', finished_at = ?, updated_at = ? WHERE id = ? AND status = 'active'",
    now,
    now,
    id,
  );
}

/** Logs pages or minutes read on [day] (today or up to 7 days back) through the Measurement path. */
export async function logReading(
  db: SqlDb,
  bookId: string,
  value: number,
  day: string,
  now: number,
): Promise<void> {
  const book = (await loadBooks(db)).find((b) => b.id === bookId);
  if (!book) throw new Error("That Book no longer exists.");
  await logMeasurement(db, book.habitId, value, day, now);
}

/** Books finished and weekly totals of pages or minutes read. */
export async function readingInsights(db: SqlDb): Promise<ReadingInsights> {
  const books = await loadBooks(db);
  const units = new Map((await loadMeasurements(db)).map((m) => [m.habitId, m.unit]));
  const habits = new Set(books.map((b) => b.habitId));
  const totals = new Map<string, { weekStart: string; unit: string; total: number }>();
  for (const e of await loadMeasurementEntries(db)) {
    if (!habits.has(e.habitId)) continue;
    const unit = units.get(e.habitId) ?? "";
    const w = weekStart(e.day);
    const key = `${w}|${unit}`;
    const t = totals.get(key) ?? { weekStart: w, unit, total: 0 };
    t.total += e.value;
    totals.set(key, t);
  }
  return {
    booksFinished: books.filter((b) => b.status === "finished").length,
    weekly: [...totals.values()].sort(
      (a, b) => a.weekStart.localeCompare(b.weekStart) || a.unit.localeCompare(b.unit),
    ),
  };
}
