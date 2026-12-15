// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { exportData, importData, type ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { loadHabitLogs, loadHabits, setIdentity } from "./habit-store";
import { loadMeasurements } from "./measurement-store";
import { addBook, finishBook, loadBooks, logReading, readingInsights } from "./reading-store";

const at = (day: string) => new Date(`${day}T20:00:00`).getTime();
const NOW = at("2026-12-16"); // a Wednesday

function fresh() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb & ExportDb = {
    run: async (sql: string, ...p: any[]) => void raw.prepare(sql).run(...p),
    all: async (sql: string, ...p: any[]) => raw.prepare(sql).all(...p),
    exec: async (sql) => void raw.exec(sql),
  };
  return db;
}

let db: ReturnType<typeof fresh>;
let n = 0;
const ids = () => `id${++n}`;
beforeEach(async () => {
  db = fresh();
  n = 0;
  await setIdentity(db, "I read", 1);
});

const pages = (title = "Dune", total: number | null = 400) => ({
  title,
  pageCount: total,
  unit: "pages" as const,
});

describe("Books", () => {
  it("adds a Book on a reading Habit in Craft with a pages Measurement", async () => {
    expect((await addBook(db, pages(), NOW, ids)).ok).toBe(true);
    const [b] = await loadBooks(db);
    expect(b).toMatchObject({ title: "Dune", pageCount: 400, status: "active" });
    const habit = (await loadHabits(db)).find((h) => h.id === b.habitId)!;
    expect(habit.areaId).toBe("craft");
    expect((await loadMeasurements(db))[0]).toMatchObject({ habitId: b.habitId, unit: "pages" });
  });

  it("page count is optional but must be positive when given; title is required", async () => {
    expect((await addBook(db, pages("Dune", null), NOW, ids)).ok).toBe(true);
    expect((await addBook(db, pages(" "), NOW, ids)).ok).toBe(false);
    expect((await addBook(db, pages("X", 0), NOW, ids)).ok).toBe(false);
  });

  it("allows only one active Book per reading Habit; finishing frees it", async () => {
    await addBook(db, pages("A"), NOW, ids);
    expect(await addBook(db, pages("B"), NOW, ids)).toMatchObject({ ok: false });
    const [a] = await loadBooks(db);
    await finishBook(db, a.id, NOW);
    expect((await addBook(db, pages("B"), NOW, ids)).ok).toBe(true);
    const books = await loadBooks(db);
    expect(books.filter((b) => b.status === "finished").map((b) => b.title)).toEqual(["A"]);
    expect(books.find((b) => b.title === "B")!.habitId).toBe(a.habitId);
  });

  it("a minutes Book uses its own reading Habit, so it may be active beside a pages Book", async () => {
    await addBook(db, pages("A"), NOW, ids);
    expect((await addBook(db, { ...pages("B"), unit: "minutes" }, NOW, ids)).ok).toBe(true);
    const [a, b] = await loadBooks(db);
    expect(a.habitId).not.toBe(b.habitId);
  });

  it("logs pages or minutes through the Measurement path", async () => {
    await addBook(db, pages(), NOW, ids);
    const [b] = await loadBooks(db);
    await logReading(db, b.id, 12, "2026-12-16", NOW);
    expect(await loadHabitLogs(db)).toMatchObject([
      { habitId: b.habitId, day: "2026-12-16", level: "starter" },
    ]);
  });
});

describe("Reading insights", () => {
  it("shows books finished and weekly totals per unit", async () => {
    await addBook(db, pages("A"), NOW, ids);
    await addBook(db, { ...pages("M"), unit: "minutes" }, NOW, ids);
    const [a, m] = await loadBooks(db);
    for (const [d, v] of [
      ["2026-12-09", 10],
      ["2026-12-10", 20],
      ["2026-12-16", 5],
    ] as const) {
      await logReading(db, a.id, v, d, at(d));
    }
    await logReading(db, m.id, 30, "2026-12-16", NOW);
    await finishBook(db, a.id, NOW);
    const i = await readingInsights(db);
    expect(i.booksFinished).toBe(1);
    expect(i.weekly).toEqual([
      { weekStart: "2026-12-07", unit: "pages", total: 30 },
      { weekStart: "2026-12-14", unit: "minutes", total: 30 },
      { weekStart: "2026-12-14", unit: "pages", total: 5 },
    ]);
  });
});

describe("Books export and import", () => {
  it("round-trips Books with status and Habit links", async () => {
    await addBook(db, pages(), NOW, ids);
    const [b] = await loadBooks(db);
    await logReading(db, b.id, 25, "2026-12-16", NOW);
    await finishBook(db, b.id, NOW + 5);
    const text = await exportData(db, 1);
    const other = fresh();
    await importData(other, text);
    expect(await loadBooks(other)).toEqual(await loadBooks(db));
    expect((await loadBooks(other))[0].status).toBe("finished");
    expect((await readingInsights(other)).booksFinished).toBe(1);
  });
});
