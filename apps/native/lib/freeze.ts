/**
 * Streak freeze: tokens bought with Points that cover a missed day so the Streak survives.
 * Everything lives in the append-only Award ledger: a purchase is a negative-Points FREEZE_BUY
 * Award, and a covered day is a zero-value FREEZE_USE Award keyed by its day (see daySourceId) (so evaluation
 * is idempotent). Tokens held = purchases - uses. A token only covers days on or after the day it
 * was bought, so it cannot rewrite history. Pure; the clock and ids are injected.
 */
import { AWARD_BACKFILL_DAYS, dayFromSourceId, type Award } from "./awards";
import { addDays } from "./progress";
import { dayOf } from "./usage";

export const FREEZE_COST = 50;
export const MAX_FREEZES = 2;

/** A held token only covers a missed day this far back (same horizon as Award back-filling). */
export const FREEZE_COVER_DAYS = AWARD_BACKFILL_DAYS;

export const freezeTokens = (awards: Award[]): number =>
  awards.filter((a) => a.reason === "FREEZE_BUY").length -
  awards.filter((a) => a.reason === "FREEZE_USE").length;

export type BuyFreezeResult =
  | { ok: true; award: Award }
  | { ok: false; error: "INSUFFICIENT_POINTS" | "AT_CAP" };

export interface BuyFreezeParams {
  /** Current Points balance. */
  points: number;
  awards: Award[];
  now: number;
  newId: () => string;
}

export function buyFreeze(p: BuyFreezeParams): BuyFreezeResult {
  if (freezeTokens(p.awards) >= MAX_FREEZES) return { ok: false, error: "AT_CAP" };
  if (p.points < FREEZE_COST) return { ok: false, error: "INSUFFICIENT_POINTS" };
  const id = p.newId();
  return {
    ok: true,
    award: {
      id,
      atMillis: p.now,
      xp: 0,
      points: -FREEZE_COST,
      reason: "FREEZE_BUY",
      sourceId: id,
    },
  };
}

export interface PlanFreezesParams {
  today: string;
  firstDay: string;
  awards: Award[];
  isUnder: (day: string) => boolean;
  paused: Set<string>;
}

/**
 * Which days are frozen: those already spent in the ledger plus past missed days a held token
 * newly covers, oldest first. Today is never frozen (it can still be saved).
 */
export function planFreezes(p: PlanFreezesParams): { frozen: Set<string>; newDays: string[] } {
  const frozen = new Set(
    p.awards
      .filter((x) => x.reason === "FREEZE_USE")
      .flatMap((x) => dayFromSourceId(x.sourceId) ?? []),
  );
  const buyDays = p.awards.filter((x) => x.reason === "FREEZE_BUY").map((x) => dayOf(x.atMillis));
  let spent = frozen.size;
  const newDays: string[] = [];
  const lookback = addDays(p.today, -FREEZE_COVER_DAYS);
  for (let d = p.firstDay > lookback ? p.firstDay : lookback; d < p.today; d = addDays(d, 1)) {
    if (frozen.has(d) || p.paused.has(d) || p.isUnder(d)) continue;
    if (buyDays.filter((b) => b <= d).length - spent <= 0) continue;
    spent++;
    frozen.add(d);
    newDays.push(d);
  }
  return { frozen, newDays };
}
