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

describe("Sites in Insights are count-only", () => {
  const ev = (d: string, pkg: string, outcome: "WENT_BACK" | "CONTINUED") => ({
    atMillis: at(d),
    pkg,
    outcome,
    reason: outcome === "CONTINUED" ? "Bored" : null,
  });

  it("counts Block events, Passes and Urges per Site, most blocked first", () => {
    const r = buildInsights({
      ...base,
      sites: ["reddit.com", "x.com", "quiet.com"],
      events: [
        ev("2026-12-13", "reddit.com", "WENT_BACK"),
        ev("2026-12-12", "reddit.com", "CONTINUED"),
        ev("2026-12-12", "x.com", "CONTINUED"),
        ev("2026-12-12", "x.com", "CONTINUED"),
        ev("2026-12-12", "x.com", "CONTINUED"),
        ev("2026-12-12", "com.app", "CONTINUED"), // an app is not a Site
        ev("2026-12-01", "reddit.com", "CONTINUED"), // outside the window
      ],
      urges: [
        { site: "reddit.com", loggedAt: at("2026-12-13") },
        { site: "reddit.com", loggedAt: at("2026-12-02") }, // outside
        { site: null, loggedAt: at("2026-12-13") },
      ],
    });
    expect(r.sites).toEqual([
      { domain: "x.com", blocks: 3, passes: 3, urges: 0 },
      { domain: "reddit.com", blocks: 2, passes: 1, urges: 1 },
    ]);
  });

  it("has no time for a Site: no usage row ever makes one an app", () => {
    const r = buildInsights({
      ...base,
      sites: ["reddit.com"],
      usage: [{ day: "2026-12-13", pkg: "reddit.com", ms: 5 * MIN, opens: 1 }],
    });
    expect(r.apps).toEqual([]);
    expect(r.totalMs).toBe(0);
    expect(r.sites).toEqual([]);
  });

  it("the weekly summary mentions Site blocks as counts only", () => {
    const r = buildInsights({
      ...base,
      sites: ["reddit.com"],
      events: [ev("2026-12-13", "reddit.com", "WENT_BACK")],
    });
    const text = weeklySummary(r, {});
    expect(text).toContain("Sites: reddit.com 1 block");
    expect(text).not.toMatch(/reddit\.com \d+m/);
  });
});
