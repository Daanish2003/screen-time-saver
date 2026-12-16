import { describe, expect, it } from "vitest";

import {
  BreathingStep,
  PRESET_TRIGGERS,
  RESET_LENGTHS,
  dayDate,
  habitReplacement,
  programState,
  urgeHref,
  type ResetProgram,
} from "./reset";

const prog = (over: Partial<ResetProgram> = {}): ResetProgram => ({
  id: "p1",
  length: 3,
  start: "2026-12-01",
  groupId: null,
  pkgs: [],
  sites: [],
  scheduleId: null,
  replacement: null,
  status: "active",
  ...over,
});

describe("program days", () => {
  it("offers 3, 7 and 14 day programs", () => {
    expect(RESET_LENGTHS).toEqual([3, 7, 14]);
  });

  it("day 1 is the start date", () => {
    expect(dayDate(prog(), 1)).toBe("2026-12-01");
    expect(dayDate(prog({ start: "2026-12-30" }), 3)).toBe("2027-01-01");
  });
});

describe("programState", () => {
  it("shows the day count and today's result", () => {
    const s = programState(prog(), [{ date: "2026-12-01", result: "held" }], "2026-12-02");
    expect(s).toMatchObject({ dayNumber: 2, length: 3, todayResult: null, complete: false });
    expect(s.held).toBe(1);
    expect(s.slipped).toBe(0);
  });

  it("a slip does not end the program, and the next day starts clean", () => {
    const days = [{ date: "2026-12-01", result: "slipped" as const }];
    const s = programState(prog(), days, "2026-12-02");
    expect(s.complete).toBe(false);
    expect(s.todayResult).toBeNull();
    expect(s.slipped).toBe(1);
  });

  it("completes when the last day is marked, even if not perfect", () => {
    const days = [
      { date: "2026-12-01", result: "slipped" as const },
      { date: "2026-12-02", result: "held" as const },
      { date: "2026-12-03", result: "slipped" as const },
    ];
    expect(programState(prog(), days, "2026-12-03").complete).toBe(true);
  });

  it("completes once the length is reached in time, marked or not", () => {
    expect(programState(prog(), [], "2026-12-04").complete).toBe(true);
    expect(programState(prog(), [], "2026-12-03").complete).toBe(false);
  });

  it("caps the day number at the length", () => {
    expect(programState(prog(), [], "2026-12-20").dayNumber).toBe(3);
  });

  it("reads today's result", () => {
    const s = programState(prog(), [{ date: "2026-12-01", result: "held" }], "2026-12-01");
    expect(s.todayResult).toBe("held");
  });
});

describe("urge log helpers", () => {
  it("opens the Urge log pre-filled with a blocked app", () => {
    expect(urgeHref("com.zhiliaoapp.musically")).toBe("/urge?pkg=com.zhiliaoapp.musically");
    expect(urgeHref()).toBe("/urge");
  });

  it("has preset Triggers", () => {
    expect(PRESET_TRIGGERS).toContain("Boredom");
    expect(new Set(PRESET_TRIGGERS).size).toBe(PRESET_TRIGGERS.length);
  });
});

describe("BreathingStep (port of the v2 block-screen breathing step)", () => {
  const step = new BreathingStep(10);
  it("is done when the seconds pass and counts down rounded up", () => {
    expect(step.isDone(9999)).toBe(false);
    expect(step.isDone(10000)).toBe(true);
    expect(step.secondsLeft(9500)).toBe(1);
  });
  it("alternates inhale and exhale every four seconds", () => {
    expect(step.phaseAt(3999)).toBe("INHALE");
    expect(step.phaseAt(4000)).toBe("EXHALE");
    expect(step.fillAt(2000)).toBe(0.5);
    expect(step.instruction(0)).toBe("Breathe in...");
    expect(step.instruction(5000)).toBe("Breathe out...");
  });
});

describe("habitReplacement", () => {
  it("names the Habit's Starter version as the replacement", () => {
    expect(habitReplacement({ name: "Walk", starter: "Put on shoes" })).toBe(
      "Put on shoes (Walk, Starter version)",
    );
  });
});
