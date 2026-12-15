import { describe, expect, it } from "vitest";

import {
  FREEZE_BUY,
  FREEZE_COST,
  FREEZE_USE,
  MAX_FREEZES,
  buyFreeze,
  freezeTokens,
  planFreezes,
} from "./freeze";
import type { Award } from "./progress";

const at = (day: string, h = 12) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const award = (over: Partial<Award>): Award => ({
  id: "x",
  atMillis: 1,
  xp: 0,
  points: 0,
  reason: "QUEST",
  sourceId: "s",
  ...over,
});
const bought = (day: string, n = 1): Award =>
  award({
    id: `b${n}${day}`,
    atMillis: at(day),
    points: -FREEZE_COST,
    reason: FREEZE_BUY,
    sourceId: `b${n}${day}`,
  });
const used = (day: string): Award => award({ reason: FREEZE_USE, sourceId: `day:${day}` });

describe("buyFreeze", () => {
  it("appends a negative-Points Award with no XP change", () => {
    const r = buyFreeze({ points: 80, awards: [], now: 99, newId: () => "id1" });
    expect(r).toEqual({
      ok: true,
      award: {
        id: "id1",
        atMillis: 99,
        xp: 0,
        points: -50,
        reason: "FREEZE_BUY",
        sourceId: "id1",
      },
    });
  });
  it("refuses when Points are short", () => {
    const r = buyFreeze({ points: 49, awards: [], now: 1, newId: () => "i" });
    expect(r).toEqual({ ok: false, error: "INSUFFICIENT_POINTS" });
  });
  it("refuses beyond the cap of held tokens", () => {
    const awards = [bought("2026-03-01", 1), bought("2026-03-01", 2)];
    expect(awards.length).toBe(MAX_FREEZES);
    const r = buyFreeze({ points: 500, awards, now: 1, newId: () => "i" });
    expect(r).toEqual({ ok: false, error: "AT_CAP" });
  });
});

describe("freezeTokens", () => {
  it("is bought minus used", () => {
    expect(freezeTokens([bought("2026-03-01"), bought("2026-03-02", 2), used("2026-03-03")])).toBe(
      1,
    );
  });
});

describe("planFreezes", () => {
  const base = { today: "2026-03-12", firstDay: "2026-03-01" };
  const missed =
    (...days: string[]) =>
    (d: string) =>
      !days.includes(d);

  it("covers a missed day with a held token and records it once", () => {
    const awards = [bought("2026-03-05")];
    const plan = planFreezes({ ...base, awards, isUnder: missed("2026-03-10"), paused: new Set() });
    expect(plan.newDays).toEqual(["2026-03-10"]);
    expect([...plan.frozen]).toEqual(["2026-03-10"]);
    const again = planFreezes({
      ...base,
      awards: [...awards, used("2026-03-10")],
      isUnder: missed("2026-03-10"),
      paused: new Set(),
    });
    expect(again.newDays).toEqual([]);
    expect([...again.frozen]).toEqual(["2026-03-10"]);
  });
  it("does nothing without a token, for today, for paused days or before the token was bought", () => {
    const miss = missed("2026-03-10", "2026-03-12", "2026-03-11");
    expect(planFreezes({ ...base, awards: [], isUnder: miss, paused: new Set() }).newDays).toEqual(
      [],
    );
    const held = [bought("2026-03-11")];
    const plan = planFreezes({
      ...base,
      awards: held,
      isUnder: miss,
      paused: new Set(["2026-03-11"]),
    });
    expect(plan.newDays).toEqual([]); // 10th predates purchase, 11th paused, 12th is today
  });
  it("spends tokens oldest day first and stops when they run out", () => {
    const awards = [bought("2026-03-02"), bought("2026-03-02", 2)];
    const plan = planFreezes({
      ...base,
      awards,
      isUnder: missed("2026-03-05", "2026-03-06", "2026-03-07"),
      paused: new Set(),
    });
    expect(plan.newDays).toEqual(["2026-03-05", "2026-03-06"]);
  });
});
