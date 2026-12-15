/**
 * Shareable progress card content, derived from stats already computed on the device. Pure. The
 * card carries only aggregates (no app names, no reasons); nothing leaves the device until the
 * owner picks a target in the system share sheet.
 */
import { formatMinutes } from "./usage";

export type ShareScope = "week" | "level";

export interface ShareStats {
  level: number;
  streak: number;
  /** Screen time over the last 7 days, and over the 7 days before that. */
  weekMs: number;
  previousWeekMs: number;
  wentBack: number;
}

export interface ShareCard {
  title: string;
  stats: { label: string; value: string }[];
  /** One-sentence description for screen readers and the share sheet. */
  a11y: string;
}

export function buildShareCard(scope: ShareScope, s: ShareStats): ShareCard {
  const savedMin = Math.max(0, Math.round((s.previousWeekMs - s.weekMs) / 60000));
  const streak = { label: "Streak", value: `${s.streak} ${s.streak === 1 ? "day" : "days"}` };
  const saved = { label: "Time saved", value: formatMinutes(savedMin) };
  const level = { label: "Level", value: String(s.level) };
  const title = scope === "week" ? "My week on Stillquest" : `Level ${s.level} on Stillquest`;
  const stats = scope === "week" ? [streak, level, saved] : [streak, saved];
  return {
    title,
    stats,
    a11y: `${title}. ${stats.map((x) => `${x.label} ${x.value}`).join(". ")}.`,
  };
}
