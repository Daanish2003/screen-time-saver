import { describe, expect, it } from "vitest";

import type { Habit, HabitLog } from "./habits";
import { buildHabitResetInsights, TIME_BUCKETS } from "./habit-reset-insights";
import type { ProgressEvent } from "./progress-events";
import type { Urge } from "./db/reset-store";

const at = (day: string, h = 12) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const NOW = at("2026-12-13", 20);

const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  identityId: 1,
  areaId: "mind",
  cue: { kind: "none" },
  starter: "s",
  full: "f",
  activeDays: "1234567",
  reward: null,
  archivedAt: null,
  createdAt: 1,
  ...extra,
});
const log = (habitId: string, day: string): HabitLog => ({
  habitId,
  day,
  level: "full",
  loggedAt: at(day),
});
const urge = (
  id: string,
  trigger: string,
  hour: number,
  outcome: Urge["outcome"],
  day = "2026-12-12",
): Urge => ({
  id,
  loggedAt: at(day, hour),
  trigger,
  intensity: 3,
  outcome,
  note: null,
  pkg: null,
  site: null,
});

describe("buildHabitResetInsights", () => {
  it("is empty without data", () => {
    const r = buildHabitResetInsights({ now: NOW, habits: [], logs: [], events: [], urges: [] });
    expect(r.habits.active).toBe(0);
    expect(r.habits.kept).toBe(0);
    expect(r.habits.identityScore).toBe(0);
    expect(r.reset.total).toBe(0);
    expect(r.reset.resistedRate).toBeNull();
    expect(r.reset.triggers).toEqual([]);
  });

  it("counts kept Habits in the last 7 days and per-Habit streaks, skipping archived", () => {
    const r = buildHabitResetInsights({
      now: NOW,
      habits: [habit("a"), habit("b", { archivedAt: 5 })],
      logs: [
        log("a", "2026-12-13"),
        log("a", "2026-12-12"),
        log("a", "2026-12-01"), // outside the window
        log("b", "2026-12-12"),
      ],
      events: [],
      urges: [],
    });
    expect(r.habits.active).toBe(1);
    expect(r.habits.kept).toBe(2);
    expect(r.habits.perHabit.map((h) => [h.id, h.keptDays])).toEqual([["a", 2]]);
    expect(r.habits.perHabit[0].streak).toBeGreaterThanOrEqual(2);
  });

  it("reports the Identity score from votes in the last 30 days", () => {
    const events: ProgressEvent[] = [
      { type: "habit.done", source: "habit:a", sourceId: "x1", atMillis: at("2026-12-13") },
      { type: "urge.resisted", source: "reset", sourceId: "x2", atMillis: at("2026-12-10") },
      { type: "habit.done", source: "habit:a", sourceId: "old", atMillis: at("2026-10-01") },
    ];
    const r = buildHabitResetInsights({ now: NOW, habits: [], logs: [], events, urges: [] });
    expect(r.habits.identityScore).toBe(2);
  });

  it("ranks Triggers by count, buckets time of day and computes the resisted rate", () => {
    const urges = [
      urge("1", "Boredom", 22, "resisted"),
      urge("2", "Boredom", 23, "gave_in"),
      urge("3", "Stress", 9, "resisted"),
      urge("4", "Boredom", 1, "resisted"),
      urge("5", "Old", 9, "resisted", "2026-10-01"), // outside 30 days
    ];
    const r = buildHabitResetInsights({ now: NOW, habits: [], logs: [], events: [], urges });
    expect(r.reset.total).toBe(4);
    expect(r.reset.triggers).toEqual([
      { trigger: "Boredom", count: 3 },
      { trigger: "Stress", count: 1 },
    ]);
    expect(r.reset.resisted).toBe(3);
    expect(r.reset.gaveIn).toBe(1);
    expect(r.reset.resistedRate).toBeCloseTo(0.75);
    const byLabel = Object.fromEntries(r.reset.heatmap.map((b) => [b.label, b.count]));
    expect(byLabel["Night"]).toBe(3); // 22, 23, 01
    expect(byLabel["Morning"]).toBe(1);
    expect(r.reset.heatmap).toHaveLength(TIME_BUCKETS.length);
  });

  it("groups Urges by app or Site, most first", () => {
    const u = (id: string, pkg: string | null, site: string | null) => ({
      ...urge(id, "Boredom", 12, "resisted"),
      pkg,
      site,
    });
    const r = buildHabitResetInsights({
      now: NOW,
      habits: [],
      logs: [],
      events: [],
      urges: [
        u("a", "com.x", null),
        u("b", null, "reddit.com"),
        u("c", null, "reddit.com"),
        u("d", null, null),
      ],
    }).reset.sources;
    expect(r).toEqual([
      { key: "reddit.com", kind: "site", count: 2 },
      { key: "com.x", kind: "app", count: 1 },
    ]);
  });
});
