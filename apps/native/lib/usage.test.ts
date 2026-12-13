import { describe, expect, it } from "vitest";

import { parseStay, reconcileWithUsageStats, rollStays, type Stay } from "./usage";

// Local-time helper so tests don't depend on the machine's timezone.
const at = (d: string, h: number, m = 0) =>
  new Date(`${d}T00:00:00`).getTime() + (h * 60 + m) * 60_000;

describe("parseStay", () => {
  it("parses '<start> <end> <pkg>'", () => {
    expect(parseStay("1000 5000 com.x")).toEqual({
      startMillis: 1000,
      endMillis: 5000,
      pkg: "com.x",
    });
  });
  it("rejects malformed lines and non-positive spans", () => {
    expect(parseStay("nope")).toBeNull();
    expect(parseStay("1000 1000 com.x")).toBeNull();
    expect(parseStay("5000 1000 com.x")).toBeNull();
  });
});

describe("rollStays", () => {
  it("sums time and counts opens per app per day", () => {
    const stays: Stay[] = [
      { pkg: "a", startMillis: at("2026-03-02", 9), endMillis: at("2026-03-02", 9, 10) },
      { pkg: "a", startMillis: at("2026-03-02", 12), endMillis: at("2026-03-02", 12, 5) },
      { pkg: "b", startMillis: at("2026-03-02", 13), endMillis: at("2026-03-02", 13, 1) },
    ];
    const rows = rollStays(stays);
    expect(rows).toContainEqual({ day: "2026-03-02", pkg: "a", ms: 15 * 60_000, opens: 2 });
    expect(rows).toContainEqual({ day: "2026-03-02", pkg: "b", ms: 60_000, opens: 1 });
    expect(rows).toHaveLength(2);
  });

  it("splits a Stay across midnight, counting the open on the day it began", () => {
    const rows = rollStays([
      { pkg: "a", startMillis: at("2026-03-02", 23, 50), endMillis: at("2026-03-03", 0, 20) },
    ]);
    expect(rows).toContainEqual({ day: "2026-03-02", pkg: "a", ms: 10 * 60_000, opens: 1 });
    expect(rows).toContainEqual({ day: "2026-03-03", pkg: "a", ms: 20 * 60_000, opens: 0 });
  });
});

describe("reconcileWithUsageStats", () => {
  const today = "2026-03-02";
  it("takes UsageStats time when the service missed some, keeping the service's opens", () => {
    const out = reconcileWithUsageStats(
      [{ day: today, pkg: "a", ms: 5 * 60_000, opens: 3 }],
      { a: 12 * 60_000 },
      today,
    );
    expect(out).toEqual([{ day: today, pkg: "a", ms: 12 * 60_000, opens: 3 }]);
  });
  it("keeps the service time when it is larger (UsageStats lags)", () => {
    const out = reconcileWithUsageStats(
      [{ day: today, pkg: "a", ms: 9 * 60_000, opens: 1 }],
      { a: 4 * 60_000 },
      today,
    );
    expect(out[0].ms).toBe(9 * 60_000);
  });
  it("adds apps only UsageStats knows about, with zero opens, and leaves other days alone", () => {
    const out = reconcileWithUsageStats(
      [{ day: "2026-03-01", pkg: "a", ms: 1000, opens: 1 }],
      { z: 60_000 },
      today,
    );
    expect(out).toContainEqual({ day: today, pkg: "z", ms: 60_000, opens: 0 });
    expect(out).toContainEqual({ day: "2026-03-01", pkg: "a", ms: 1000, opens: 1 });
  });
});
