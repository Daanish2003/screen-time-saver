/**
 * Habits and Reset sections of Insights (SPEC-v3 section 5 and 6): Habits kept, streaks and the
 * Identity score; top Triggers, a time-of-day heatmap and the resisted versus gave-in rate. Pure;
 * the clock is injected as `input.now`.
 */
import type { Urge } from "./db/reset-store";
import { habitStatus, type Habit, type HabitLog } from "./habits";
import { identityScore, type ProgressEvent } from "./progress-events";
import { addDays } from "./progress";
import { dayOf } from "./usage";

export const HABIT_WINDOW_DAYS = 7;
export const RESET_WINDOW_DAYS = 30;

/** Heatmap columns by local hour [from, to); hours 0 to 4 count as 24 to 28 (the Night column). */
export const TIME_BUCKETS = [
  { label: "Morning", from: 5, to: 12 },
  { label: "Afternoon", from: 12, to: 17 },
  { label: "Evening", from: 17, to: 22 },
  { label: "Night", from: 22, to: 29 },
] as const;

export interface HabitResetInput {
  now: number;
  habits: Habit[];
  logs: HabitLog[];
  events: ProgressEvent[];
  urges: Urge[];
}

export interface HabitResetInsights {
  habits: {
    active: number;
    /** Habit-days kept in the last 7 days. */
    kept: number;
    identityScore: number;
    perHabit: { id: string; name: string; streak: number; keptDays: number }[];
  };
  reset: {
    total: number;
    resisted: number;
    gaveIn: number;
    /** 0 to 1, or null with no Urges. */
    resistedRate: number | null;
    triggers: { trigger: string; count: number }[];
    heatmap: { label: string; count: number }[];
    /** Urges opened from a block screen, by blocked app or Site, most first. */
    sources: { key: string; kind: "app" | "site"; count: number }[];
  };
}

export function buildHabitResetInsights(input: HabitResetInput): HabitResetInsights {
  const today = dayOf(input.now);
  const habitFrom = addDays(today, -(HABIT_WINDOW_DAYS - 1));
  const resetFrom = addDays(today, -(RESET_WINDOW_DAYS - 1));

  const active = input.habits.filter((h) => h.archivedAt === null);
  const perHabit = active.map((h) => ({
    id: h.id,
    name: h.name,
    streak: habitStatus(h, input.logs, today).streak,
    keptDays: input.logs.filter((l) => l.habitId === h.id && l.day >= habitFrom && l.day <= today)
      .length,
  }));

  const urges = input.urges.filter((u) => {
    const d = dayOf(u.loggedAt);
    return d >= resetFrom && d <= today;
  });
  const counts = new Map<string, number>();
  const sources = new Map<string, { key: string; kind: "app" | "site"; count: number }>();
  const heat = TIME_BUCKETS.map(() => 0);
  for (const u of urges) {
    counts.set(u.trigger, (counts.get(u.trigger) ?? 0) + 1);
    const key = u.site ?? u.pkg;
    if (key) {
      const src = sources.get(key) ?? { key, kind: u.site ? "site" : "app", count: 0 };
      src.count++;
      sources.set(key, src);
    }
    const raw = new Date(u.loggedAt).getHours();
    const h = raw < 5 ? raw + 24 : raw;
    const i = TIME_BUCKETS.findIndex((b) => h >= b.from && h < b.to);
    if (i >= 0) heat[i]++;
  }
  const resisted = urges.filter((u) => u.outcome === "resisted").length;

  return {
    habits: {
      active: active.length,
      kept: perHabit.reduce((s, h) => s + h.keptDays, 0),
      identityScore: identityScore(input.events, input.now),
      perHabit,
    },
    reset: {
      total: urges.length,
      resisted,
      gaveIn: urges.length - resisted,
      resistedRate: urges.length ? resisted / urges.length : null,
      triggers: [...counts]
        .map(([trigger, count]) => ({ trigger, count }))
        .sort((a, b) => b.count - a.count || a.trigger.localeCompare(b.trigger)),
      heatmap: TIME_BUCKETS.map((b, i) => ({ label: b.label, count: heat[i] })),
      sources: [...sources.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    },
  };
}
