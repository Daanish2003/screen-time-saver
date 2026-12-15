import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import {
  DEFAULT_SETTINGS,
  RANGES,
  adjust,
  decodeSettings,
  encodeSettings,
  mirrorPayload,
  validateSettings,
} from "./settings";

describe("settings migration", () => {
  it("is appended after the nudge migration and keys rows by name", () => {
    const sql = MIGRATIONS.find((m) => m.includes("CREATE TABLE setting"))!;
    expect(sql).toContain("key TEXT PRIMARY KEY");
    expect(MIGRATIONS.findIndex((m) => m.includes("CREATE TABLE nudge"))).toBeLessThan(
      MIGRATIONS.indexOf(sql),
    );
  });
});

describe("defaults", () => {
  it("are a 5 minute Pass, 3 per day, 10 second countdown, Nudges on at 10 min / 6 opens, report on", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      passMinutes: 5,
      dailyCap: 3,
      countdownSeconds: 10,
      nudgesEnabled: true,
      nudgeContinuousMinutes: 10,
      nudgeOpensPerHour: 6,
      sundayReportEnabled: true,
      dailyGoalMinutes: 180,
    });
  });
});

describe("validateSettings", () => {
  it("keeps valid values", () => {
    const s = { ...DEFAULT_SETTINGS, passMinutes: 7, dailyCap: 4 };
    expect(validateSettings(s)).toEqual(s);
  });

  it("clamps numbers into their ranges", () => {
    const s = validateSettings({
      passMinutes: 0,
      dailyCap: 99,
      countdownSeconds: -5,
      nudgeContinuousMinutes: 100000,
      nudgeOpensPerHour: 0,
    });
    expect(s.passMinutes).toBe(1);
    expect(s.dailyCap).toBe(10);
    expect(s.countdownSeconds).toBe(0);
    expect(s.nudgeContinuousMinutes).toBe(120);
    expect(s.nudgeOpensPerHour).toBe(1);
  });

  it("falls back to defaults for junk and rounds fractions", () => {
    const s = validateSettings({
      passMinutes: Number.NaN,
      dailyCap: "3" as unknown as number,
      countdownSeconds: 12.6,
      nudgesEnabled: "yes" as unknown as boolean,
    });
    expect(s.passMinutes).toBe(5);
    expect(s.dailyCap).toBe(3);
    expect(s.countdownSeconds).toBe(13);
    expect(s.nudgesEnabled).toBe(true);
  });

  it("matches the native Kotlin ranges", () => {
    expect(RANGES.passMinutes).toEqual({ min: 1, max: 30 });
    expect(RANGES.dailyCap).toEqual({ min: 1, max: 10 });
    expect(RANGES.countdownSeconds).toEqual({ min: 0, max: 60 });
  });
});

describe("adjust", () => {
  it("steps a number and stays in range", () => {
    expect(adjust(DEFAULT_SETTINGS, "passMinutes", 1).passMinutes).toBe(6);
    expect(adjust(DEFAULT_SETTINGS, "dailyCap", -10).dailyCap).toBe(1);
    expect(adjust(DEFAULT_SETTINGS, "countdownSeconds", 100).countdownSeconds).toBe(60);
  });
});

describe("storage encoding", () => {
  it("round-trips through key/value rows", () => {
    const s = {
      ...DEFAULT_SETTINGS,
      passMinutes: 2,
      nudgesEnabled: false,
      sundayReportEnabled: false,
    };
    expect(decodeSettings(encodeSettings(s))).toEqual(s);
  });

  it("decodes missing or garbage rows to defaults", () => {
    expect(decodeSettings({})).toEqual(DEFAULT_SETTINGS);
    expect(decodeSettings({ passMinutes: "abc", nudgesEnabled: "maybe" })).toEqual(
      DEFAULT_SETTINGS,
    );
  });
});

describe("mirrorPayload", () => {
  it("shapes the native calls", () => {
    const s = { ...DEFAULT_SETTINGS, passMinutes: 2, countdownSeconds: 3, nudgesEnabled: false };
    expect(mirrorPayload(s)).toEqual({
      pass: { passMinutes: 2, dailyCap: 3, countdownSeconds: 3 },
      nudge: { enabled: false, continuousMinutes: 10, opensPerHour: 6 },
      sundayReportEnabled: true,
    });
  });

  it("never sends out-of-range values", () => {
    const p = mirrorPayload({ ...DEFAULT_SETTINGS, passMinutes: 9999 });
    expect(p.pass.passMinutes).toBe(30);
  });
});
