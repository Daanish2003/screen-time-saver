import { describe, expect, it } from "vitest";

import {
  drainSessionRecords,
  FOCUS_PRESET_MINUTES,
  formatRemaining,
  parseSession,
  parseSessionRecord,
  remainingMillis,
  sessionNeedsAlert,
  type SessionRecordRow,
} from "./focus";

describe("presets", () => {
  it("offers 15, 25, 45 and 60 minutes", () => {
    expect(FOCUS_PRESET_MINUTES).toEqual([15, 25, 45, 60]);
  });
});

describe("parseSession", () => {
  it("parses the native session line", () => {
    expect(parseSession("BEAST 1000 1500000")).toEqual({
      mode: "BEAST",
      startMillis: 1000,
      plannedMillis: 1500000,
    });
  });

  it("is null for nothing or garbage", () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession("NORMAL 1 2")).toBeNull();
    expect(parseSession("FOCUS x 2")).toBeNull();
  });
});

describe("remaining time", () => {
  const session = { mode: "FOCUS" as const, startMillis: 1_000_000, plannedMillis: 25 * 60_000 };

  it("counts down to the end and never goes negative", () => {
    expect(remainingMillis(session, 1_000_000 + 60_000)).toBe(24 * 60_000);
    expect(remainingMillis(session, 1_000_000 + 99 * 60_000)).toBe(0);
  });

  it("formats as m:ss rounding up so it never shows 0:00 early", () => {
    expect(formatRemaining(24 * 60_000)).toBe("24:00");
    expect(formatRemaining(61_001)).toBe("1:02");
    expect(formatRemaining(9_000)).toBe("0:09");
    expect(formatRemaining(0)).toBe("0:00");
  });
});

describe("parseSessionRecord", () => {
  it("parses a finished session line", () => {
    expect(parseSessionRecord("FOCUS 1000 900000 300000 ENDED_EARLY")).toEqual({
      mode: "FOCUS",
      startMillis: 1000,
      plannedMillis: 900000,
      actualMillis: 300000,
      outcome: "ENDED_EARLY",
    });
  });

  it("rejects unknown outcomes and short lines", () => {
    expect(parseSessionRecord("FOCUS 1 2 3 WAT")).toBeNull();
    expect(parseSessionRecord("FOCUS 1 2")).toBeNull();
  });
});

describe("drainSessionRecords", () => {
  it("stores every record then removes them from the native queue", async () => {
    const lines = ["BEAST 1 100 100 COMPLETED", "junk", "FOCUS 2 100 50 EMERGENCY_EXIT"];
    const removed: number[] = [];
    const stored: SessionRecordRow[] = [];
    const n = await drainSessionRecords(
      { getSessionRecords: () => lines, removeSessionRecords: (c) => removed.push(c) },
      { insert: async (r) => void stored.push(r) },
    );
    expect(n).toBe(2);
    expect(stored.map((r) => r.outcome)).toEqual(["COMPLETED", "EMERGENCY_EXIT"]);
    expect(removed).toEqual([3]);
  });

  it("keeps the queue when storing fails", async () => {
    const removed: number[] = [];
    await expect(
      drainSessionRecords(
        {
          getSessionRecords: () => ["FOCUS 2 100 50 COMPLETED"],
          removeSessionRecords: (c) => removed.push(c),
        },
        {
          insert: async () => {
            throw new Error("disk full");
          },
        },
      ),
    ).rejects.toThrow("disk full");
    expect(removed).toEqual([]);
  });
});

describe("sessionNeedsAlert", () => {
  const session = { mode: "FOCUS" as const, startMillis: 0, plannedMillis: 1000 };

  it("alerts only when a session is running and the service is disabled", () => {
    expect(sessionNeedsAlert(session, false)).toBe(true);
    expect(sessionNeedsAlert(session, true)).toBe(false);
    expect(sessionNeedsAlert(null, false)).toBe(false);
  });
});
