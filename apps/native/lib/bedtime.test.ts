import { describe, expect, it } from "vitest";

import { bedtimePreset, inWindow, quietLevel } from "./bedtime";
import { scheduleLines, type ScheduleRow } from "./schedules";

const blocklist = [
  { pkg: "com.a", groupId: "g1" },
  { pkg: "com.b", groupId: "g1" },
  { pkg: "com.c", groupId: null },
  { pkg: "com.d", groupId: null },
];
const asRows = (inputs: ReturnType<typeof bedtimePreset>["schedules"]): ScheduleRow[] =>
  inputs.map((s, i) => ({ ...s, id: `b${i}`, enabled: true }));

describe("bedtime preset", () => {
  it("creates an every-night Focus Session Schedule covering the whole Blocklist", () => {
    const { schedules } = bedtimePreset(blocklist);
    const pkgs = scheduleLines(asRows(schedules), blocklist).flatMap(
      (l) => JSON.parse(l).pkgs as string[],
    );
    expect(pkgs.sort()).toEqual(["com.a", "com.b", "com.c", "com.d"]);
    for (const s of schedules) {
      expect(s.mode).toBe("FOCUS");
      expect(s.days).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(s.startMin).toBe(22 * 60);
      expect(s.endMin).toBe(7 * 60);
    }
  });

  it("accepts custom times and creates nothing for an empty Blocklist", () => {
    expect(bedtimePreset([], 23 * 60, 6 * 60).schedules).toEqual([]);
    expect(bedtimePreset(blocklist, 23 * 60, 6 * 60).schedules[0]).toMatchObject({
      startMin: 1380,
      endMin: 360,
    });
  });
});

describe("the overnight window", () => {
  const w = { days: [1, 2, 3, 4, 5, 6, 7], startMin: 22 * 60, endMin: 7 * 60 };
  // 2026-01-05 is a Monday.
  const at = (day: number, h: number, m = 0) => new Date(2026, 0, day, h, m);

  it("blocks before midnight, after midnight, and ends after the window", () => {
    expect(inWindow(w, at(5, 21, 59))).toBe(false);
    expect(inWindow(w, at(5, 22))).toBe(true);
    expect(inWindow(w, at(6, 0, 30))).toBe(true);
    expect(inWindow(w, at(6, 6, 59))).toBe(true);
    expect(inWindow(w, at(6, 7))).toBe(false);
  });

  it("attributes the after-midnight part to the day the window started", () => {
    const monOnly = { ...w, days: [1] };
    expect(inWindow(monOnly, at(6, 1))).toBe(true); // Tue 01:00, started Mon
    expect(inWindow(monOnly, at(5, 1))).toBe(false); // Mon 01:00, started Sun
    expect(inWindow(monOnly, at(12, 23))).toBe(true); // next Monday night
  });
});

describe("quiet mode", () => {
  const w = { days: [1, 2, 3, 4, 5, 6, 7], startMin: 22 * 60, endMin: 7 * 60 };
  it("dims notifications only while the window is open", () => {
    expect(quietLevel(w, new Date(2026, 0, 5, 23))).toBe("dimmed");
    expect(quietLevel(w, new Date(2026, 0, 5, 12))).toBe("normal");
  });
});
