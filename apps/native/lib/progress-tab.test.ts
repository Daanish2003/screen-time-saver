import { describe, expect, it } from "vitest";

import type { Measurement, MeasurementEntry } from "./measurements";
import type { TrendRow } from "./mood-store";
import { crossAreaCard, progressBlocks, trendLine } from "./progress-tab";

const m = (unit: string, cadence: "daily" | "weekly" = "daily"): Measurement => ({
  habitId: "h",
  unit,
  cadence,
  direction: "up",
  target: null,
});
const e = (day: string, value: number): MeasurementEntry => ({
  habitId: "h",
  day,
  value,
  loggedAt: 0,
});

describe("trendLine", () => {
  it("is null with no entries", () => {
    expect(trendLine(m("words"), [], "2026-12-16")).toBeNull();
  });
  it("totals a daily Measurement over 7 days beside the 7 before", () => {
    const entries = [e("2026-12-16", 500), e("2026-12-12", 300), e("2026-12-05", 200)];
    expect(trendLine(m("words"), entries, "2026-12-16")).toBe(
      "800 words in the last 7 days (200 the 7 before)",
    );
  });
  it("shows a smoothed trend for weight and ignores other habits' entries", () => {
    const entries = [
      e("2026-12-01", 80),
      e("2026-12-08", 79),
      { ...e("2026-12-09", 10), habitId: "x" },
    ];
    expect(trendLine(m("kg", "weekly"), entries, "2026-12-16")).toBe("Trend 79.9 kg");
  });
  it("shows latest and previous for other weekly check-ins", () => {
    const entries = [e("2026-12-01", 90), e("2026-12-08", 89)];
    expect(trendLine(m("cm", "weekly"), entries, "2026-12-16")).toBe("Latest 89 cm, was 90");
  });
  it("ignores entries after the as-of day", () => {
    expect(trendLine(m("words"), [e("2026-12-20", 5)], "2026-12-16")).toBeNull();
  });
});

const days = (n: number, f: (i: number) => Partial<TrendRow>): TrendRow[] =>
  Array.from({ length: n }, (_, i) => ({
    day: `2026-11-${String(i + 1).padStart(2, "0")}`,
    mood: 3,
    energy: 3,
    sleep: null,
    habits: 0,
    urges: 0,
    ...f(i),
  }));

describe("crossAreaCard", () => {
  const together = (i: number) => (i % 2 === 0 ? { habits: 3, mood: 4 } : { habits: 0, mood: 2 });
  it("waits for 14 days of mood data", () => {
    expect(crossAreaCard(days(13, together))).toBeNull();
  });
  it("shows one neutral line after 14 days", () => {
    const card = crossAreaCard(days(14, together));
    expect(card).toBe(
      "More Habits done goes with higher mood: 4 on those days, 2 on the others. Just your own numbers side by side.",
    );
    expect(card).not.toMatch(/because|cause|leads|makes|improve/i);
  });
  it("says lower when it goes the other way", () => {
    const card = crossAreaCard(
      days(14, (i) => (i % 2 ? { habits: 3, mood: 2 } : { habits: 0, mood: 4 })),
    );
    expect(card).toContain("goes with lower mood: 2 on those days, 4 on the others");
  });
  it("shows nothing when the numbers barely differ", () => {
    expect(crossAreaCard(days(14, (i) => ({ habits: i % 2 ? 3 : 0 })))).toBeNull();
  });
});

describe("progressBlocks", () => {
  it("renders nothing for empty blocks", () => {
    expect(progressBlocks({ goals: 0, trends: 0, cross: false })).toEqual(["review", "drill"]);
  });
  it("is at most five blocks in order", () => {
    expect(progressBlocks({ goals: 2, trends: 1, cross: true })).toEqual([
      "goals",
      "trends",
      "cross",
      "review",
      "drill",
    ]);
  });
});
