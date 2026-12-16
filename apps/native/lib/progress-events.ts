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
  "goal.milestone",
  "goal.finished",
  "review.finished",
  "mood.checkin",
  "journal.entry",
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
  /** The Area the event belongs to (its XP counts toward that Area's Stat). */
  area?: string;
  /** Logged for a past day: counts for Streaks and votes but earns no XP. */
  backfill?: boolean;
  /** goal.finished only: when the Goal was created (finishing within 7 days earns no bonus). */
  goalCreatedMillis?: number;
}

/** Events that count as a vote for the person you want to become (Identity score). */
const VOTE_TYPES = new Set<ProgressEventType>([
  "habit.done",
  "reset.day",
  "urge.resisted",
  "goal.milestone",
  "journal.entry",
  "mood.checkin",
]);
/** Votes limited to one per source per day (a Habit logged twice, or a second Journal edit). */
const ONE_PER_DAY = new Set<ProgressEventType>(["habit.done", "journal.entry", "mood.checkin"]);

export const IDENTITY_WINDOW_DAYS = 30;

/** What each event earns (XP, Points). A Starter version earns less than the full Habit. */
export const EVENT_AWARDS = {
  habitFull: { xp: 10, points: 5 },
  habitStarter: { xp: 5, points: 2 },
  resetDay: { xp: 20, points: 10 },
  urgeResisted: { xp: 3, points: 3 },
  goalMilestone: { xp: 20, points: 10 },
  goalFinished: { xp: 100, points: 50 },
  reviewFinished: { xp: 15, points: 8 },
} as const;

/** A Goal created and finished within this many days earns no finish bonus. */
export const GOAL_EARLY_FINISH_DAYS = 7;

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
    case "mood.checkin":
      return { reason: "HABIT_DONE", sourceId: e.sourceId, ...EVENT_AWARDS.habitStarter };
    case "goal.milestone":
      return { reason: "GOAL_MILESTONE", sourceId: e.sourceId, ...EVENT_AWARDS.goalMilestone };
    case "goal.finished":
      return { reason: "GOAL_DONE", sourceId: e.sourceId, ...EVENT_AWARDS.goalFinished };
    case "review.finished":
      return { reason: "REVIEW_DONE", sourceId: e.sourceId, ...EVENT_AWARDS.reviewFinished };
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
    seen.add(ONE_PER_DAY.has(e.type) ? `${e.type}|${e.source}|${d}` : `${e.type}|${e.sourceId}`);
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

// ---- caps, Stats, recovery ---------------------------------------------------------------------

/** The cap bucket an XP-earning event shares with others the same day; null when uncapped. */
function capKey(e: ProgressEvent, day: string): string | null {
  switch (e.type) {
    case "habit.done":
      return `habit|${e.source}|${day}`;
    case "mood.checkin":
      return `mood|${day}`; // up to 3 check-ins count as one
    case "goal.milestone":
      return `milestone|${day}`; // at most one milestone earns XP a day
    default:
      return null;
  }
}

/**
 * The Award an event earns given the events already taken (oldest first): backfill earns nothing,
 * a capped bucket earns once a day, and a Goal finished within 7 days of creation earns no bonus.
 */
export function cappedAward(e: ProgressEvent, prior: ProgressEvent[]): NewAward | null {
  if (e.backfill) return null;
  if (e.type === "goal.finished" && e.goalCreatedMillis !== undefined) {
    const early = addDays(dayOf(e.goalCreatedMillis), GOAL_EARLY_FINISH_DAYS) >= dayOf(e.atMillis);
    if (early) return null;
  }
  const day = dayOf(e.atMillis);
  const key = capKey(e, day);
  if (key !== null) {
    for (const p of prior) {
      if (!p.backfill && dayOf(p.atMillis) === day && capKey(p, day) === key) return null;
    }
  }
  return eventAward(e);
}

/** Every Award the events earn, with the caps applied in order. */
export function earnedAwards(events: ProgressEvent[]): (NewAward & { event: ProgressEvent })[] {
  const sorted = [...events].sort((a, b) => a.atMillis - b.atMillis);
  const out: (NewAward & { event: ProgressEvent })[] = [];
  const taken = new Set<string>();
  sorted.forEach((e, i) => {
    const id = `${e.type}|${e.sourceId}`;
    if (taken.has(id)) return;
    taken.add(id);
    const a = cappedAward(e, sorted.slice(0, i));
    if (a) out.push({ ...a, event: e });
  });
  return out;
}

/** Each Area's Stat: the XP its events earned divided by 10, rounded. */
export function areaStats(events: ProgressEvent[]): Record<string, number> {
  const xp: Record<string, number> = {};
  for (const a of earnedAwards(events)) {
    if (a.event.area) xp[a.event.area] = (xp[a.event.area] ?? 0) + a.xp;
  }
  return Object.fromEntries(Object.entries(xp).map(([k, v]) => [k, Math.round(v / 10)]));
}

export interface RecoveryQuest {
  id: string;
  title: string;
  description: string;
  xp: number;
}

/**
 * A recovery quest when yesterday had no Habit and nothing is done yet today (never miss twice).
 * Gentle wording, never a penalty. Null with no history, or once today has an entry.
 */
export function recoveryQuest(events: ProgressEvent[], today: string): RecoveryQuest | null {
  const days = new Set(events.filter((e) => e.type === "habit.done").map((e) => dayOf(e.atMillis)));
  const yesterday = addDays(today, -1);
  if (days.size === 0 || days.has(today) || days.has(yesterday)) return null;
  return {
    id: `recovery:${today}`,
    title: "Pick up where you were",
    description: "Do one Habit at Starter size today and you are right back on your path.",
    xp: 0,
  };
}

// ---- recording ---------------------------------------------------------------------------------

/**
 * The single entry point for progress events. Appends the event and the Award it earns (if any);
 * recording the same event again is a no-op.
 */
export async function recordEvent(db: SqlWriter & SqlDb, e: ProgressEvent): Promise<void> {
  const existing = (await db.all(
    "SELECT 1 AS x FROM progress_event WHERE type = ? AND source_id = ?",
    e.type,
    e.sourceId,
  )) as unknown[];
  if (existing.length > 0) return;
  const prior = await loadProgressEvents(db);
  await db.run(
    `INSERT OR IGNORE INTO progress_event
       (type, source, source_id, at_millis, area, level, backfill, goal_created_millis)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    e.type,
    e.source,
    e.sourceId,
    e.atMillis,
    e.area ?? null,
    e.level ?? null,
    e.backfill ? 1 : 0,
    e.goalCreatedMillis ?? null,
  );
  const award = cappedAward(e, prior);
  if (award) await insertAward(db, { id: newId(), atMillis: e.atMillis, ...award });
}

/** Every recorded event, oldest first. */
export async function loadProgressEvents(db: SqlDb): Promise<ProgressEvent[]> {
  const rows = (await db.all(
    `SELECT type, source, source_id, at_millis, area, level, backfill, goal_created_millis
     FROM progress_event ORDER BY at_millis, source_id`,
  )) as {
    type: ProgressEventType;
    source: string;
    source_id: string;
    at_millis: number;
    area: string | null;
    level: "starter" | "full" | null;
    backfill: number;
    goal_created_millis: number | null;
  }[];
  return rows.map((r) => ({
    type: r.type,
    source: r.source,
    sourceId: r.source_id,
    atMillis: r.at_millis,
    ...(r.area !== null && { area: r.area }),
    ...(r.level !== null && { level: r.level }),
    ...(r.backfill === 1 && { backfill: true }),
    ...(r.goal_created_millis !== null && { goalCreatedMillis: r.goal_created_millis }),
  }));
}
