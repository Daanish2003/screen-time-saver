/**
 * Progress events: the one vocabulary through which Habits, Reset and the Blocker feed the shared
 * progress system (XP, Points, per-source Streaks, Identity score). The module does not know which
 * feature sent an event. Pure; the database side lives in ./db/progress-events.
 */
import { insertAward, type NewAward } from "./awards";
import type { SqlDb, SqlWriter } from "./db/sql-writer";
import { addDays } from "./progress";
import { dayOf } from "./usage";
import { newId } from "./uuid";

export const PROGRESS_EVENT_TYPES = [
  "habit.done",
  "reset.day",
  "urge.resisted",
  "block.goback",
  "session.finished",
] as const;
export type ProgressEventType = (typeof PROGRESS_EVENT_TYPES)[number];

export interface ProgressEvent {
  type: ProgressEventType;
  /** Who the event belongs to, e.g. "habit:<id>", "reset", "blocker". Streaks are per source. */
  source: string;
  /** Unique per occurrence; recording the same (type, sourceId) twice is a no-op. */
  sourceId: string;
  atMillis: number;
  /** habit.done only: a Starter version earns less than the full Habit (default full). */
  level?: "starter" | "full";
}

/** Events that count as a vote for the person you want to become (Identity score). */
const VOTE_TYPES = new Set<ProgressEventType>(["habit.done", "reset.day", "urge.resisted"]);

export const IDENTITY_WINDOW_DAYS = 30;

/** What each event earns (XP, Points). A Starter version earns less than the full Habit. */
export const EVENT_AWARDS = {
  habitFull: { xp: 10, points: 5 },
  habitStarter: { xp: 4, points: 2 },
  resetDay: { xp: 20, points: 10 },
  urgeResisted: { xp: 5, points: 3 },
} as const;

/**
 * The Award an event earns. block.goback and session.finished return null: the Blocker already
 * derives their Awards from stored facts (Focus Sessions, Limits), so awarding again would change
 * its behaviour.
 */
export function eventAward(e: ProgressEvent): NewAward | null {
  switch (e.type) {
    case "habit.done":
      if (e.level === "starter") {
        return { reason: "HABIT_DONE", sourceId: e.sourceId, ...EVENT_AWARDS.habitStarter };
      }
      return { reason: "HABIT_DONE", sourceId: e.sourceId, ...EVENT_AWARDS.habitFull };
    case "reset.day":
      return { reason: "RESET_DAY", sourceId: e.sourceId, ...EVENT_AWARDS.resetDay };
    case "urge.resisted":
      return { reason: "URGE_RESISTED", sourceId: e.sourceId, ...EVENT_AWARDS.urgeResisted };
    default:
      return null;
  }
}

/** The `block.goback` event for a Block the owner went back from; keyed by when and which app. */
export const goBackEvent = (e: { atMillis: number; pkg: string }): ProgressEvent => ({
  type: "block.goback",
  source: "blocker",
  sourceId: `goback:${e.atMillis}:${e.pkg}`,
  atMillis: e.atMillis,
});

/** The `session.finished` event for a Focus Session that ran to its end; keyed by its start. */
export const sessionFinishedEvent = (s: {
  startMillis: number;
  actualMillis: number;
}): ProgressEvent => ({
  type: "session.finished",
  source: "blocker",
  sourceId: `session:${s.startMillis}`,
  atMillis: s.startMillis + s.actualMillis,
});

/** Votes cast in the last 30 days (today included), each (type, sourceId) counted once. */
export function identityScore(events: ProgressEvent[], now: number): number {
  const from = addDays(dayOf(now), -(IDENTITY_WINDOW_DAYS - 1));
  const to = dayOf(now);
  const seen = new Set<string>();
  for (const e of events) {
    if (!VOTE_TYPES.has(e.type)) continue;
    const d = dayOf(e.atMillis);
    if (d < from || d > to) continue;
    seen.add(`${e.type}|${e.sourceId}`);
  }
  return seen.size;
}

/**
 * Streak of one source with never-miss-twice: days with an event in a row, where a single missed
 * day does not break it and a second miss in a row does. Today not done yet is not a miss.
 */
export function sourceStreak(events: ProgressEvent[], source: string, today: string): number {
  const days = new Set(events.filter((e) => e.source === source).map((e) => dayOf(e.atMillis)));
  if (days.size === 0) return 0;
  const earliest = [...days].sort()[0];
  let count = 0;
  let misses = 0;
  for (let d = today; d >= earliest; d = addDays(d, -1)) {
    if (days.has(d)) {
      count++;
      misses = 0;
    } else if (d !== today && ++misses >= 2) {
      break;
    }
  }
  return count;
}

// ---- recording ---------------------------------------------------------------------------------

/**
 * The single entry point for progress events. Appends the event and the Award it earns (if any);
 * recording the same event again is a no-op.
 */
export async function recordEvent(db: SqlWriter, e: ProgressEvent): Promise<void> {
  await db.run(
    "INSERT OR IGNORE INTO progress_event (type, source, source_id, at_millis) VALUES (?, ?, ?, ?)",
    e.type,
    e.source,
    e.sourceId,
    e.atMillis,
  );
  const award = eventAward(e);
  if (award) await insertAward(db, { id: newId(), atMillis: e.atMillis, ...award });
}

/** Every recorded event, oldest first. */
export async function loadProgressEvents(db: SqlDb): Promise<ProgressEvent[]> {
  const rows = (await db.all(
    "SELECT type, source, source_id, at_millis FROM progress_event ORDER BY at_millis, source_id",
  )) as { type: ProgressEventType; source: string; source_id: string; at_millis: number }[];
  return rows.map((r) => ({
    type: r.type,
    source: r.source,
    sourceId: r.source_id,
    atMillis: r.at_millis,
  }));
}
