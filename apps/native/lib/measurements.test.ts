import { describe, expect, it } from "vitest";

import {
  BACKFILL_DAYS,
  canBackfill,
  levelForValue,
  validateMeasurement,
  weeklyStreak,
  type Measurement,
} from "./measurements";

const m = (over: Partial<Measurement> = {}): Measurement => ({
  habitId: "h",
  unit: "words",
  cadence: "daily",
  direction: "up",
  target: 500,
  ...over,
});

describe("levelForValue", () => {
  it("logs any number at Starter and meeting the target at Full", () => {
    expect(levelForValue(m(), 1)).toBe("starter");
    expect(levelForValue(m(), 0)).toBe("starter");
    expect(levelForValue(m(), 500)).toBe("full");
    expect(levelForValue(m(), 900)).toBe("full");
  });
  it("down direction meets the target at or below it", () => {
    expect(levelForValue(m({ direction: "down", target: 2000 }), 1800)).toBe(
      "full",
    );
    expect(levelForValue(m({ direction: "down", target: 2000 }), 2500)).toBe(
      "starter",
    );
  });
  it("maintain meets the target within 5 percent", () => {
    const x = m({ direction: "maintain", target: 100 });
    expect(levelForValue(x, 104)).toBe("full");
    expect(levelForValue(x, 96)).toBe("full");
    expect(levelForValue(x, 110)).toBe("starter");
  });
  it("without a target every number is Starter", () => {
    expect(levelForValue(m({ target: null }), 99999)).toBe("starter");
  });
});

describe("validateMeasurement", () => {
  it("needs a unit and a sane target", () => {
    expect(validateMeasurement({ unit: " ", target: null })).not.toBeNull();
    expect(validateMeasurement({ unit: "kg", target: -1 })).not.toBeNull();
    expect(validateMeasurement({ unit: "kg", target: null })).toBeNull();
    expect(validateMeasurement({ unit: "kg", target: 70 })).toBeNull();
  });
});

describe("canBackfill", () => {
  it("allows today and seven days back, not future or older", () => {
    expect(BACKFILL_DAYS).toBe(7);
    expect(canBackfill("2026-12-16", "2026-12-16")).toBe(true);
    expect(canBackfill("2026-12-09", "2026-12-16")).toBe(true);
    expect(canBackfill("2026-12-08", "2026-12-16")).toBe(false);
    expect(canBackfill("2026-12-17", "2026-12-16")).toBe(false);
  });
});

describe("weeklyStreak (never miss two weeks)", () => {
  // 2026-12-14 is a Monday.
  const today = "2026-12-16";
  it("counts consecutive logged weeks; the current week not yet logged is no miss", () => {
    expect(weeklyStreak(["2026-12-08", "2026-12-01"], today)).toBe(2);
  });
  it("survives one missed week", () => {
    expect(weeklyStreak(["2026-12-15", "2026-12-01"], today)).toBe(2);
  });
  it("breaks on two missed weeks", () => {
    expect(weeklyStreak(["2026-12-15", "2026-11-24"], today)).toBe(1);
  });
  it("is zero without entries", () => {
    expect(weeklyStreak([], today)).toBe(0);
  });
});
