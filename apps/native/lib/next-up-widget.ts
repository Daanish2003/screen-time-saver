/**
 * What the home screen "Next up" widget shows (SPEC-v4 section 13): the next due Habit's name and
 * its streak. Privacy: no Measurement value and no journal text ever enters this model, and the
 * journal and weigh-in Habits show as "Next habit". Pure; the native side only draws it.
 */
import { JOURNAL_HABIT_ID } from "./journal";
import { habitStatus, nextDueHabit, type Habit, type HabitLog } from "./habits";
import type { Measurement } from "./measurements";

export interface NextUpWidget {
  label: string;
  streak: number;
  /** The local day it was computed for; the widget treats an older day as stale after midnight. */
  day: string;
}

export const NEXT_HABIT_LABEL = "Next habit";
export const ALL_DONE_LABEL = "All done today";

/** The widget redraws on a Habit log and at local midnight; there is no polling. */
export const NEXT_UP_REFRESH = { onHabitLog: true, atMidnight: true, pollMinutes: null } as const;

const WEIGHT_UNITS = ["kg", "lb"];

function isPrivate(h: Habit, measurements: Measurement[]): boolean {
  if (h.id === JOURNAL_HABIT_ID) return true;
  const m = measurements.find((x) => x.habitId === h.id);
  return !!m && WEIGHT_UNITS.includes(m.unit.trim().toLowerCase());
}

export function buildNextUpWidget(i: {
  habits: Habit[];
  logs: HabitLog[];
  measurements: Measurement[];
  today: string;
}): NextUpWidget {
  const next = nextDueHabit(i.habits, i.logs, i.today);
  if (!next) return { label: ALL_DONE_LABEL, streak: 0, day: i.today };
  return {
    label: isPrivate(next, i.measurements) ? NEXT_HABIT_LABEL : next.name,
    streak: habitStatus(next, i.logs, i.today).streak,
    day: i.today,
  };
}

/** Whole seconds until the next local midnight (the widget's one scheduled refresh). */
export function secondsToMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.round((next.getTime() - now.getTime()) / 1000);
}
