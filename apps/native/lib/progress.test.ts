import { MIN } from "./usage";
import { describe, expect, it } from "vitest";

import type { SessionRecordRow } from "./focus";
import {
  BADGES,
  QUESTS,
  addDays,
  currentStreak,
  daysUnderLimits,
  evaluateProgress,
  levelForXp,
  pausedDays,
  totals,
  weekStart,
  type Award,
  type ProgressInput,
} from "./progress";

const at = (day: string, h = 12) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const session = (
  day: string,
  min: number,
  over: Partial<SessionRecordRow> = {},
): SessionRecordRow => ({
  mode: "FOCUS",
  startMillis: at(day, 9),
  plannedMillis: min * MIN,
  actualMillis: min * MIN,
  outcome: "COMPLETED",
  ...over,
});
const usage = (day: string, ms: number, opens = 1, pkg = "a.b") => ({ day, pkg, ms, opens });
const minutesLimit = { kind: "minutes" as const, value: 60, pkgs: ["a.b"] };

function input(over: Partial<ProgressInput> = {}): ProgressInput {
  return {
    now: at("2026-03-12"), // a Thursday
    firstDay: "2026-03-01",
    limits: [minutesLimit],
    usage: [],
    sessions: [],
    pausePeriods: [],
    awards: [],
    unlockedBadges: [],
    ...over,
  };
}

const store = (
  awards: { xp: number; points: number; reason: Award["reason"]; sourceId: string }[],
) => awards.map((a, i): Award => ({ ...a, id: `${i}`, atMillis: 1 }));

describe("levelForXp", () => {
  it("is derived from XP with rising thresholds", () => {
    expect(levelForXp(0).level).toBe(1);
    expect(levelForXp(99).level).toBe(1);
    expect(levelForXp(100).level).toBe(2);
    expect(levelForXp(399).level).toBe(2);
    expect(levelForXp(400).level).toBe(3);
    expect(levelForXp(900).level).toBe(4);
  });
  it("reports progress to the next level", () => {
    expect(levelForXp(250)).toEqual({ level: 2, intoLevel: 150, forNext: 300 });
  });
  it("treats negative XP as zero", () => {
    expect(levelForXp(-5).level).toBe(1);
  });
});

describe("dates", () => {
  it("adds days across month ends", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("starts the week on Monday", () => {
    expect(weekStart("2026-03-12")).toBe("2026-03-09");
    expect(weekStart("2026-03-09")).toBe("2026-03-09");
    expect(weekStart("2026-03-15")).toBe("2026-03-09");
  });
});

describe("daysUnderLimits", () => {
  it("is under when minutes and opens are within every Limit", () => {
    const limits = [minutesLimit, { kind: "opens" as const, value: 5, pkgs: ["a.b"] }];
    expect(daysUnderLimits(limits, [usage("d", 59 * MIN, 5)])("d")).toBe(true);
    expect(daysUnderLimits(limits, [usage("d", 61 * MIN, 1)])("d")).toBe(false);
    expect(daysUnderLimits(limits, [usage("d", 1 * MIN, 6)])("d")).toBe(false);
  });
  it("treats hitting a minutes Limit exactly as NOT under (the engine blocks at used >= limit)", () => {
    expect(daysUnderLimits([minutesLimit], [usage("d", 60 * MIN - 1, 0)])("d")).toBe(true);
    expect(daysUnderLimits([minutesLimit], [usage("d", 60 * MIN, 0)])("d")).toBe(false);
  });
  it("allows exactly the opens Limit (the engine blocks the open after it)", () => {
    const opens = { kind: "opens" as const, value: 5, pkgs: ["a.b"] };
    expect(daysUnderLimits([opens], [usage("d", MIN, 5)])("d")).toBe(true);
    expect(daysUnderLimits([opens], [usage("d", MIN, 6)])("d")).toBe(false);
  });
  it("sums usage across a Group's apps", () => {
    const g = { kind: "minutes" as const, value: 30, pkgs: ["a", "b"] };
    const rows = [usage("d", 20 * MIN, 1, "a"), usage("d", 20 * MIN, 1, "b")];
    expect(daysUnderLimits([g], rows)("d")).toBe(false);
  });
  it("has nothing to be under when there are no Limits", () => {
    expect(daysUnderLimits([], [])("d")).toBe(false);
  });
  it("counts a day with no usage as under", () => {
    expect(daysUnderLimits([minutesLimit], [])("d")).toBe(true);
  });
});

describe("pausedDays", () => {
  it("covers every day a Pause period touches, open-ended up to now", () => {
    const set = pausedDays(
      [
        { startMillis: at("2026-03-03", 22), endMillis: at("2026-03-05", 1) },
        { startMillis: at("2026-03-11", 8), endMillis: null },
      ],
      at("2026-03-12"),
    );
    expect([...set].sort()).toEqual([
      "2026-03-03",
      "2026-03-04",
      "2026-03-05",
      "2026-03-11",
      "2026-03-12",
    ]);
  });
});

describe("currentStreak", () => {
  const base = { today: "2026-03-12", firstDay: "2026-03-01", paused: new Set<string>() };
  it("counts consecutive days under Limits including today while under", () => {
    expect(currentStreak({ ...base, isUnder: () => true })).toBe(12);
  });
  it("is capped by the first tracked day", () => {
    expect(currentStreak({ ...base, firstDay: "2026-03-10", isUnder: () => true })).toBe(3);
  });
  it("breaks on a day over a Limit", () => {
    expect(currentStreak({ ...base, isUnder: (d) => d !== "2026-03-09" })).toBe(3);
  });
  it("is zero when today is already over", () => {
    expect(currentStreak({ ...base, isUnder: (d) => d !== "2026-03-12" })).toBe(0);
  });
  it("skips Pause days: they neither extend nor break", () => {
    const paused = new Set(["2026-03-10", "2026-03-11"]);
    const isUnder = (d: string) => !["2026-03-10", "2026-03-11", "2026-03-08"].includes(d);
    // 12 and 09 counted; 10-11 skipped even though "over"; 08 breaks.
    expect(currentStreak({ ...base, isUnder, paused })).toBe(2);
  });
  it("is unchanged while today is paused", () => {
    const paused = new Set(["2026-03-12"]);
    expect(currentStreak({ ...base, isUnder: (d) => d !== "2026-03-12", paused })).toBe(11);
  });
});

describe("evaluateProgress: awards", () => {
  it("awards a completed Focus Session once, by source id", () => {
    const sessions = [session("2026-03-12", 25)];
    const first = evaluateProgress(input({ sessions }));
    const focus = first.newAwards.filter((a) => a.reason === "FOCUS_SESSION");
    expect(focus).toHaveLength(1);
    expect(focus[0]).toMatchObject({
      sourceId: `focus:${sessions[0].startMillis}`,
      xp: 25,
      points: 5,
    });
    const second = evaluateProgress(input({ sessions, awards: store(first.newAwards) }));
    expect(second.newAwards).toEqual([]);
  });
  it("gives nothing for early or emergency exits", () => {
    const sessions = [
      session("2026-03-12", 25, { outcome: "ENDED_EARLY" }),
      session("2026-03-11", 25, { outcome: "EMERGENCY_EXIT" }),
    ];
    const r = evaluateProgress(input({ sessions }));
    expect(r.newAwards.filter((a) => a.reason === "FOCUS_SESSION")).toEqual([]);
  });
  it("awards each closed day under every Limit, not today and not Pause days", () => {
    const r = evaluateProgress(
      input({
        firstDay: "2026-03-09",
        usage: [usage("2026-03-10", 90 * MIN)], // over
        pausePeriods: [{ startMillis: at("2026-03-11"), endMillis: at("2026-03-11", 20) }],
      }),
    );
    const days = r.newAwards.filter((a) => a.reason === "DAY_UNDER_LIMITS").map((a) => a.sourceId);
    expect(days).toEqual(["day:2026-03-09"]);
  });
  it("only looks back 30 days", () => {
    const r = evaluateProgress(input({ firstDay: "2025-01-01" }));
    expect(r.newAwards.filter((a) => a.reason === "DAY_UNDER_LIMITS")).toHaveLength(30);
  });
});

describe("evaluateProgress: streak and totals", () => {
  it("reports the Streak with Pause skipped", () => {
    const r = evaluateProgress(
      input({
        firstDay: "2026-03-08",
        usage: [usage("2026-03-10", 90 * MIN)],
        pausePeriods: [{ startMillis: at("2026-03-10", 1), endMillis: at("2026-03-10", 23) }],
      }),
    );
    expect(r.streak).toBe(4); // 8, 9, 11, 12; the 10th is skipped
  });
  it("sums Points and XP including newly earned awards, and derives Level", () => {
    const awards = store([
      { xp: 120, points: 30, reason: "QUEST", sourceId: "x" },
      { xp: 0, points: -10, reason: "REWARD", sourceId: "r" },
    ]);
    expect(totals(awards)).toEqual({ xp: 120, points: 20 });
    const r = evaluateProgress(input({ awards, firstDay: "2026-03-12" }));
    expect(r.xp).toBe(120);
    expect(r.points).toBe(20);
    expect(r.level.level).toBe(2);
  });
});

describe("evaluateProgress: quests", () => {
  const quest = (r: ReturnType<typeof evaluateProgress>, id: string) =>
    r.quests.find((q) => q.id === id)!;
  it("lists fixed daily and weekly quests with progress", () => {
    const r = evaluateProgress(
      input({ sessions: [session("2026-03-12", 20), session("2026-03-10", 30)] }),
    );
    expect(QUESTS.filter((q) => q.period === "daily").length).toBeGreaterThanOrEqual(2);
    expect(QUESTS.filter((q) => q.period === "weekly").length).toBeGreaterThanOrEqual(2);
    expect(quest(r, "daily-focus-session")).toMatchObject({ progress: 1, target: 1, done: true });
    expect(quest(r, "daily-focus-30")).toMatchObject({ progress: 20, target: 30, done: false });
    expect(quest(r, "weekly-focus-5")).toMatchObject({ progress: 2, target: 5, done: false });
  });
  it("awards a finished quest once for its period", () => {
    const sessions = [session("2026-03-12", 40)];
    const r = evaluateProgress(input({ sessions }));
    const q = r.newAwards.filter((a) => a.reason === "QUEST");
    expect(q.map((a) => a.sourceId).sort()).toEqual([
      "daily-focus-30:2026-03-12",
      "daily-focus-session:2026-03-12",
    ]);
    const again = evaluateProgress(input({ sessions, awards: store(r.newAwards) }));
    expect(again.newAwards).toEqual([]);
    expect(quest(again, "daily-focus-30").done).toBe(true);
  });
  it("resets daily quests on a new day, with an injected clock", () => {
    const sessions = [session("2026-03-12", 40)];
    const next = evaluateProgress(input({ sessions, now: at("2026-03-13") }));
    expect(quest(next, "daily-focus-session").progress).toBe(0);
    expect(quest(next, "weekly-focus-5").progress).toBe(1);
    const nextWeek = evaluateProgress(input({ sessions, now: at("2026-03-16") }));
    expect(quest(nextWeek, "weekly-focus-5").progress).toBe(0);
  });
  it("counts closed days under Limits this week for the weekly quest", () => {
    const r = evaluateProgress(input({ firstDay: "2026-03-09", now: at("2026-03-12") }));
    expect(quest(r, "weekly-under-limits-5")).toMatchObject({ progress: 3, target: 5 });
  });
});

describe("evaluateProgress: Reset and the weekly boss", () => {
  it("counts a Reset completion this week toward the boss", () => {
    const base = evaluateProgress(input()).boss.progress;
    const award: Award = {
      id: "r",
      atMillis: at("2026-03-11"),
      reason: "RESET_COMPLETE",
      sourceId: "p1",
      xp: 100,
      points: 50,
    };
    const r = evaluateProgress(input({ awards: [award] }));
    expect(r.boss.progress).toBeGreaterThan(base);
    const old = evaluateProgress(input({ awards: [{ ...award, atMillis: at("2026-02-20") }] }));
    expect(old.boss.progress).toBe(base);
  });
});

describe("evaluateProgress: badges", () => {
  it("has fourteen fixed Badges, Habit, Reset and Goal ones included", () => {
    expect(BADGES).toHaveLength(14);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(14);
    expect(BADGES.map((b) => b.id)).toContain("reset-complete");
  });
  it("unlocks Habit Badges from the Habit facts", () => {
    expect(evaluateProgress(input()).newBadges).not.toContain("habit-first");
    const r = evaluateProgress(input({ habits: { bestStreak: 7, logged: 9 } }));
    expect(r.newBadges).toEqual(expect.arrayContaining(["habit-first", "habit-streak-7"]));
    const few = evaluateProgress(input({ habits: { bestStreak: 6, logged: 6 } }));
    expect(few.newBadges).toContain("habit-first");
    expect(few.newBadges).not.toContain("habit-streak-7");
  });
  it("shows a completed Reset program's stored Badge as earned, never re-unlocking it", () => {
    const r = evaluateProgress(input({ unlockedBadges: ["reset-complete"] }));
    expect(r.newBadges).not.toContain("reset-complete");
  });
  it("unlocks first-focus and long-session on a 60 minute session", () => {
    const r = evaluateProgress(input({ sessions: [session("2026-03-12", 60)] }));
    expect(r.newBadges).toContain("first-focus");
    expect(r.newBadges).toContain("long-session");
    expect(r.newBadges).not.toContain("focus-5");
  });
  it("does not re-unlock a Badge", () => {
    const r = evaluateProgress(
      input({ sessions: [session("2026-03-12", 60)], unlockedBadges: ["first-focus"] }),
    );
    expect(r.newBadges).not.toContain("first-focus");
  });
  it("unlocks Streak badges at their length", () => {
    const r = evaluateProgress(input({ firstDay: "2026-03-10" })); // 10, 11, 12
    expect(r.newBadges).toContain("streak-3");
    expect(r.newBadges).not.toContain("streak-7");
  });
  it("unlocks beast-finisher only for a completed Beast session", () => {
    const beast = session("2026-03-12", 30, { mode: "BEAST" });
    expect(evaluateProgress(input({ sessions: [beast] })).newBadges).toContain("beast-finisher");
    expect(
      evaluateProgress(input({ sessions: [session("2026-03-12", 30)] })).newBadges,
    ).not.toContain("beast-finisher");
  });
  it("unlocks level-5 from derived Level", () => {
    const awards = store([{ xp: 1600, points: 0, reason: "QUEST", sourceId: "x" }]);
    expect(evaluateProgress(input({ awards })).newBadges).toContain("level-5");
  });
});
