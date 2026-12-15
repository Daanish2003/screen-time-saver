import { describe, expect, it } from "vitest";

import {
  checkWeightTarget,
  ewmaTrend,
  paceNote,
  toKg,
  weeklyChangeKg,
  type WeightEntry,
} from "./weight";

const e = (day: string, value: number): WeightEntry => ({ day, value });

describe("EWMA trend", () => {
  it("starts at the first entry", () => {
    expect(ewmaTrend([e("2026-12-01", 80)])).toEqual([{ day: "2026-12-01", raw: 80, trend: 80 }]);
  });

  it("smooths with 0.1 and leaves gaps alone", () => {
    const t = ewmaTrend([e("2026-12-08", 79), e("2026-12-01", 80), e("2026-12-22", 77)]);
    expect(t.map((p) => p.trend)).toEqual([80, 79.9, 79.61]);
  });

  it("is empty with no entries", () => {
    expect(ewmaTrend([])).toEqual([]);
  });
});

describe("target weight", () => {
  const adult = { adult: true, heightCm: 170 };
  // BMI 18.5 at 170 cm = 18.5 * 1.7^2 = 53.465 kg
  it("refuses non-adults and unknown height", () => {
    expect(checkWeightTarget(60, "kg", { adult: false, heightCm: 170 })).toMatch(/adult/i);
    expect(checkWeightTarget(60, "kg", { adult: true, heightCm: null })).toMatch(/height/i);
  });
  it("refuses below BMI 18.5, in kg and lb", () => {
    expect(checkWeightTarget(53, "kg", adult)).toMatch(/18\.5/);
    expect(checkWeightTarget(54, "kg", adult)).toBeNull();
    expect(checkWeightTarget(117, "lb", adult)).toMatch(/18\.5/); // 53.07 kg
    expect(checkWeightTarget(120, "lb", adult)).toBeNull(); // 54.43 kg
  });
  it("converts lb", () => {
    expect(toKg(100, "lb")).toBeCloseTo(45.359, 3);
    expect(toKg(100, "kg")).toBe(100);
  });
});

describe("pace", () => {
  it("measures trend change per week over the last 28 days", () => {
    const entries = [e("2026-11-18", 90), e("2026-12-16", 86)];
    // trend: 90 -> 89.6 over 4 weeks = -0.1 kg/week
    expect(weeklyChangeKg(entries, "kg")).toBeCloseTo(-0.1, 5);
  });
  it("is null with fewer than two entries in the window", () => {
    expect(weeklyChangeKg([e("2026-12-16", 86)], "kg")).toBeNull();
  });
  it("only notes loss faster than about 1 kg a week", () => {
    expect(paceNote(-0.9)).toBeNull();
    expect(paceNote(0.5)).toBeNull();
    expect(paceNote(null)).toBeNull();
    expect(paceNote(-1.3)).toMatch(/about 1 kg a week/);
  });
});
