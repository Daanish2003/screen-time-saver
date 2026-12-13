import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import {
  drainNudges,
  nudgeAward,
  parseNudge,
  NUDGE_BONUS_XP,
  NUDGE_BONUS_POINTS,
  type NudgeSink,
  type NudgeSource,
} from "./nudges";

describe("parseNudge", () => {
  it("parses a queue line", () => {
    expect(parseNudge("5000 com.x CONTINUOUS LEFT 1")).toEqual({
      atMillis: 5000,
      pkg: "com.x",
      trigger: "CONTINUOUS",
      outcome: "LEFT",
      bonus: true,
    });
    expect(parseNudge("5000 com.x OPENS DISMISSED 0")?.bonus).toBe(false);
  });

  it("rejects garbage", () => {
    expect(parseNudge("junk")).toBeNull();
    expect(parseNudge("1 p NOPE LEFT 1")).toBeNull();
    expect(parseNudge("1 p OPENS NOPE 1")).toBeNull();
    expect(parseNudge("x p OPENS LEFT 1")).toBeNull();
  });
});

describe("nudgeAward", () => {
  it("is an idempotent small XP and Points Award for a bonus Nudge, else nothing", () => {
    const base = { atMillis: 9, pkg: "com.x", trigger: "OPENS", outcome: "ACCEPTED" } as const;
    expect(nudgeAward({ ...base, bonus: true })).toEqual({
      reason: "NUDGE_RESPONSE",
      sourceId: "nudge:9:com.x",
      xp: NUDGE_BONUS_XP,
      points: NUDGE_BONUS_POINTS,
    });
    expect(nudgeAward({ ...base, bonus: false })).toBeNull();
  });
});

describe("drainNudges", () => {
  it("stores parsed Nudges then removes exactly the lines it read", async () => {
    const calls: string[] = [];
    const source: NudgeSource = {
      getNudges: () => ["1 a OPENS LEFT 1", "junk", "2 b CONTINUOUS IGNORED 0"],
      removeNudges: (n) => calls.push(`remove ${n}`),
    };
    const stored: number[] = [];
    const sink: NudgeSink = { insert: async (n) => void stored.push(n.atMillis) };
    expect(await drainNudges(source, sink)).toBe(2);
    expect(stored).toEqual([1, 2]);
    expect(calls).toEqual(["remove 3"]);
  });

  it("keeps the queue when storing fails", async () => {
    const calls: string[] = [];
    const source: NudgeSource = {
      getNudges: () => ["1 a OPENS LEFT 1"],
      removeNudges: (n) => calls.push(`remove ${n}`),
    };
    const sink: NudgeSink = {
      insert: async () => {
        throw new Error("disk");
      },
    };
    await expect(drainNudges(source, sink)).rejects.toThrow("disk");
    expect(calls).toEqual([]);
  });
});

describe("nudge migration", () => {
  it("creates the nudge table keyed by shown time and app", () => {
    const sql = MIGRATIONS.find((m) => m.includes("CREATE TABLE nudge"))!;
    expect(sql).toContain("CREATE TABLE nudge");
    expect(sql).toContain("PRIMARY KEY (at_millis, pkg)");
  });
});

describe("nudge Award points", () => {
  it("is a small positive number of Points (stories 23/24)", () => {
    expect(NUDGE_BONUS_POINTS).toBeGreaterThan(0);
    expect(NUDGE_BONUS_POINTS).toBeLessThanOrEqual(NUDGE_BONUS_XP);
  });
});
