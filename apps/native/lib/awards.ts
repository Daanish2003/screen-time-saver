import type { SqlWriter } from "./db/sql-writer";

/**
 * The Award ledger's row shape and the vocabulary around it: why an Award was given, how an Award's
 * `sourceId` names a day, and how a database row maps to an Award. Pure.
 */

/** Every reason an Award is appended; (reason, sourceId) is unique so evaluation is idempotent. */
export type AwardReason =
  | "FOCUS_SESSION"
  | "DAY_UNDER_LIMITS"
  | "QUEST"
  | "NUDGE_RESPONSE"
  | "BOSS"
  | "REWARD"
  | "FREEZE_BUY"
  | "FREEZE_USE"
  | "HABIT_DONE"
  | "RESET_DAY"
  | "URGE_RESISTED"
  | "RESET_COMPLETE"
  | "GOAL_MILESTONE"
  | "GOAL_DONE"
  | "REVIEW_DONE";

export interface Award {
  id: string;
  atMillis: number;
  /** XP change (permanent; only grows). */
  xp: number;
  /** Points change (spendable; a redemption is negative). */
  points: number;
  reason: AwardReason;
  /** What the Award is for; (reason, sourceId) is unique so evaluation is idempotent. */
  sourceId: string;
  /** Set on a Reward redemption: the Reward spent on. */
  rewardId?: string | null;
}
export type NewAward = Omit<Award, "id" | "atMillis" | "rewardId">;

/** Day-under-Limits Awards (and Streak freezes) only reach back this far, so a first open cannot flood the ledger. */
export const AWARD_BACKFILL_DAYS = 30;

const DAY_PREFIX = "day:";

/** The `sourceId` of an Award that belongs to a calendar day (YYYY-MM-DD). */
export const daySourceId = (day: string): string => `${DAY_PREFIX}${day}`;

/** The day inside a [daySourceId]; null when the id is not a day id. */
export const dayFromSourceId = (sourceId: string): string | null =>
  sourceId.startsWith(DAY_PREFIX) ? sourceId.slice(DAY_PREFIX.length) : null;

/** A row of the `award` table. */
export interface AwardRow {
  id: string;
  at_millis: number;
  xp: number;
  points: number;
  reason: string;
  source_id: string;
  reward_id?: string | null;
}

export function rowToAward(r: AwardRow): Award {
  return {
    id: r.id,
    atMillis: r.at_millis,
    xp: r.xp,
    points: r.points,
    reason: r.reason as AwardReason,
    sourceId: r.source_id,
    rewardId: r.reward_id ?? null,
  };
}

/** Appends one Award to the ledger; a repeat of (reason, sourceId) or id is ignored. */
export function insertAward(
  db: SqlWriter,
  a: Omit<Award, "rewardId"> & { rewardId?: string | null },
) {
  return db.run(
    "INSERT OR IGNORE INTO award (id, at_millis, xp, points, reason, source_id, reward_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    a.id,
    a.atMillis,
    a.xp,
    a.points,
    a.reason,
    a.sourceId,
    a.rewardId ?? null,
  );
}
