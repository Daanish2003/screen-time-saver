/**
 * The Progress tab's pure logic (SPEC-v4 section 9): one-line Measurement trends, the neutral
 * cross-Area "goes with" card and which blocks show. Wording is always neutral: no red or green,
 * no causes, no targets. Reused by the Weekly review for its per-Measurement trend lines.
 */
import type { Measurement, MeasurementEntry } from "./measurements";
import type { TrendRow } from "./mood-store";
import { addDays } from "./progress";
import { ewmaTrend } from "./weight";

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Days of mood check-ins needed before the cross-Area card shows. */
export const CROSS_AREA_MIN_DAYS = 14;
/** How far apart the two averages must be (on the 1 to 5 scale) for the card to show. */
const CROSS_AREA_MIN_GAP = 0.5;

/** One neutral line for a Measurement as of [asOf]; null when nothing is logged yet. */
export function trendLine(
  m: Measurement,
  entries: MeasurementEntry[],
  asOf: string,
): string | null {
  const mine = entries
    .filter((x) => x.habitId === m.habitId && x.day <= asOf)
    .sort((a, b) => a.day.localeCompare(b.day));
  if (mine.length === 0) return null;
  if (m.unit === "kg" || m.unit === "lb") {
    const t = ewmaTrend(mine.map((x) => ({ day: x.day, value: x.value })));
    return `Trend ${round1(t[t.length - 1].trend)} ${m.unit}`;
  }
  if (m.cadence === "weekly") {
    const latest = mine[mine.length - 1];
    const prev = mine[mine.length - 2];
    return `Latest ${round1(latest.value)} ${m.unit}${prev ? `, was ${round1(prev.value)}` : ""}`;
  }
  const sum = (from: string, to: string) =>
    round1(mine.filter((x) => x.day >= from && x.day <= to).reduce((s, x) => s + x.value, 0));
  const now = sum(addDays(asOf, -6), asOf);
  const before = sum(addDays(asOf, -13), addDays(asOf, -7));
  return `${now} ${m.unit} in the last 7 days${before > 0 ? ` (${before} the 7 before)` : ""}`;
}

/**
 * One neutral card relating mood to Habits done, only after 14 days with a mood check-in.
 * Never causal wording; null when the two averages are close.
 */
export function crossAreaCard(rows: TrendRow[]): string | null {
  const withMood = rows.filter((r) => r.mood !== null);
  if (withMood.length < CROSS_AREA_MIN_DAYS) return null;
  const mean = withMood.reduce((s, r) => s + r.habits, 0) / withMood.length;
  const more = withMood.filter((r) => r.habits > mean);
  const rest = withMood.filter((r) => r.habits <= mean);
  if (more.length === 0 || rest.length === 0) return null;
  const avg = (rs: TrendRow[]) =>
    round1(rs.reduce((s, r) => s + (r.mood as number), 0) / rs.length);
  const a = avg(more);
  const b = avg(rest);
  if (Math.abs(a - b) < CROSS_AREA_MIN_GAP) return null;
  return `More Habits done goes with ${a > b ? "higher" : "lower"} mood: ${a} on those days, ${b} on the others. Just your own numbers side by side.`;
}

export type ProgressBlock = "goals" | "trends" | "cross" | "review" | "drill";

/** The blocks under the Life wheel hero, in order; empty ones are left out (five at most). */
export function progressBlocks(have: {
  goals: number;
  trends: number;
  cross: boolean;
}): ProgressBlock[] {
  const out: ProgressBlock[] = [];
  if (have.goals > 0) out.push("goals");
  if (have.trends > 0) out.push("trends");
  if (have.cross) out.push("cross");
  out.push("review", "drill");
  return out;
}
