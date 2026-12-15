/**
 * Weight (SPEC-v4 section 10): an EWMA trend that ignores days without a weigh-in, an optional
 * target for adults floored at BMI 18.5, and a soft note on a fast pace. No calorie targets, no
 * red or green, no before and after. Pure; storage is ./body-store.
 */
import { addDays } from "./progress";

export interface WeightEntry {
  day: string;
  value: number;
}
export interface TrendPoint {
  day: string;
  raw: number;
  trend: number;
}
export type WeightUnit = "kg" | "lb";

export const SMOOTHING = 0.1;
export const MIN_BMI = 18.5;
export const SOFT_PACE_KG_PER_WEEK = 1;
const PACE_WINDOW_DAYS = 28;
const LB_PER_KG = 2.2046226218;

export const NOT_A_MEDICAL_DEVICE =
  "Stillquest is not a medical device and does not diagnose, treat, cure or prevent any medical condition. Talk to a healthcare professional about your health.";

export const toKg = (v: number, unit: WeightUnit) => (unit === "kg" ? v : v / LB_PER_KG);

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** One point per weigh-in, oldest first; the first entry seeds the trend, gaps change nothing. */
export function ewmaTrend(entries: WeightEntry[]): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (const { day, value } of [...entries].sort((a, b) => a.day.localeCompare(b.day))) {
    const prev = out[out.length - 1];
    const trend = prev ? round(prev.trend + SMOOTHING * (value - prev.trend)) : value;
    out.push({ day, raw: value, trend });
  }
  return out;
}

/** Why a target cannot be set, or null. [target] is in [unit]. */
export function checkWeightTarget(
  target: number,
  unit: WeightUnit,
  profile: { adult: boolean; heightCm: number | null },
): string | null {
  if (!profile.adult) return "Target weights are only for adults.";
  if (!profile.heightCm || profile.heightCm <= 0) {
    return "Add your height to set a target weight.";
  }
  if (!Number.isFinite(target) || target <= 0) return "Enter a target weight.";
  const floor = MIN_BMI * (profile.heightCm / 100) ** 2;
  if (toKg(target, unit) < floor) {
    return `That target is below a BMI of ${MIN_BMI}. Pick a higher one.`;
  }
  return null;
}

/** Trend change in kg per week over the last 28 days of entries (as of the latest), or null. */
export function weeklyChangeKg(entries: WeightEntry[], unit: WeightUnit): number | null {
  const points = ewmaTrend(entries);
  if (points.length === 0) return null;
  const last = points[points.length - 1];
  const from = addDays(last.day, -PACE_WINDOW_DAYS);
  const window = points.filter((p) => p.day >= from);
  if (window.length < 2) return null;
  const first = window[0];
  const days = (Date.parse(last.day) - Date.parse(first.day)) / 86_400_000;
  if (days <= 0) return null;
  return (toKg(last.trend - first.trend, unit) / days) * 7;
}

/** A neutral note when loss is faster than about 1 kg a week; never a warning colour. */
export function paceNote(weeklyKg: number | null): string | null {
  if (weeklyKg === null || -weeklyKg <= SOFT_PACE_KG_PER_WEEK) return null;
  return "Your trend is dropping faster than about 1 kg a week. Slower is usually easier to keep up.";
}
