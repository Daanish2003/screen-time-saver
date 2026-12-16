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
  /** Site domains (SPEC-v5). They are never apps: counts only, no Stays, Nudges or time. */
  sites?: readonly string[];
  /** Urges, of which only those from a Site are counted here. */
  urges?: readonly { site: string | null; loggedAt: number }[];
}

/** A Site's week: Block events, Passes (Continued) and Urges. Counts only. */
export interface SiteCount {
  domain: string;
  blocks: number;
  passes: number;
  urges: number;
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
  /** Sites with activity this week, most blocked first. */
  sites: SiteCount[];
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
  const siteSet = new Set(input.sites ?? []);
  for (const u of input.usage) {
    if (!inWindow(u.day) || siteSet.has(u.pkg)) continue;
    days.find((d) => d.day === u.day)!.ms += u.ms;
    const why = input.exempt?.get(u.pkg);
    const app = apps.get(u.pkg) ?? { pkg: u.pkg, ms: 0, opens: 0, ...(why ? { exempt: why } : {}) };
    app.ms += u.ms;
    app.opens += u.opens;
    apps.set(u.pkg, app);
  }

  const reasons = new Map<string, number>();
  let wentBack = 0;
  const siteCounts = new Map<string, SiteCount>();
  const siteCount = (domain: string) => {
    const c = siteCounts.get(domain) ?? { domain, blocks: 0, passes: 0, urges: 0 };
    siteCounts.set(domain, c);
    return c;
  };
  for (const e of input.events) {
    if (!inWindow(dayOf(e.atMillis))) continue;
    if (siteSet.has(e.pkg)) {
      const c = siteCount(e.pkg);
      c.blocks++;
      if (e.outcome === "CONTINUED") c.passes++;
    }
    if (e.outcome === "WENT_BACK") wentBack++;
    else if (e.reason) reasons.set(e.reason, (reasons.get(e.reason) ?? 0) + 1);
  }

  for (const u of input.urges ?? []) {
    if (u.site && siteSet.has(u.site) && inWindow(dayOf(u.loggedAt))) siteCount(u.site).urges++;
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
    sites: [...siteCounts.values()].sort(
      (a, b) => b.blocks - a.blocks || b.urges - a.urges || a.domain.localeCompare(b.domain),
    ),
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
  if (i.sites.length > 0) {
    const counts = i.sites.map(
      (x) => `${x.domain} ${x.blocks} ${x.blocks === 1 ? "block" : "blocks"}`,
    );
    lines.push(`Sites: ${counts.join(", ")}`);
  }
  if (i.gapMs > 0) {
    lines.push(`Blocking was off for ${formatMinutes(minutes(i.gapMs))}.`);
  }
  return lines.join("\n");
}
