/**
 * Life wheel and Monthly review (SPEC-v4 section 8). Once a month the owner rates each visible Area
 * 1 to 10; the wheel shows this month beside last month. The weakest Area gets one suggestion that
 * is never created automatically. The Monthly review neither blocks nor replaces the Weekly review.
 * XP for finishing it flows through the progress events.
 */
import { loadAreas } from "./area-store";
import type { SqlDb } from "./db/sql-writer";
import { identityScore, loadProgressEvents, recordEvent } from "./progress-events";

export type WheelResult = { ok: true } | { ok: false; error: string };

export interface WheelRow {
  areaId: string;
  name: string;
  current: number | null;
  previous: number | null;
}

export interface WheelSuggestion {
  areaId: string;
  areaName: string;
  kind: "habit" | "goal";
  text: string;
}

export const monthOf = (day: string) => day.slice(0, 7);

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Saves ratings for visible Areas; re-rating the same month overwrites. All or nothing. */
export async function saveRatings(
  db: SqlDb,
  month: string,
  ratings: Record<string, number>,
  now: number,
): Promise<WheelResult> {
  if (!MONTH_RE.test(month)) return { ok: false, error: "Use a month like 2026-12." };
  const visible = new Set((await loadAreas(db)).filter((a) => !a.hidden).map((a) => a.id));
  for (const [areaId, rating] of Object.entries(ratings)) {
    if (!visible.has(areaId)) return { ok: false, error: "Rate only the Areas you can see." };
    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      return { ok: false, error: "Rate each Area from 1 to 10." };
    }
  }
  for (const [areaId, rating] of Object.entries(ratings)) {
    await db.run(
      `INSERT INTO life_wheel_rating (month, area_id, rating, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (month, area_id) DO UPDATE SET rating = excluded.rating, updated_at = excluded.updated_at`,
      month,
      areaId,
      rating,
      now,
    );
  }
  return { ok: true };
}

/** One row per visible Area with this month's and last month's rating (null when not rated). */
export async function loadWheel(db: SqlDb, month: string): Promise<WheelRow[]> {
  const areas = (await loadAreas(db)).filter((a) => !a.hidden);
  const rows = (await db.all(
    "SELECT month, area_id, rating FROM life_wheel_rating WHERE month IN (?, ?)",
    month,
    previousMonth(month),
  )) as { month: string; area_id: string; rating: number }[];
  const find = (m: string, id: string) =>
    rows.find((r) => r.month === m && r.area_id === id)?.rating ?? null;
  return areas.map((a) => ({
    areaId: a.id,
    name: a.name,
    current: find(month, a.id),
    previous: find(previousMonth(month), a.id),
  }));
}

/**
 * One suggestion for the lowest-rated Area (a bigger drop from last month wins a tie). Pure and
 * read-only: the owner decides whether to create anything.
 */
export function suggestFor(wheel: WheelRow[]): WheelSuggestion | null {
  const rated = wheel.filter((w) => w.current !== null);
  if (rated.length === 0) return null;
  const drop = (w: WheelRow) => (w.previous !== null ? w.previous - (w.current as number) : 0);
  const pick = [...rated].sort(
    (a, b) => (a.current as number) - (b.current as number) || drop(b) - drop(a),
  )[0];
  const dropped = drop(pick) > 0;
  return {
    areaId: pick.areaId,
    areaName: pick.name,
    kind: dropped ? "habit" : "goal",
    text: dropped
      ? `${pick.name} slipped a little. One small Starter Habit there could help.`
      : `${pick.name} is where you feel least satisfied. One small Goal there could help.`,
  };
}

// ---- yearly focus word -------------------------------------------------------------------------

export async function getYearlyFocusWord(db: SqlDb, year: string): Promise<string | null> {
  const r = (await db.all("SELECT word FROM yearly_focus WHERE year = ?", year)) as {
    word: string;
  }[];
  return r[0]?.word ?? null;
}

export async function setYearlyFocusWord(
  db: SqlDb,
  year: string,
  word: string,
  now: number,
): Promise<WheelResult> {
  const w = word.trim();
  if (!w) return { ok: false, error: "Pick a word." };
  if (/\s/.test(w) || w.length > 24) return { ok: false, error: "One word, up to 24 letters." };
  await db.run(
    `INSERT INTO yearly_focus (year, word, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (year) DO UPDATE SET word = excluded.word, updated_at = excluded.updated_at`,
    year,
    w,
    now,
  );
  return { ok: true };
}

// ---- Monthly review ----------------------------------------------------------------------------

/** Saves next month's focus and records review.finished (XP once per month, however often edited). */
export async function saveMonthlyReview(
  db: SqlDb,
  month: string,
  focus: string,
  now: number,
): Promise<WheelResult> {
  if (!MONTH_RE.test(month)) return { ok: false, error: "Use a month like 2026-12." };
  await db.run(
    `INSERT INTO monthly_review (month, focus, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (month) DO UPDATE SET focus = excluded.focus, updated_at = excluded.updated_at`,
    month,
    focus.trim(),
    now,
    now,
  );
  await recordEvent(db, {
    type: "review.finished",
    source: "review",
    sourceId: `monthly:${month}`,
    atMillis: now,
  });
  return { ok: true };
}

export interface MonthSummary {
  month: string;
  wheel: WheelRow[];
  suggestion: WheelSuggestion | null;
  milestonesDone: { goalTitle: string; title: string }[];
  goalsFinished: string[];
  identityScore: number;
  focus: string;
  focusWord: string | null;
}

export async function summarizeMonth(db: SqlDb, month: string, now: number): Promise<MonthSummary> {
  const wheel = await loadWheel(db, month);
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const startMs = new Date(`${month}-01T00:00:00`).getTime();
  const endMs = new Date(`${next}T00:00:00`).getTime();
  const ms = (await db.all(
    `SELECT g.title AS goal_title, m.title AS title FROM goal_milestone m
     JOIN goal g ON g.id = m.goal_id WHERE m.done_at >= ? AND m.done_at < ? ORDER BY m.done_at`,
    startMs,
    endMs,
  )) as { goal_title: string; title: string }[];
  const fin = (await db.all(
    "SELECT title FROM goal WHERE finished_at >= ? AND finished_at < ? ORDER BY finished_at",
    startMs,
    endMs,
  )) as { title: string }[];
  const review = (await db.all("SELECT focus FROM monthly_review WHERE month = ?", month)) as {
    focus: string;
  }[];
  // The month's score is the 30-day score at its last day (or now, for the running month).
  const asOf = Math.min(now, endMs - 1);
  return {
    month,
    wheel,
    suggestion: suggestFor(wheel),
    milestonesDone: ms.map((r) => ({
      goalTitle: r.goal_title,
      title: r.title,
    })),
    goalsFinished: fin.map((r) => r.title),
    identityScore: identityScore(await loadProgressEvents(db), asOf),
    focus: review[0]?.focus ?? "",
    focusWord: await getYearlyFocusWord(db, month.slice(0, 4)),
  };
}
