import { describe, expect, it } from "vitest";

import { evaluateProgress, levelForXp, totals, type Award } from "./progress";
import { activeRewards, redeemReward, validateReward, type Reward } from "./rewards";

const reward = (over: Partial<Reward> = {}): Reward => ({
  id: "r1",
  name: "Movie night",
  cost: 50,
  archived: false,
  ...over,
});
const earned: Award = {
  id: "a1",
  atMillis: 1,
  xp: 400,
  points: 80,
  reason: "QUEST",
  sourceId: "q",
  rewardId: null,
};

describe("validateReward", () => {
  it("trims the name and accepts a positive whole cost", () => {
    expect(validateReward("  Ice cream ", 30)).toEqual({ ok: true, name: "Ice cream", cost: 30 });
  });
  it("rejects blank names and non-positive or fractional costs", () => {
    expect(validateReward("   ", 10).ok).toBe(false);
    expect(validateReward("x", 0).ok).toBe(false);
    expect(validateReward("x", -5).ok).toBe(false);
    expect(validateReward("x", 2.5).ok).toBe(false);
    expect(validateReward("x", NaN).ok).toBe(false);
  });
});

describe("redeemReward", () => {
  const ids = () => "award-1";
  it("writes a negative-Points Award pointing at the Reward, with no XP change", () => {
    const r = redeemReward({ reward: reward(), points: 80, now: 99, newId: ids });
    expect(r).toEqual({
      ok: true,
      award: {
        id: "award-1",
        atMillis: 99,
        xp: 0,
        points: -50,
        reason: "REWARD",
        sourceId: "award-1",
        rewardId: "r1",
      },
    });
  });
  it("is impossible when Points are insufficient", () => {
    const r = redeemReward({ reward: reward({ cost: 81 }), points: 80, now: 1, newId: ids });
    expect(r).toEqual({ ok: false, error: "INSUFFICIENT_POINTS" });
  });
  it("allows spending exactly all Points", () => {
    expect(redeemReward({ reward: reward({ cost: 80 }), points: 80, now: 1, newId: ids }).ok).toBe(
      true,
    );
  });
  it("is impossible for an archived Reward", () => {
    const r = redeemReward({ reward: reward({ archived: true }), points: 999, now: 1, newId: ids });
    expect(r).toEqual({ ok: false, error: "ARCHIVED" });
  });
});

describe("spending", () => {
  it("lowers Points but leaves XP and Level untouched", () => {
    const spend = redeemReward({ reward: reward(), points: 80, now: 2, newId: () => "s" });
    if (!spend.ok) throw new Error("expected ok");
    const t = totals([earned, spend.award]);
    expect(t).toEqual({ xp: 400, points: 30 });
    expect(levelForXp(t.xp)).toEqual(levelForXp(400));
  });
  it("evaluateProgress reports reduced Points and the same Level after a redemption", () => {
    const spend: Award = {
      ...earned,
      id: "s",
      xp: 0,
      points: -50,
      reason: "REWARD",
      sourceId: "s",
    };
    const base = {
      now: Date.UTC(2026, 2, 12, 12),
      firstDay: "2026-03-12",
      limits: [],
      usage: [],
      sessions: [],
      pausePeriods: [],
      unlockedBadges: [],
    };
    const before = evaluateProgress({ ...base, awards: [earned] });
    const after = evaluateProgress({ ...base, awards: [earned, spend] });
    expect(after.points).toBe(before.points - 50);
    expect(after.xp).toBe(before.xp);
    expect(after.level).toEqual(before.level);
  });
});

describe("activeRewards", () => {
  it("hides archived Rewards", () => {
    const list = [reward(), reward({ id: "r2", archived: true })];
    expect(activeRewards(list).map((r) => r.id)).toEqual(["r1"]);
  });
});
