import { levelForXp } from "./progress";
import type { DailyUsage } from "./usage";
import { widget, type WidgetSummary } from "./wire";

export interface WidgetInput {
  streak: number;
  xp: number;
  /** Today's per-app rows. */
  today: DailyUsage[];
  now: number;
}

/** The small summary the home screen widget shows; values are clamped so the wire codec accepts them. */
export function buildWidgetSummary(i: WidgetInput): WidgetSummary {
  return {
    streak: Math.max(0, Math.floor(i.streak)),
    level: levelForXp(i.xp).level,
    todayMs: Math.max(0, Math.round(i.today.reduce((sum, r) => sum + r.ms, 0))),
    atMillis: i.now,
  };
}

/** One wire line for the native bridge. */
export const encodeWidgetSummary = (s: WidgetSummary): string => widget.encode(s);
