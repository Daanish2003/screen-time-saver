import { describe, expect, it } from "vitest";

import { BOSS_REASON, BOSSES, RESET_BOSS_CREDIT, bossForWeek, evaluateBoss } from "./boss";

describe("bossForWeek", () => {
  it("is stable within a week and rotates week to week", () => {
    expect(bossForWeek("2026-03-09").id).toBe(bossForWeek("2026-03-09").id);
    const ids = new Set(
      ["2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23"].map((w) => bossForWeek(w).id),
    );
    expect(ids.size).toBe(Math.min(4, BOSSES.length));
  });
});

describe("evaluateBoss", () => {
  const week = "2026-03-09";
  const boss = bossForWeek(week);
  const stats = (n: number) => ({ focusMinutes: n, focusSessions: n });

  it("tracks progress without awarding early", () => {
    const r = evaluateBoss({ week, stats: stats(1), awarded: false });
    expect(r.status).toMatchObject({ week, bossId: boss.id, defeated: false, progress: 1 });
    expect(r.award).toBeNull();
  });
  it("awards once on defeat, keyed to the week, with progress capped at the target", () => {
    const r = evaluateBoss({ week, stats: stats(10_000), awarded: false });
    expect(r.status.defeated).toBe(true);
    expect(r.status.progress).toBe(boss.target);
    expect(r.award).toEqual({
      reason: BOSS_REASON,
      sourceId: `boss:${week}`,
      xp: boss.xp,
      points: boss.points,
    });
  });
  it("stays defeated and does not re-award once the Award is stored", () => {
    const r = evaluateBoss({ week, stats: stats(0), awarded: true });
    expect(r.status.defeated).toBe(true);
    expect(r.award).toBeNull();
  });
  it("counts a Reset program completed this week toward the boss", () => {
    const without = evaluateBoss({ week, stats: stats(0), awarded: false });
    const withReset = evaluateBoss({
      week,
      stats: { ...stats(0), resetCompleted: 1 },
      awarded: false,
    });
    const credit = boss.kind === "minutes" ? RESET_BOSS_CREDIT.minutes : RESET_BOSS_CREDIT.sessions;
    expect(without.status.progress).toBe(0);
    expect(withReset.status.progress).toBe(Math.min(credit, boss.target));
    const many = evaluateBoss({
      week,
      stats: { ...stats(0), resetCompleted: 20 },
      awarded: false,
    });
    expect(many.award).toMatchObject({ sourceId: `boss:${week}` });
  });
});
