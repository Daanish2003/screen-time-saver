/**
 * Insights: the last 7 days from daily totals, the Reason log and Unprotected gaps. Pure; the clock
 * is injected as `input.now`. Future data (Nudges, #29) can be added as another optional input.
 */
import type { BlockEventRow } from "./block-events";
import type { Gap } from "./health";
import type { ExemptReason } from "./exempt";
import { addDays } from "./progress";
import { dayOf, formatMinutes, minutes, type DailyUsage } from "./usage";

export const INSIGHT_DAYS = 7;

export interface InsightsInput {
  now: number;
  usage: DailyUsage[];
  events: BlockEventRow[];
  gaps: Gap[];
  /** Exempt apps (#54): their time is shown, flagged, and never triggers a Limit. */
  exempt?: ReadonlyMap<string, ExemptReason>;
}

export interface Insights {
  /** First and last day of the window, YYYY-MM-DD. */
  from: string;
  to: string;
  /** One entry per day, oldest first, zero-filled. */
  days: { day: string; ms: number }[];
  totalMs: number;
  /** Per-app totals over the window, most used first. */
  apps: { pkg: string; ms: number; opens: number; exempt?: ExemptReason }[];
  /** Time in exempt apps within the window (part of totalMs). */
  exemptMs: number;
  /** Reasons given when continuing past a block, most common first. */
  reasons: { reason: string; count: number }[];
  wentBack: number;
  /** Unprotected gaps touching the window, newest first. */
  gaps: Gap[];
  gapMs: number;
}

export function buildInsights(input: InsightsInput): Insights {
  const to = dayOf(input.now);
  const from = addDays(to, -(INSIGHT_DAYS - 1));
  const inWindow = (day: string) => day >= from && day <= to;

  const days = Array.from({ length: INSIGHT_DAYS }, (_, i) => ({
    day: addDays(from, i),
    ms: 0,
  }));
  const apps = new Map<string, { pkg: string; ms: number; opens: number; exempt?: ExemptReason }>();
  for (const u of input.usage) {
    if (!inWindow(u.day)) continue;
    days.find((d) => d.day === u.day)!.ms += u.ms;
    const why = input.exempt?.get(u.pkg);
    const app = apps.get(u.pkg) ?? { pkg: u.pkg, ms: 0, opens: 0, ...(why ? { exempt: why } : {}) };
    app.ms += u.ms;
    app.opens += u.opens;
    apps.set(u.pkg, app);
  }

  const reasons = new Map<string, number>();
  let wentBack = 0;
  for (const e of input.events) {
    if (!inWindow(dayOf(e.atMillis))) continue;
    if (e.outcome === "WENT_BACK") wentBack++;
    else if (e.reason) reasons.set(e.reason, (reasons.get(e.reason) ?? 0) + 1);
  }

  const windowStart = new Date(`${from}T00:00:00`).getTime();
  const gaps = input.gaps
    .filter((g) => g.end > windowStart && g.start <= input.now)
    .sort((a, b) => b.start - a.start);

  return {
    from,
    to,
    days,
    totalMs: days.reduce((s, d) => s + d.ms, 0),
    apps: [...apps.values()].sort((a, b) => b.ms - a.ms),
    exemptMs: [...apps.values()].reduce((s, a) => s + (a.exempt ? a.ms : 0), 0),
    reasons: [...reasons]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    wentBack,
    gaps,
    // Payment mode pauses are on purpose: listed, but not counted as time unprotected.
    gapMs: gaps.filter((g) => g.kind !== "payment").reduce((s, g) => s + (g.end - g.start), 0),
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (day: string) => {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

/** Plain text for the Android share sheet. */
export function weeklySummary(i: Insights, labels: Record<string, string>): string {
  const lines = [
    `My week with Stillquest (${short(i.from)} - ${short(i.to)})`,
    `Screen time: ${formatMinutes(minutes(i.totalMs))} (${formatMinutes(minutes(i.totalMs / INSIGHT_DAYS))} a day)`,
  ];
  if (i.apps.length > 0) {
    const top = i.apps
      .slice(0, 3)
      .map((a) => `${labels[a.pkg] ?? a.pkg} ${formatMinutes(minutes(a.ms))}`);
    lines.push(`Top apps: ${top.join(", ")}`);
  }
  const continued = i.reasons.reduce((s, r) => s + r.count, 0);
  if (i.wentBack + continued > 0) {
    const why = i.reasons.map((r) => `${r.reason} ${r.count}`).join(", ");
    lines.push(`Blocks: went back ${i.wentBack}, continued ${continued}${why ? ` (${why})` : ""}`);
  }
  if (i.gapMs > 0) {
    lines.push(`Blocking was off for ${formatMinutes(minutes(i.gapMs))}.`);
  }
  return lines.join("\n");
}
