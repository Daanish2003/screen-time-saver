/**
 * Rewards: things the owner defines and spends Points on. Pure logic; ids and the clock are
 * injected. A redemption is a negative-Points Award in the append-only ledger that points at the
 * Reward; it never changes XP, so Level is unaffected by spending.
 */
import type { Award } from "./progress";

export interface Reward {
  id: string;
  name: string;
  /** Points a redemption costs. */
  cost: number;
  archived: boolean;
}

export const REWARD_REASON = "REWARD" as const;

export type RewardValidation =
  | { ok: true; name: string; cost: number }
  | { ok: false; error: string };

export function validateReward(name: string, cost: number): RewardValidation {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: "Give the Reward a name" };
  if (!Number.isInteger(cost) || cost <= 0) {
    return { ok: false, error: "Cost must be a whole number of Points above 0" };
  }
  return { ok: true, name: trimmed, cost };
}

export type RedeemResult =
  | { ok: true; award: Award }
  | { ok: false; error: "INSUFFICIENT_POINTS" | "ARCHIVED" };

export function redeemReward(a: {
  reward: Reward;
  /** Current Points balance. */
  points: number;
  now: number;
  newId: () => string;
}): RedeemResult {
  if (a.reward.archived) return { ok: false, error: "ARCHIVED" };
  if (a.points < a.reward.cost) return { ok: false, error: "INSUFFICIENT_POINTS" };
  const id = a.newId();
  return {
    ok: true,
    award: {
      id,
      atMillis: a.now,
      xp: 0,
      points: -a.reward.cost,
      reason: REWARD_REASON,
      sourceId: id,
      rewardId: a.reward.id,
    },
  };
}

export const activeRewards = (rewards: Reward[]): Reward[] => rewards.filter((r) => !r.archived);
