import { MIN } from "./usage";
import { describe, expect, it } from "vitest";

import { buildInsights, weeklySummary, type InsightsInput } from "./insights";

const at = (day: string, h = 12) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const NOW = at("2026-12-13", 20); // a Sunday

const base: InsightsInput = { now: NOW, usage: [], events: [], gaps: [] };

describe("buildInsights", () => {
  it("covers the 7 days ending today, oldest first, with zero-filled days", () => {
    const r = buildInsights({
      ...base,
      usage: [
        { day: "2026-12-13", pkg: "a", ms: 30 * MIN, opens: 2 },
        { day: "2026-12-13", pkg: "b", ms: 10 * MIN, opens: 1 },
        { day: "2026-12-10", pkg: "a", ms: 5 * MIN, opens: 1 },
        { day: "2026-12-06", pkg: "a", ms: 99 * MIN, opens: 9 }, // 8 days ago: outside
      ],
    });
    expect(r.days.map((d) => d.day)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    expect(r.days.map((d) => d.ms / MIN)).toEqual([0, 0, 0, 5, 0, 0, 40]);
    expect(r.totalMs).toBe(45 * MIN);
  });

  it("ranks apps by time over the week and sums opens", () => {
    const r = buildInsights({
      ...base,
      usage: [
        { day: "2026-12-13", pkg: "a", ms: 30 * MIN, opens: 2 },
        { day: "2026-12-12", pkg: "b", ms: 40 * MIN, opens: 4 },
        { day: "2026-12-12", pkg: "a", ms: 5 * MIN, opens: 1 },
      ],
    });
    expect(r.apps).toEqual([
      { pkg: "b", ms: 40 * MIN, opens: 4 },
      { pkg: "a", ms: 35 * MIN, opens: 3 },
    ]);
  });

  it("counts Continued reasons and Went back from the week's Reason log", () => {
    const ev = (d: string, outcome: "WENT_BACK" | "CONTINUED", reason: string | null) => ({
      atMillis: at(d),
      pkg: "a",
      outcome,
      reason,
    });
    const r = buildInsights({
      ...base,
      events: [
        ev("2026-12-13", "CONTINUED", "Work"),
        ev("2026-12-12", "CONTINUED", "Work"),
        ev("2026-12-12", "CONTINUED", "Bored"),
        ev("2026-12-11", "WENT_BACK", null),
        ev("2026-12-01", "CONTINUED", "Bored"), // too old
      ],
    });
    expect(r.reasons).toEqual([
      { reason: "Work", count: 2 },
      { reason: "Bored", count: 1 },
    ]);
    expect(r.wentBack).toBe(1);
  });

  it("lists Unprotected gaps that touch the week, newest first", () => {
    const r = buildInsights({
      ...base,
      gaps: [
        { start: at("2026-12-01"), end: at("2026-12-01", 14) },
        { start: at("2026-12-09", 8), end: at("2026-12-09", 10) },
        { start: at("2026-12-12", 8), end: at("2026-12-12", 9) },
      ],
    });
    expect(r.gaps.map((g) => g.start)).toEqual([at("2026-12-12", 8), at("2026-12-09", 8)]);
    expect(r.gapMs).toBe(3 * 60 * MIN);
  });

  it("lists a Payment mode gap but does not count it as time unprotected", () => {
    const r = buildInsights({
      ...base,
      gaps: [{ start: at("2026-12-12", 8), end: at("2026-12-12", 8) + 60_000, kind: "payment" }],
    });
    expect(r.gaps).toHaveLength(1);
    expect(r.gapMs).toBe(0);
  });
});

describe("weeklySummary", () => {
  it("renders a shareable text with total, daily average, top apps, reasons and gaps", () => {
    const insights = buildInsights({
      ...base,
      usage: [
        { day: "2026-12-13", pkg: "com.a", ms: 140 * MIN, opens: 2 },
        { day: "2026-12-12", pkg: "com.b", ms: 70 * MIN, opens: 4 },
      ],
      events: [
        { atMillis: at("2026-12-13"), pkg: "com.a", outcome: "CONTINUED", reason: "Work" },
        { atMillis: at("2026-12-13"), pkg: "com.a", outcome: "WENT_BACK", reason: null },
      ],
      gaps: [{ start: at("2026-12-12", 8), end: at("2026-12-12", 9) }],
    });
    expect(weeklySummary(insights, { "com.a": "Alpha" })).toBe(
      [
        "My week with Stillquest (7 Dec - 13 Dec)",
        "Screen time: 3h 30m (30m a day)",
        "Top apps: Alpha 2h 20m, com.b 1h 10m",
        "Blocks: went back 1, continued 1 (Work 1)",
        "Blocking was off for 1h 00m.",
      ].join("\n"),
    );
  });

  it("omits sections with nothing to say", () => {
    const text = weeklySummary(buildInsights(base), {});
    expect(text).toBe(
      ["My week with Stillquest (7 Dec - 13 Dec)", "Screen time: 0m (0m a day)"].join("\n"),
    );
  });
});
