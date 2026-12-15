/**
 * Streak freeze: tokens bought with Points that cover a missed day so the Streak survives.
 * Everything lives in the append-only Award ledger: a purchase is a negative-Points FREEZE_BUY
 * Award, and a covered day is a zero-value FREEZE_USE Award keyed `day:YYYY-MM-DD` (so evaluation
 * is idempotent). Tokens held = purchases - uses. A token only covers days on or after the day it
 * was bought, so it cannot rewrite history. Pure; the clock and ids are injected.
 */
import { addDays, type Award } from "./progress";

export const FREEZE_BUY = "FREEZE_BUY";
export const FREEZE_USE = "FREEZE_USE";
export const FREEZE_COST = 50;
export const MAX_FREEZES = 2;

const LOOKBACK_DAYS = 30;

export const freezeTokens = (awards: Award[]): number =>
  awards.filter((a) => a.reason === FREEZE_BUY).length -
  awards.filter((a) => a.reason === FREEZE_USE).length;

export type BuyFreezeResult =
  | { ok: true; award: Award }
  | { ok: false; error: "INSUFFICIENT_POINTS" | "AT_CAP" };

export function buyFreeze(a: {
  /** Current Points balance. */
  points: number;
  awards: Award[];
  now: number;
  newId: () => string;
}): BuyFreezeResult {
  if (freezeTokens(a.awards) >= MAX_FREEZES) return { ok: false, error: "AT_CAP" };
  if (a.points < FREEZE_COST) return { ok: false, error: "INSUFFICIENT_POINTS" };
  const id = a.newId();
  return {
    ok: true,
    award: {
      id,
      atMillis: a.now,
      xp: 0,
      points: -FREEZE_COST,
      reason: FREEZE_BUY,
      sourceId: id,
    },
  };
}

const localDay = (millis: number): string => {
  const d = new Date(millis);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * Which days are frozen: those already spent in the ledger plus past missed days a held token
 * newly covers, oldest first. Today is never frozen (it can still be saved).
 */
export function planFreezes(a: {
  today: string;
  firstDay: string;
  awards: Award[];
  isUnder: (day: string) => boolean;
  paused: Set<string>;
}): { frozen: Set<string>; newDays: string[] } {
  const frozen = new Set(
    a.awards.filter((x) => x.reason === FREEZE_USE).map((x) => x.sourceId.replace(/^day:/, "")),
  );
  const buyDays = a.awards.filter((x) => x.reason === FREEZE_BUY).map((x) => localDay(x.atMillis));
  let spent = frozen.size;
  const newDays: string[] = [];
  const lookback = addDays(a.today, -LOOKBACK_DAYS);
  for (let d = a.firstDay > lookback ? a.firstDay : lookback; d < a.today; d = addDays(d, 1)) {
    if (frozen.has(d) || a.paused.has(d) || a.isUnder(d)) continue;
    if (buyDays.filter((b) => b <= d).length - spent <= 0) continue;
    spent++;
    frozen.add(d);
    newDays.push(d);
  }
  return { frozen, newDays };
}
