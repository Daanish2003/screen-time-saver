import { describe, expect, it } from "vitest";

import {
  MAX_ACTIVE_HABITS,
  MAX_STACK,
  dueHabits,
  habitStatus,
  nextDueHabit,
  starterHref,
  validateHabit,
  type Habit,
  type HabitLog,
} from "./habits";

const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name: `Habit ${id}`,
  identityId: 1,
  areaId: "mind",
  cue: { kind: "time", time: "07:00" },
  starter: "Put on running shoes",
  full: "Run 30 minutes",
  activeDays: "1234567",
  reward: null,
  archivedAt: null,
  createdAt: Date.UTC(2026, 0, 1),
  ...over,
});
const log = (habitId: string, day: string, level: "starter" | "full" = "full"): HabitLog => ({
  habitId,
  day,
  level,
  loggedAt: 0,
});

// 2026-12-15 is a Tuesday.
const TODAY = "2026-12-15";

describe("habitStatus (never miss twice)", () => {
  const h = habit("a", { createdAt: new Date(2026, 11, 1).getTime() });

  it("counts a day logged at either level as done", () => {
    const s = habitStatus(h, [log("a", TODAY, "starter")], TODAY);
    expect(s.doneToday).toBe(true);
    expect(s.level).toBe("starter");
    expect(s.streak).toBe(1);
  });

  it("one miss keeps the streak and shows the recovery prompt", () => {
    const logs = [log("a", "2026-12-12"), log("a", "2026-12-13")];
    const s = habitStatus(h, logs, TODAY); // 12-14 missed
    expect(s.streak).toBe(2);
    expect(s.recovery).toBe("recover");
    expect(s.recoveryPrompt).toBe(
      "Missed yesterday. Do the Starter version today to keep your streak.",
    );
  });

  it("two misses in a row reset the streak and drop the prompt", () => {
    const s = habitStatus(h, [log("a", "2026-12-12")], TODAY); // 13 and 14 missed
    expect(s.streak).toBe(0);
    expect(s.recovery).toBe("none");
  });

  it("logging after a miss continues the streak", () => {
    const logs = [log("a", "2026-12-12"), log("a", "2026-12-13"), log("a", TODAY, "starter")];
    const s = habitStatus(h, logs, TODAY);
    expect(s.streak).toBe(3);
    expect(s.recovery).toBe("none");
  });

  it("a Habit not yet done today is not a miss", () => {
    const s = habitStatus(h, [log("a", "2026-12-14")], TODAY);
    expect(s.streak).toBe(1);
    expect(s.recovery).toBe("none");
  });

  it("only active days can be missed", () => {
    // Mon/Wed/Fri habit; today Wed 2026-12-16; done Mon, Tue is not an active day.
    const mwf = habit("m", { activeDays: "135", createdAt: new Date(2026, 11, 1).getTime() });
    const s = habitStatus(mwf, [log("m", "2026-12-14")], "2026-12-16");
    expect(s.streak).toBe(1);
    expect(s.recovery).toBe("none");
    // Missing Friday and next Monday breaks it.
    const s2 = habitStatus(mwf, [log("m", "2026-12-14")], "2026-12-23"); // Wed; missed Fri 18, Mon 21
    expect(s2.streak).toBe(0);
  });
});

describe("dueHabits and nextDueHabit", () => {
  it("lists active, unarchived, not-done Habits scheduled today, ordered by Cue time", () => {
    const hs = [
      habit("late", { cue: { kind: "time", time: "21:00" } }),
      habit("early", { cue: { kind: "time", time: "06:30" } }),
      habit("done"),
      habit("old", { archivedAt: 5 }),
      habit("wed", { activeDays: "3" }), // Tuesday: not scheduled
    ];
    const due = dueHabits(hs, [log("done", TODAY)], TODAY).map((h) => h.id);
    expect(due).toEqual(["early", "late"]);
  });

  it("puts stacked Habits right after the Habit they follow", () => {
    const hs = [
      habit("a", { cue: { kind: "time", time: "07:00" } }),
      habit("z", { cue: { kind: "time", time: "08:00" } }),
      habit("b", { cue: { kind: "after", habitId: "a" } }),
    ];
    expect(dueHabits(hs, [], TODAY).map((h) => h.id)).toEqual(["a", "b", "z"]);
  });

  it("nextDueHabit returns the first due Habit with its Starter version", () => {
    const hs = [habit("a"), habit("b", { cue: { kind: "after", habitId: "a" } })];
    expect(nextDueHabit(hs, [], TODAY)?.id).toBe("a");
    expect(nextDueHabit(hs, [log("a", TODAY)], TODAY)?.starter).toBe("Put on running shoes");
    expect(nextDueHabit(hs, [log("a", TODAY), log("b", TODAY)], TODAY)).toBeNull();
  });
});

describe("validateHabit (caps and rules)", () => {
  const input = {
    name: "Run",
    starter: "Put on shoes",
    full: "Run 30 min",
    activeDays: "12345",
    cue: { kind: "time", time: "07:00" } as const,
  };
  const after = (habitId: string) => ({ ...input, cue: { kind: "after", habitId } as const });

  it("accepts a valid Habit", () => {
    expect(validateHabit(input, [], null)).toBeNull();
  });

  it("requires a name and a Starter version", () => {
    expect(validateHabit({ ...input, name: " " }, [], null)).toMatch(/name/i);
    expect(validateHabit({ ...input, starter: "" }, [], null)).toMatch(/starter/i);
  });

  it("keeps the Starter version short (2 minutes or less by wording)", () => {
    expect(validateHabit({ ...input, starter: "x".repeat(81) }, [], null)).toMatch(/short/i);
  });

  it("requires at least one valid active day", () => {
    expect(validateHabit({ ...input, activeDays: "" }, [], null)).toMatch(/day/i);
    expect(validateHabit({ ...input, activeDays: "9" }, [], null)).toMatch(/day/i);
  });

  it("caps active Habits at 7 but ignores archived ones", () => {
    const seven = Array.from({ length: MAX_ACTIVE_HABITS }, (_, i) => habit(`h${i}`));
    expect(validateHabit(input, seven, null)).toMatch(/7 active/i);
    const archived = [...seven.slice(1), habit("gone", { archivedAt: 1 })];
    expect(validateHabit(input, archived, null)).toBeNull();
  });

  it("editing an existing Habit does not count it against the cap", () => {
    const seven = Array.from({ length: MAX_ACTIVE_HABITS }, (_, i) => habit(`h${i}`));
    expect(validateHabit(input, seven, "h0")).toBeNull();
  });

  it("limits a stack to 3 Habits", () => {
    const a = habit("a");
    const b = habit("b", { cue: { kind: "after", habitId: "a" } });
    const c = habit("c", { cue: { kind: "after", habitId: "b" } });
    expect(MAX_STACK).toBe(3);
    expect(validateHabit(after("b"), [a, b], null)).toBeNull();
    expect(validateHabit(after("c"), [a, b, c], null)).toMatch(/3 Habits/);
  });

  it("allows only one Habit to follow another and rejects missing targets", () => {
    const a = habit("a");
    const b = habit("b", { cue: { kind: "after", habitId: "a" } });
    expect(validateHabit(after("a"), [a, b], null)).toMatch(/already/i);
    expect(validateHabit(after("zzz"), [a], null)).toMatch(/active/i);
  });

  it("rejects a Cue that loops back through an edited Habit", () => {
    const a = habit("a");
    const b = habit("b", { cue: { kind: "after", habitId: "a" } });
    expect(validateHabit(after("b"), [a, b], "a")).toMatch(/loop|itself/i);
  });
});

describe("starterHref", () => {
  it("opens the next due Habit, or Today when none is due", () => {
    expect(starterHref({ id: "h1" })).toBe("/habit/h1");
    expect(starterHref(null)).toBe("/");
  });
});
