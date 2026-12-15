/**
 * Measurements (SPEC-v4 section 6): an optional number on a Habit. Any number logs the Habit at
 * Starter, meeting the target logs Full; weekly Habits use never-miss-two-weeks; backfill reaches
 * seven days back. XP rewards logging, never the result. Pure; the database side is
 * ./measurement-store.
 */
import type { HabitLevel } from "./habits";
import { addDays, weekStart } from "./progress";

export type MeasurementCadence = "daily" | "weekly";
export type MeasurementDirection = "up" | "down" | "maintain";

export interface Measurement {
  habitId: string;
  /** Free text: kg, words, pages... */
  unit: string;
  cadence: MeasurementCadence;
  direction: MeasurementDirection;
  target: number | null;
}

export interface MeasurementEntry {
  habitId: string;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  value: number;
  loggedAt: number;
}

export const BACKFILL_DAYS = 7;
export const BACKFILL_MESSAGE = `You can log today or the last ${BACKFILL_DAYS} days.`;
/** "Maintain" counts as meeting the target within this fraction of it. */
export const MAINTAIN_TOLERANCE = 0.05;

/** Why a Measurement cannot be saved, or null. */
export function validateMeasurement(m: { unit: string; target: number | null }): string | null {
  if (!m.unit.trim()) return "Give the number a unit, such as kg or words.";
  if (m.target !== null && (!Number.isFinite(m.target) || m.target < 0)) {
    return "The target must be a number of zero or more.";
  }
  return null;
}

/** Starter for any number; Full when the value meets the target (by direction). */
export function levelForValue(m: Measurement, value: number): HabitLevel {
  if (m.target === null) return "starter";
  const met =
    m.direction === "up"
      ? value >= m.target
      : m.direction === "down"
        ? value <= m.target
        : Math.abs(value - m.target) <= Math.abs(m.target) * MAINTAIN_TOLERANCE;
  return met ? "full" : "starter";
}

/** Today or up to seven days back, by the device's local date; never the future. */
export function canBackfill(day: string, today: string): boolean {
  return day <= today && day >= addDays(today, -BACKFILL_DAYS);
}

/**
 * Weeks (Monday start) with an entry, in a row, where one missed week does not break it and a
 * second miss in a row does. The current week not logged yet is no miss.
 */
export function weeklyStreak(entryDays: string[], today: string): number {
  const weeks = new Set(entryDays.map(weekStart));
  if (weeks.size === 0) return 0;
  const earliest = [...weeks].sort()[0];
  const current = weekStart(today);
  let count = 0;
  let misses = 0;
  for (let w = current; w >= earliest; w = addDays(w, -7)) {
    if (weeks.has(w)) {
      count++;
      misses = 0;
    } else if (w !== current && ++misses >= 2) {
      break;
    }
  }
  return count;
}

/** Has the weekly Habit an entry in the week of [today]? */
export const loggedThisWeek = (entryDays: string[], today: string): boolean =>
  entryDays.some((d) => weekStart(d) === weekStart(today));
