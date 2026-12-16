import { describe, expect, it } from "vitest";

import {
  describeDays,
  describeSchedule,
  formatMinute,
  parseMinute,
  parsePause,
  parsePauseRecord,
  scheduleLines,
  type ScheduleRow,
} from "./schedules";

const blocklist = [
  { pkg: "com.a", groupId: "g1" },
  { pkg: "com.b", groupId: "g1" },
  { pkg: "com.c", groupId: null },
];
const row = (o: Partial<ScheduleRow>): ScheduleRow => ({
  id: "s1",
  days: [1, 2, 3, 4, 5],
  startMin: 540,
  endMin: 1020,
  mode: "FOCUS",
  pkg: null,
  groupId: "g1",
  enabled: true,
  ...o,
});

describe("scheduleLines", () => {
  it("expands a Group Schedule to its members in the service's line format", () => {
    expect(scheduleLines([row({})], blocklist)).toEqual([
      '{"v":1,"id":"s1","enabled":true,"mode":"FOCUS","days":[1,2,3,4,5],"start":540,"end":1020,"pkgs":["com.a","com.b"]}',
    ]);
  });

  it("mirrors a single-app Schedule, switched off and as Beast Mode", () => {
    const r = row({ pkg: "com.c", groupId: null, enabled: false, mode: "BEAST", days: [7, 6] });
    expect(scheduleLines([r], blocklist)).toEqual([
      '{"v":1,"id":"s1","enabled":false,"mode":"BEAST","days":[6,7],"start":540,"end":1020,"pkgs":["com.c"]}',
    ]);
  });

  it("drops a Schedule whose Group has no members", () => {
    expect(scheduleLines([row({ groupId: "gone" })], blocklist)).toEqual([]);
  });

  it("covers a Group's Sites beside its apps when they are passed in as members", () => {
    const mixed = [...blocklist, { pkg: "reddit.com", groupId: "g1" }];
    expect(scheduleLines([row({})], mixed)[0]).toContain('"pkgs":["com.a","com.b","reddit.com"]');
  });
});

describe("describing a Schedule", () => {
  it("names day sets", () => {
    expect(describeDays([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
    expect(describeDays([5, 4, 3, 2, 1])).toBe("Weekdays");
    expect(describeDays([6, 7])).toBe("Weekends");
    expect(describeDays([3, 1])).toBe("Mon, Wed");
  });

  it("formats times and flags overnight ranges", () => {
    expect(formatMinute(9 * 60 + 5)).toBe("09:05");
    expect(describeSchedule(row({}))).toBe("Weekdays, 09:00 to 17:00");
    expect(describeSchedule(row({ days: [5], startMin: 1320, endMin: 420 }))).toBe(
      "Fri, 22:00 to 07:00 next day",
    );
  });
});

describe("parseMinute", () => {
  it("accepts HH:MM and rejects the rest", () => {
    expect(parseMinute("22:30")).toBe(1350);
    expect(parseMinute("7:05")).toBe(425);
    expect(parseMinute("24:00")).toBeNull();
    expect(parseMinute("12:60")).toBeNull();
    expect(parseMinute("noon")).toBeNull();
  });
});

describe("Pause lines from the service", () => {
  it("reads the open Pause with and without an end time", () => {
    expect(parsePause("1000 5000")).toEqual({ startMillis: 1000, untilMillis: 5000 });
    expect(parsePause("1000")).toEqual({ startMillis: 1000, untilMillis: null });
    expect(parsePause(null)).toBeNull();
  });

  it("reads finished periods", () => {
    expect(parsePauseRecord("1000 5000")).toEqual({ startMillis: 1000, endMillis: 5000 });
    expect(parsePauseRecord("junk")).toBeNull();
    expect(parsePauseRecord("1000")).toBeNull();
  });
});
